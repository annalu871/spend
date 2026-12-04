import { suggest, buildModel, storeKey } from './learn.js';

const TABS = ['spaces', 'moments', 'longterm'];
const DEFAULT_CATEGORIES = {
  spaces: ['home', 'clothing', 'wellness', 'hobby', 'tech'],
  moments: ['meals', 'ubers', 'shows', 'hobbies', 'going out'],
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
    "SELECT store, raw, category_id, status FROM transactions WHERE status IN ('confirmed','ignored')"
  ).all();
  return buildModel(results);
}

/** Re-suggest a category for every pending transaction (or the given ids). */
async function resuggest(env, ids = null) {
  const model = await loadModel(env);
  const cats = await categoryMap(env);
  const q = ids
    ? `SELECT id, store, raw FROM transactions WHERE status='pending' AND id IN (${ids.map(() => '?').join(',')})`
    : "SELECT id, store, raw FROM transactions WHERE status='pending'";
  const { results } = await env.DB.prepare(q).bind(...(ids || [])).all();
  const stmts = [];
  for (const t of results) {
    const s = suggest(model, t);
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
  if (!(await sessionOk(req, env))) return bad('Not signed in', 401);
  if (path === '/logout') return new Response('{}', { headers: { 'set-cookie': 's=; Path=/; Max-Age=0' } });

  await ensureSeeded(env);
  const body = method === 'GET' || method === 'DELETE' ? null : await req.json().catch(() => ({}));
  let m;

  if (path === '/state' && method === 'GET') {
    const [cats, accts, txs, conn, last] = await Promise.all([
      env.DB.prepare('SELECT * FROM categories ORDER BY tab, sort, id').all(),
      env.DB.prepare('SELECT * FROM accounts ORDER BY org, name').all(),
      env.DB.prepare("SELECT id,date,store,item,raw,amount,tab,category_id,rating,note,status,skip_suggested,confidence,source FROM transactions WHERE status!='ignored' ORDER BY date DESC, id DESC").all(),
      getSetting(env, 'simplefin_url'),
      getSetting(env, 'last_sync'),
    ]);
    return json({ categories: cats.results, accounts: accts.results, transactions: txs.results, connected: !!conn, lastSync: last ? Number(last) : null });
  }

  // --- transactions ---
  if (path === '/tx' && method === 'POST') {
    const t = body;
    const r = await env.DB.prepare(
      "INSERT INTO transactions(date,store,item,amount,tab,category_id,rating,note,status,source) VALUES(?,?,?,?,?,?,?,?,'confirmed','manual') RETURNING id"
    ).bind(t.date, t.store || '', t.item || '', Math.round(t.amount), t.tab, t.category_id || null, t.rating ?? null, t.note || '').first();
    return json({ id: r.id });
  }
  if ((m = path.match(/^\/tx\/(\d+)$/)) && method === 'PATCH') {
    const id = Number(m[1]);
    const allowed = ['date', 'store', 'item', 'amount', 'tab', 'category_id', 'rating', 'note', 'status'];
    const keys = allowed.filter((k) => k in body);
    if (!keys.length) return bad('Nothing to change');
    if (body.status && !['pending', 'confirmed', 'ignored'].includes(body.status)) return bad('Bad status');
    await env.DB.prepare(`UPDATE transactions SET ${keys.map((k) => `${k}=?`).join(',')}, skip_suggested=0 WHERE id=?`)
      .bind(...keys.map((k) => body[k]), id).run();
    if (body.status === 'confirmed' || body.status === 'ignored') await resuggest(env); // learn right away
    return json({ ok: true });
  }
  if ((m = path.match(/^\/tx\/(\d+)$/)) && method === 'DELETE') {
    await env.DB.prepare('DELETE FROM transactions WHERE id=?').bind(Number(m[1])).run();
    return json({ ok: true });
  }
  if (path === '/tx/confirm-all' && method === 'POST') {
    // confirm every grey row that has a suggestion
    await env.DB.batch([
      env.DB.prepare("UPDATE transactions SET status='confirmed' WHERE status='pending' AND category_id IS NOT NULL"),
      env.DB.prepare("UPDATE transactions SET status='ignored', skip_suggested=0 WHERE status='pending' AND skip_suggested=1"),
    ]);
    await resuggest(env);
    return json({ ok: true });
  }

  // --- categories ---
  if (path === '/categories' && method === 'POST') {
    if (!TABS.includes(body.tab) || !String(body.name || '').trim()) return bad('Need a tab and a name');
    const r = await env.DB.prepare('INSERT INTO categories(tab,name,sort) VALUES(?,?,(SELECT COALESCE(MAX(sort),0)+1 FROM categories WHERE tab=?)) RETURNING *')
      .bind(body.tab, body.name.trim().toLowerCase(), body.tab).first();
    return json(r);
  }
  if ((m = path.match(/^\/categories\/(\d+)$/)) && method === 'PATCH') {
    await env.DB.prepare('UPDATE categories SET name=COALESCE(?,name), sort=COALESCE(?,sort) WHERE id=?')
      .bind(body.name?.trim().toLowerCase() ?? null, body.sort ?? null, Number(m[1])).run();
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
  },
};
