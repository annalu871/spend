import { suggestExact, suggestWords, buildModel, storeKey, tokens } from './learn.js';

const TABS = ['spaces', 'moments', 'experiences', 'longterm'];
const DEFAULT_CATEGORIES = {
  spaces: ['home', 'clothing', 'wellness', 'hobby', 'tech'],
  moments: ['meals', 'ubers', 'shows', 'hobbies', 'going out'],
  experiences: ['concerts', 'classes', 'events'],
  longterm: ['trips', 'medical', 'gusto', 'rent'],
};
const SESSION_DAYS = 60;

// ---------- helpers ----------
const json = (data, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json' } });
const bad = (msg, status = 400) => json({ error: msg }, status);

async function hmac(secret, msg) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(msg));
  return btoa(String.fromCharCode(...new Uint8Array(sig))).replace(/[+/=]/g, (c) => ({ '+': '-', '/': '_', '=': '' })[c]);
}
function safeEqual(a, b) {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}
async function sessionOk(req, env) {
  const m = (req.headers.get('cookie') || '').match(/(?:^|;\s*)s=([^;]+)/);
  if (!m) return false;
  const [exp, sig] = m[1].split('.');
  if (!exp || !sig || Number(exp) < Date.now()) return false;
  return safeEqual(sig, await hmac(env.SESSION_SECRET, exp));
}

async function getSetting(env, key) {
  const r = await env.DB.prepare('SELECT value FROM settings WHERE key=?').bind(key).first();
  return r ? r.value : null;
}
const setSetting = (env, key, value) =>
  env.DB.prepare('INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value').bind(key, value).run();

async function ensureSeeded(env) {
  const r = await env.DB.prepare('SELECT COUNT(*) n FROM categories').first();
  if (r.n > 0) return;
  const stmts = [];
  for (const tab of TABS)
    DEFAULT_CATEGORIES[tab].forEach((name, i) =>
      stmts.push(env.DB.prepare('INSERT INTO categories(tab,name,sort) VALUES(?,?,?)').bind(tab, name, i)));
  await env.DB.batch(stmts);
}

// ---------- learning ----------
async function loadModel(env) {
  const { results } = await env.DB.prepare(
    "SELECT store, item, raw, amount, category_id, status FROM transactions WHERE status IN ('confirmed','ignored')"
  ).all();
  return buildModel(results);
}

/** Re-suggest a category for every pending transaction (or the given ids). */
async function resuggest(env, ids = null) {
  const model = await loadModel(env);
  const cats = await categoryMap(env);
  const q = ids
    ? `SELECT id, store, item, raw, amount, ai_label FROM transactions WHERE status='pending' AND id IN (${ids.map(() => '?').join(',')})`
    : "SELECT id, store, item, raw, amount, ai_label FROM transactions WHERE status='pending'";
  const { results } = await env.DB.prepare(q).bind(...(ids || [])).all();
  const notes = (await guessNotes(env)).join(' ').toLowerCase();
  const stmts = [];
  for (const t of results) {
    // 1. a store you've sorted before (unless one of your notes is about that store)
    // 2. the AI's read of store + item, which follows your notes  3. word matching
    const ai = t.ai_label && (t.ai_label === 'skip' || cats.has(Number(t.ai_label))) ? { label: t.ai_label, confidence: 0.7 } : null;
    const named = tokens(t.store).slice(0, 1).some((w) => notes.includes(w));
    const s = (named && ai) || suggestExact(model, t) || ai || suggestWords(model, t);
    let catId = null, skip = 0, tab = null;
    if (s && s.label === 'skip') skip = 1;
    else if (s && cats.has(Number(s.label))) { catId = Number(s.label); tab = cats.get(catId).tab; }
    // reuse the store name you typed last time for the same bank description
    const store = (t.raw && model.aliases.get(storeKey(t.raw))) || t.store;
    stmts.push(env.DB.prepare('UPDATE transactions SET category_id=?, tab=?, skip_suggested=?, confidence=?, store=? WHERE id=?')
      .bind(catId, tab, skip, s ? s.confidence : null, store, t.id));
  }
  for (let i = 0; i < stmts.length; i += 100) await env.DB.batch(stmts.slice(i, i + 100));
}

// Your own notes to the guesser, typed in the review tab. They go to the AI with every guess.
const DEFAULT_NOTES = ['Amazon orders are almost always home, unless the item is clearly something else (like clothes).'];
async function guessNotes(env) {
  const v = await getSetting(env, 'guess_notes');
  try { const a = v == null ? DEFAULT_NOTES : JSON.parse(v); return Array.isArray(a) ? a.map(String) : []; } catch { return []; }
}

// ---------- AI category guesses ----------
// For pending purchases, asks the model which of your categories each one belongs to, showing it
// your categories and purchases you've already sorted. Identical purchases (same store, item and
// bank text) are asked about once. The answer is kept with a key, so it is only asked again when
// the store, item or your list of categories changes.
const GUESS_BATCH = 25; // purchases per model call
const GUESS_CALLS = 2;  // model calls per request
const GUESS_MODEL = '@cf/meta/llama-3.3-70b-instruct-fp8-fast'; // sorted noticeably better than the receipt model in a side-by-side test
function fnv(str) {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return (h >>> 0).toString(36);
}

async function aiGuess(env) {
  const cats = [...(await categoryMap(env)).values()].filter((c) => c.tab !== 'income') // income categories are for money in only
    .sort((a, b) => a.tab.localeCompare(b.tab) || a.sort - b.sort);
  if (!cats.length) return { guessed: 0, asked: 0, remaining: 0 };
  const notes = await guessNotes(env);
  const catSig = cats.map((c) => `${c.id}:${c.tab}:${c.name}`).join(',') + '|' + notes.join('|');
  const { results } = await env.DB.prepare(
    "SELECT id, store, item, raw, amount, ai_key FROM transactions WHERE status='pending' AND amount > 0 ORDER BY date DESC").all();
  const groups = new Map();
  for (const t of results) {
    const g = `${t.store.toLowerCase()}|${(t.item || '').toLowerCase()}|${storeKey(t.raw)}`;
    const key = fnv(`${g}|${catSig}`);
    if (t.ai_key === key) continue;
    if (!groups.has(g)) groups.set(g, { t, key, ids: [] });
    groups.get(g).ids.push(t.id);
  }
  const todo = [...groups.values()];
  if (!todo.length) return { guessed: 0, asked: 0, remaining: 0 };

  const { results: ex } = await env.DB.prepare(
    `SELECT t.store, t.item, t.status, t.category_id cid FROM transactions t
     WHERE t.amount > 0 AND (t.status = 'ignored' OR (t.status = 'confirmed' AND t.category_id IS NOT NULL))
     ORDER BY t.date DESC LIMIT 200`).all();
  const seen = new Set();
  const examples = ex.filter((e) => { const k = `${e.store}|${e.item}`; if (seen.has(k)) return false; seen.add(k); return true; })
    .slice(0, 40).map((e) => `- ${e.store}${e.item ? ` (${e.item})` : ''} -> ${e.status === 'ignored' ? 'skip' : e.cid}`).join('\n');
  const catList = cats.map((c) => `${c.id}: ${c.name} (${c.tab})`).join('\n');
  const system = `You sort one person's card and bank purchases into their own spending categories.
Categories (id: name (group)):
${catList}
skip: not real spending (moving money between their own accounts, paying off a credit card, investing).

Groups: "spaces" is things for the home and body, "moments" is day-to-day spending (meals, rides, going out), "experiences" is things to do (shows, concerts, classes, events, tickets), "longterm" is big ongoing costs.
Judge by what was bought when the item is given; the store alone can mislead. Follow how they sorted earlier purchases from the same or similar stores.
${examples ? `How they sorted earlier purchases:\n${examples}\n` : ''}${notes.length ? `\nTheir own instructions. These come first: follow them over everything above.\n${notes.map((n) => `- ${n}`).join('\n')}\n` : ''}
Reply with only a JSON array, one object per purchase, no other text: [{"n":1,"c":6}]. "c" is a category id, "skip", or null if you really can't tell.`;

  const batches = [];
  for (let i = 0; i < todo.length && batches.length < GUESS_CALLS; i += GUESS_BATCH) batches.push(todo.slice(i, i + GUESS_BATCH));
  const valid = new Set(cats.map((c) => String(c.id)));
  const stmts = [];
  let guessed = 0, asked = 0;
  await Promise.all(batches.map(async (batch) => {
    const list = batch.map(({ t }, i) => `${i + 1}. ${t.store}${t.item ? ` | item: ${t.item}` : ''} | bank text: ${t.raw} | $${dollars(t.amount)}`).join('\n');
    let out;
    try {
      out = await env.AI.run(GUESS_MODEL, { messages: [{ role: 'system', content: system }, { role: 'user', content: list }], max_tokens: 20 * batch.length + 50 });
    } catch (e) { console.error('guess', e); return; }
    let ans = out?.response ?? out?.choices?.[0]?.message?.content ?? '';
    if (typeof ans !== 'string') ans = JSON.stringify(ans);
    let arr;
    try { arr = JSON.parse(ans.slice(ans.indexOf('['), ans.lastIndexOf(']') + 1)); } catch { console.error('guess parse', ans.slice(0, 200)); return; }
    const byN = new Map((Array.isArray(arr) ? arr : []).map((o) => [Number(o?.n), o?.c == null ? '' : String(o.c).toLowerCase()]));
    asked += batch.length;
    batch.forEach((g, i) => {
      let label = byN.get(i + 1) ?? '';
      if (label !== 'skip' && !valid.has(label)) label = '';
      if (label) guessed += g.ids.length;
      for (let j = 0; j < g.ids.length; j += 90) {
        const part = g.ids.slice(j, j + 90);
        stmts.push(env.DB.prepare(`UPDATE transactions SET ai_label=?, ai_key=? WHERE id IN (${part.map(() => '?').join(',')})`)
          .bind(label, g.key, ...part));
      }
    });
  }));
  for (let i = 0; i < stmts.length; i += 100) await env.DB.batch(stmts.slice(i, i + 100));
  if (asked) await resuggest(env);
  return { guessed, asked, remaining: todo.length - asked };
}

async function categoryMap(env) {
  const { results } = await env.DB.prepare('SELECT * FROM categories').all();
  return new Map(results.map((c) => [c.id, c]));
}

// ---------- SimpleFIN ----------
function parseAccessUrl(accessUrl) {
  const u = new URL(accessUrl);
  const auth = 'Basic ' + btoa(decodeURIComponent(u.username) + ':' + decodeURIComponent(u.password));
  u.username = ''; u.password = '';
  return { base: u.toString().replace(/\/$/, ''), auth };
}

function cleanStore(desc) {
  // "SQ *BLUE BOTTLE COFFEE  New York NY" -> "Blue Bottle Coffee"
  let s = (desc || '').replace(/^(sq|tst|sp|pp|paypal|dd|pos|ach|debit|purchase|checkcard|card)\s*\*?\s*/i, '');
  s = s.replace(/[#*].*$/, '').replace(/\d{3,}.*$/, '').replace(/\s{2,}.*$/, '').trim();
  s = s.split(/\s+/).slice(0, 4).join(' ');
  return s.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase()) || desc || '';
}

async function sync(env) {
  const accessUrl = await getSetting(env, 'simplefin_url');
  if (!accessUrl) return { error: 'SimpleFIN is not connected yet' };
  const last = await getSetting(env, 'last_sync');
  const startMs = last ? Number(last) - 7 * 864e5 : Date.now() - 89 * 864e5;
  const { base, auth } = parseAccessUrl(accessUrl);
  const res = await fetch(`${base}/accounts?start-date=${Math.floor(startMs / 1000)}`, { headers: { authorization: auth } });
  if (!res.ok) return { error: `SimpleFIN answered ${res.status}` };
  const data = await res.json();

  const stmts = [];
  let seen = 0;
  for (const a of data.accounts || []) {
    stmts.push(env.DB.prepare(
      'INSERT INTO accounts(id,name,org,balance,balance_date) VALUES(?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET name=excluded.name, org=excluded.org, balance=excluded.balance, balance_date=excluded.balance_date'
    ).bind(a.id, a.name, a.org?.name || a.org?.domain || '', Math.round(parseFloat(a.balance) * 100), new Date(a['balance-date'] * 1000).toISOString()));
    for (const t of a.transactions || []) {
      seen++;
      const cents = Math.round(-parseFloat(t.amount) * 100); // spending is positive
      const raw = [t.description, t.memo].filter(Boolean).join(' ').trim();
      const date = new Date((t.transacted_at || t.posted) * 1000).toISOString().slice(0, 10);
      // money coming in (refunds, paychecks, transfers in) is stored but hidden
      const status = cents > 0 ? 'pending' : 'ignored';
      stmts.push(env.DB.prepare(
        "INSERT INTO transactions(ext_id,account_id,date,store,item,raw,amount,status,source) VALUES(?,?,?,?,?,?,?,?,'simplefin') " +
        // restores exact cents on rows that were once stored rounded up to the dollar; nothing else is touched
        "ON CONFLICT(ext_id) DO UPDATE SET amount=excluded.amount WHERE transactions.amount != excluded.amount AND transactions.amount = ((excluded.amount + 99) / 100) * 100"
      ).bind(`${a.id}:${t.id}`, a.id, date, t.payee || cleanStore(raw), '', raw, cents, status));
    }
  }
  for (let i = 0; i < stmts.length; i += 100) await env.DB.batch(stmts.slice(i, i + 100));
  await setSetting(env, 'last_sync', String(Date.now()));
  await resuggest(env);
  return { ok: true, seen, errors: data.errors || [] };
}

// ---------- Gmail receipts ----------
// Finds the receipt email for a bank purchase (same amount, within a few days) and
// asks a small model what was bought. Only fills `item` when it is empty.
const GMAIL_SCOPE = 'https://www.googleapis.com/auth/gmail.readonly';
const GMAIL_BATCH = 8; // purchases per request: ~3 outside calls each, well under the 50 a run may make
const AI_MODEL = '@cf/meta/llama-4-scout-17b-16e-instruct';
const gid = (env) => env.GOOGLE_CLIENT_ID || env.Google_client_id;
const gsecret = (env) => env.GOOGLE_CLIENT_SECRET || env.Google_client_secret;
const redirectUri = (url) => `${url.origin}/api/gmail/callback`;

async function gmailToken(env) {
  const cached = JSON.parse((await getSetting(env, 'gmail_access')) || 'null');
  if (cached && cached.exp > Date.now() + 60e3) return cached.t;
  const refresh = await getSetting(env, 'gmail_refresh');
  if (!refresh) return null;
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    body: new URLSearchParams({ client_id: gid(env), client_secret: gsecret(env), refresh_token: refresh, grant_type: 'refresh_token' }),
  });
  const j = await res.json();
  if (!res.ok) {
    if (j.error === 'invalid_grant') { // Google dropped the login (expired or revoked)
      await env.DB.prepare("DELETE FROM settings WHERE key IN ('gmail_refresh','gmail_access')").run();
      await setSetting(env, 'gmail_error', 'Gmail logged out. Connect it again.');
    }
    throw new Error(`Gmail sign-in failed (${j.error || res.status})`);
  }
  await setSetting(env, 'gmail_access', JSON.stringify({ t: j.access_token, exp: Date.now() + j.expires_in * 1000 }));
  return j.access_token;
}

const b64url = (s) => new TextDecoder().decode(Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0)));
function emailText(payload) {
  const parts = [];
  const walk = (p) => { if (!p) return; if (p.body?.data) parts.push([p.mimeType, p.body.data]); (p.parts || []).forEach(walk); };
  walk(payload);
  const plain = parts.find(([t]) => t === 'text/plain');
  if (plain) return b64url(plain[1]);
  const html = parts.find(([t]) => t === 'text/html');
  if (!html) return '';
  return b64url(html[1])
    .replace(/<(style|script|head)[\s\S]*?<\/\1>/gi, ' ').replace(/<br\s*\/?>|<\/(p|div|tr|li|h\d)>/gi, '\n').replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&#39;|&rsquo;/g, "'").replace(/&quot;/g, '"').replace(/&[a-z#0-9]+;/gi, ' ');
}

function dollars(c) { return (c / 100).toFixed(2).replace(/\B(?=(\d{3})+\.)/g, ','); }

// Words that name the merchant: the clean store name, plus the first word of the bank text
// (e.g. "uber", "actblue", "notion"). Generic words would let any email match, so they're dropped.
const NOT_MERCHANT = new Set(['trip', 'eats', 'ride', 'rides', 'ticket', 'tickets', 'resale', 'online', 'air', 'airline', 'airlines',
  'theatre', 'theatres', 'theater', 'mail', 'sub', 'subscription', 'recurring', 'des', 'pmts', 'studio', 'house', 'instant',
  'enrollment', 'one', 'pay', 'paygo', 'sqc', 'tst', 'shop', 'market', 'cafe', 'restaurant', 'bar', 'club', 'services', 'service']);
function merchantWords(t) {
  const raw = tokens(t.raw);
  const all = [...new Set([...tokens(t.store), ...raw.slice(0, 1)])];
  const named = all.filter((w) => !NOT_MERCHANT.has(w));
  return named.length ? named : all; // e.g. "HB STUDIO": "studio" is all there is
}
// The email has to be from or about this merchant: the same amount alone is not enough
// (a $4.99 Uber receipt is not the $4.99 Amazon Prime charge).
function emailIsMerchant(words, from, subject, body) {
  if (!words.length) return false;
  const head = `${from} ${subject}`.toLowerCase().replace(/[^a-z]+/g, ' ');
  const text = ` ${head} ${body.toLowerCase().replace(/[^a-z]+/g, ' ')} `;
  return words.some((w) => head.includes(w) || (w.length >= 4 && text.includes(` ${w} `)));
}

async function receiptEmail(token, t) {
  const amt = dollars(t.amount);
  const day = Date.parse(t.date + 'T12:00:00Z') / 1000;
  const q = `"${amt}" after:${day - 5 * 86400} before:${day + 3 * 86400}`;
  const auth = { authorization: `Bearer ${token}` };
  const list = await fetch(`https://gmail.googleapis.com/gmail/v1/users/me/messages?maxResults=5&q=${encodeURIComponent(q)}`, { headers: auth });
  if (!list.ok) throw new Error(`Gmail search failed (${list.status})`);
  const ids = ((await list.json()).messages || []).map((m) => m.id);
  const words = merchantWords(t);
  for (const id of ids) {
    const msg = await (await fetch(`https://gmail.googleapis.com/gmail/v1/users/me/messages/${id}?format=full`, { headers: auth })).json();
    const hdr = (n) => (msg.payload?.headers || []).find((h) => h.name.toLowerCase() === n)?.value || '';
    const text = emailText(msg.payload).replace(/[ \t]+/g, ' ').replace(/\n\s*\n+/g, '\n').trim() || msg.snippet || '';
    if (emailIsMerchant(words, hdr('from'), hdr('subject'), text)) return { from: hdr('from'), subject: hdr('subject'), text };
  }
  return null;
}

async function receiptItem(env, token, t) {
  const amt = dollars(t.amount);
  const email = await receiptEmail(token, t);
  if (!email) return null;
  let { text } = email;
  if (text.length > 3500) { const i = Math.max(0, text.indexOf(amt) - 2500); text = text.slice(i, i + 3500); }
  const out = await env.AI.run(AI_MODEL, {
    messages: [
      { role: 'system', content: 'You read receipt emails. Reply with only what was bought, in plain lowercase words. For products ordered online (Amazon and other shops), be specific: brand, model, size or amount, colour and what it is, in 3 to 8 words (e.g. "hills science 15lb dog food", "soundcore p30i earbuds", "dark brown longline scoop sports bra", "woolite wool detergent"); if there are several, name the main one. For food, rides and services keep it to 2 to 6 words (e.g. "oat latte and croissant", "ride to JFK", "groceries"). For a hotel or other stay, the check-in date as month/day, then the city, then the name of the place (e.g. "11/8 new delhi ahuja residency"); for a flight ticket, the departure date as month/day, then "flight", then from and to (e.g. "11/8 flight jfk to del", "4/15 flight palm springs to newark"; a round trip: "11/8 flight jfk to del and back 11/30"). No price, no store name, no punctuation at the end. If the email is from a different company than the purchase, or is not a receipt or order for this purchase, reply NONE.' },
      { role: 'user', content: `Purchase: $${amt} at ${t.store || t.raw} (bank text: ${t.raw}) on ${t.date}\nEmail from: ${email.from}\nSubject: ${email.subject}\n\n${text}` },
    ],
    max_tokens: 40,
  });
  const ans = tidyItem(String(out?.response ?? out?.choices?.[0]?.message?.content ?? '').split('\n')[0]);
  return !ans || /^none\b/i.test(ans) ? null : ans;
}
// lowercase, no quotes, and a leading "dec 28" written as 12/28 so stays and flights all start the same way
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
function tidyItem(s) {
  s = s.replace(/^["'\s]+|["'.\s]+$/g, '').toLowerCase();
  s = s.replace(/^([a-z]{3})[a-z]*\.? (\d{1,2})(?:st|nd|rd|th)?\b/, (m, mo, d) => (MONTHS.includes(mo) ? `${MONTHS.indexOf(mo) + 1}/${Number(d)}` : m));
  return s.slice(0, 70);
}

// Unchecked purchases with no item. Recent ones get one retry per day, since receipts can arrive late.
const GMAIL_TODO = "FROM transactions WHERE item='' AND status!='ignored' AND source='simplefin' AND (gmail_checked IS NULL OR (gmail_checked < date('now') AND date >= date('now','-5 days')))";

// Items filled before the merchant rule existed are re-checked once: if no email from that
// merchant has the amount, the item came from someone else's receipt and is cleared.
async function gmailRecheck(env, token) {
  if (!(await getSetting(env, 'gmail_recheck_v2'))) {
    await env.DB.prepare("UPDATE transactions SET gmail_checked='recheck' WHERE gmail_checked IS NOT NULL AND item!='' AND source='simplefin'").run();
    await setSetting(env, 'gmail_recheck_v2', '1');
  }
  const { results } = await env.DB.prepare(`SELECT id,date,store,raw,amount FROM transactions WHERE gmail_checked='recheck' LIMIT ${GMAIL_BATCH}`).all();
  const done = await Promise.all(results.map((t) => receiptEmail(token, t).then((e) => ({ t, ok: !!e }), () => null)));
  const stmts = done.filter(Boolean).map(({ t, ok }) => env.DB.prepare(
    `UPDATE transactions SET ${ok ? '' : "item='', "}gmail_checked=date('now') WHERE id=?`).bind(t.id));
  if (stmts.length) await env.DB.batch(stmts);
  return { rechecked: stmts.length, cleared: done.filter((d) => d && !d.ok).length, more: results.length === GMAIL_BATCH };
}

const isFlight = (t) => /airline|airways|air lines|american air|\bunited\b|delta|jetblue|southwest|alaska air|spirit|frontier|lufthansa|emirates|air india|indigo|vistara|ryanair|easyjet|flight/i.test(`${t.store} ${t.raw}`) && !/inflt|inflight/i.test(`${t.store} ${t.raw}`);
const isAmazonBuy = (t) => /amazon|amzn/i.test(`${t.store} ${t.raw}`) && !/prime|kindle|audible|music|aws|web services/i.test(`${t.store} ${t.raw}`);
// Amazon names written by an older, vaguer prompt ("Dog Food", "Sports Bra") are named again once
// from their receipt with the specific prompt. A name is only replaced when the receipt is found.
async function gmailRename(env, token) {
  if (!(await getSetting(env, 'gmail_rename_v1'))) {
    const { results } = await env.DB.prepare("SELECT id, store, raw, item FROM transactions WHERE item!='' AND source='simplefin' AND amount > 0").all();
    const vague = (i) => /^[A-Z0-9][^ ]*( [A-Z0-9&'(-][^ ]*)*$/.test(i) || i.trim().split(/\s+/).length <= 2;
    const ids = results.filter((t) => isAmazonBuy(t) && vague(t.item)).map((t) => t.id);
    const st = ids.map((id) => env.DB.prepare("UPDATE transactions SET gmail_checked='rename' WHERE id=?").bind(id));
    for (let i = 0; i < st.length; i += 100) await env.DB.batch(st.slice(i, i + 100));
    await setSetting(env, 'gmail_rename_v1', '1');
  }
  if (!(await getSetting(env, 'gmail_flights_v1'))) {
    // flights named before the "11/8 flight jfk to del" format are named again from their receipt;
    // names you wrote yourself (already dated, or a fee or refund) are left alone
    const { results } = await env.DB.prepare("SELECT id, store, raw, item FROM transactions WHERE item!='' AND source='simplefin' AND amount > 0").all();
    const ids = results.filter((t) => isFlight(t) && /flight|plane|ticket/i.test(t.item) && !/^\d{1,2}\/\d{1,2}/.test(t.item) && !/refund|fee/i.test(t.item)).map((t) => t.id);
    const st = ids.map((id) => env.DB.prepare("UPDATE transactions SET gmail_checked='rename' WHERE id=?").bind(id));
    for (let i = 0; i < st.length; i += 100) await env.DB.batch(st.slice(i, i + 100));
    await setSetting(env, 'gmail_flights_v1', '1');
  }
  const { results } = await env.DB.prepare(`SELECT id,date,store,raw,amount FROM transactions WHERE gmail_checked='rename' LIMIT ${GMAIL_BATCH}`).all();
  const found = await Promise.all(results.map((t) => receiptItem(env, token, t).then((item) => ({ t, item }), () => null)));
  const stmts = found.filter(Boolean).map(({ t, item }) => env.DB.prepare(
    `UPDATE transactions SET ${item ? 'item=?, ' : ''}gmail_checked=date('now') WHERE id=?`).bind(...(item ? [item, t.id] : [t.id])));
  if (stmts.length) await env.DB.batch(stmts);
  const left = await env.DB.prepare("SELECT COUNT(*) n FROM transactions WHERE gmail_checked='rename'").first();
  return { checked: stmts.length, filled: found.filter((f) => f?.item).length, remaining: left.n };
}

// ---------- stays (hotels, Booking.com, Airbnb) ----------
// A stay's email often shows the price in the local currency, or a total that isn't the charge, so
// the search by amount misses it. Instead, all of a day's charges from that company are matched at
// once against its booking confirmations from the half year before: the AI pairs each charge with a
// booking (comparing amounts roughly across currencies), and each booking goes to one charge only,
// so several charges can't all be named after the same hotel.
const STAY = /booking\.com|hotel|airbnb|expedia|agoda|hostel|vrbo|resort|marriott|hilton|hyatt|\bihg\b|motel|\binn\b/i;
const isStay = (t) => STAY.test(`${t.store} ${t.raw}`) && !/taxi|car rental|flight|airline|airways/i.test(`${t.store} ${t.raw}`);
const STAY_GROUPS = 3; // each: 1 search + up to 10 emails + 1 AI call, so a run stays under 50 outside calls
async function stayGroup(env, token, group, taken) {
  const t0 = group[0];
  const day = Date.parse(t0.date + 'T12:00:00Z') / 1000;
  const words = merchantWords(t0);
  const q = `(${words.map((w) => `from:${w}`).join(' OR ')}) subject:(confirmed OR confirmation OR reservation OR booked OR receipt OR charged OR payment) after:${day - 180 * 86400} before:${day + 3 * 86400}`;
  const auth = { authorization: `Bearer ${token}` };
  const list = await fetch(`https://gmail.googleapis.com/gmail/v1/users/me/messages?maxResults=10&q=${encodeURIComponent(q)}`, { headers: auth });
  if (!list.ok) throw new Error(`Gmail search failed (${list.status})`);
  const ids = ((await list.json()).messages || []).map((m) => m.id);
  const emails = [];
  for (const id of ids) {
    const msg = await (await fetch(`https://gmail.googleapis.com/gmail/v1/users/me/messages/${id}?format=full`, { headers: auth })).json();
    const hdr = (n) => (msg.payload?.headers || []).find((h) => h.name.toLowerCase() === n)?.value || '';
    const text = emailText(msg.payload).replace(/[ \t]+/g, ' ').replace(/\n\s*\n+/g, '\n').trim() || msg.snippet || '';
    if (emailIsMerchant(words, hdr('from'), hdr('subject'), text)) emails.push({ date: hdr('date'), subject: hdr('subject'), text: text.slice(0, 800) });
  }
  console.log('stays', t0.date, t0.store, 'charges', group.length, 'emails', ids.length, 'from merchant', emails.length);
  if (!emails.length) return new Map();
  const out = await env.AI.run(GUESS_MODEL, {
    messages: [
      { role: 'system', content: 'You match card charges to the booking emails they paid for. Several emails can be about the same booking (confirmation, reminder, receipt); a booking pays for one charge only, so never give two charges the same booking unless the emails clearly show separate rooms or bookings. Prices in the emails may be in another currency (convert roughly) or include taxes and fees: compare amounts approximately, the bigger charge going with the bigger booking. Name each stay as its check-in date as month/day, then the city, then the name of the place, in plain lowercase words (e.g. "11/8 new delhi ahuja residency"). Reply with only a JSON array, one object per charge you can match: [{"c":1,"e":2,"stay":"11/8 new delhi ahuja residency"}], where c is the charge number and e the email number. Leave out a charge if no booking clearly fits it. Reply [] if none fit.' },
      { role: 'user', content: `Charges from ${t0.store} (bank text: ${t0.raw}):\n${group.map((t, i) => `${i + 1}. $${dollars(t.amount)} on ${t.date}`).join('\n')}${taken.length ? `\n\nAlready matched to other charges, so not these: ${taken.join('; ')}` : ''}\n\n${emails.map((e, i) => `Email ${i + 1} (${e.date})\nSubject: ${e.subject}\n${e.text}`).join('\n\n---\n\n')}` },
    ],
    max_tokens: 40 * group.length + 60,
  });
  let ans = out?.response ?? out?.choices?.[0]?.message?.content ?? '';
  if (typeof ans !== 'string') ans = JSON.stringify(ans);
  let arr = [];
  try { arr = JSON.parse(ans.slice(ans.indexOf('['), ans.lastIndexOf(']') + 1)); } catch { console.error('stays parse', ans.slice(0, 200)); }
  const usedE = new Set(), usedName = new Set(taken), names = new Map();
  for (const o of Array.isArray(arr) ? arr : []) {
    const t = group[Number(o?.c) - 1], e = Number(o?.e), name = tidyItem(String(o?.stay || ''));
    if (!t || names.has(t.id) || !name || /^none\b/.test(name) || usedE.has(e) || usedName.has(name)) continue; // one booking, one charge
    usedE.add(e); usedName.add(name); names.set(t.id, name);
  }
  console.log('stays', t0.date, 'matched', [...names.entries()].map(([id, n]) => `${id}: ${n}`).join(', '));
  return names;
}
async function gmailStays(env, token) {
  if (!(await getSetting(env, 'gmail_stays_v1'))) { // stays checked before this existed get one more look
    const { results } = await env.DB.prepare("SELECT id, store, raw FROM transactions WHERE item='' AND source='simplefin' AND amount > 0 AND status!='ignored'").all();
    const st = results.filter(isStay).map((t) => env.DB.prepare("UPDATE transactions SET gmail_checked='stay' WHERE id=?").bind(t.id));
    for (let i = 0; i < st.length; i += 100) await env.DB.batch(st.slice(i, i + 100));
    await setSetting(env, 'gmail_stays_v1', '1');
  }
  if (!(await getSetting(env, 'gmail_stays_v2'))) { // stays named before the "11/8 new delhi ahuja residency" format, or not found, get another look; a name is only replaced when the booking is found
    const { results } = await env.DB.prepare("SELECT id, store, raw, item FROM transactions WHERE source='simplefin' AND amount > 0 AND status!='ignored' AND gmail_checked IS NOT NULL").all();
    const st = results.filter((t) => isStay(t) && !/^\d{1,2}\/\d{1,2}/.test(t.item)).map((t) => env.DB.prepare("UPDATE transactions SET gmail_checked='stay' WHERE id=?").bind(t.id));
    for (let i = 0; i < st.length; i += 100) await env.DB.batch(st.slice(i, i + 100));
    await setSetting(env, 'gmail_stays_v2', '1');
  }
  if (!(await getSetting(env, 'gmail_stays_v3'))) { // stays not found in the 6 weeks before the charge get a look further back
    const { results } = await env.DB.prepare("SELECT id, store, raw FROM transactions WHERE item='' AND source='simplefin' AND amount > 0 AND status!='ignored' AND gmail_checked IS NOT NULL").all();
    const st = results.filter(isStay).map((t) => env.DB.prepare("UPDATE transactions SET gmail_checked='stay' WHERE id=?").bind(t.id));
    for (let i = 0; i < st.length; i += 100) await env.DB.batch(st.slice(i, i + 100));
    await setSetting(env, 'gmail_stays_v3', '1');
  }
  const { results: queued } = await env.DB.prepare("SELECT id,date,store,raw,amount FROM transactions WHERE gmail_checked='stay' ORDER BY date DESC, amount DESC").all();
  if (!queued.length) return { checked: 0 };
  const groups = new Map(); // a day's charges from one company are matched together
  for (const t of queued) { const k = `${t.store}|${t.date}`; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(t); }
  const todo = [...groups.values()].slice(0, STAY_GROUPS);
  const stmts = [];
  let checked = 0, filled = 0;
  for (const group of todo) {
    const t0 = group[0];
    // bookings already on that company's other charges around then aren't offered again
    const { results: named } = await env.DB.prepare(
      "SELECT item FROM transactions WHERE store=? AND item!='' AND IFNULL(gmail_checked,'')!='stay' AND date BETWEEN date(?, '-3 days') AND date(?, '+3 days')").bind(t0.store, t0.date, t0.date).all();
    const names = await stayGroup(env, token, group, [...new Set(named.map((r) => r.item))]).catch((e) => (console.error('stays', e), null));
    if (!names) continue;
    for (const t of group) {
      const item = names.get(t.id);
      checked++; if (item) filled++;
      stmts.push(env.DB.prepare(`UPDATE transactions SET ${item ? 'item=?, ' : ''}gmail_checked=date('now') WHERE id=?`).bind(...(item ? [item, t.id] : [t.id])));
    }
  }
  if (stmts.length) await env.DB.batch(stmts);
  const left = await env.DB.prepare("SELECT COUNT(*) n FROM transactions WHERE gmail_checked='stay'").first();
  return { checked, filled, remaining: left.n };
}

async function gmailMatch(env) {
  if (!gid(env) || !(await getSetting(env, 'gmail_refresh'))) return { error: 'Gmail is not connected' };
  const token = await gmailToken(env);
  const re = await gmailRecheck(env, token);
  if (re.more) return { checked: re.rechecked, filled: 0, remaining: 1, ...re };
  const rn = await gmailRename(env, token);
  if (rn.checked) return rn;
  const sy = await gmailStays(env, token);
  if (sy.checked) return { ...sy, remaining: sy.remaining + (await env.DB.prepare(`SELECT COUNT(*) n ${GMAIL_TODO}`).first()).n };
  const { results } = await env.DB.prepare(`SELECT id,date,store,raw,amount ${GMAIL_TODO} ORDER BY date DESC LIMIT ${GMAIL_BATCH}`).all();
  const found = await Promise.all(results.map((t) => receiptItem(env, token, t).then((item) => ({ t, item }), (e) => ({ t, err: e.message }))));
  const failed = found.filter((f) => f.err);
  const stmts = found.filter((f) => !f.err).map(({ t, item }) =>
    // a stay with no email found by amount gets a look through its booking emails next
    env.DB.prepare("UPDATE transactions SET item=CASE WHEN item='' THEN ? ELSE item END, gmail_checked=? WHERE id=?")
      .bind(item || '', !item && isStay(t) ? 'stay' : new Date().toISOString().slice(0, 10), t.id));
  if (stmts.length) await env.DB.batch(stmts);
  const left = await env.DB.prepare(`SELECT COUNT(*) n ${GMAIL_TODO}`).first();
  return { checked: stmts.length, filled: found.filter((f) => f.item).length, remaining: left.n, error: failed.length && !stmts.length ? failed[0].err : undefined };
}

// ---------- Amazon order history (pasted page text) ----------
async function amazonParse(env, text) {
  text = text.replace(/[ \t]+/g, ' ').replace(/\n\s*\n+/g, '\n').trim();
  if (text.length < 40 || !/order/i.test(text)) return { error: 'Paste the text of an Amazon order history page' };
  text = text.slice(0, 24000);
  const out = await env.AI.run(AI_MODEL, {
    messages: [
      { role: 'system', content: 'You extract orders from the text of an Amazon "Your Orders" page. Reply with only a JSON array, no other text: [{"date":"YYYY-MM-DD","total":12.34,"items":["short name"]}]. date is the ORDER PLACED date. total is the order TOTAL in dollars. items lists each product bought in that order as a specific name in 3 to 8 plain lowercase words: brand, model, size or amount, colour, and what it is, dropping marketing filler (e.g. "hills science 15lb dog food", "soundcore p30i earbuds", "dark brown longline scoop sports bra", "woolite wool detergent"). Skip "Buy it again" suggestions, recommendations and ads. Reply [] if there are no orders.' },
      { role: 'user', content: text },
    ],
    max_tokens: 2500,
  });
  const res = out?.response ?? out?.choices?.[0]?.message?.content;
  let list = typeof res === 'object' && res ? res : null;
  if (!list) { const m = String(res || '').match(/\[[\s\S]*\]/); try { list = m ? JSON.parse(m[0]) : []; } catch { list = []; } }
  // keep only orders whose total really appears on the page, so a misread can't invent one
  const orders = (Array.isArray(list) ? list : []).map((o) => ({
    date: String(o.date || ''), total: Math.round(Number(String(o.total).replace(/[^0-9.]/g, '')) * 100),
    items: (Array.isArray(o.items) ? o.items : []).map((s) => String(s).trim().slice(0, 70)).filter(Boolean).slice(0, 20),
  })).filter((o) => /^\d{4}-\d{2}-\d{2}$/.test(o.date) && o.total > 0 && o.items.length && text.includes(dollars(o.total)));
  return { orders };
}

// ---------- returns ----------
// A refund is a bank credit (negative amount) from the same merchant, on or after the purchase,
// for no more than was paid. Exact amounts win; otherwise the largest one that fits (partial refund).

// ---------- refunds on any purchase ----------
// A bank credit is a refund when it comes from a store you bought from in the 4 months before it,
// for no more than is left of that purchase. A credit that already paid back a return goes to that
// purchase. Paychecks, transfers, card payments and the like are never refunds.
const NOT_REFUND = /payroll|transfer|payment|thank you|interest|zelle|venmo|moneylink|rebate|deposit|cash ?back|redemption|dividend|des:/i;
async function matchPurchaseRefunds(env) {
  await env.DB.prepare(
    'UPDATE transactions SET refund_of=(SELECT r.tx_id FROM returns r WHERE r.refund_tx_id=transactions.id) WHERE refund_of IS NULL AND id IN (SELECT refund_tx_id FROM returns WHERE refund_tx_id IS NOT NULL)').run();
  const { results: credits } = await env.DB.prepare(
    "SELECT id,date,store,raw,amount FROM transactions WHERE amount<0 AND refund_of IS NULL AND date>=date('now','-200 days') ORDER BY date").all();
  const todo = credits.filter((c) => !NOT_REFUND.test(`${c.store} ${c.raw}`));
  if (!todo.length) return;
  const { results: buys } = await env.DB.prepare(
    `SELECT t.id,t.date,t.store,t.raw,t.amount, t.amount + COALESCE((SELECT SUM(r.amount) FROM transactions r WHERE r.refund_of=t.id),0) left_
     FROM transactions t WHERE t.amount>0 AND t.status!='ignored' AND t.date>=date(?,'-125 days')`).bind(todo[0].date).all();
  const stmts = [];
  for (const c of todo) {
    const words = tokens(`${c.store} ${c.raw}`);
    const fits = buys.filter((b) => b.date <= c.date && dayDiff(b.date, c.date) <= 120 && b.left_ >= -c.amount &&
      merchantWords(b).some((w) => words.includes(w)));
    if (!fits.length) continue;
    const pick = fits.find((b) => b.left_ === -c.amount) || fits.sort((a, b) => b.date.localeCompare(a.date))[0];
    pick.left_ += c.amount;
    stmts.push(env.DB.prepare('UPDATE transactions SET refund_of=? WHERE id=?').bind(pick.id, c.id));
  }
  for (let i = 0; i < stmts.length; i += 100) await env.DB.batch(stmts.slice(i, i + 100));
}
const dayDiff = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);

// ---------- Venmo (read from Gmail) ----------
// Venmo emails every payment. Money you get ("X paid you") pays back purchases you split with
// friends; money you send ("You paid X") is spending your bank never sees, so it comes in as a
// purchase to review. Each email is read once.
const VENMO_IN = [/^(.+?) paid you \$([\d,]+\.\d\d)/i, /^(.+?) paid your \$([\d,]+\.\d\d) request/i, /^(.+?) completed your .*?\$([\d,]+\.\d\d)/i];
const VENMO_OUT = [/^you paid (.+?) \$([\d,]+\.\d\d)/i, /^you completed (.+?)'s .*?\$([\d,]+\.\d\d)/i];
function parseVenmo(subject, snippet) {
  for (const [dir, list] of [['in', VENMO_IN], ['out', VENMO_OUT]]) for (const re of list) {
    const m = subject.match(re);
    if (m) {
      const amount = Math.round(parseFloat(m[2].replace(/,/g, '')) * 100);
      let note = (snippet || '').replace(/&#39;/g, "'").replace(/&amp;/g, '&');
      const i = note.indexOf(m[2]); if (i >= 0) note = note.slice(i + m[2].length);
      note = note.replace(/^[\s.:–-]+/, '').split(/\s{2,}| Transfer Date| See transaction| Payment ID/i)[0].trim().slice(0, 80);
      return { dir, name: m[1].trim().slice(0, 60), amount, note };
    }
  }
  return null;
}
async function venmoSync(env) {
  if (!gid(env) || !(await getSetting(env, 'gmail_refresh'))) return { error: 'Gmail is not connected' };
  const token = await gmailToken(env);
  const auth = { authorization: `Bearer ${token}` };
  const since = Math.floor(Date.now() / 1000) - 400 * 86400;
  const list = async (page) => {
    const r = await fetch(`https://gmail.googleapis.com/gmail/v1/users/me/messages?maxResults=100&q=${encodeURIComponent(`from:venmo@venmo.com after:${since}`)}${page ? `&pageToken=${page}` : ''}`, { headers: auth });
    if (!r.ok) throw new Error(`Gmail search failed (${r.status})`);
    return r.json();
  };
  const seen = async (ids) => {
    if (!ids.length) return new Set();
    const { results } = await env.DB.prepare(`SELECT gmail_id FROM venmo WHERE gmail_id IN (${ids.map(() => '?').join(',')})`).bind(...ids).all();
    return new Set(results.map((r) => r.gmail_id));
  };
  const first = await list();
  let ids = (first.messages || []).map((m) => m.id);
  let had = await seen(ids);
  let todo = ids.filter((id) => !had.has(id));
  let back = await getSetting(env, 'venmo_page');
  if (back == null) back = first.nextPageToken || 'done';
  if (todo.length < 30 && back !== 'done') {
    const older = await list(back);
    const more = (older.messages || []).map((m) => m.id);
    had = await seen(more);
    todo.push(...more.filter((id) => !had.has(id)));
    back = older.nextPageToken || 'done';
  }
  await setSetting(env, 'venmo_page', back);
  const batch = todo.slice(0, 30);
  const got = await Promise.all(batch.map(async (id) => {
    const r = await fetch(`https://gmail.googleapis.com/gmail/v1/users/me/messages/${id}?format=metadata&metadataHeaders=Subject`, { headers: auth });
    if (!r.ok) return null;
    const msg = await r.json();
    const subject = (msg.payload?.headers || []).find((h) => h.name.toLowerCase() === 'subject')?.value || '';
    const date = new Date(Number(msg.internalDate)).toISOString().slice(0, 10);
    return { id, date, ...(parseVenmo(subject, msg.snippet) || { dir: 'skip', name: '', amount: 0, note: subject.slice(0, 80) }) };
  }));
  const stmts = [];
  let added = 0;
  for (const v of got.filter(Boolean)) {
    stmts.push(env.DB.prepare('INSERT OR IGNORE INTO venmo(gmail_id,date,dir,name,amount,note) VALUES(?,?,?,?,?,?)').bind(v.id, v.date, v.dir, v.name, v.amount, v.note));
    if (v.dir !== 'out') continue;
    // skip it when the bank already shows this Venmo payment
    const dupe = await env.DB.prepare("SELECT 1 FROM transactions WHERE source!='venmo' AND amount=? AND (raw LIKE '%venmo%' OR store LIKE '%venmo%') AND date BETWEEN date(?,'-4 days') AND date(?,'+4 days') LIMIT 1")
      .bind(v.amount, v.date, v.date).first();
    if (dupe) continue;
    added++;
    stmts.push(env.DB.prepare("INSERT OR IGNORE INTO transactions(ext_id,date,store,item,raw,amount,status,source) VALUES(?,?,?,?,?,?,'pending','venmo')")
      .bind('venmo:' + v.id, v.date, `Venmo · ${v.name}`, v.note, `VENMO to ${v.name} ${v.note}`.trim(), v.amount));
  }
  for (let i = 0; i < stmts.length; i += 100) await env.DB.batch(stmts.slice(i, i + 100));
  if (added) await resuggest(env);
  await matchVenmo(env);
  return { read: got.filter(Boolean).length, added, remaining: Math.max(0, todo.length - batch.length) + (back !== 'done' ? 1 : 0) };
}
// Money friends sent goes to the split purchase it most likely pays back: one from up to 3 days
// after to 60 days before the payment that still has that much owed, nearest in time first.
async function matchVenmo(env) {
  const { results: pays } = await env.DB.prepare("SELECT gmail_id,date,amount FROM venmo WHERE dir='in' AND tx_id IS NULL ORDER BY date").all();
  if (!pays.length) return;
  const { results: splits } = await env.DB.prepare(
    `SELECT t.id,t.date,t.amount - t.my_share - COALESCE((SELECT SUM(v.amount) FROM venmo v WHERE v.tx_id=t.id),0) owed
     FROM transactions t WHERE t.my_share IS NOT NULL AND t.status!='ignored' AND t.amount > t.my_share`).all();
  const stmts = [];
  for (const p of pays) {
    const fits = splits.filter((t) => t.owed >= p.amount && dayDiff(t.date, p.date) >= -3 && dayDiff(t.date, p.date) <= 60)
      .sort((a, b) => Math.abs(dayDiff(a.date, p.date)) - Math.abs(dayDiff(b.date, p.date)));
    if (!fits.length) continue;
    fits[0].owed -= p.amount;
    stmts.push(env.DB.prepare('UPDATE venmo SET tx_id=? WHERE gmail_id=?').bind(fits[0].id, p.gmail_id));
  }
  if (stmts.length) await env.DB.batch(stmts);
}

// ---------- trips ----------
// Purchases are put on a trip only by what was bought: the AI is shown your open trips and each
// purchase's store and item, never its date, and picks a trip only when the purchase clearly belongs
// to one (an airline or hotel for it, a store in that place). Anything you put on or take off a trip
// yourself (trip_set=1) is left as you set it, and so is anything on a completed trip.
const TRIP_BATCH = 40;
const TRIP_CALLS = 2;
async function aiTrips(env) {
  const { results: trips } = await env.DB.prepare('SELECT id, name FROM trips WHERE done=0 ORDER BY id').all();
  const open = new Set(trips.map((t) => t.id));
  const sig = trips.map((t) => `${t.id}:${t.name}`).join(',');
  const { results } = await env.DB.prepare(
    "SELECT id, store, item, raw, trip_id, trip_key FROM transactions WHERE trip_set=0 AND status!='ignored' AND amount>0 ORDER BY date DESC").all();
  const groups = new Map();
  const clear = [];
  for (const t of results) {
    if (t.trip_id != null && !open.has(t.trip_id)) continue; // on a completed trip: leave it
    if (!trips.length) { if (t.trip_id != null) clear.push(t.id); continue; }
    const g = `${t.store.toLowerCase()}|${(t.item || '').toLowerCase()}|${storeKey(t.raw)}`;
    const key = fnv(`${g}|${sig}`);
    if (t.trip_key === key) continue;
    if (!groups.has(g)) groups.set(g, { t, key, ids: [] });
    groups.get(g).ids.push(t.id);
  }
  for (let i = 0; i < clear.length; i += 90) {
    const part = clear.slice(i, i + 90);
    await env.DB.prepare(`UPDATE transactions SET trip_id=NULL WHERE id IN (${part.map(() => '?').join(',')})`).bind(...part).run();
  }
  const todo = [...groups.values()];
  if (!todo.length) return { asked: 0, remaining: 0 };
  const system = `You decide whether a person's purchases belong to one of their trips, judging only by what was bought and where.
Trips (id: name):
${trips.map((t) => `${t.id}: ${t.name}`).join('\n')}

Pick a trip only when the store or item clearly ties the purchase to it: a flight, hotel, rental or tour for that place, or a store, restaurant or transit system located there. Everyday purchases (groceries, rent, subscriptions, online orders, local spots, gas) are not on a trip. When unsure, leave it off.
Reply with only a JSON array listing just the purchases that belong to a trip, no other text: [{"n":3,"t":2}]. Reply [] if none do.`;
  const batches = [];
  for (let i = 0; i < todo.length && batches.length < TRIP_CALLS; i += TRIP_BATCH) batches.push(todo.slice(i, i + TRIP_BATCH));
  const stmts = [];
  let asked = 0;
  await Promise.all(batches.map(async (batch) => {
    const list = batch.map(({ t }, i) => `${i + 1}. ${t.store}${t.item ? ` | item: ${t.item}` : ''} | bank text: ${t.raw}`).join('\n');
    let out;
    try {
      out = await env.AI.run(GUESS_MODEL, { messages: [{ role: 'system', content: system }, { role: 'user', content: list }], max_tokens: 12 * batch.length + 50 });
    } catch (e) { console.error('trips', e); return; }
    let ans = out?.response ?? out?.choices?.[0]?.message?.content ?? '';
    if (typeof ans !== 'string') ans = JSON.stringify(ans);
    let arr;
    try { arr = JSON.parse(ans.slice(ans.indexOf('['), ans.lastIndexOf(']') + 1)); } catch { console.error('trips parse', ans.slice(0, 200)); return; }
    const byN = new Map((Array.isArray(arr) ? arr : []).map((o) => [Number(o?.n), Number(o?.t)]));
    asked += batch.length;
    batch.forEach((g, i) => {
      const tid = open.has(byN.get(i + 1)) ? byN.get(i + 1) : null;
      for (let j = 0; j < g.ids.length; j += 90) {
        const part = g.ids.slice(j, j + 90);
        stmts.push(env.DB.prepare(`UPDATE transactions SET trip_id=?, trip_key=? WHERE id IN (${part.map(() => '?').join(',')})`)
          .bind(tid, g.key, ...part));
      }
    });
  }));
  for (let i = 0; i < stmts.length; i += 100) await env.DB.batch(stmts.slice(i, i + 100));
  return { asked, remaining: todo.length - asked };
}
const isDate = (d) => /^\d{4}-\d{2}-\d{2}$/.test(String(d || ''));

async function matchRefunds(env) {
  const { results: open } = await env.DB.prepare(
    'SELECT r.id rid, t.date, t.store, t.raw, t.amount FROM returns r JOIN transactions t ON t.id=r.tx_id WHERE r.refund_tx_id IS NULL AND r.paid_manual=0 ORDER BY t.date'
  ).all();
  if (!open.length) return;
  const { results: credits } = await env.DB.prepare(
    'SELECT id,date,store,raw,amount FROM transactions WHERE amount<0 AND date>=? AND id NOT IN (SELECT refund_tx_id FROM returns WHERE refund_tx_id IS NOT NULL)'
  ).bind(open[0].date).all();
  const used = new Set();
  const stmts = [];
  for (const t of open) {
    const words = merchantWords(t);
    const fits = credits.filter((c) => !used.has(c.id) && c.date >= t.date && -c.amount <= t.amount &&
      tokens(`${c.store} ${c.raw}`).some((w) => words.includes(w)));
    const pick = fits.find((c) => -c.amount === t.amount) || fits.sort((a, b) => a.amount - b.amount)[0];
    if (pick) { used.add(pick.id); stmts.push(env.DB.prepare('UPDATE returns SET refund_tx_id=? WHERE id=?').bind(pick.id, t.rid)); }
  }
  if (stmts.length) await env.DB.batch(stmts);
}

const RETURN_BATCH = 3; // returns looked up in Gmail per request (~12 outside calls each)
const RETURN_TODO = "FROM returns r JOIN transactions t ON t.id=r.tx_id WHERE r.gmail_id IS NULL AND r.refund_tx_id IS NULL AND r.paid_manual=0 AND (r.gmail_checked IS NULL OR r.gmail_checked < date('now'))";

// Finds the merchant's return email (the one with the drop-off QR code or label) for a purchase,
// preferring one that names the item, and reads the return-by date and drop-off place from it.
async function returnLookup(env, token, t) {
  const words = merchantWords(t);
  if (!words.length) return null;
  const day = Date.parse(t.date + 'T12:00:00Z') / 1000;
  const q = `after:${day - 86400} (${words.map((w) => `"${w}"`).join(' OR ')}) (return OR returns OR "drop off" OR "drop-off") (qr OR "qr code" OR label OR "return code" OR "drop off" OR "drop-off")`;
  const auth = { authorization: `Bearer ${token}` };
  const list = await fetch(`https://gmail.googleapis.com/gmail/v1/users/me/messages?maxResults=8&q=${encodeURIComponent(q)}`, { headers: auth });
  if (!list.ok) throw new Error(`Gmail search failed (${list.status})`);
  const ids = ((await list.json()).messages || []).map((m) => m.id);
  const itemWords = tokens(t.item);
  let best = null;
  for (const id of ids) {
    const msg = await (await fetch(`https://gmail.googleapis.com/gmail/v1/users/me/messages/${id}?format=full`, { headers: auth })).json();
    const hdr = (n) => (msg.payload?.headers || []).find((h) => h.name.toLowerCase() === n)?.value || '';
    const text = emailText(msg.payload).replace(/[ \t]+/g, ' ').replace(/\n\s*\n+/g, '\n').trim() || msg.snippet || '';
    if (!emailIsMerchant(words, hdr('from'), hdr('subject'), text)) continue;
    const low = `${hdr('subject')} ${text}`.toLowerCase();
    const score = itemWords.filter((w) => low.includes(w)).length * 10 + (/qr/.test(low) ? 3 : 0) + (/label/.test(low) ? 1 : 0);
    if (!best || score > best.score) best = { id, score, from: hdr('from'), subject: hdr('subject'), date: hdr('date'), text };
  }
  if (!best) return null;
  let text = best.text;
  if (text.length > 4000) text = text.slice(0, 4000);
  const out = await env.AI.run(AI_MODEL, {
    messages: [
      { role: 'system', content: 'You read return emails. Reply with only JSON, no other text: {"return_by":"YYYY-MM-DD" or null,"drop_off":"where or how to send it back, 1 to 3 words, e.g. Whole Foods, UPS Store, FedEx, Kohl\'s, USPS, Amazon Locker" or null}. return_by is the last day to drop it off or ship it.' },
      { role: 'user', content: `Email date: ${best.date}\nFrom: ${best.from}\nSubject: ${best.subject}\n\n${text}` },
    ],
    max_tokens: 60,
  });
  const res = out?.response ?? out?.choices?.[0]?.message?.content;
  let info = typeof res === 'object' && res ? res : null;
  if (!info) { const m = String(res || '').match(/\{[\s\S]*\}/); try { info = m ? JSON.parse(m[0]) : {}; } catch { info = {}; } }
  const due = /^\d{4}-\d{2}-\d{2}$/.test(info.return_by || '') && info.return_by >= t.date ? info.return_by : null;
  const how = typeof info.drop_off === 'string' && !/^null$/i.test(info.drop_off) ? info.drop_off.trim().slice(0, 30) : '';
  return { gmail_id: best.id, due, how };
}

async function returnsFind(env, onlyId = null) {
  if (!gid(env) || !(await getSetting(env, 'gmail_refresh'))) return { error: 'Connect Gmail in settings to find return emails' };
  const token = await gmailToken(env);
  const { results } = onlyId
    ? await env.DB.prepare('SELECT r.id rid, t.date, t.store, t.raw, t.item FROM returns r JOIN transactions t ON t.id=r.tx_id WHERE r.id=?').bind(onlyId).all()
    : await env.DB.prepare(`SELECT r.id rid, t.date, t.store, t.raw, t.item ${RETURN_TODO} ORDER BY r.id DESC LIMIT ${RETURN_BATCH}`).all();
  const found = await Promise.all(results.map((t) => returnLookup(env, token, t).then((f) => ({ t, f }), (e) => ({ t, err: e.message }))));
  const stmts = found.filter((x) => !x.err).map(({ t, f }) => env.DB.prepare(
    "UPDATE returns SET gmail_checked=date('now'), gmail_id=COALESCE(?,gmail_id), due_date=COALESCE(due_date,?), method=CASE WHEN method='' THEN ? ELSE method END WHERE id=?"
  ).bind(f?.gmail_id || null, f?.due || null, f?.how || '', t.rid));
  if (stmts.length) await env.DB.batch(stmts);
  const left = await env.DB.prepare(`SELECT COUNT(*) n ${RETURN_TODO}`).first();
  const failed = found.find((x) => x.err);
  return { checked: stmts.length, found: found.filter((x) => x.f).length, remaining: onlyId ? 0 : left.n, error: failed && !stmts.length ? failed.err : undefined };
}

// Images from the return email: attached/inline images, plus linked images that look like a QR code.
async function returnQr(env, gmailId) {
  const token = await gmailToken(env);
  if (!token) return { error: 'Gmail is not connected' };
  const auth = { authorization: `Bearer ${token}` };
  const msg = await (await fetch(`https://gmail.googleapis.com/gmail/v1/users/me/messages/${gmailId}?format=full`, { headers: auth })).json();
  if (msg.error) return { error: 'That email is no longer in Gmail' };
  const parts = [];
  const walk = (p) => { if (!p) return; parts.push(p); (p.parts || []).forEach(walk); };
  walk(msg.payload);
  const hdr = (p, n) => (p.headers || []).find((h) => h.name.toLowerCase() === n)?.value || '';
  const imgs = parts.filter((p) => /^image\//.test(p.mimeType) && (p.body?.size || 0) > 800);
  // prefer images named like a QR/barcode; otherwise the biggest few (logos are small)
  imgs.sort((a, b) => (/qr|code|barcode/i.test(b.filename) - /qr|code|barcode/i.test(a.filename)) || (b.body.size - a.body.size));
  const images = [];
  for (const p of imgs.slice(0, 3)) {
    let data = p.body.data;
    if (!data && p.body.attachmentId) {
      const a = await (await fetch(`https://gmail.googleapis.com/gmail/v1/users/me/messages/${gmailId}/attachments/${p.body.attachmentId}`, { headers: auth })).json();
      data = a.data;
    }
    if (data) images.push(`data:${p.mimeType};base64,${data.replace(/-/g, '+').replace(/_/g, '/')}`);
  }
  const html = parts.find((p) => p.mimeType === 'text/html' && p.body?.data);
  if (html) {
    for (const tag of b64url(html.body.data).match(/<img\b[^>]*>/gi) || []) {
      const src = (tag.match(/\ssrc=["']([^"']+)["']/i) || [])[1] || '';
      if (/^https:\/\//.test(src) && /qr|barcode|returncode|return_code/i.test(tag) && images.length < 4) images.push(src.replace(/&amp;/g, '&'));
    }
  }
  return {
    images,
    subject: hdr(msg.payload || {}, 'subject'),
    link: `https://mail.google.com/mail/u/0/#all/${msg.threadId || gmailId}`,
  };
}

// ---------- API ----------
async function api(req, env, url) {
  const path = url.pathname.replace(/^\/api/, '');
  const method = req.method;

  if (path === '/login' && method === 'POST') {
    const { password } = await req.json();
    if (!env.APP_PASSWORD || !safeEqual(String(password || ''), env.APP_PASSWORD)) return bad('Wrong password', 401);
    const exp = String(Date.now() + SESSION_DAYS * 864e5);
    const cookie = `s=${exp}.${await hmac(env.SESSION_SECRET, exp)}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${SESSION_DAYS * 86400}`;
    return new Response('{"ok":true}', { headers: { 'content-type': 'application/json', 'set-cookie': cookie } });
  }
  if (path === '/gmail/callback') {
    // Google redirects here without our cookie (SameSite=Strict), so the signed `state` proves it was us
    const [exp, sig] = String(url.searchParams.get('state') || '').split('.');
    const done = (r) => Response.redirect(`${url.origin}/?gmail=${r}`, 302);
    if (!exp || Number(exp) < Date.now() || !safeEqual(sig || '', await hmac(env.SESSION_SECRET, 'gmail:' + exp))) return done('expired');
    const code = url.searchParams.get('code');
    if (!code) return done('cancelled');
    const res = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      body: new URLSearchParams({ code, client_id: gid(env), client_secret: gsecret(env), redirect_uri: redirectUri(url), grant_type: 'authorization_code' }),
    });
    const j = await res.json();
    if (!res.ok || !j.refresh_token) { console.error('gmail token', j); return done('failed'); }
    const prof = await (await fetch('https://gmail.googleapis.com/gmail/v1/users/me/profile', { headers: { authorization: `Bearer ${j.access_token}` } })).json();
    await env.DB.batch([
      env.DB.prepare("DELETE FROM settings WHERE key='gmail_error'"),
      ...[['gmail_refresh', j.refresh_token], ['gmail_email', prof.emailAddress || ''], ['gmail_access', JSON.stringify({ t: j.access_token, exp: Date.now() + j.expires_in * 1000 })]]
        .map(([k, v]) => env.DB.prepare('INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value').bind(k, v)),
    ]);
    return done('connected');
  }
  if (!(await sessionOk(req, env))) return bad('Not signed in', 401);
  if (path === '/gmail/start' && method === 'GET') {
    if (!gid(env) || !gsecret(env)) return bad('Google client ID and secret are not set on the worker');
    const exp = String(Date.now() + 15 * 60e3);
    const q = new URLSearchParams({ client_id: gid(env), redirect_uri: redirectUri(url), response_type: 'code', scope: GMAIL_SCOPE,
      access_type: 'offline', prompt: 'consent', include_granted_scopes: 'true', state: `${exp}.${await hmac(env.SESSION_SECRET, 'gmail:' + exp)}` });
    return Response.redirect(`https://accounts.google.com/o/oauth2/v2/auth?${q}`, 302);
  }
  if (path === '/logout') return new Response('{}', { headers: { 'set-cookie': 's=; Path=/; Max-Age=0' } });

  await ensureSeeded(env);
  const body = method === 'GET' || method === 'DELETE' ? null : await req.json().catch(() => ({}));
  let m;

  if (path === '/state' && method === 'GET') {
    const [cats, accts, txs, conn, last] = await Promise.all([
      env.DB.prepare('SELECT * FROM categories ORDER BY tab, sort, id').all(),
      env.DB.prepare('SELECT * FROM accounts ORDER BY org, name').all(),
      env.DB.prepare("SELECT id,account_id,date,store,item,raw,amount,tab,category_id,rating,note,status,skip_suggested,confidence,source,trip_id,trip_set,my_share,(SELECT -SUM(r.amount) FROM transactions r WHERE r.refund_of=transactions.id) refunded,(SELECT COUNT(*) FROM transactions r WHERE r.refund_of=transactions.id AND r.source='refund_manual') manual_refund FROM transactions WHERE status!='ignored' ORDER BY date DESC, id DESC").all(),
      getSetting(env, 'simplefin_url'),
      getSetting(env, 'last_sync'),
    ]);
    const gm = Object.fromEntries((await env.DB.prepare("SELECT key,value FROM settings WHERE key IN ('gmail_refresh','gmail_email','gmail_error')").all()).results.map((r) => [r.key, r.value]));
    const gmail = { ready: !!(gid(env) && gsecret(env)), connected: !!gm.gmail_refresh, email: gm.gmail_email || '', error: gm.gmail_error || '' };
    const tabs = JSON.parse((await getSetting(env, 'tabs')) || '{}');
    await matchRefunds(env);
    await matchPurchaseRefunds(env);
    await matchVenmo(env);
    const returns = (await env.DB.prepare(
      'SELECT r.id, r.tx_id, r.due_date, r.method, r.dropped_off, r.paid_manual, r.gmail_id, r.gmail_checked, r.created_at, ' +
      't.date, t.store, t.item, t.raw, t.amount, rt.date refund_date, -rt.amount refund_amount ' +
      'FROM returns r JOIN transactions t ON t.id=r.tx_id LEFT JOIN transactions rt ON rt.id=r.refund_tx_id ORDER BY r.due_date IS NULL, r.due_date, r.id'
    ).all()).results;
    const trips = (await env.DB.prepare('SELECT id, name, start_date, end_date, done FROM trips ORDER BY start_date DESC, id DESC').all()).results;
    const venmo = (await env.DB.prepare("SELECT gmail_id id, date, name, amount, note, tx_id FROM venmo WHERE dir='in' AND date>=date('now','-400 days') ORDER BY date DESC").all()).results;
    // money in (credits that aren't matched refunds); the app leaves out card payments and transfers
    const incoming = (await env.DB.prepare("SELECT t.id, t.date, t.store, t.raw, -t.amount amount, t.account_id, t.category_id, a.balance acct_balance FROM transactions t LEFT JOIN accounts a ON a.id=t.account_id WHERE t.amount<0 AND t.refund_of IS NULL ORDER BY t.date DESC").all()).results;
    return json({ incoming, categories: cats.results, accounts: accts.results, transactions: txs.results, connected: !!conn, lastSync: last ? Number(last) : null, gmail, tabs, returns, trips, venmo, venmoChecked: (await getSetting(env, 'venmo_page')) != null, guessNotes: await guessNotes(env) });
  }

  // --- transactions ---
  if (path === '/tx' && method === 'POST') {
    const t = body;
    const r = await env.DB.prepare(
      "INSERT INTO transactions(account_id,date,store,item,amount,tab,category_id,rating,note,status,source,trip_id,trip_set,my_share) VALUES(?,?,?,?,?,?,?,?,?,'confirmed','manual',?,?,?) RETURNING id"
    ).bind(t.account_id || null, t.date, t.store || '', t.item || '', Math.round(t.amount), t.tab, t.category_id || null, t.rating ?? null, t.note || '',
      'trip_id' in t ? t.trip_id || null : null, 'trip_id' in t ? 1 : 0, t.my_share == null ? null : Math.round(t.my_share)).first();
    return json({ id: r.id });
  }
  if ((m = path.match(/^\/tx\/(\d+)$/)) && method === 'PATCH') {
    const id = Number(m[1]);
    const allowed = ['account_id', 'date', 'store', 'item', 'amount', 'tab', 'category_id', 'rating', 'note', 'status', 'trip_id', 'my_share'];
    const keys = allowed.filter((k) => k in body);
    if ('my_share' in body) body.my_share = body.my_share == null || body.my_share === '' ? null : Math.max(0, Math.round(Number(body.my_share)));
    if ('trip_id' in body) { body.trip_id = body.trip_id ? Number(body.trip_id) : null; body.trip_set = 1; keys.push('trip_set'); }
    if (!keys.length) return bad('Nothing to change');
    if (body.status && !['pending', 'confirmed', 'ignored'].includes(body.status)) return bad('Bad status');
    await env.DB.prepare(`UPDATE transactions SET ${keys.map((k) => `${k}=?`).join(',')}, skip_suggested=0 WHERE id=?`)
      .bind(...keys.map((k) => body[k]), id).run();
    if (body.status === 'confirmed' || body.status === 'ignored') await resuggest(env); // learn right away
    return json({ ok: true });
  }
  if ((m = path.match(/^\/tx\/(\d+)$/)) && method === 'DELETE') {
    await env.DB.batch([
      env.DB.prepare("DELETE FROM transactions WHERE refund_of=? AND source='refund_manual'").bind(Number(m[1])),
      env.DB.prepare('DELETE FROM transactions WHERE id=?').bind(Number(m[1])),
    ]);
    return json({ ok: true });
  }
  // --- refunded by hand: a refund row on the purchase, the same as one found in the bank ---
  if ((m = path.match(/^\/tx\/(\d+)\/refund$/)) && method === 'POST') {
    const id = Number(m[1]);
    const old = (await env.DB.prepare("SELECT id FROM transactions WHERE refund_of=? AND source='refund_manual'").bind(id).all()).results.map((x) => x.id);
    const stmts = [env.DB.prepare('UPDATE returns SET paid_manual=0 WHERE tx_id=?').bind(id)];
    for (const rid of old) stmts.push(
      env.DB.prepare('UPDATE returns SET refund_tx_id=NULL WHERE refund_tx_id=?').bind(rid),
      env.DB.prepare('DELETE FROM transactions WHERE id=?').bind(rid));
    await env.DB.batch(stmts);
    if (body.on) {
      const t = await env.DB.prepare('SELECT t.*, t.amount + COALESCE((SELECT SUM(r.amount) FROM transactions r WHERE r.refund_of=t.id),0) left_ FROM transactions t WHERE t.id=? AND t.amount>0').bind(id).first();
      if (!t) return bad('Not a purchase');
      if (t.left_ > 0) {
        const r = await env.DB.prepare("INSERT INTO transactions(account_id,date,store,raw,amount,status,source,refund_of) VALUES(?,date('now'),?,'Refund (marked by hand)',?,'ignored','refund_manual',?) RETURNING id")
          .bind(t.account_id, t.store, -t.left_, id).first();
        await env.DB.prepare('UPDATE returns SET refund_tx_id=? WHERE tx_id=? AND refund_tx_id IS NULL').bind(r.id, id).run();
      }
    }
    return json({ ok: true });
  }
  if (path === '/tx/bulk' && method === 'POST') {
    // tag many at once (tagging a grey row confirms it), or hide many as not spending
    const ids = (Array.isArray(body.ids) ? body.ids : []).map(Number).filter(Number.isInteger);
    if (!ids.length) return bad('Nothing selected');
    let stmt;
    if (body.status === 'ignored') stmt = "UPDATE transactions SET status='ignored', skip_suggested=0 WHERE id=?";
    else if ('category_id' in body && body.category_id == null) {
      // take the tag off: the purchase stays where it is, as needing a category
      const st = ids.map((id) => env.DB.prepare("UPDATE transactions SET category_id=NULL, skip_suggested=0 WHERE id=? AND status='confirmed'").bind(id));
      for (let i = 0; i < st.length; i += 100) await env.DB.batch(st.slice(i, i + 100));
      return json({ ok: true, updated: ids.length });
    }
    else if ('trip_id' in body) {
      const tid = body.trip_id ? Number(body.trip_id) : null;
      const st = ids.map((id) => env.DB.prepare('UPDATE transactions SET trip_id=?, trip_set=1 WHERE id=?').bind(tid, id));
      for (let i = 0; i < st.length; i += 100) await env.DB.batch(st.slice(i, i + 100));
      return json({ ok: true, updated: ids.length });
    } else {
      if (!TABS.includes(body.tab) || !body.category_id) return bad('Pick a tab and category');
      stmt = "UPDATE transactions SET tab=?, category_id=?, skip_suggested=0, status=CASE WHEN status='pending' THEN 'confirmed' ELSE status END WHERE id=?";
    }
    const stmts = ids.map((id) => env.DB.prepare(stmt).bind(...(body.status === 'ignored' ? [id] : [body.tab, Number(body.category_id), id])));
    for (let i = 0; i < stmts.length; i += 100) await env.DB.batch(stmts.slice(i, i + 100));
    await resuggest(env);
    return json({ ok: true, updated: ids.length });
  }
  if (path === '/tx/items' && method === 'POST') {
    // fill in items found elsewhere (Amazon orders); never overwrites an item already there
    const ups = (Array.isArray(body.updates) ? body.updates : [])
      .map((u) => ({ id: Number(u.id), item: String(u.item || '').trim().slice(0, 80) }))
      .filter((u) => Number.isInteger(u.id) && u.item).slice(0, 2000);
    const stmts = ups.map((u) => env.DB.prepare("UPDATE transactions SET item=? WHERE id=? AND item=''").bind(u.item, u.id));
    for (let i = 0; i < stmts.length; i += 100) await env.DB.batch(stmts.slice(i, i + 100));
    return json({ ok: true, updated: stmts.length });
  }
  if (path === '/amazon/parse' && method === 'POST') return json(await amazonParse(env, String(body.text || '')));
  if (path === '/tx/confirm-all' && method === 'POST') {
    // confirm every grey row that has a suggestion, or only the given ids
    if (Array.isArray(body.ids)) {
      const ids = body.ids.map(Number).filter(Number.isInteger);
      const stmts = [];
      for (let i = 0; i < ids.length; i += 90) {
        const part = ids.slice(i, i + 90), q = part.map(() => '?').join(',');
        stmts.push(env.DB.prepare(`UPDATE transactions SET status='confirmed' WHERE status='pending' AND category_id IS NOT NULL AND id IN (${q})`).bind(...part));
        stmts.push(env.DB.prepare(`UPDATE transactions SET status='ignored', skip_suggested=0 WHERE status='pending' AND skip_suggested=1 AND id IN (${q})`).bind(...part));
        stmts.push(env.DB.prepare(`UPDATE transactions SET trip_set=1 WHERE trip_set=0 AND trip_id IS NOT NULL AND id IN (${q})`).bind(...part)); // keep guessed trips
      }
      if (stmts.length) await env.DB.batch(stmts);
    } else await env.DB.batch([
      env.DB.prepare("UPDATE transactions SET status='confirmed' WHERE status='pending' AND category_id IS NOT NULL"),
      env.DB.prepare("UPDATE transactions SET status='ignored', skip_suggested=0 WHERE status='pending' AND skip_suggested=1"),
    ]);
    await resuggest(env);
    return json({ ok: true });
  }

  // --- returns ---
  if (path === '/returns' && method === 'POST') {
    const ids = (Array.isArray(body.ids) ? body.ids : []).map(Number).filter(Number.isInteger).slice(0, 200);
    if (!ids.length) return bad('Pick some purchases');
    const paid = body.paid ? 1 : 0; // paid: already refunded (logged from the purchase sheet)
    await env.DB.batch(ids.map((id) => env.DB.prepare('INSERT INTO returns(tx_id, paid_manual) SELECT id, ? FROM transactions WHERE id=? ON CONFLICT(tx_id) DO NOTHING').bind(paid, id)));
    await matchRefunds(env);
    return json({ ok: true, added: ids.length });
  }
  if (path === '/returns/find' && method === 'POST') return json(await returnsFind(env, body.id ? Number(body.id) : null));
  if ((m = path.match(/^\/returns\/(\d+)\/qr$/)) && method === 'GET') {
    const r = await env.DB.prepare('SELECT gmail_id FROM returns WHERE id=?').bind(Number(m[1])).first();
    if (!r?.gmail_id) return bad('No return email found for this one yet');
    return json(await returnQr(env, r.gmail_id));
  }
  if ((m = path.match(/^\/returns\/(\d+)$/)) && method === 'PATCH') {
    const sets = [], vals = [];
    if ('due_date' in body) { sets.push('due_date=?'); vals.push(/^\d{4}-\d{2}-\d{2}$/.test(body.due_date || '') ? body.due_date : null); }
    if ('method' in body) { sets.push('method=?'); vals.push(String(body.method || '').trim().slice(0, 30)); }
    if ('dropped_off' in body) { sets.push('dropped_off=?'); vals.push(body.dropped_off ? 1 : 0); }
    if ('paid_manual' in body) { sets.push('paid_manual=?'); vals.push(body.paid_manual ? 1 : 0); }
    if (!sets.length) return bad('Nothing to change');
    await env.DB.prepare(`UPDATE returns SET ${sets.join(',')} WHERE id=?`).bind(...vals, Number(m[1])).run();
    return json({ ok: true });
  }
  if ((m = path.match(/^\/returns\/(\d+)$/)) && method === 'DELETE') {
    await env.DB.prepare('DELETE FROM returns WHERE id=?').bind(Number(m[1])).run();
    return json({ ok: true });
  }

  // --- tabs: ids stay fixed; the label, hint and display settings for each are editable ---
  if ((m = path.match(/^\/tabs\/(\w+)$/)) && method === 'PATCH') {
    if (![...TABS, 'trips', 'income'].includes(m[1])) return bad('Unknown tab');
    const tabs = JSON.parse((await getSetting(env, 'tabs')) || '{}');
    const cur = tabs[m[1]] || {};
    for (const k of ['label', 'hint']) if (typeof body[k] === 'string') cur[k] = body[k].trim().slice(0, k === 'label' ? 24 : 80);
    // focus: on the bottom bar and in focus areas on home (hidden is kept as its opposite)
    for (const k of ['hidden', 'focus']) if (body[k] != null) cur[k] = !!body[k];
    delete cur.horizon;
    if (!cur.label) delete cur.label;
    tabs[m[1]] = cur;
    await setSetting(env, 'tabs', JSON.stringify(tabs));
    return json({ ok: true });
  }

  // --- categories ---
  if (path === '/trips' && method === 'POST') {
    const name = String(body.name || '').trim().slice(0, 80);
    if (!name || !isDate(body.start_date) || !isDate(body.end_date)) return bad('Need a name and both dates');
    const [a, b] = [body.start_date, body.end_date].sort();
    const r = await env.DB.prepare('INSERT INTO trips(name,start_date,end_date) VALUES(?,?,?) RETURNING id').bind(name, a, b).first();
    return json({ id: r.id });
  }
  if ((m = path.match(/^\/trips\/(\d+)$/)) && method === 'PATCH') {
    const name = String(body.name || '').trim().slice(0, 80);
    if (!name || !isDate(body.start_date) || !isDate(body.end_date)) return bad('Need a name and both dates');
    const [a, b] = [body.start_date, body.end_date].sort();
    await env.DB.prepare('UPDATE trips SET name=?, start_date=?, end_date=? WHERE id=?').bind(name, a, b, Number(m[1])).run();
    return json({ ok: true });
  }
  // complete: the trip is over and done with, so it's no longer offered when logging or sorting purchases
  if ((m = path.match(/^\/trips\/(\d+)\/done$/)) && method === 'POST') {
    await env.DB.prepare('UPDATE trips SET done=? WHERE id=?').bind(body.done ? 1 : 0, Number(m[1])).run();
    return json({ ok: true });
  }
  if ((m = path.match(/^\/trips\/(\d+)$/)) && method === 'DELETE') {
    const id = Number(m[1]);
    await env.DB.batch([
      env.DB.prepare('UPDATE transactions SET trip_id=NULL, trip_set=0 WHERE trip_id=?').bind(id),
      env.DB.prepare('DELETE FROM trips WHERE id=?').bind(id),
    ]);
    return json({ ok: true });
  }
  if (path === '/categories' && method === 'POST') {
    if (![...TABS, 'income'].includes(body.tab) || !String(body.name || '').trim()) return bad('Need a tab and a name');
    const r = await env.DB.prepare('INSERT INTO categories(tab,name,sort) VALUES(?,?,(SELECT COALESCE(MAX(sort),0)+1 FROM categories WHERE tab=?)) RETURNING *')
      .bind(body.tab, body.name.trim().toLowerCase(), body.tab).first();
    return json(r);
  }
  if ((m = path.match(/^\/categories\/(\d+)$/)) && method === 'PATCH') {
    const id = Number(m[1]);
    if (body.tab != null) { // move to another tab: goes last there, and its purchases move with it
      if (!TABS.includes(body.tab)) return bad('Unknown tab');
      await env.DB.batch([
        env.DB.prepare('UPDATE categories SET tab=?, sort=(SELECT COALESCE(MAX(sort),0)+1 FROM categories WHERE tab=?) WHERE id=?').bind(body.tab, body.tab, id),
        env.DB.prepare('UPDATE transactions SET tab=? WHERE category_id=?').bind(body.tab, id),
      ]);
    }
    // hidden: left off its tab's list and total; target: an area to cut back on, shown on home;
    // horizon: months each purchase is spread over (1, 3 or 12)
    if (body.hidden != null || body.target != null || body.horizon != null) {
      if (body.horizon != null && ![1, 3, 12].includes(Number(body.horizon))) return bad('Horizon is 1, 3 or 12 months');
      await env.DB.prepare('UPDATE categories SET hidden=COALESCE(?,hidden), target=COALESCE(?,target), horizon=COALESCE(?,horizon) WHERE id=?')
        .bind(body.hidden == null ? null : body.hidden ? 1 : 0, body.target == null ? null : body.target ? 1 : 0, body.horizon == null ? null : Number(body.horizon), id).run();
    }
    if (body.name != null || body.sort != null)
      await env.DB.prepare('UPDATE categories SET name=COALESCE(?,name), sort=COALESCE(?,sort) WHERE id=?')
        .bind(body.name?.trim().toLowerCase() ?? null, body.sort ?? null, id).run();
    return json({ ok: true });
  }
  if (path === '/categories/order' && method === 'PUT') { // ids of one tab, in the new order
    const ids = (Array.isArray(body.ids) ? body.ids : []).map(Number).filter(Number.isInteger);
    if (!ids.length) return bad('Nothing to order');
    await env.DB.batch(ids.map((id, i) => env.DB.prepare('UPDATE categories SET sort=? WHERE id=?').bind(i, id)));
    return json({ ok: true });
  }
  if ((m = path.match(/^\/categories\/(\d+)$/)) && method === 'DELETE') {
    const id = Number(m[1]);
    await env.DB.batch([
      env.DB.prepare('UPDATE transactions SET category_id=NULL WHERE category_id=?').bind(id),
      env.DB.prepare('DELETE FROM categories WHERE id=?').bind(id),
    ]);
    return json({ ok: true });
  }

  // --- bank file import: rows {date, raw, amount} (cents, positive = spent), parsed in the browser ---
  // Comes in like synced purchases: to review, with guesses; money in is hidden. A row is skipped when
  // something already saved has the same amount within 3 days (synced, imported, or this file before).
  if (path === '/import/bank' && method === 'POST') {
    const rows = (Array.isArray(body.rows) ? body.rows : [])
      .filter((r) => isDate(r.date) && Number.isFinite(r.amount) && r.amount !== 0)
      .map((r) => ({ date: r.date, raw: String(r.raw || '').trim().slice(0, 300), amount: Math.round(r.amount) }));
    if (!rows.length) return json({ added: 0, dupes: 0 });
    const dates = rows.map((r) => r.date).sort();
    const { results: have } = await env.DB.prepare("SELECT date, amount FROM transactions WHERE date BETWEEN date(?,'-3 days') AND date(?,'+3 days')")
      .bind(dates[0], dates[dates.length - 1]).all();
    const day = (d) => Date.parse(d + 'T00:00:00Z') / 864e5;
    const pool = new Map(); // amount -> days of saved rows, each used once
    for (const h of have) { if (!pool.has(h.amount)) pool.set(h.amount, []); pool.get(h.amount).push(day(h.date)); }
    const stmts = []; let dupes = 0;
    for (const r of rows) {
      const list = pool.get(r.amount) || [], d = day(r.date);
      let best = -1;
      for (let i = 0; i < list.length; i++) if (Math.abs(list[i] - d) <= 3 && (best < 0 || Math.abs(list[i] - d) < Math.abs(list[best] - d))) best = i;
      if (best >= 0) { list.splice(best, 1); dupes++; continue; }
      stmts.push(env.DB.prepare("INSERT INTO transactions(date,store,item,raw,amount,status,source) VALUES(?,?,'',?,?,?,'bank')")
        .bind(r.date, cleanStore(r.raw), r.raw, r.amount, r.amount > 0 ? 'pending' : 'ignored'));
    }
    for (let i = 0; i < stmts.length; i += 100) await env.DB.batch(stmts.slice(i, i + 100));
    if (stmts.length) await resuggest(env);
    return json({ added: stmts.length, dupes });
  }

  // --- import (rows already parsed in the browser) ---
  if (path === '/import' && method === 'POST') {
    const rows = Array.isArray(body.rows) ? body.rows : [];
    const stmts = rows.map((r) => env.DB.prepare(
      "INSERT INTO transactions(date,store,item,amount,tab,category_id,rating,note,status,source) VALUES(?,?,?,?,?,?,?,?,'confirmed','import')"
    ).bind(r.date, r.store || '', r.item || '', Math.round(r.amount || 0), r.tab, r.category_id || null, r.rating ?? null, r.note || ''));
    for (let i = 0; i < stmts.length; i += 100) await env.DB.batch(stmts.slice(i, i + 100));
    await resuggest(env);
    return json({ imported: stmts.length });
  }

  // --- SimpleFIN ---
  if (path === '/simplefin/connect' && method === 'POST') {
    let claimUrl;
    try { claimUrl = atob(String(body.token || '').trim()); new URL(claimUrl); } catch { return bad("That doesn't look like a SimpleFIN setup token"); }
    if (!claimUrl.startsWith('https://')) return bad('Setup token must point to an https address');
    const res = await fetch(claimUrl, { method: 'POST', headers: { 'content-length': '0' } });
    if (!res.ok) return bad(`SimpleFIN refused the token (${res.status}). Tokens can only be used once — make a new one.`);
    const accessUrl = (await res.text()).trim();
    await setSetting(env, 'simplefin_url', accessUrl);
    await env.DB.prepare("DELETE FROM settings WHERE key='last_sync'").run();
    return json(await sync(env));
  }
  if (path === '/simplefin/disconnect' && method === 'POST') {
    await env.DB.prepare("DELETE FROM settings WHERE key IN ('simplefin_url','last_sync')").run();
    return json({ ok: true });
  }
  if (path === '/sync' && method === 'POST') return json(await sync(env));

  // --- Gmail ---
  if (path === '/gmail/match' && method === 'POST') return json(await gmailMatch(env));
  if (path === '/venmo/sync' && method === 'POST') return json(await venmoSync(env));
  if (path === '/guess' && method === 'POST') {
    const g = await aiGuess(env);
    const t = await aiTrips(env).catch((e) => (console.error('trips', e), { asked: 0, remaining: 0 }));
    return json({ ...g, asked: g.asked + t.asked, remaining: g.remaining + t.remaining });
  }
  if (path === '/guess/notes' && method === 'PUT') {
    const notes = (Array.isArray(body.notes) ? body.notes : []).map((n) => String(n).trim().slice(0, 300)).filter(Boolean).slice(0, 40);
    await setSetting(env, 'guess_notes', JSON.stringify(notes));
    await resuggest(env); // notes about a store take it out of store memory right away
    return json({ ok: true, notes });
  }
  if (path === '/gmail/disconnect' && method === 'POST') {
    const t = await getSetting(env, 'gmail_refresh');
    if (t) await fetch('https://oauth2.googleapis.com/revoke', { method: 'POST', body: new URLSearchParams({ token: t }) }).catch(() => {});
    await env.DB.prepare("DELETE FROM settings WHERE key LIKE 'gmail_%'").run();
    return json({ ok: true });
  }

  return bad('Not found', 404);
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (url.pathname.startsWith('/api/')) {
      try { return await api(req, env, url); }
      catch (e) { console.error(e); return bad('Something went wrong: ' + e.message, 500); }
    }
    return env.ASSETS.fetch(req);
  },
  async scheduled(_evt, env) {
    await ensureSeeded(env);
    if (await getSetting(env, 'simplefin_url')) await sync(env);
    for (let i = 0; i < 4; i++) { const g = await aiGuess(env).catch((e) => (console.error('guess', e), {})); if (!g.remaining || !g.asked) break; }
    for (let i = 0; i < 4; i++) { const t = await aiTrips(env).catch((e) => (console.error('trips', e), {})); if (!t.remaining || !t.asked) break; }
    // one batch a day here; the app works through the rest when it syncs
    if (await getSetting(env, 'gmail_refresh')) {
      await gmailMatch(env).catch((e) => console.error('gmail', e));
      await returnsFind(env).catch((e) => console.error('returns', e)); // return emails can arrive days later
    }
  },
};
