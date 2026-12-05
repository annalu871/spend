// ---------- tiny helpers ----------
// tab icons: lightbulb, toothbrush, party hat, sprout; drawn in currentColor so they follow the tab's on/off colour
const svg = (d) => `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const TABS = [
  { id: 'spaces', label: 'spaces', hint: 'things',
    ic: svg('<path d="M12 3.5a5.5 5.5 0 0 0-3 10.1V16h6v-2.4a5.5 5.5 0 0 0-3-10.1z"/><path d="M10 19.5h4"/><path d="M12 7.5a2 2 0 0 0-2 2"/>') },
  { id: 'moments', label: 'moments', hint: 'meals, ubers, shows',
    ic: svg('<g transform="rotate(-35 12 12)"><rect x="2" y="13.5" width="20" height="4" rx="2"/><path d="M14.5 13.5V8.5M17.5 13.5V8.5M20.5 13.5V8.5"/></g>') },
  { id: 'experiences', label: 'experiences', hint: 'shows, classes, events',
    ic: svg('<path d="M12 6 6 21h12z"/><circle cx="12" cy="3.5" r="1.5"/><path d="M8.6 14.5h6.8M7.4 18h9.2"/><path d="M3.5 8l.5.5M20 7.5l.5-.5M19.5 12h.5M4 13h.5"/>') },
  { id: 'longterm', label: 'long term', hint: 'trips, medical, gusto, rent',
    ic: svg('<path d="M12 20v-7"/><path d="M12 13c-.5-3.5-3-5.5-6.5-5 .3 3.4 2.8 5.3 6.5 5z"/><path d="M12 11c.4-3.6 3-6 6.8-5.6-.3 3.7-3 5.8-6.8 5.6z"/><path d="M7 20.5c3-1 7-1 10 0"/>') },
];
const HOME_IC = svg('<path d="M4 11.5 12 5l8 6.5"/><path d="M6 10v9.5h12V10"/><path d="M10 19.5v-5h4v5"/>');
// trips sits with the tabs in the bar and in settings, but has no categories and its own view
const TRIPS_TAB = { id: 'trips', label: 'trips', hint: 'travel, counted once' };
// income: money coming in, sorted into its own categories; no ratings or trips
const INCOME_TAB = { id: 'income', label: 'income', hint: 'pay and money in',
  ic: svg('<rect x="2.5" y="6" width="19" height="12" rx="2"/><circle cx="12" cy="12" r="2.5"/><path d="M6 12h.01M18 12h.01"/>') };
const ALL_TABS = [...TABS, TRIPS_TAB, INCOME_TAB];
const tabMeta = (id) => ALL_TABS.find((x) => x.id === id);
const TAB_DEFAULTS = Object.fromEntries(ALL_TABS.map((t) => [t.id, { label: t.label, hint: t.hint }]));
// per-tab settings: hidden = off the bottom bar (still counted on home); focus = an area to spend less on
const tabCfg = (id) => S.data?.tabs?.[id] || {};
// focus: on the bottom bar and in focus areas on home; any other tab sits in the ☰ menu
const tabFocus = (id) => { const c = tabCfg(id); return c.focus != null ? !!c.focus : !c.hidden; };
// custom tab names saved in settings; an empty or missing label falls back to the default
const TAB_IDX = Object.fromEntries(ALL_TABS.map((t, i) => [t.id, i]));
const tabOrd = (id) => { const o = tabCfg(id).order; return Number.isFinite(o) ? o : TAB_IDX[id]; };
// sorts the tab lists in place, so the bottom bar, menu, home, pickers and settings all follow it
const applyTabOrder = () => { const by = (a, b) => tabOrd(a.id) - tabOrd(b.id); ALL_TABS.sort(by); TABS.sort(by); };
async function moveTab(id, dir) {
  const ids = ALL_TABS.map((t) => t.id), i = ids.indexOf(id), j = i + dir;
  if (j < 0 || j >= ids.length) return;
  [ids[i], ids[j]] = [ids[j], ids[i]];
  S.data.tabs = { ...S.data.tabs };
  ids.forEach((t, k) => { S.data.tabs[t] = { ...tabCfg(t), order: k }; });
  applyTabOrder(); render();
  await api('/taborder', { body: { ids } });
}
const applyTabNames = (names = {}) => ALL_TABS.forEach((t) => {
  const n = names[t.id] || {};
  t.label = n.label || TAB_DEFAULTS[t.id].label;
  t.hint = n.hint ?? TAB_DEFAULTS[t.id].hint;
});
const GEAR_IC = svg('<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>');
const TRIP_IC = TRIPS_TAB.ic = svg('<path d="M17.8 19.2 16 11l3.5-3.5C21 6 21.5 4 21 3c-1-.5-3 0-4.5 1.5L13 8 4.8 6.2c-.5-.1-.9.1-1.1.5l-.3.5c-.2.5-.1 1 .3 1.3L9 12l-2 3H4l-1 1 3 2 2 3 1-1v-3l3-2 3.5 5.3c.3.4.8.5 1.3.3l.5-.2c.4-.3.6-.7.5-1.2z"/>');
const MENU_VIEWS = ['all', 'trips'];
const MENU_LABELS = { inbox: 'to review', all: 'all spending', trips: 'trips', settings: 'settings' };
const RATINGS = [['0', 'regret'], ['1', 'meh'], ['2', 'good'], ['3', 'worth it']];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const $ = (s, el = document) => el.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const money = (c, cents = true) => {
  const v = (c || 0) / 100;
  const whole = Math.abs(v % 1) < 0.005;
  return (v < 0 ? '-$' : '$') + Math.abs(v).toLocaleString('en-US', { minimumFractionDigits: cents && !whole ? 2 : 0, maximumFractionDigits: cents && !whole ? 2 : 0 });
};
// display rounding: 'exact' cents, or round up to the next $5 / $25 / $100. Stored amounts stay exact;
// sums add the exact amounts first and only the result is rounded.
const ROUNDS = [['exact', 'exact'], ['5', '$5'], ['25', '$25'], ['100', '$100']];
// rounding is remembered per tab; a tab never set uses the last global choice ($5 by default)
const roundBy = (() => { try { return JSON.parse(localStorage.roundBy || '{}'); } catch { return {}; } })();
const curRound = () => roundBy[S.view] || S.round;
const roundUp = (c) => {
  const r = curRound();
  if (r === 'exact' || !(c > 0)) return c;
  const step = Number(r) * 100;
  return Math.ceil(c / step) * step;
};
const show = (c) => money(roundUp(c), curRound() === 'exact');
const roundToggle = () => `<div class="modes round" aria-label="Rounding">${ROUNDS.map(([v, l]) => `<button data-act="round" data-r="${v}" class="${curRound() === v ? 'on' : ''}">${l}</button>`).join('')}</div>`;
const shortDate = (d) => `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}`;
const today = () => new Date().toLocaleDateString('en-CA');
// Dates are typed, not picked. Shown as 11/3/2026; accepts 11/3, 11/3/26, 11/3/2026, 2026-11-03, nov 3, 3 nov 2026.
const showDay = (iso) => (iso && /^\d{4}-\d{2}-\d{2}$/.test(iso) ? `${Number(iso.slice(5, 7))}/${Number(iso.slice(8, 10))}/${iso.slice(0, 4)}` : '');
function parseDay(s) {
  s = String(s || '').trim().toLowerCase().replace(/,/g, ' ');
  if (!s) return '';
  if (s === 'today') return today();
  if (s === 'yesterday') { const d = new Date(); d.setDate(d.getDate() - 1); return d.toLocaleDateString('en-CA'); }
  let y, m, d, x;
  if ((x = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/))) [, y, m, d] = x;
  else if ((x = s.match(/^(\d{1,2})[-/.](\d{1,2})(?:[-/.](\d{2}|\d{4}))?$/))) [, m, d, y] = x;
  else {
    const mi = (w) => MONTHS.findIndex((n) => n.toLowerCase().startsWith(w.slice(0, 3)));
    if ((x = s.match(/^([a-z]{3,})\.?\s+(\d{1,2})(?:\s+(\d{2}|\d{4}))?$/)) && mi(x[1]) >= 0) { m = mi(x[1]) + 1; d = x[2]; y = x[3]; }
    else if ((x = s.match(/^(\d{1,2})\s+([a-z]{3,})\.?(?:\s+(\d{2}|\d{4}))?$/)) && mi(x[2]) >= 0) { m = mi(x[2]) + 1; d = x[1]; y = x[3]; }
    else return null;
  }
  y = y == null ? new Date().getFullYear() : Number(y) < 100 ? 2000 + Number(y) : Number(y);
  m = Number(m); d = Number(d);
  const dt = new Date(y, m - 1, d);
  if (dt.getFullYear() !== y || dt.getMonth() !== m - 1 || dt.getDate() !== d) return null;
  return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}
const dayInput = (id, iso, extra = '') => `<input class="input" ${id ? `id="${id}"` : ''} type="text" inputmode="text" autocomplete="off" placeholder="m/d/yyyy" value="${esc(showDay(iso))}" ${extra}>`;
function toast(msg) {
  const t = $('#toast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(toast.h); toast.h = setTimeout(() => t.classList.remove('show'), 2400);
}
async function api(path, opts = {}) {
  const res = await fetch('/api' + path, {
    method: opts.method || (opts.body ? 'POST' : 'GET'),
    headers: opts.body ? { 'content-type': 'application/json' } : {},
    body: opts.body ? JSON.stringify(opts.body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && path !== '/login') { renderLogin(); throw new Error('signed out'); }
  if (!res.ok) throw new Error(data.error || `Error ${res.status}`);
  return data;
}

// ---------- state ----------
const now = new Date();
if (localStorage.view === 'inbox') { localStorage.view = 'all'; localStorage.allFilter = 'review'; } // the old to-review screen is a filter on all spending now
const S = { data: null, view: localStorage.view && localStorage.view !== 'returns' ? localStorage.view : 'home', filter: ['review', 'guessed'].includes(localStorage.allFilter) ? localStorage.allFilter : 'all', round: ['exact', '5', '25', '100'].includes(localStorage.round) ? localStorage.round : '5', sel: null, mode: ['month', '3mo', 'year', 'all'].includes(localStorage.mode) ? localStorage.mode : 'year', y: now.getFullYear(), m: now.getMonth(), cat: null, sort: ['new', 'cost', 'worth'].includes(localStorage.sort) ? localStorage.sort : 'new', min20: false };
const cats = () => S.data.categories;
// the chip picked on each tab is remembered, e.g. food stays selected on moments
const savedCats = () => { try { return JSON.parse(localStorage.cats || '{}'); } catch { return {}; } };
function restoreCat() {
  const c = savedCats()[S.view];
  S.cat = c === 'none' ? 'none' : typeof c === 'number' && S.data?.categories.some((x) => x.id === c && x.tab === S.view) ? c : null;
}
const catById = (id) => cats().find((c) => c.id === id);
const catsFor = (tab) => cats().filter((c) => c.tab === tab);

function inPeriod(d) {
  if (S.mode === 'all') return true;
  const y = Number(d.slice(0, 4)), m = Number(d.slice(5, 7)) - 1;
  if (S.mode === '3mo') { const k = y * 12 + m, end = S.y * 12 + S.m; return k <= end && k > end - 3; }
  return S.mode === 'year' ? y === S.y : y === S.y && m === S.m;
}
// amtIn(t, ...) is the purchase's amount if it falls in that period, else 0; amt(t) uses the period on screen
const mIdx = (d) => Number(d.slice(0, 4)) * 12 + Number(d.slice(5, 7)) - 1;
function amtIn(t, mode, y, m) {
  if (mode === 'all') return t.amount;
  const k = mIdx(t.date);
  // 3 months: the month picked and the two before it
  return (mode === 'year' ? Math.floor(k / 12) === y : mode === '3mo' ? k <= y * 12 + m && k > y * 12 + m - 3 : k === y * 12 + m) ? t.amount : 0;
}
const amt = (t) => amtIn(t, S.mode, S.y, S.m);
const inView = (t) => amt(t) !== 0 || (t.amount === 0 && inPeriod(t.date));
// the period before the one on screen, for comparisons
const prevPeriod = () => (S.mode === 'year' ? { y: S.y - 1, m: S.m, label: String(S.y - 1) }
  : S.mode === '3mo' ? (() => { const k = S.y * 12 + S.m - 3; return { y: Math.floor(k / 12), m: k % 12, label: threeLabel(Math.floor(k / 12), k % 12) }; })()
  : S.mode === 'month' ? { y: S.m ? S.y : S.y - 1, m: S.m ? S.m - 1 : 11, label: MONTHS[S.m ? S.m - 1 : 11] } : null);
const hiddenCat = () => false; // hiding is per tab now
// a purchase on a trip counts toward the trip only, not its category or tab, so it isn't counted twice
const onTrip = (t) => !!(t.trip_id && tripById(t.trip_id));

// "Oct–Dec 2026", or "Nov 2026–Jan 2027" across a new year
function threeLabel(y, m) {
  const k = y * 12 + m - 2, y0 = Math.floor(k / 12), m0 = k % 12;
  return y0 === y ? `${MONTHS[m0]}–${MONTHS[m]} ${y}` : `${MONTHS[m0]} ${y0}–${MONTHS[m]} ${y}`;
}
function periodLabel() {
  return S.mode === 'all' ? 'all time' : S.mode === 'year' ? String(S.y) : S.mode === '3mo' ? threeLabel(S.y, S.m) : `${MONTHS[S.m]} ${S.y}`;
}
function step(dir) {
  if (S.mode === 'year') S.y += dir;
  else if (S.mode === '3mo') { const k = S.y * 12 + S.m + dir * 3; S.y = Math.floor(k / 12); S.m = k % 12; }
  else if (S.mode === 'month') { S.m += dir; if (S.m < 0) { S.m = 11; S.y--; } if (S.m > 11) { S.m = 0; S.y++; } }
  render();
}

// Purchases refunded in full leave their tag's list (they still show in all spending).
const bankRefunded = (t) => !!t.refunded && t.refunded >= t.paid;
const outOfLog = (t) => bankRefunded(t);

// What a purchase cost you: the charge, less refunds, and only your share when you paid for friends.
// t.paid keeps the charge itself; t.amount is what totals and rows use.
function mine(t) {
  if (t.paid < 0) return t.paid; // money back tagged with a spending category: takes that much off it
  let v = t.paid - (t.refunded || 0);
  if (t.my_share != null) v = Math.min(t.my_share, v);
  return Math.max(0, v);
}
async function load() {
  S.data = await api('/state');
  if (!S.catInit) { S.catInit = true; restoreCat(); }
  for (const t of S.data.transactions) { t.paid = t.amount; t.amount = mine(t); }
  applyTabNames(S.data.tabs);
  applyTabOrder();
  render();
}

// ---------- Gmail receipts ----------
function gmailSection() {
  const g = S.data.gmail || {};
  return `<div class="section">
      <h3>Gmail receipts</h3>
      ${g.connected ? `
        <p>Connected to <b>${esc(g.email)}</b>. Each sync looks for a receipt email with the same amount and fills in what you bought.</p>
        <div class="row-flex" style="margin-top:12px"><button class="btn small" data-act="gmailmatch">Check receipts now</button>
        <button class="btn small ghost" data-act="gmaildisconnect">Disconnect</button></div>` : `
        <p>${g.error ? `<b>${esc(g.error)}</b> ` : ''}Let spend read receipt emails to fill in what each purchase was. Read-only: it never sends, deletes or changes mail.</p>
        ${g.ready ? '<div style="margin-top:10px"><a class="btn" href="/api/gmail/start">Connect Gmail</a></div>' : '<p>Add the Google client ID and secret to the worker first.</p>'}`}
    </div>`;
}

// ---------- paid for friends ----------
const venmoFor = (id) => (S.data.venmo || []).filter((v) => v.tx_id === id);
function splitBlock(t, f) {
  if (!f.split) return `<button type="button" class="more-toggle split-toggle" data-split="1">Paid for friends?</button>`;
  const paid = parseFloat(f.amount) || 0, share = parseFloat(f.share);
  const owed = Number.isNaN(share) ? null : Math.max(0, paid - share);
  const got = t ? venmoFor(t.id) : [];
  const back = got.reduce((a, v) => a + v.amount, 0);
  return `<div class="splitbox">
    <div class="split-h"><b>Paid for friends</b><button type="button" class="linkbtn" data-split="1">not split</button></div>
    <label class="f">how much was yours?</label>
    <input class="input num" id="f-share" inputmode="decimal" placeholder="$0" value="${f.share ? '$' + esc(f.share) : ''}">
    ${owed != null ? `<div class="split-sum">friends owe <b>${money(Math.round(owed * 100), true)}</b>${t ? ` · back so far <b>${money(back, true)}</b>${back >= Math.round(owed * 100) ? ' ✓' : ''}` : ''}</div>` : ''}
    ${got.length ? `<div class="venmo-list">${got.map((v) => `<div><span>${esc(v.name)}${v.note ? ` · ${esc(v.note)}` : ''}</span><span class="num">${shortDate(v.date)} · ${money(v.amount, true)}</span></div>`).join('')}</div>`
      : t && S.data.gmail?.connected ? '<div class="split-sum muted">Venmo payments from friends show up here once they arrive.</div>' : ''}
  </div>`;
}
let venmoBusy = false;
async function runVenmo() {
  if (venmoBusy || !S.data?.gmail?.connected) return;
  venmoBusy = true;
  let changed = 0;
  try {
    for (let i = 0; i < 20; i++) {
      const r = await api('/venmo/sync', { body: {} });
      if (r.error) break;
      changed += r.read;
      if (!r.remaining || !r.read) break;
    }
  } catch { /* quiet: it tries again next time */ }
  finally { venmoBusy = false; }
  if (changed) await load();
}
let gmailBusy = false;
let gmailLoud = false; // the button pressed while a quiet run is going makes that run show its progress
async function runGmail(loud) {
  if (gmailBusy) { if (loud) { gmailLoud = true; toast('Already reading receipts, updates will show as they come in'); } return; }
  if (!S.data?.gmail?.connected) return;
  gmailBusy = true; gmailLoud = !!loud;
  let filled = 0, shown = 0;
  try {
    for (let i = 0; i < 100; i++) {
      const r = await api('/gmail/match', { body: {} });
      if (r.error) { if (gmailLoud) toast(r.error); break; }
      filled += r.filled;
      if (!r.remaining || !r.checked) break;
      if (gmailLoud) toast(`Reading receipts… ${filled ? `${filled} filled, ` : ''}${r.remaining} left`);
      // show what's been found every few rounds instead of only at the end
      if (filled > shown && i % 5 === 4) { shown = filled; await load(); }
    }
    if (filled || gmailLoud) toast(filled ? `Gmail filled in ${filled} purchase${filled === 1 ? '' : 's'}` : 'No new receipts found');
  } catch (err) { if (gmailLoud && err.message !== 'signed out') toast(err.message); }
  finally { gmailBusy = false; }
  if (filled || gmailLoud) { await load(); }
  gmailLoud = false;
  if (filled) runGuess(); // receipts tell it what was bought
}

// AI category guesses for purchases the learner hasn't seen before; runs quietly in the background
let guessBusy = false;
async function runGuess(show) {
  if (guessBusy) return;
  guessBusy = true;
  let asked = 0;
  if (show) { S.guessing = true; render(); }
  try {
    for (let i = 0; i < 40; i++) {
      const r = await api('/guess', { body: {} });
      asked += r.asked || 0;
      if (!r.remaining || !r.asked) break;
    }
  } catch {}
  finally { guessBusy = false; S.guessing = false; }
  if (asked || show) { await load(); }
}

// ---------- Amazon orders (pasted order history pages) ----------
const AMZ = { orders: (() => { try { return JSON.parse(localStorage.amz || '[]'); } catch { return []; } })() };
const isAmazonTx = (t) => !t.item && t.paid > 0 && /amazon|amzn/i.test(`${t.store} ${t.raw}`) && !/prime/i.test(`${t.store} ${t.raw}`);
const dayN = (d) => Date.parse(d + 'T00:00:00Z') / 864e5;
const itemLabel = (items) => { const u = [...new Set(items)]; return u.length <= 2 ? u.join(' + ') : `${u[0]} + ${u.length - 1} more`; };
function amazonMatches() {
  const txs = S.data.transactions.filter(isAmazonTx);
  const pairs = [];
  AMZ.orders.forEach((o, oi) => {
    for (const t of txs) {
      if (t.paid !== o.total) continue;
      const d = dayN(t.date) - dayN(o.date); // the card is charged on or after the order date
      if (d >= -2 && d <= 10) pairs.push({ t, o, oi, d: Math.abs(d) });
    }
  });
  pairs.sort((a, b) => a.d - b.d);
  const usedT = new Set(), usedO = new Set(), matches = [];
  for (const p of pairs) {
    if (usedT.has(p.t.id) || usedO.has(p.oi)) continue;
    usedT.add(p.t.id); usedO.add(p.oi); matches.push({ t: p.t, item: itemLabel(p.o.items) });
  }
  return { matches, blank: txs.length };
}
function amazonSection() {
  const { matches, blank } = amazonMatches();
  return `<div class="section">
      <h3>Amazon orders</h3>
      <p>Fill in what you bought on Amazon. On a computer, open Amazon → <b>Returns &amp; Orders</b>. On each page, select all (Ctrl/⌘+A), copy, paste here and tap <b>Read</b>. Do the same for older pages; orders add up below.</p>
      <textarea class="input" id="amz-text" rows="3" placeholder="paste an Amazon order history page"></textarea>
      <div class="row-flex" style="margin-top:10px"><button class="btn small" data-act="amzread">Read</button>
        ${AMZ.orders.length ? '<button class="linkbtn" data-act="amzclear">start over</button>' : ''}</div>
      ${AMZ.orders.length ? `<p style="margin-top:12px">${AMZ.orders.length} orders read · <b>${matches.length}</b> of ${blank} blank Amazon purchases matched</p>
        ${matches.length ? `<div class="amz-list">${matches.slice(0, 12).map((m) => `<div><span class="num">${shortDate(m.t.date)} · ${money(m.t.amount, true)}</span> ${esc(m.item)}</div>`).join('')}
          ${matches.length > 12 ? `<div>…and ${matches.length - 12} more</div>` : ''}</div>
          <button class="btn" data-act="amzfill" style="margin-top:10px">Fill in ${matches.length} item${matches.length === 1 ? '' : 's'}</button>` : ''}` : ''}
    </div>`;
}

// ---------- sheets ----------
// A sheet redraws its whole content on every tap; keep where it was scrolled and don't replay the slide-in.
function keepScroll(root) {
  const old = root.querySelector('.sheet');
  keepScroll.again = old ? 'still' : '';
  if (old) { const top = old.scrollTop; queueMicrotask(() => { const n = root.querySelector('.sheet'); if (n) n.scrollTop = top; }); }
  return keepScroll.again;
}

// ---------- multi-select ----------
const selectBtn = () => `<button class="linkbtn" data-act="select">${S.sel ? 'done' : 'select'}</button>`;
const visibleIds = () => [...document.querySelectorAll('#app .row[data-id]')].map((r) => Number(r.dataset.id));
function selectBar() {
  const n = S.sel.size;
  return `<div class="selbar"><div class="in">
    <button class="linkbtn" data-act="selall">all</button>
    <span class="count">${n} selected</span>
    ${S.view === 'all' ? `<button class="btn small ghost" data-act="bulkskip" ${n ? '' : 'disabled'}>Not spending</button>` : ''}
    ${(() => { const g = S.data.transactions.filter((t) => S.sel.has(t.id) && ((t.status === 'pending' && (t.category_id != null || t.skip_suggested)) || (t.trip_id && !t.trip_set))).map((t) => t.id);
      return `<button class="btn small ghost" data-act="confirmall" data-ids="${g.join(',')}" ${g.length ? '' : 'disabled'}>Accept guesses${g.length ? ` (${g.length})` : ''}</button>`; })()}
    <button class="btn small" data-act="bulktag" ${n ? '' : 'disabled'}>Tag…</button>
  </div></div>`;
}
// Every category at once, grouped under its tab; tapping one also sets the tab
function catPicker(selected) {
  return `<div class="catpick">${TABS.map((x) => `<div class="cg"><div class="cg-h">${esc(x.label)}</div><div class="seg">${catsFor(x.id).map((c) =>
    `<button type="button" data-cat="${c.id}" class="${selected === c.id ? 'on' : ''}">${esc(c.name)}</button>`).join('')}<button type="button" data-newcat="${x.id}" class="newcat" aria-label="New ${esc(x.label)} category">+</button></div></div>`).join('')}</div>`;
}
async function newCategory(tab) {
  const name = prompt(`New ${tabMeta(tab).label} category`);
  if (!name?.trim()) return null;
  const c = await api('/categories', { body: { tab, name } });
  S.data.categories.push(c);
  return c;
}
function openBulkSheet(ids) {
  const first = S.data.transactions.find((t) => t.id === ids[0]);
  const f = { tab: first?.tab || (TABS.some((x) => x.id === S.view) ? S.view : 'spaces'), category_id: null };
  const picked = S.data.transactions.filter((t) => ids.includes(t.id));
  const tagged = picked.filter((t) => t.category_id != null && t.status === 'confirmed').length;
  const onTrip = picked.filter((t) => t.trip_id).length;
  const root = $('#sheet-root');
  const draw = () => {
    root.innerHTML = `<div class="scrim ${keepScroll(root)}" data-act="close"><div class="sheet ${keepScroll.again}" role="dialog" aria-modal="true">
      <div class="grab"></div><button type="button" class="sheet-x" data-act="close" aria-label="Close">×</button>
      <h2>Tag ${ids.length} purchase${ids.length === 1 ? '' : 's'}</h2>
      ${catPicker(f.category_id)}
      ${openTrips().length ? `<div class="bulktrip">${tripPicker(tripsNear(today(), -1).slice(0, 8), -1)}</div>` : ''}
      <div class="actions rm">
        <button class="btn ghost" data-act="untag" ${tagged ? '' : 'disabled'}>Remove tag</button>
        <button class="btn ghost" data-act="untrip" ${onTrip ? '' : 'disabled'}>Remove trip</button>
      </div>
    </div></div>`;
  };
  const close = () => { root.innerHTML = ''; root.onclick = null; };
  draw();
  root.onclick = async (e) => {
    const b = e.target.closest('button, .scrim');
    if (!b) return;
    if (b.classList.contains('scrim') && e.target !== b) return;
    if (b.dataset.act === 'close') return close();
    try {
      let c = null;
      if (b.dataset.act === 'untag') {
        root.querySelectorAll('button').forEach((x) => { x.disabled = true; });
        await api('/tx/bulk', { body: { ids, category_id: null } });
        close(); S.sel = null;
        toast(`Removed the tag from ${tagged}`); await load();
        return;
      }
      if (b.dataset.trip || b.dataset.act === 'untrip') {
        const tid = Number(b.dataset.trip) || null;
        root.querySelectorAll('button').forEach((x) => { x.disabled = true; });
        await api('/tx/bulk', { body: { ids, trip_id: tid } });
        close(); S.sel = null;
        toast(tid ? `Added ${ids.length} to ${tripById(tid).name}` : `Took ${ids.length} off trips`); await load();
        return;
      }
      if (b.dataset.newcat) c = await newCategory(b.dataset.newcat);
      else if (b.dataset.cat) c = catById(Number(b.dataset.cat));
      if (c) { // one tap applies it
        f.category_id = c.id; f.tab = c.tab; draw();
        root.querySelectorAll('button').forEach((x) => { x.disabled = true; });
        await api('/tx/bulk', { body: { ids, tab: f.tab, category_id: f.category_id } });
        close(); S.sel = null;
        toast(`Tagged ${ids.length} · ${catById(f.category_id).name}`); await load();
      }
    } catch (err) { toast(err.message); draw(); }
  };
}

// ---------- trips ----------
const tripById = (id) => (S.data.trips || []).find((x) => x.id === id);
const tripTx = (id) => S.data.transactions.filter((t) => t.trip_id === id);
const fmtDay = (d, year) => `${MONTHS[Number(d.slice(5, 7)) - 1]} ${Number(d.slice(8, 10))}${year ? `, ${d.slice(0, 4)}` : ''}`;
const tripDates = (tr) => tr.start_date === tr.end_date ? fmtDay(tr.start_date, true)
  : `${fmtDay(tr.start_date, tr.start_date.slice(0, 4) !== tr.end_date.slice(0, 4))} – ${fmtDay(tr.end_date, true)}`;
const addDays = (d, n) => new Date(Date.parse(d + 'T12:00:00') + n * 864e5).toISOString().slice(0, 10);
// trips to offer for a purchase: every trip not marked complete (plus the one it's on), nearest to its date first
const openTrips = () => (S.data.trips || []).filter((tr) => !tr.done);
const tripGap = (date, tr) => date < tr.start_date ? Date.parse(tr.start_date) - Date.parse(date) : date > tr.end_date ? Date.parse(date) - Date.parse(tr.end_date) : 0;
const tripsNear = (date, cur) => (S.data.trips || []).filter((tr) => tr.id === cur || !tr.done)
  .sort((a, b) => tripGap(date, a) - tripGap(date, b) || a.start_date.localeCompare(b.start_date));
function tripPicker(list, selected) {
  return `<div class="cg tripcg"><div class="cg-h">trip</div><div class="seg">
    ${list.map((tr) => `<button type="button" data-trip="${tr.id}" class="${selected === tr.id ? 'on' : ''}">${esc(tr.name)}</button>`).join('')}</div></div>`;
}
// trip types are the trips tab's categories; with none picked, a week or more reads as a big trip
const guessTripType = (x) => {
  const ts = catsFor('trips');
  if (!ts.length || !x.start_date) return null;
  const big = ts.find((c) => /big|long|far/i.test(c.name)), small = ts.find((c) => /small|short|near|weekend/i.test(c.name));
  return tripDays({ start_date: x.start_date, end_date: x.end_date || x.start_date }) >= 7 ? big || null : small || null;
};
const tripType = (x) => catById(x.category_id) || null;
const tripDays = (x) => Math.round((Date.parse(x.end_date) - Date.parse(x.start_date)) / 864e5) + 1;
const tripRate = (x) => (x.rating != null ? `<span class="rate r${x.rating}" title="${RATINGS[x.rating][1]}">${x.rating}</span>` : '');
function viewTrips() {
  const tr = S.trip && tripById(S.trip);
  // a trip shows for the period when any of it falls inside
  const trips = (S.data.trips || []).filter((x) => inPeriod(x.start_date) || inPeriod(x.end_date));
  if (!tr) {
    const card = (x) => {
      const rows = tripTx(x.id);
      const total = rows.filter((t) => t.status === 'confirmed').reduce((a, t) => a + t.amount, 0);
      const pend = rows.filter((t) => t.status === 'pending' || (t.trip_id && !t.trip_set)).length; // purchases or trip guesses to check
      return `<button class="tripcard ${x.done ? 'done' : ''}" data-act="trip" data-id="${x.id}">
        <span class="main"><span class="store">${esc(x.name)}</span><span class="sub">${tripDates(x)} · ${rows.length} purchase${rows.length === 1 ? '' : 's'}${pend ? ` · ${pend} to review` : ''}</span></span>
        <span class="amount num">${show(total)}</span>${tripRate(x)}</button>`;
    };
    // current and upcoming first, soonest at the top; trips that are over (or marked complete) below, latest first
    const past = (x) => x.done || x.end_date < today();
    const types = catsFor('trips');
    const totalOf = (list) => list.reduce((a, x) => a + tripTx(x.id).filter((t) => t.status === 'confirmed').reduce((b, t) => b + t.amount, 0), 0);
    const ofType = (id) => trips.filter((x) => (id === 'none' ? !tripType(x) : x.category_id === id));
    const chips = types.length ? `<div class="chips subtabs" role="tablist" aria-label="Trip types">
      <button class="chip ${S.cat == null ? 'on' : ''}" role="tab" aria-selected="${S.cat == null}" data-act="cat" data-c="">all<span class="amt num">${show(totalOf(trips))}</span></button>
      ${types.map((c) => `<button class="chip ${S.cat === c.id ? 'on' : ''}" role="tab" aria-selected="${S.cat === c.id}" data-act="cat" data-c="${c.id}">${esc(c.name)}<span class="amt num">${show(totalOf(ofType(c.id)))}</span></button>`).join('')}
      ${ofType('none').length ? `<button class="chip ${S.cat === 'none' ? 'on' : ''}" role="tab" aria-selected="${S.cat === 'none'}" data-act="cat" data-c="none">other<span class="amt num">${show(totalOf(ofType('none')))}</span></button>` : ''}
      <button class="chip add" data-act="addcat" data-tab="trips" aria-label="New trip type">+</button></div>` : '';
    const shownTrips = S.cat == null ? trips : ofType(S.cat);
    const ahead = shownTrips.filter((x) => !past(x)).sort((a, b) => a.start_date.localeCompare(b.start_date) || a.id - b.id);
    const before = shownTrips.filter(past).sort((a, b) => b.end_date.localeCompare(a.end_date) || b.id - a.id);
    const spent = (list) => list.reduce((a, x) => a + tripTx(x.id).filter((t) => t.status === 'confirmed').reduce((b, t) => b + t.amount, 0), 0);
    // two cards, headed like the months on other tabs
    const group = (label, list, fn = card) => (list.length ? `<div class="month-h"><span>${label}</span><span class="num">${spent(list) ? show(spent(list)) : ''}</span></div>
      <div class="trips">${list.map(fn).join('')}</div>` : '');
    // past trips: one line each (start month, length), a card per year
    const short = (x) => {
      const rows = tripTx(x.id), total = rows.filter((t) => t.status === 'confirmed').reduce((a, t) => a + t.amount, 0);
      const pend = rows.filter((t) => t.status === 'pending' || (t.trip_id && !t.trip_set)).length;
      return `<button class="tripcard short ${x.done ? 'done' : ''}" data-act="trip" data-id="${x.id}">
        <span class="main"><span class="store">${esc(x.name)}</span><span class="sub">${MONTHS[Number(x.start_date.slice(5, 7)) - 1]} · ${tripDays(x)}d${pend ? ` · <b class="rev">${pend} to review</b>` : ''}</span></span>
        <span class="amount num">${show(total)}</span>${tripRate(x)}</button>`;
    };
    const years = [...new Set(before.map((x) => x.start_date.slice(0, 4)))];
    const cards = group('upcoming', ahead) + years.map((y) => group(y, before.filter((x) => x.start_date.slice(0, 4) === y), short)).join('');
    const all = trips.reduce((a, x) => a + tripTx(x.id).filter((t) => t.status === 'confirmed').reduce((b, t) => b + t.amount, 0), 0);
    return `<div class="top"><h1>${esc(TRIPS_TAB.label)}</h1><div class="row-flex">${periodBar()}${roundToggle()}</div></div>
      ${trips.length ? `<div class="summary"><div class="total num">${show(all)}<small>${TRIPS_TAB.hint ? esc(TRIPS_TAB.hint) + ' · ' : ''}across ${trips.length} trip${trips.length === 1 ? '' : 's'}</small></div>${(() => { const w = worthPct(trips.flatMap((x) => tripTx(x.id))); return w == null ? '' : `<div class="worth">${worthPill(w, true)}<small>worth it</small></div>`; })()}</div>` : ''}
      ${chips}
      ${insightsBox('trips')}
      ${cards}
      <button class="btn ghost newtrip" data-act="newtrip">+ New trip</button>
      ${trips.length ? '' : '<div class="empty">Add a trip with its dates. Flights, hotels and spending clearly from that place are suggested for it, and you can add or take off anything else.</div>'}`;
  }
  const rows = tripTx(tr.id);
  const confirmed = rows.filter((t) => t.status === 'confirmed');
  const total = confirmed.reduce((a, t) => a + t.amount, 0);
  const pendingAmt = rows.filter((t) => t.status === 'pending').reduce((a, t) => a + t.amount, 0);
  const days = tripDays(tr);
  const byCat = new Map();
  for (const t of confirmed) byCat.set(t.category_id, (byCat.get(t.category_id) || 0) + t.amount);
  const cats = [...byCat].sort((a, b) => b[1] - a[1]);
  const list = [...rows].sort((a, b) => a.date.localeCompare(b.date) || a.id - b.id);
  return `<button class="linkbtn back" data-act="trip" data-id="">‹ all trips</button>
    <div class="top"><h1>${esc(tr.name)}</h1><div class="row-flex">${selectBtn()}<button class="linkbtn" data-act="tripdone" data-id="${tr.id}">${tr.done ? 'reopen' : '✓ complete'}</button><button class="linkbtn" data-act="edittrip" data-id="${tr.id}">edit</button></div></div>
    <div class="summary">
      <div class="total num">${show(total)}<small>${tripDates(tr)}${pendingAmt ? ` · +${show(pendingAmt)} to review` : ''}</small></div>
      <div class="worth">per day<b class="num">${show(Math.round(total / days))}</b></div>
    </div>
    <div class="seg rating rate1 triprate" role="group" aria-label="the trip overall">${RATINGS.map(([v, l]) => `<button type="button" data-act="triprate" data-id="${tr.id}" data-v="${v}" class="r${v} ${String(tr.rating) === v ? 'on' : ''}">${l}</button>`).join('')}</div>
    ${cats.length ? `<div class="chips">${cats.map(([id, amt]) => `<span class="chip">${esc(catById(id)?.name || 'other')}<span class="amt num">${show(amt)}</span></span>`).join('')}</div>` : ''}
    ${acceptBanner(rows)}
    ${list.length ? `<div class="list">${list.map((t) => rowHtml(t, true)).join('')}</div>`
      : '<div class="empty">Nothing on this trip yet. Purchases that clearly belong to it (a flight, a hotel, a place there) are added by what was bought, not by date; to add anything else, open it and pick this trip.</div>'}`;
}
// money in: just its category
function openIncomeSheet(r) {
  const root = $('#sheet-root');
  const cs = catsFor('income');
  let refund = isRefundCat(catById(r.category_id));
  const g = incGuess(r);
  const draw = () => {
    root.innerHTML = `<div class="scrim ${keepScroll(root)}" data-act="close"><div class="sheet ${keepScroll.again}" role="dialog" aria-modal="true">
    <div class="grab"></div><button type="button" class="sheet-x" data-act="close" aria-label="Close">×</button>
    <h2>${esc(r.item || r.store || r.raw || 'Deposit')}</h2>
    <div class="sub">${shortDate(r.date)} · ${show(r.amount)}${r.raw && r.raw !== r.store ? ` · ${esc(r.raw)}` : ''}</div>
    ${cs.length ? `<div class="cg"><div class="cg-h">category</div><div class="seg">
      <button type="button" data-cat="" class="${catById(r.category_id) || refund ? '' : 'on'}">none</button>
      ${cs.map((c) => `<button type="button" data-cat="${c.id}" class="${(refund ? isRefundCat(c) : r.category_id === c.id) ? 'on' : ''}">${esc(c.name)}</button>`).join('')}</div></div>`
      : '<div class="empty">Add a category with “+ category” first.</div>'}
    ${refund ? `<div class="cg-h refund-h">takes it off which spending?${g?.refund ? ` <span class="muted">(${esc(g.cat.name)} like other ${esc(r.store || 'purchases')})</span>` : ''}</div>${catPicker(g?.refund ? g.cat.id : null)}` : ''}
  </div></div>`;
  };
  draw();
  const close = () => { root.innerHTML = ''; root.onclick = null; };
  root.onclick = async (e) => {
    const b = e.target.closest('button, .scrim');
    if (!b) return;
    if (b.classList.contains('scrim') && e.target !== b) return;
    if (b.dataset.act === 'close') return close();
    if (b.dataset.newcat) { const c = await newCategory(b.dataset.newcat).catch((err) => { toast(err.message); return null; }); if (!c) return; b.dataset.cat = c.id; }
    if (b.dataset.cat == null) return;
    const c = catById(Number(b.dataset.cat)) || null;
    // a refund: tag where it came off first (it stays here as a refund until then)
    if (isRefundCat(c) && !refund) { refund = true; try { await api('/tx/' + r.id, { method: 'PATCH', body: { category_id: c.id } }); r.category_id = c.id; } catch (err) { toast(err.message); } return draw(); }
    close();
    try { await setIncCat(r, c); if (c && c.tab !== 'income') toast(`Refund · takes ${show(r.amount)} off ${c.name}`); }
    catch (err) { toast(err.message); }
  };
}
function openTripSheet(tr) {
  const root = $('#sheet-root');
  root.innerHTML = `<div class="scrim ${keepScroll(root)}" data-act="close"><div class="sheet ${keepScroll.again}" role="dialog" aria-modal="true">
    <div class="grab"></div><button type="button" class="sheet-x" data-act="close" aria-label="Close">×</button>
    <h2>${tr ? 'Edit trip' : 'New trip'}</h2>
    <input class="input" id="t-name" value="${esc(tr?.name || '')}" placeholder="where? (Lisbon, Tahoe…)" aria-label="trip name">
    <div class="grid2">
      <div><label class="f">start</label>${dayInput('t-start', tr?.start_date || today())}</div>
      <div><label class="f">end</label>${dayInput('t-end', tr?.end_date || '')}</div>
    </div>
    <div class="cg"><div class="cg-h">type</div><div class="seg" id="t-type">${catsFor('trips').map((c) => `<button type="button" data-ttype="${c.id}" class="${tr?.category_id === c.id || (!tr && typeof S.cat === 'number' && S.cat === c.id) ? 'on' : ''}">${esc(c.name)}</button>`).join('')}<button type="button" data-newcat="trips" class="newcat" aria-label="New trip type">+</button></div></div>
    <div class="actions">
      <button class="btn" data-act="save">${tr ? 'Save' : 'Add trip'}</button>
      ${tr ? '<button class="btn danger" data-act="delete">Delete</button>' : ''}
    </div>
  </div></div>`;
  setTimeout(() => $('#t-name')?.focus(), 50);
  const close = () => { root.innerHTML = ''; root.onclick = null; };
  root.onclick = async (e) => {
    const b = e.target.closest('button, .scrim');
    if (!b) return;
    if (b.classList.contains('scrim') && e.target !== b) return;
    if (b.dataset.act === 'close') return close();
    if (b.dataset.ttype) { const on = b.classList.contains('on'); $('#t-type').querySelectorAll('[data-ttype]').forEach((x) => x.classList.remove('on')); if (!on) b.classList.add('on'); return; }
    if (b.dataset.newcat) {
      const c = await newCategory('trips').catch((err) => { toast(err.message); return null; });
      if (c) { $('#t-type').querySelectorAll('[data-ttype]').forEach((x) => x.classList.remove('on')); b.insertAdjacentHTML('beforebegin', `<button type="button" data-ttype="${c.id}" class="on">${esc(c.name)}</button>`); }
      return;
    }
    try {
      if (b.dataset.act === 'save') {
        const sd = parseDay($('#t-start').value), ed = parseDay($('#t-end').value);
        if (sd === null || ed === null) return toast('Dates should look like 11/3/2026');
        const picked = Number($('#t-type [data-ttype].on')?.dataset.ttype) || null;
        const body = { name: $('#t-name').value.trim(), start_date: sd, end_date: ed || sd };
        body.category_id = picked || guessTripType(body)?.id || null;
        if (!body.name) return toast('Give it a name');
        if (!body.start_date) return toast('Add a start date');
        if (body.end_date < body.start_date) return toast('End is before start');
        if (tr) await api('/trips/' + tr.id, { method: 'PATCH', body });
        else { const r = await api('/trips', { body }); S.trip = r.id; }
        toast(tr ? 'Saved' : 'Trip added');
      } else if (b.dataset.act === 'delete') {
        if (!confirm(`Delete "${tr.name}"? Its purchases stay, they just won't be on a trip.`)) return;
        await api('/trips/' + tr.id, { method: 'DELETE' }); S.trip = null; toast('Deleted');
      } else return;
      close(); await load();
      runGuess(); // the AI looks for purchases that belong on the trip by what was bought
    } catch (err) { toast(err.message); }
  };
}

// trips shows in the menu only while it's hidden from the bar
const inMenu = (v) => (ALL_TABS.some((t) => t.id === v) ? !tabFocus(v) : MENU_VIEWS.includes(v));
// ---------- views ----------
function render() {
  if (!S.data) return;
  const pending = S.data.transactions.filter((t) => t.status === 'pending');
  const toReview = pending.length + incToReview().length;
  const body = S.view === 'settings' ? viewSettings() : S.view === 'trips' ? viewTrips() : S.view === 'all' ? viewAll() : S.view === 'home' ? viewHome() : S.view === 'income' ? viewIncome() : viewTab(S.view);
  $('#app').innerHTML = `
    <div class="wrap">${body}</div>
    ${S.view === 'settings' || S.view === 'income' || (S.view === 'trips' && !(S.trip && tripById(S.trip))) ? '' : S.sel ? selectBar() : '<button class="fab" data-act="new" aria-label="Log a purchase">+</button>'}
    <nav class="tabs"><div class="in">
      <button data-act="view" data-v="home" class="${S.view === 'home' ? 'on' : ''}"><span class="ic">${HOME_IC}</span>home</button>
      ${ALL_TABS.filter((t) => tabFocus(t.id)).map((t) => `<button data-act="view" data-v="${t.id}" class="${S.view === t.id ? 'on' : ''}"><span class="ic">${t.ic}</span>${esc(t.label)}</button>`).join('')}
      <button data-act="view" data-v="settings" class="${S.view === 'settings' ? 'on' : ''}"><span class="ic">${GEAR_IC}</span>settings</button>
      <button data-act="menu" class="${inMenu(S.view) || S.menu ? 'on' : ''}" aria-expanded="${!!S.menu}"><span class="ic">☰</span>${inMenu(S.view) ? esc(MENU_LABELS[S.view] && !ALL_TABS.some((t) => t.id === S.view) ? MENU_LABELS[S.view] : tabMeta(S.view).label) : 'more'}${toReview ? `<span class="badge">${toReview}</span>` : ''}</button>
    </div></nav>
    ${S.menu ? `<div class="menu-scrim" data-act="menuclose"></div><div class="menupop" role="menu">
      <button data-act="view" data-v="all" class="${S.view === 'all' ? 'on' : ''}"><span class="ic">≡</span>all spending${toReview ? `<span class="cnt">${toReview}</span>` : ''}</button>
      ${ALL_TABS.filter((t) => !tabFocus(t.id)).map((t) => `<button data-act="view" data-v="${t.id}" class="${S.view === t.id ? 'on' : ''}"><span class="ic">${t.ic}</span>${esc(t.label)}</button>`).join('')}
    </div>` : ''}`;
  const sa = $('[data-act=selall]');
  if (sa) { const ids = visibleIds(); sa.textContent = ids.length && ids.every((id) => S.sel.has(id)) ? 'none' : 'all'; }
  // keep the picked subtab in view when the bar scrolls sideways
  const on = $('.subtabs .chip.on'), bar = on?.parentElement;
  if (on && (on.offsetLeft < bar.scrollLeft || on.offsetLeft + on.offsetWidth > bar.scrollLeft + bar.clientWidth)) bar.scrollLeft = on.offsetLeft - 16;
}

const MODES = [['month', 'month'], ['3mo', '3 months'], ['year', 'year'], ['all', 'all time']];
function periodBar() {
  // the ‹ period › stepper, with month / 3 months / year / all time as a dropdown beside it
  const pick = `<select class="modepick" data-act="modepick" aria-label="Period">${MODES.map(([v, l]) => `<option value="${v}" ${S.mode === v ? 'selected' : ''}>${l}</option>`).join('')}</select>`;
  if (S.mode === 'all') return `<div class="period">${pick}</div>`;
  return `<div class="period"><button data-act="step" data-d="-1" aria-label="Previous">‹</button>
      <span class="label">${periodLabel()}</span>
      <button data-act="step" data-d="1" aria-label="Next">›</button>${pick}</div>`;
}

// ---------- ai insights (top of each spending tab) ----------
// The page sends a compact summary of the tab for the period; the worker asks the AI for bullets and
// keeps the answer until the numbers change. Collapsing the card is remembered in this browser.
const RATE_WORD = ['regret', 'meh', 'good', 'worth it'];
const usd = (c) => { const v = Math.abs(c / 100), step = v < 20 ? 1 : v < 100 ? 5 : v < 1000 ? 10 : v < 10000 ? 50 : 100; return '$' + (Math.round(v / step) * step).toLocaleString(); };
// a work trip is paid back by the company, so it's left out of insights
const reimbursed = (t) => (t.trip_id && /\bwork\b/i.test(tripById(t.trip_id)?.name || '')) || /work trip/i.test(`${t.item || ''} ${t.note || ''}`);
// the filters on screen (category chip, $20+ only); insights follow them
const insFilter = (tab) => (tab === 'trips' ? (t) => true : (t) => (S.cat == null || (S.cat === 'none' ? t.category_id == null : t.category_id === S.cat)) && (!S.min20 || t.amount >= 2000));
const insKey = (tab) => `${tab}|${S.mode}|${S.y}|${S.m}${tab === 'trips' ? '' : `|${S.cat ?? ''}|${S.min20 ? 1 : 0}`}`;
function insightSummary(tab) {
  const P = prevPeriod();
  const f = insFilter(tab);
  const tx = S.data.transactions.filter((t) => t.status === 'confirmed' && !outOfLog(t) && !reimbursed(t) && f(t) && (tab === 'trips' ? onTrip(t) : t.tab === tab && !onTrip(t)));
  const now = tx.filter((t) => amt(t) > 0), before = P ? tx.filter((t) => amtIn(t, S.mode, P.y, P.m) > 0) : [];
  if (!now.length) return null;
  const sum = (rows, f) => rows.reduce((a, t) => a + f(t), 0);
  const prevAmt = (t) => (P ? amtIn(t, S.mode, P.y, P.m) : 0);
  const name = (t) => `${t.store || t.raw || '?'}${t.item ? ` (${t.item})` : ''}`;
  const groups = tab === 'trips'
    ? (S.data.trips || []).filter((x) => !/\bwork\b/i.test(x.name)).map((x) => ({ n: x.name, f: (t) => t.trip_id === x.id }))
    : [...catsFor(tab).map((c) => ({ n: c.name, f: (t) => t.category_id === c.id })), { n: 'uncategorized', f: (t) => t.category_id == null || !catById(t.category_id) }];
  const sat = (rows) => {
    const hi = sum(rows.filter((t) => t.rating >= 2), amt), lo = sum(rows.filter((t) => t.rating != null && t.rating <= 1), amt), un = sum(rows.filter((t) => t.rating == null), amt);
    return [hi && `${usd(hi)} happy`, lo && `${usd(lo)} regret/meh`, un && `${usd(un)} unrated`].filter(Boolean).join(', ');
  };
  const L = [];
  L.push(`Tab: ${tabMeta(tab).label}${tabMeta(tab).hint ? ` (${tabMeta(tab).hint})` : ''}. Period: ${periodLabel()}${P ? `, compared with ${P.label}` : ''}.`);
  if (tab !== 'trips' && (S.cat != null || S.min20)) L.push(`Looking only at ${S.cat == null ? 'all categories' : S.cat === 'none' ? 'uncategorized purchases' : `the ${catById(S.cat)?.name} category`}${S.min20 ? ', purchases of $20 or more' : ''}.`);
  L.push('Amounts are rounded.');
  L.push(`Total: ${usd(sum(now, amt))} over ${now.length} purchases${P ? `; previous period ${usd(sum(before, prevAmt))} over ${before.length}` : ''}.`);
  L.push(`By ${tab === 'trips' ? 'trip' : 'category'} (now${P ? ' | before' : ''} | purchases now | how it felt):`);
  for (const g of groups) {
    const a = now.filter(g.f), b = before.filter(g.f);
    if (a.length || b.length) L.push(`- ${g.n}: ${usd(sum(a, amt))}${P ? ` | ${usd(sum(b, prevAmt))}` : ''} | ${a.length} | ${sat(a) || 'nothing now'}`);
  }
  const rated = now.filter((t) => t.rating != null);
  if (rated.length) {
    L.push(`Ratings (0 regret, 1 meh, 2 good, 3 worth it) on ${rated.length} of ${now.length} purchases: ${RATE_WORD.map((w, r) => `${w} ${usd(sum(rated.filter((t) => t.rating === r), amt))}`).join(', ')}.`);
    const low = rated.filter((t) => t.rating <= 1).sort((a, b) => amt(b) - amt(a)).slice(0, 6);
    if (low.length) L.push(`Rated regret or meh (where savings come from): ${low.map((t) => `${name(t)} ${usd(amt(t))} (${RATE_WORD[t.rating]})`).join('; ')}.`);
    const high = rated.filter((t) => t.rating >= 2).sort((a, b) => amt(b) - amt(a)).slice(0, 5);
    if (high.length) L.push(`Rated good or worth it (money well spent, not to cut): ${high.map((t) => `${name(t)} ${usd(amt(t))} (${RATE_WORD[t.rating]})`).join('; ')}.`);
  } else L.push('No purchases rated yet.');
  const stores = new Map();
  for (const t of now) { const k = (t.store || t.raw || '?').toLowerCase(); const v = stores.get(k) || { n: t.store || t.raw, c: 0, a: 0, b: 0, rows: [] }; v.c++; v.a += amt(t); v.rows.push(t); stores.set(k, v); }
  for (const t of before) { const v = stores.get((t.store || t.raw || '?').toLowerCase()); if (v) v.b += prevAmt(t); }
  // every notable store with how it felt, so stores in the same category can be compared
  const cat1 = (v) => { const c = catById(v.rows[0].category_id); return c && v.rows.every((t) => t.category_id === v.rows[0].category_id) ? ` in ${c.name}` : ''; };
  const top = [...stores.values()].sort((a, b) => b.a - a.a).slice(0, 10);
  // what was bought there, with how each felt: the AI should name the items, not just the store
  const items = (rows) => [...rows].sort((a, b) => amt(b) - amt(a)).filter((t) => t.item).slice(0, 5).map((t) => `${t.item}${t.rating != null ? ` (${RATE_WORD[t.rating]})` : ''}`).join(', ');
  if (top.length) L.push(`Stores (purchases, spend${P ? ', before' : ''}, how it felt, items):\n${top.map((v) => `- ${v.n}${cat1(v)}: ${v.c}x ${usd(v.a)}${P ? `, before ${usd(v.b)}` : ''} [${sat(v.rows)}]${items(v.rows) ? ` items: ${items(v.rows)}` : ''}`).join('\n')}`);
  const byKey = (f) => { const m = new Map(); for (const t of now) { const k = f(t); const v = m.get(k) || { a: 0, c: 0, items: [] }; v.a += amt(t); v.c++; v.items.push(t); m.set(k, v); } return m; };
  if (S.mode === 'month') {
    const wk = byKey((t) => Math.min(4, Math.floor((Number(t.date.slice(8, 10)) - 1) / 7)));
    L.push(`By week: ${[0, 1, 2, 3, 4].filter((w) => w < 4 || wk.has(4)).map((w) => `${MONTHS[S.m].toLowerCase()} ${w * 7 + 1}-${w === 4 ? 'end' : w * 7 + 7} ${usd(wk.get(w)?.a || 0)} (${wk.get(w)?.c || 0})`).join('; ')}.`);
  } else if (S.mode === 'year' || S.mode === '3mo') {
    const mo = byKey((t) => mIdx(t.date));
    L.push(`By month: ${[...mo].sort((a, b) => a[0] - b[0]).map(([m, v]) => `${MONTHS[m % 12]} ${usd(v.a)} (${v.c})`).join('; ')}.`);
  }
  const days = [...byKey((t) => t.date)].sort((a, b) => b[1].a - a[1].a).slice(0, 4).filter(([, v]) => v.a > 0);
  if (days.length) L.push(`Biggest days: ${days.map(([d, v]) => `${['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'][new Date(d + 'T12:00').getDay()]} ${shortDate(d)} ${usd(v.a)} (${v.items.slice(0, 3).map((t) => t.item || t.store || t.raw).join(', ')})`).join('; ')}.`);
  const wkend = now.filter((t) => [0, 6].includes(new Date(t.date + 'T12:00').getDay()));
  L.push(`Weekends: ${usd(sum(wkend, amt))} over ${wkend.length} purchases; weekdays ${usd(sum(now, amt) - sum(wkend, amt))} over ${now.length - wkend.length}.`);
  const big = [...now].sort((a, b) => amt(b) - amt(a)).slice(0, 10);
  L.push(`Biggest purchases: ${big.map((t) => `${shortDate(t.date)} ${name(t)} ${usd(amt(t))}${t.category_id && catById(t.category_id) ? ` [${catById(t.category_id).name}]` : ''}${t.rating != null ? ` rated ${RATE_WORD[t.rating]}` : ''}`).join('; ')}.`);
  return L.join('\n');
}
const strHash = (x) => { let h = 5381; for (let i = 0; i < x.length; i++) h = ((h << 5) + h + x.charCodeAt(i)) | 0; return (h >>> 0).toString(36); };
const insFold = () => localStorage.insFold === '1';
// savings read as an opportunity: the amount is green in the headline (added to it if the AI left it out)
function insLine(b) {
  const amt = b.save ? '$' + Number(b.save).toLocaleString() : '';
  const green = (x) => (amt ? esc(x).split(esc(amt)).join(`<span class="ins-save">${esc(amt)}</span>`) : esc(x));
  const inHead = amt && b.h.includes(amt);
  return `<b>${green(b.h)}${amt && !inHead ? `, <span class="ins-save">save about ${esc(amt)}</span>` : ''}.</b> ${esc(b.t)}`;
}
// thumbs up / down on each insight; the worker keeps the votes and shows them to the AI next time
const insVotes = () => { try { return JSON.parse(localStorage.insVotes || '{}'); } catch { return {}; } };
const THUMB = '<svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true"><path d="M7 10v11"/><path d="M15 5.9 14 10h5.8a2 2 0 0 1 1.9 2.6l-2.3 8a2 2 0 0 1-1.9 1.4H4a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2h2.8a2 2 0 0 0 1.8-1.1L12 2a3.1 3.1 0 0 1 3 3.9Z"/></svg>';
const insVoteBtns = (key, i, b) => {
  const v = insVotes()[b.h] || 0;
  return `<span class="ins-vote"><button class="up ${v === 1 ? 'on' : ''}" data-act="insvote" data-key="${esc(key)}" data-i="${i}" data-v="1" aria-pressed="${v === 1}" aria-label="Helpful">${THUMB}</button><button class="down ${v === -1 ? 'on' : ''}" data-act="insvote" data-key="${esc(key)}" data-i="${i}" data-v="-1" aria-pressed="${v === -1}" aria-label="Not helpful">${THUMB}</button></span>`;
};
function insightsBox(tab) {
  const summary = insightSummary(tab);
  if (!summary) return '';
  const key = insKey(tab), hash = strHash(summary);
  S.ins = S.ins || {};
  const c = S.ins[key];
  if (!insFold() && (!c || (c.hash !== hash && !c.loading))) fetchInsights(tab, key, hash, summary, false);
  const body = insFold() ? '' : !c || c.loading ? '<div class="ins-wait">reading your spending…</div>'
    : c.error ? `<div class="ins-wait">${esc(c.error)}</div>`
    : `<ul>${c.bullets.map((b, i) => `<li>${typeof b === 'string' ? esc(b) : insLine(b)}${typeof b === 'string' ? '' : insVoteBtns(key, i, b)}</li>`).join('')}</ul>`;
  return `<div class="insights ${insFold() ? 'folded' : ''}">
    <div class="ins-h"><button class="ins-t" data-act="insfold" aria-expanded="${!insFold()}">✦ insights <span class="caret">${insFold() ? '▸' : '▾'}</span></button>
    ${insFold() || !c || c.loading ? '' : `<button class="ins-r" data-act="insrefresh" data-tab="${tab}" aria-label="Refresh insights">↻</button>`}</div>${body}</div>`;
}
async function fetchInsights(tab, key, hash, summary, force) {
  S.ins[key] = { ...(S.ins[key] || {}), loading: true, hash };
  try {
    const r = await api('/insights', { body: { tab, period: key.slice(tab.length + 1), hash, summary, force } });
    S.ins[key] = { hash, bullets: r.bullets || [] };
    if (!S.ins[key].bullets.length) S.ins[key] = { hash, error: 'No insights yet.' };
  } catch (e) { S.ins[key] = { hash, error: 'Insights are unavailable right now.' }; }
  render();
}

// worth it: of the money on rated purchases, the share rated good or worth it (2-3); unrated ones don't count
function worthPct(rows) {
  const rated = rows.filter((t) => t.rating != null && t.status === 'confirmed' && amt(t) > 0);
  const all = rated.reduce((a, t) => a + amt(t), 0);
  return all ? Math.round((rated.filter((t) => t.rating >= 2).reduce((a, t) => a + amt(t), 0) / all) * 100) : null;
}
// a solid pill like the 0-3 circles: green 80%+, yellow 60%+, red below
const worthPill = (pct, big = false) => (pct == null ? ''
  : `<span class="wpill ${pct >= 80 ? 'wg' : pct >= 60 ? 'wy' : 'wr'} ${big ? 'big' : ''}" title="worth it: share of rated spending rated good or worth it">${pct}%</span>`);

function viewTab(tab) {
  const meta = TABS.find((t) => t.id === tab);
  const inTab = S.data.transactions.filter((t) => t.tab === tab && inView(t) && !outOfLog(t));
  const all = inTab.filter((t) => !hiddenCat(t));
  const confirmed = all.filter((t) => t.status === 'confirmed' && !onTrip(t));
  const pendingAmt = all.filter((t) => t.status === 'pending' && !onTrip(t)).reduce((a, t) => a + amt(t), 0);
  const total = confirmed.reduce((a, t) => a + amt(t), 0);
  const tripAmt = all.filter((t) => t.status === 'confirmed' && onTrip(t)).reduce((a, t) => a + amt(t), 0);
  const hiddenAmt = inTab.filter((t) => t.status === 'confirmed' && hiddenCat(t)).reduce((a, t) => a + amt(t), 0);

  const byCat = new Map();
  for (const t of confirmed) byCat.set(t.category_id, (byCat.get(t.category_id) || 0) + amt(t));
  const list = S.cat == null ? all : all.filter((t) => (S.cat === 'none' ? t.category_id == null : t.category_id === S.cat));
  const shown = S.min20 ? list.filter((t) => t.amount >= 2000) : list;

  return `
    <div class="top"><h1>${esc(meta.label)}</h1><div class="row-flex">${periodBar()}${selectBtn()}</div></div>
    <div class="summary">
      ${(() => { const w = worthPct(confirmed); return w == null ? '' : `<div class="worth">${worthPill(w, true)}<small>worth it</small></div>`; })()}
      <div class="total num">${show(total)}<small>${esc(meta.hint)}${pendingAmt ? ` · +${show(pendingAmt)} to review` : ''}${hiddenAmt ? ` · ${show(hiddenAmt)} hidden` : ''}${tripAmt ? ` · ${show(tripAmt)} on trips` : ''}</small></div>
    </div>
    <div class="chips subtabs" role="tablist" aria-label="Categories">
      <button class="chip ${S.cat == null ? 'on' : ''}" role="tab" aria-selected="${S.cat == null}" data-act="cat" data-c="">all<span class="amt num">${show(total)}</span></button>
      ${catsFor(tab).map((c) => `<button class="chip ${S.cat === c.id ? 'on' : ''}" role="tab" aria-selected="${S.cat === c.id}" data-act="cat" data-c="${c.id}">${esc(c.name)}<span class="amt num">${show(byCat.get(c.id) || 0)}</span></button>`).join('')}
      ${byCat.has(null) ? `<button class="chip ${S.cat === 'none' ? 'on' : ''}" role="tab" aria-selected="${S.cat === 'none'}" data-act="cat" data-c="none">other<span class="amt num">${show(byCat.get(null))}</span></button>` : ''}
      <button class="chip add" data-act="addcat" data-tab="${tab}" aria-label="New category">+</button>
    </div>
    ${insightsBox(tab)}
    ${acceptBanner(shown)}
    ${list.length ? sortBar() : ''}
    ${list.length ? (shown.length ? sortedList(shown) : '<div class="empty">Nothing $20 or more here.</div>') : `<div class="empty">Nothing here for ${periodLabel()}.<br>Tap + to log something, or connect your bank in settings.</div>`}`;
}

// ---------- home: money in, money out, and the target areas ----------
// Money in leaves out card payments and moves between your own accounts: credits that read like a
// payment or transfer, and anything credited to a card (an account with a balance owed).
const NOT_INCOME = /payment|autopay|thank you|transfer|xfer|\bpmt\b|epay|from (sav|chk|checking|savings)/i;
const isIncome = (r) => !NOT_INCOME.test(`${r.raw} ${r.store}`) && !(r.acct_balance != null && r.acct_balance < 0);
// money back tagged with a spending category has moved to spending (as a refund), so it isn't income
const movedToSpending = (r) => { const c = catById(r.category_id); return !!c && c.tab !== 'income'; };
const incomeRows = () => (S.data.incoming || []).filter((r) => isIncome(r) && !movedToSpending(r)).map((r) => (r.tab ? r : Object.assign(r, { tab: 'income', paid: r.amount })));
const incById = (id) => incomeRows().find((r) => r.id === id);
// a purchase or a deposit, by id (rows on the income tab are deposits)
const rowById = (id) => S.data.transactions.find((t) => t.id === id) || incById(id);
const isRefundCat = (c) => !!c && c.tab === 'income' && /refund|return/i.test(c.name);
const nameKey = (r) => String(r.store || r.raw || '').toLowerCase().replace(/[^a-z]+/g, ' ').trim();
// Guesses for deposits, shown like purchase guesses until you accept them: an income category from earlier
// deposits by the same name, and for a refund, the spending category of purchases from that store.
function incGuess(r) {
  const k = nameKey(r);
  if (!k || r.no_guess) return null;
  const c = catById(r.category_id);
  if (isRefundCat(c)) {
    const buy = S.data.transactions.find((t) => t.status === 'confirmed' && t.paid > 0 && catById(t.category_id) && nameKey(t) === k);
    return buy ? { cat: catById(buy.category_id), refund: true } : null;
  }
  if (c) return null;
  const twin = (S.data.incoming || []).find((x) => x !== r && catById(x.category_id)?.tab === 'income' && nameKey(x) === k);
  return twin ? { cat: catById(twin.category_id) } : null;
}
// a deposit, laid out like a purchase row: tap to pick its category, double-tap the name to rename it
const incRow = (t) => {
  const c = catById(t.category_id), g = incGuess(t);
  const tag = g ? `<span class="tag guess">${g.refund ? 'refund · ' : ''}${esc(g.cat.name)}?</span>`
    : isRefundCat(c) ? `<span class="tag e${c.id % 8}">${esc(c.name)}</span><span class="tag guess">which spending?</span>`
    : c ? `<span class="tag e${c.id % 8}">${esc(c.name)}</span>` : '<span class="tag guess">needs a category</span>';
  const title = t.item || t.store || t.raw || '—';
  const sub = t.item ? t.store || t.raw : '';
  return `<button class="row ${g || !c ? 'pending' : ''} ${S.focus === t.id ? 'kfocus' : ''}" data-act="open" data-id="${t.id}">
    <span class="d num">${shortDate(t.date)}</span>
    <span class="main"><div class="store">${esc(title)}</div><div class="sub">${tag}${esc(sub)}</div></span>
    <span class="right"><span class="amount num">${show(t.amount)}</span>${g ? `<span class="confirm" data-act="confirm" data-id="${t.id}" role="button" aria-label="Accept">✓</span>` : '<span class="rate ghost" aria-hidden="true"></span>'}</span>
  </button>`;
};
// accept a deposit's guess: an income category, or for a refund, moving it to that spending category
async function acceptInc(r) {
  const g = incGuess(r);
  if (!g) return openIncomeSheet(r);
  await setIncCat(r, g.cat);
  toast(g.refund ? `Refund · takes ${show(r.amount)} off ${g.cat.name}` : `Saved · ${g.cat.name}`);
}
async function setIncCat(r, c) {
  const body = !c ? { category_id: null } : c.tab === 'income' ? { category_id: c.id } : { category_id: c.id, tab: c.tab, status: 'confirmed' };
  await api('/tx/' + r.id, { method: 'PATCH', body });
  await load();
}
// accept or reject every guess among the deposits on screen
function incBanner(rows) {
  const ids = rows.filter((r) => incGuess(r)).map((r) => r.id);
  return ids.length ? `<div class="banner"><span><b>${ids.length}</b> deposit${ids.length === 1 ? ' has' : 's have'} a guess</span><span class="banner-btns"><button class="btn small ghost" data-act="rejectall" data-ids="${ids.join(',')}">Reject all</button><button class="btn small" data-act="incacceptall" data-ids="${ids.join(',')}">Accept all</button></span></div>` : '';
}
// deposits still to sort: no income category yet
const incToReview = () => incomeRows().filter((r) => !catById(r.category_id));
function viewIncome() {
  const meta = INCOME_TAB;
  const all = incomeRows().filter(inView);
  const total = all.reduce((a, t) => a + amt(t), 0);
  const byCat = new Map();
  for (const t of all) { const k = catById(t.category_id) ? t.category_id : null; byCat.set(k, (byCat.get(k) || 0) + amt(t)); }
  const list = S.cat == null ? all : all.filter((t) => (S.cat === 'none' ? !catById(t.category_id) : t.category_id === S.cat));
  const cs = catsFor('income');
  const row = incRow;
  const incSort = S.sort === 'cost' ? 'cost' : 'new';
  return `
    <div class="top"><h1>${esc(meta.label)}</h1><div class="row-flex">${periodBar()}</div></div>
    <div class="summary"><div class="total num">${show(total)}<small>${esc(meta.hint)}${meta.hint ? ' · ' : ''}${all.length} deposit${all.length === 1 ? '' : 's'}</small></div></div>
    <div class="chips subtabs" role="tablist" aria-label="Categories">
      <button class="chip ${S.cat == null ? 'on' : ''}" role="tab" aria-selected="${S.cat == null}" data-act="cat" data-c="">all<span class="amt num">${show(total)}</span></button>
      ${cs.map((c) => `<button class="chip ${S.cat === c.id ? 'on' : ''}" role="tab" aria-selected="${S.cat === c.id}" data-act="cat" data-c="${c.id}">${esc(c.name)}<span class="amt num">${show(byCat.get(c.id) || 0)}</span></button>`).join('')}
      ${byCat.has(null) && cs.length ? `<button class="chip ${S.cat === 'none' ? 'on' : ''}" role="tab" aria-selected="${S.cat === 'none'}" data-act="cat" data-c="none">other<span class="amt num">${show(byCat.get(null))}</span></button>` : ''}
      <button class="chip add" data-act="addcat" data-tab="income" aria-label="New category">+</button>
    </div>
    ${incBanner(list)}
    ${list.length ? `${sortBar(INC_SORTS, incSort)}<div class="list">${[...list].sort((a, b) => (incSort === 'cost' ? Math.abs(b.amount) - Math.abs(a.amount) : 0) || b.date.localeCompare(a.date) || b.id - a.id).map(row).join('')}</div>`
      : `<div class="empty">Nothing came in for ${periodLabel()}.<br>Deposits from your bank show up here. Card payments and moves between your own accounts are left out.</div>`}`;
}
// home: which tabs show their categories. Saved in this browser so it sticks between visits.
const homeFold = () => { try { return JSON.parse(localStorage.homeFold || '{}'); } catch { return {}; } };
const homeOpen = (id) => { const f = homeFold(); return id in f ? !!f[id] : tabFocus(id); };

function viewHome() {
  const P = prevPeriod();
  const inRows = incomeRows().filter(inView);
  const totalIn = inRows.reduce((a, r) => a + amt(r), 0);
  const spent = S.data.transactions.filter((t) => t.status === 'confirmed' && !outOfLog(t));
  const out = spent.reduce((a, t) => a + amt(t), 0);
  const pendingAmt = S.data.transactions.filter((t) => t.status === 'pending').reduce((a, t) => a + amt(t), 0);
  const tabRows = (id) => (id === 'income' ? incomeRows() : spent.filter((t) => (id === 'trips' ? onTrip(t) : t.tab === id && !onTrip(t))));
  const sums = (rows) => ({ now: rows.reduce((a, t) => a + amt(t), 0), before: P ? rows.reduce((a, t) => a + amtIn(t, S.mode, P.y, P.m), 0) : null });
  // every tab in the saved order, broken down by its categories (trips: by trip); parts with nothing now or before are left out
  const tRows = ALL_TABS.map((x) => {
    const rows = tabRows(x.id);
    const typeOf = (t) => tripType(tripById(t.trip_id) || {});
    const parts = (x.id === 'trips' && catsFor('trips').length
      ? [...catsFor('trips').map((c) => ({ name: c.name, act: `data-act="gocat" data-id="${c.id}"`, w: worthPct(rows.filter((t) => typeOf(t)?.id === c.id)), ...sums(rows.filter((t) => typeOf(t)?.id === c.id)) })),
         { name: 'other', act: `data-act="gocat" data-tab="trips" data-id="none"`, ...sums(rows.filter((t) => !typeOf(t))) }]
      : x.id === 'trips'
      ? (S.data.trips || []).map((tr) => ({ name: tr.name, act: `data-act="gotrip" data-id="${tr.id}"`, ...sums(rows.filter((t) => t.trip_id === tr.id)) }))
      : [...catsFor(x.id).map((c) => ({ name: c.name, act: `data-act="gocat" data-id="${c.id}"`, w: x.id === 'income' ? null : worthPct(rows.filter((t) => t.category_id === c.id)), ...sums(rows.filter((t) => t.category_id === c.id)) })),
         { name: 'other', act: `data-act="gocat" data-tab="${x.id}" data-id="none"`, ...sums(rows.filter((t) => t.category_id == null || !catById(t.category_id))) }])
      .filter((q) => q.now || q.before);
    return { x, parts, open: homeOpen(x.id), ...sums(rows) };
  });
  // up is bad for spending (red) and good for income (green)
  // short (in a row): just the arrow and amount; the "vs last period" is said once under the heading
  const delta = (now, before, inc, short) => {
    if (before == null || (!now && !before)) return '';
    const d = now - before;
    return `<span class="delta ${(inc ? -d : d) > 0 ? 'up' : d ? 'down' : ''}" title="vs ${esc(P.label)}">${d > 0 ? '▲' : d < 0 ? '▼' : '='} ${d ? show(Math.abs(d)) : ''}${short ? '' : ` vs ${esc(P.label)}`}</span>`;
  };
  return `
    <div class="top"><h1>home</h1><div class="row-flex">${periodBar()}</div></div>
    <div class="stats">
      <div class="stat"><span>in</span><b class="num">${show(totalIn)}</b></div>
      <div class="stat"><span>out</span><b class="num">${show(out)}</b>${pendingAmt ? `<small>+${show(pendingAmt)} to review</small>` : ''}</div>
      <div class="stat"><span>${totalIn >= out ? 'kept' : 'over'}</span><b class="num ${totalIn >= out ? 'pos' : 'neg'}">${show(Math.abs(totalIn - out))}</b></div>
    </div>
    <div class="home-sec">
      <div class="hsort-row"><button class="hsort ${S.homeSort ? 'on' : ''}" data-act="homesort" aria-pressed="${!!S.homeSort}">${S.homeSort ? 'done' : '↑↓ sort tabs'}</button>${roundToggle()}</div>
        ${tRows.map((r, i) => S.homeSort ? `<div class="fgroup folded sorting"><div class="ghead">
            <span class="gname">${esc(r.x.label)}</span>
            <span class="gright"><button class="mv" data-act="tabup" data-tab="${r.x.id}" ${i ? '' : 'disabled'} aria-label="Move ${esc(r.x.label)} up">↑</button><button class="mv" data-act="tabdown" data-tab="${r.x.id}" ${i < tRows.length - 1 ? '' : 'disabled'} aria-label="Move ${esc(r.x.label)} down">↓</button></span></div></div>`
          : `<div class="fgroup ${r.open ? '' : 'folded'}">
          <button class="ghead" data-act="homefold" data-v="${r.x.id}" aria-expanded="${r.open}">
            <span class="gname"><span class="caret" aria-hidden="true">${r.open ? '▾' : '▸'}</span>${esc(r.x.label)}</span>
            <span class="gright">${delta(r.now, r.before, r.x.id === 'income', true)}<b class="num">${show(r.now)}</b></span></button>
          ${r.open ? `<div class="list">${r.parts.length ? r.parts.map((q) => `<button class="trow fpart" ${q.act}>
            <span class="tname">${esc(q.name)}</span>
            <span class="tdelta">${delta(q.now, q.before, r.x.id === 'income', true)}</span><span class="tamt">${worthPill(q.w)}<b class="num">${show(q.now)}</b></span></button>`).join('') : `<div class="trow fpart empty-row"><span class="tname">nothing yet</span></div>`}</div>` : ''}
        </div>`).join('')}
    </div>`;
}

// every purchase in the period, across tabs, refunds included
// all spending's filters: everything, what still needs a look (grey rows), or just the rows with a guess to accept
const toReviewRow = (t) => t.status === 'pending' || (!!t.trip_id && !t.trip_set && !!tripById(t.trip_id));
const FILTERS = [['all', 'all', () => true], ['review', 'to review', toReviewRow], ['guessed', 'guessed', (t) => isGuess(t)]];
function viewAll() {
  const all = S.data.transactions.filter(inView);
  const confirmed = all.filter((t) => t.status === 'confirmed');
  const pendingAmt = all.filter((t) => t.status === 'pending').reduce((a, t) => a + amt(t), 0);
  const total = confirmed.reduce((a, t) => a + amt(t), 0);
  const list = all.filter(FILTERS.find((f) => f[0] === S.filter)[2]);
  const shown = S.min20 ? list.filter((t) => t.amount >= 2000) : list;
  return `
    <div class="top"><h1>all spending</h1><div class="row-flex">${periodBar()}${selectBtn()}</div></div>
    <div class="summary">
      <div class="total num">${show(total)}<small>${all.length} purchase${all.length === 1 ? '' : 's'}${pendingAmt ? ` · +${show(pendingAmt)} to review` : ''}</small></div>
    </div>
    <div class="chips subtabs" role="tablist" aria-label="Filter">${FILTERS.map(([v, l, f]) => `<button class="chip ${S.filter === v ? 'on' : ''}" role="tab" aria-selected="${S.filter === v}" data-act="allfilter" data-f="${v}">${l}<span class="amt num">${all.filter(f).length}</span></button>`).join('')}</div>
    ${S.filter === 'all' ? '' : coach()}
    ${acceptBanner(shown)}
    ${list.length ? sortBar() + (shown.length ? sortedList(shown, true) : '<div class="empty">Nothing $20 or more here.</div>') : `<div class="empty">${S.filter === 'all' ? `Nothing here for ${periodLabel()}.` : `All caught up for ${periodLabel()}.`}</div>`}`;
}

// "Accept all" or "Reject all" guesses for just the rows on screen (this period, chip and $20+ filter)
function acceptBanner(rows) {
  const g = rows.filter(isGuess), ids = g.map((t) => t.id);
  return ids.length ? `<div class="banner"><span><b>${ids.length}</b> to review have a guess</span><span class="banner-btns"><button class="btn small ghost" data-act="rejectall" data-ids="${ids.join(',')}">Reject all</button><button class="btn small" data-act="confirmall" data-ids="${ids.join(',')}">Accept all</button></span></div>` : '';
}

const SORTS = [['new', 'newest'], ['cost', 'cost'], ['worth', 'worth it']];
// income has no ratings, so it only sorts by date or amount
const INC_SORTS = [['new', 'newest'], ['cost', 'highest']];
function sortBar(sorts = SORTS, cur = S.sort) {
  return `<div class="sortbar">${sorts.map(([v, l]) => `<button class="${cur === v ? 'on' : ''}" data-act="sort" data-s="${v}">${l}</button>`).join('')}${roundToggle()}</div>`;
}
function sortedList(list, showTab = false) {
  const newest = (a, b) => b.date.localeCompare(a.date) || b.id - a.id;
  if (S.sort === 'new') return grouped([...list].sort(newest), showTab);
  const key = S.sort === 'cost'
    ? (a, b) => b.amount - a.amount || newest(a, b)
    : (a, b) => (b.rating ?? -1) - (a.rating ?? -1) || b.amount - a.amount || newest(a, b);
  return `<div class="list">${[...list].sort(key).map((t) => rowHtml(t, showTab)).join('')}</div>`;
}

// Notes to the guesser: plain-English feedback that goes to the AI with every guess
function coach() {
  const notes = S.data.guessNotes || [];
  return `<div class="coach">
    <form class="coach-in" data-form="note">
      <input id="note-in" maxlength="300" autocomplete="off" placeholder="Tell the guesser, e.g. Citi Bike is convenience">
      <button class="btn small" type="submit">Send</button>
    </form>
    ${S.guessing ? '<div class="coach-status">Re-sorting with your notes…</div>' : ''}
    ${notes.length ? `<details class="coach-notes"${S.notesOpen ? ' open' : ''}><summary>Your notes (${notes.length})</summary><ul>
      ${notes.map((n, i) => `<li><span>${esc(n)}</span><button class="x" data-act="delnote" data-i="${i}" aria-label="Remove note">×</button></li>`).join('')}
    </ul></details>` : ''}
  </div>`;
}
async function saveNotes(notes, msg) {
  const r = await api('/guess/notes', { method: 'PUT', body: { notes } });
  if (r.error) throw new Error(r.error);
  S.data.guessNotes = r.notes;
  toast(msg);
  await runGuess(true);
}

function grouped(list, showTab = false) {
  const groups = new Map();
  for (const t of list) {
    const k = t.date.slice(0, 7);
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(t);
  }
  return [...groups].map(([k, rows]) => {
    const sum = rows.filter((t) => t.status === 'confirmed').reduce((a, t) => a + t.amount, 0);
    return `<div class="month-h"><span>${MONTHS[Number(k.slice(5)) - 1]} ${k.slice(0, 4)}</span><span class="num">${sum ? show(sum) : ''}</span></div>
      <div class="list">${rows.map((t) => rowHtml(t, showTab)).join('')}</div>`;
  }).join('');
}

// "Chase Sapphire Preferred (8720)", "Bank of America checking (5020)"
function acctLabel(a) {
  const bank = (a.org || '').split(/\s+/)[0];
  return bank && !a.name.toLowerCase().startsWith(bank.toLowerCase()) ? `${a.org} ${a.name}` : a.name;
}

// swap a row's name for a text box; Enter or leaving the box saves, Escape cancels
function editName(btn, id) {
  const t = rowById(id);
  if (!t) return;
  const field = t.item ? 'item' : 'store';
  const row = document.createElement('div');
  row.className = btn.className + ' editing';
  row.innerHTML = btn.innerHTML;
  btn.replaceWith(row);
  const inp = document.createElement('input');
  inp.className = 'name-edit'; inp.value = t[field] || t.raw || ''; inp.maxLength = 200;
  inp.setAttribute('aria-label', 'Name');
  row.querySelector('.store').replaceWith(inp);
  inp.focus(); inp.select();
  let done = false;
  const finish = async (save) => {
    if (done) return;
    done = true;
    const v = inp.value.trim();
    if (save && v && v !== (t[field] || '')) {
      try { await api('/tx/' + id, { method: 'PATCH', body: { [field]: v } }); t[field] = v; toast('Renamed'); }
      catch (err) { toast(err.message || 'Could not rename'); }
    }
    render();
  };
  inp.addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (e.key === 'Enter') { e.preventDefault(); finish(true); } else if (e.key === 'Escape') finish(false);
  });
  inp.addEventListener('blur', () => finish(true));
}

function rowHtml(t, showTab) {
  const c = catById(t.category_id);
  const pending = t.status === 'pending';
  let tag = '';
  if (pending && t.skip_suggested) tag = '<span class="tag">not spending?</span>';
  else if (c) tag = `<span class="tag e${c.id % 8}">${showTab ? esc(TABS.find((x) => x.id === c.tab).label) + ' · ' : ''}${esc(c.name)}${pending ? '?' : ''}</span>`;
  else if (pending) tag = '<span class="tag">needs a category</span>';
  // item is the headline; the store moves to the line underneath (store alone if no item yet)
  const title = t.item || t.store || t.raw || '—';
  const tripGuess = !!t.trip_id && !t.trip_set && !!tripById(t.trip_id); // put on by the AI, not by you yet
  const trip = t.trip_id && S.view !== 'trips' && !tripGuess ? tripById(t.trip_id) : null;
  if (t.bank_pending) tag = `<span class="tag bp" title="not posted at the bank yet">pending</span>` + tag;
  if (tripGuess) tag += `<span class="tag tg">✈ ${esc(tripById(t.trip_id).name)}?</span>`;
  const back = t.my_share != null ? venmoFor(t.id).reduce((a, v) => a + v.amount, 0) : 0;
  const owed = t.my_share != null ? Math.max(0, t.paid - t.my_share) : 0;
  const money2 = (c) => money(c, true);
  const sub = [t.paid < 0 ? 'refund' : '', t.item ? t.store || t.raw : '', trip ? `✈ ${trip.name}` : '',
    t.refunded ? `refunded ${money2(t.refunded)}${t.refunded >= t.paid ? '' : ` of ${money2(t.paid)}`}` : '',
    t.my_share != null ? `split · paid ${money2(t.paid)} · ${back >= owed ? 'paid back ✓' : `${money2(back)} of ${money2(owed)} back`}` : '',
    t.note].filter(Boolean).join(' · ');
  const picked = S.sel?.has(t.id);
  const right = S.sel
    ? `<span class="pick ${picked ? 'on' : ''}" aria-hidden="true">${picked ? '✓' : ''}</span>`
    : pending || tripGuess
    ? `<span class="confirm" data-act="confirm" data-id="${t.id}" role="button" aria-label="Confirm">✓</span>`
    : t.paid < 0 ? '<span class="rate ghost" aria-hidden="true"></span>'
    : t.rating != null ? `<span class="rate r${t.rating}" title="${RATINGS[t.rating][1]}">${t.rating}</span>` : '<span class="rate none" title="not rated">·</span>';
  const meh = !pending && t.rating != null && t.rating <= 1;
  const onT = S.view !== 'trips' && onTrip(t);
  return `<button class="row ${pending ? 'pending' : ''} ${tripGuess ? 'tripguess' : ''} ${picked ? 'picked' : ''} ${meh ? 'meh' : ''} ${onT ? 'ontrip' : ''} ${S.focus === t.id ? 'kfocus' : ''}" data-act="${S.sel ? 'pick' : 'open'}" data-id="${t.id}"${S.sel ? ` aria-pressed="${!!picked}"` : ''}>
    <span class="d num">${shortDate(t.date)}</span>
    <span class="main"><div class="store">${esc(title)}</div><div class="sub">${tag}${esc(sub)}</div></span>
    <span class="right"><span class="amount num">${show(t.amount)}</span>${right}</span>
  </button>`;
}

// what a category can merge into: same tab first, then the other spending tabs (income and trip types stay with their own)
const mergeTargets = (c) => {
  const kind = (x) => (x.tab === 'income' || x.tab === 'trips' ? x.tab : 'spend');
  return cats().filter((x) => x.id !== c.id && kind(x) === kind(c)).sort((a, b) => (a.tab === c.tab ? 0 : 1) - (b.tab === c.tab ? 0 : 1));
};
// one category: rename, reorder, move to another tab, merge into another, remove
function openCatSheet(c) {
  const root = $('#sheet-root');
  const sib = catsFor(c.tab), i = sib.findIndex((x) => x.id === c.id);
  const kind = c.tab === 'income' || c.tab === 'trips';
  root.innerHTML = `<div class="scrim ${keepScroll(root)}" data-act="close"><div class="sheet ${keepScroll.again}" role="dialog" aria-modal="true">
    <div class="grab"></div><button type="button" class="sheet-x" data-act="close" aria-label="Close">×</button>
    <h2>${esc(tabMeta(c.tab).label)} category</h2>
    <input class="input" id="c-name" value="${esc(c.name)}" aria-label="Category name">
    <div class="catsheet-row">
      <button class="btn small ghost" data-cs="up" ${i ? '' : 'disabled'}>↑ earlier</button>
      <button class="btn small ghost" data-cs="down" ${i < sib.length - 1 ? '' : 'disabled'}>↓ later</button>
      ${kind ? '' : `<select class="input" id="c-tab" aria-label="Tab">${TABS.map((x) => `<option value="${x.id}" ${x.id === c.tab ? 'selected' : ''}>in ${esc(x.label)}</option>`).join('')}</select>`}
    </div>
    ${mergeTargets(c).length ? `<div class="catsheet-row"><select class="input" id="c-merge" aria-label="Merge into"><option value="">merge into…</option>${mergeTargets(c).map((x) => `<option value="${x.id}">${esc(x.tab === c.tab ? x.name : `${tabMeta(x.tab).label} · ${x.name}`)}</option>`).join('')}</select><button class="btn small ghost" data-cs="merge">Merge</button></div>` : ''}
    <div class="actions"><button class="btn" data-cs="save">Save</button><button class="btn danger" data-cs="delete">Remove</button></div>
  </div></div>`;
  const close = () => { root.innerHTML = ''; root.onclick = null; };
  const done = async (msg) => { close(); if (msg) toast(msg); await load(); };
  root.onclick = async (e) => {
    const b = e.target.closest('button, .scrim');
    if (!b) return;
    if (b.classList.contains('scrim') && e.target !== b) return;
    if (b.dataset.act === 'close') return close();
    const act = b.dataset.cs; if (!act) return;
    try {
      if (act === 'up' || act === 'down') {
        const ids = sib.map((x) => x.id), j = act === 'up' ? i - 1 : i + 1;
        [ids[i], ids[j]] = [ids[j], ids[i]];
        await Promise.all(ids.map((id, k) => api('/categories/' + id, { method: 'PATCH', body: { sort: k } })));
        await done('Moved'); openCatSheet(catById(c.id));
      } else if (act === 'save') {
        const name = $('#c-name').value.trim(), tab = $('#c-tab')?.value || c.tab;
        if (name && name.toLowerCase() !== c.name) await api('/categories/' + c.id, { method: 'PATCH', body: { name } });
        if (tab !== c.tab) await api('/categories/' + c.id, { method: 'PATCH', body: { tab } });
        await done('Saved');
      } else if (act === 'merge') {
        const into = catById(Number($('#c-merge').value)); if (!into) return toast('Pick one to merge into');
        const n = S.data.transactions.filter((t) => t.category_id === c.id).length + (S.data.trips || []).filter((t) => t.category_id === c.id).length;
        if (!confirm(`Merge "${c.name}" into "${into.name}"? ${n ? `Its ${n} item${n === 1 ? '' : 's'} move to "${into.name}" and ` : ''}"${c.name}" is removed.`)) return;
        const r = await api(`/categories/${c.id}/merge`, { body: { into: into.id } });
        await done(`Merged into ${into.name}${r.moved ? ` · ${r.moved} moved` : ''}`);
      } else if (act === 'delete') {
        if (!confirm(`Remove "${c.name}"? Its ${c.tab === 'trips' ? 'trips stay, without a type' : 'purchases stay, uncategorized'}.`)) return;
        await api('/categories/' + c.id, { method: 'DELETE' }); await done('Removed');
      }
    } catch (err) { toast(err.message); }
  };
}
function viewSettings() {
  const d = S.data;
  const accts = d.accounts.length
    ? d.accounts.map((a) => `<div class="acct"><div>${esc(a.org)} <span>· ${esc(a.name)}</span></div><b class="num">${money(a.balance, false)}</b></div>`).join('')
    : '';
  return `
    <div class="top"><h1>settings</h1></div>
    <div class="section">
      <h3>Bank accounts</h3>
      ${d.connected ? `
        <p>Connected through SimpleFIN. New purchases come in once a day as grey rows${d.lastSync ? ` · last synced ${new Date(d.lastSync).toLocaleString()}` : ''}.</p>
        ${accts}
        <div class="row-flex" style="margin-top:12px"><button class="btn small" data-act="sync">Sync now</button>
        <button class="btn small ghost" data-act="disconnect">Disconnect</button></div>` : `
        <p>1. Go to <a href="https://beta-bridge.simplefin.org" target="_blank" rel="noopener">SimpleFIN Bridge</a>, sign up, and link Chase, Bank of America and Vanguard.<br>
        2. Click <b>New connection</b> there to get a setup token.<br>3. Paste the token here. It only works once.</p>
        <textarea class="input" id="sf-token" rows="3" placeholder="paste setup token"></textarea>
        <div style="margin-top:10px"><button class="btn" data-act="connect">Connect</button></div>`}
    </div>
    ${gmailSection()}
    ${amazonSection()}
    <div class="section">
      <h3>Tabs &amp; categories</h3>
      <p>◎ puts a tab on the bar and home; ↑ ↓ reorder. Tap a category to rename, reorder, move, merge or remove it. Trips' categories are trip types.</p>
      ${ALL_TABS.map((t, ti) => `<div class="tabblock">
        <div class="tabedit">
          <input class="input" value="${esc(t.label)}" data-act="renametab" data-tab="${t.id}" data-f="label" maxlength="24" aria-label="Tab name">
          <input class="input" value="${esc(t.hint)}" data-act="renametab" data-tab="${t.id}" data-f="hint" maxlength="80" placeholder="description" aria-label="${esc(t.label)} description">
          <button class="opt ${tabFocus(t.id) ? 'on tgt' : ''}" data-act="tabfocus" data-tab="${t.id}" aria-pressed="${tabFocus(t.id)}" title="focus: on the bar and home">◎</button>
          <button class="mv" data-act="tabup" data-tab="${t.id}" ${ti ? '' : 'disabled'} aria-label="Move ${esc(t.label)} up">↑</button>
          <button class="mv" data-act="tabdown" data-tab="${t.id}" ${ti < ALL_TABS.length - 1 ? '' : 'disabled'} aria-label="Move ${esc(t.label)} down">↓</button>
        </div>
        <div class="catchips">${catsFor(t.id).map((c) => `<button class="chip" data-act="catsheet" data-id="${c.id}">${esc(c.name)}</button>`).join('')}<button class="chip add" data-act="addcat" data-tab="${t.id}" aria-label="New ${esc(t.label)} category">+</button></div>
      </div>`).join('')}
    </div>
    <div class="section">
      <h3>Import from your bank</h3>
      <p>The bank sync only reaches back 3 months. For older spending, download your transactions as a CSV from your bank's website, or pick PDF statements (Chase card or checking; several at once is fine). Purchases come in to review with guesses, money coming in is hidden, and anything already here is skipped, so overlapping dates are fine.</p>
      <div style="margin-top:12px"><input type="file" id="bimp-file" accept=".csv,text/csv,.pdf,application/pdf" multiple></div>
      <div id="bimp-preview" style="font-size:14px;color:var(--muted);margin-top:10px"></div>
    </div>
    <div class="section">
      <h3>Import from Venmo</h3>
      <p>Venmo payments come in from Gmail as they happen. For older ones, open venmo.com, go to Statements, and download a CSV for each month (several at once is fine). Money you sent comes in to review; money you got pays back a split purchase or shows as income. Payments already here are skipped.</p>
      <div style="margin-top:12px"><input type="file" id="vimp-file" accept=".csv,text/csv" multiple></div>
      <div id="vimp-preview" style="font-size:14px;color:var(--muted);margin-top:10px"></div>
    </div>
    <div class="section"><button class="btn ghost small" data-act="logout">Sign out</button></div>`;
}

// ---------- edit / new sheet ----------
// Saves run one after another, so several quick confirms keep their order. Once the last one is in, the
// page reloads (and once more a few seconds later, when the server has re-guessed the rest from what you confirmed).
let saveChain = Promise.resolve(), savesLeft = 0, relearn;
function saveInBackground(fn) {
  savesLeft++;
  saveChain = saveChain.then(fn).catch((err) => toast(`Didn't save: ${err.message}`)).finally(async () => {
    if (--savesLeft) return;
    await load().catch(() => {});
    clearTimeout(relearn); relearn = setTimeout(() => { if (!savesLeft && !$('#sheet-root').innerHTML) load().catch(() => {}); }, 5000);
  });
}
function openSheet(t) {
  const isNew = !t;
  const pending = t?.status === 'pending';
  const f = isNew
    ? { date: today(), store: '', item: '', amount: '', tab: TABS.some((x) => x.id === S.view) ? S.view : 'spaces', category_id: typeof S.cat === 'number' ? S.cat : null, rating: null, note: '', account_id: null }
    : { ...t, amount: (t.paid / 100).toFixed(2), share: t.my_share == null ? '' : (t.my_share / 100).toFixed(2), split: t.my_share != null, tab: t.tab || (catById(t.category_id)?.tab) || 'spaces' };
  // refunded by hand = a refund row on the purchase (like one found in the bank); only those can be switched off here
  const manualOn = !!t?.manual_refund;
  const refundRow = !!t && t.paid < 0; // money back tagged with a spending category
  const autoRefund = !manualOn && !!(t && bankRefunded(t));
  f.refundedOn = autoRefund || manualOn;
  if (!isNew && t.trip_id && !t.trip_set) f.tripSet = true; // saving keeps the guessed trip, unless you tap it off
  if (isNew && S.view === 'trips' && S.trip && tripById(S.trip)) { // logging from a trip: on that trip, dated inside it
    const tr = tripById(S.trip); f.trip_id = tr.id; f.tripSet = true;
    if (f.date < tr.start_date || f.date > tr.end_date) f.date = tr.end_date < today() ? tr.start_date : f.date < tr.start_date ? tr.start_date : f.date;
  }

  const root = $('#sheet-root');
  const draw = () => {
    const near = tripsNear(f.date, f.trip_id);
    root.innerHTML = `<div class="scrim ${keepScroll(root)}" data-act="close"><div class="sheet ${keepScroll.again}" role="dialog" aria-modal="true">
      <div class="grab"></div><button type="button" class="sheet-x" data-act="close" aria-label="Close">×</button>
      <h2>${isNew ? 'Log a purchase' : pending ? 'Review' : 'Edit'}</h2>
      ${t?.raw ? `<div class="rawdesc">${esc(t.raw)}</div>` : ''}
      <div class="amtrow">
        <input class="input amount-input num" id="f-amount" inputmode="decimal" placeholder="$0" value="${f.amount ? (refundRow ? '−$' : '$') + esc(String(f.amount).replace('-', '')) : ''}">
        <input class="input" id="f-item" value="${esc(f.item)}" placeholder="what was it?" aria-label="item">
      </div>
      ${catPicker(f.category_id)}
      <div class="seg rating rate1" id="f-rate" role="group" aria-label="worth it?">${RATINGS.map(([v, l]) => `<button type="button" data-rate="${v}" class="r${v} ${String(f.rating) === v ? 'on' : ''}">${l}</button>`).join('')}</div>
      <div class="ret-togs">
        <button type="button" class="tog ${f.split ? 'on' : ''}" data-split="1" aria-pressed="${!!f.split}">split</button>
        <button type="button" class="tog ${f.refundedOn ? 'on' : ''} ${autoRefund ? 'auto' : ''}" data-refunded="1" aria-pressed="${f.refundedOn}" ${autoRefund ? 'disabled title="Found in your bank"' : ''}>${f.refundedOn ? 'refunded ✓' : 'refunded'}</button>
        ${near.length ? `<button type="button" class="tog ${f.trip_id ? 'on' : ''}" data-tripmore="1" aria-expanded="${!!f.tripOpen}">✈ ${f.trip_id && tripById(f.trip_id) ? esc(tripById(f.trip_id).name) : 'trip'} ${f.tripOpen ? '▴' : '▾'}</button>` : ''}
        <button type="button" class="tog ${f.more ? 'on' : ''}" data-more="1" aria-expanded="${!!f.more}">${f.more ? 'details ▴' : `${f.store ? esc(f.store) + ' · ' : ''}${esc(showDay(f.date))} ▾`}</button>
      </div>
      ${f.tripOpen && near.length ? tripPicker(near, f.trip_id) : ''}
      ${f.split ? splitBlock(t, f) : ''}
      <div class="more" ${f.more ? '' : 'hidden'}>
        <div class="grid2">
          <div><label class="f">store</label><input class="input" id="f-store" value="${esc(f.store)}" placeholder="Amazon"></div>
          <div><label class="f">date</label>${dayInput('f-date', f.date)}</div>
        </div>
        <div class="grid2">
          <div><label class="f">account</label><select class="input" id="f-acct"><option value="">—</option>${S.data.accounts.map((a) => `<option value="${esc(a.id)}" ${f.account_id === a.id ? 'selected' : ''}>${esc(acctLabel(a))}</option>`).join('')}</select></div>
          <div><label class="f">note</label><input class="input" id="f-note" value="${esc(f.note)}" placeholder="optional"></div>
        </div>
      </div>
      <div class="actions">
        <button class="btn" data-act="save">${isNew ? 'Log it' : pending ? 'Confirm' : 'Save'}</button>
        ${pending ? '<button class="btn ghost" data-act="skip" title="Transfers, card payments, etc.">Not spending</button>' : ''}
        ${refundRow ? '<button class="btn ghost" data-act="toincome" title="Count it as money in again">Back to income</button>' : ''}
        ${!isNew && !pending ? '<button class="btn danger" data-act="delete">Delete</button>' : ''}
      </div>
    </div></div>`;
  };
  const grab = () => {
    f.amount = $('#f-amount').value.replace(/[^0-9.]/g, '');
    if ($('#f-share')) f.share = $('#f-share').value.replace(/[^0-9.]/g, '');
    f.store = $('#f-store').value.trim(); f.item = $('#f-item').value.trim();
    { const v = $('#f-date').value; const d = parseDay(v); f.badDate = d === null; if (d) f.date = d; else if (!v.trim()) f.date = ''; } f.note = $('#f-note').value.trim(); f.account_id = $('#f-acct').value || null;
  };
  draw();
  if (isNew) setTimeout(() => $('#f-amount')?.focus(), 50);

  root.onclick = async (e) => {
    const b = e.target.closest('button, .scrim');
    if (!b) return;
    if (b.classList.contains('scrim') && e.target !== b) return;
    if (b.dataset.act === 'close') return close();
    grab();
    if (b.dataset.more) { f.more = !f.more; return draw(); }
    // the two are either/or: waiting to send it back, or the money is back
    if (b.dataset.refunded) { f.refundedOn = !f.refundedOn; return draw(); }
    if (b.dataset.cat) { // tapping the chosen one again clears it
      const id = Number(b.dataset.cat); f.category_id = f.category_id === id ? null : id; f.tab = catById(f.category_id)?.tab || f.tab; return draw();
    }
    if (b.dataset.split) { f.split = !f.split; draw(); if (f.split) setTimeout(() => $('#f-share')?.focus(), 30); return; }
    if (b.dataset.tripmore) { f.tripOpen = !f.tripOpen; return draw(); }
    if (b.dataset.trip) { const id = Number(b.dataset.trip) || null; f.trip_id = f.trip_id === id ? null : id; f.tripSet = true; f.tripOpen = false; return draw(); }
    if (b.dataset.rate) { f.rating = String(f.rating) === b.dataset.rate ? null : Number(b.dataset.rate); return draw(); }
    if (b.dataset.newcat) {
      const c = await newCategory(b.dataset.newcat).catch((err) => { toast(err.message); return null; });
      if (c) { f.category_id = c.id; f.tab = c.tab; f.pickTab = c.tab; } return draw();
    }
    try {
      if (b.dataset.act === 'save') {
        let amount = Math.round(parseFloat(f.amount) * 100);
        if (refundRow) amount = -Math.abs(amount); // money back stays money back
        if (!amount && amount !== 0 || Number.isNaN(amount)) return toast('Add an amount');
        if (f.badDate) return toast('Date should look like 11/3/2026');
        if (!f.date) return toast('Add a date');
        const payload = { account_id: f.account_id, date: f.date, store: f.store, item: f.item, amount, tab: f.tab, category_id: f.category_id, rating: f.rating, note: f.note };
        if (f.split) {
          const share = Math.round(parseFloat(f.share) * 100);
          if (Number.isNaN(share)) return toast('Add how much was yours');
          if (share > amount) return toast('Your share is more than the total');
          payload.my_share = share;
        } else payload.my_share = null;
        if (f.tripSet) payload.trip_id = f.trip_id || null; // only when picked, so dates keep doing it otherwise
        // the sheet closes right away and the row changes on the page; saving carries on in the background
        if (t) { Object.assign(t, payload, { status: 'confirmed', paid: amount, amount: payload.my_share ?? amount }); if (f.tripSet) t.trip_set = 1; }
        saveInBackground(async () => {
          let id = t?.id;
          if (isNew) id = (await api('/tx', { body: payload })).id;
          else await api('/tx/' + t.id, { method: 'PATCH', body: { ...payload, status: 'confirmed' } });
          // refunded = a refund on the purchase itself, the same as one found in the bank
          if (!autoRefund && id && f.refundedOn !== manualOn) await api(`/tx/${id}/refund`, { body: { on: f.refundedOn } });
          toast(isNew ? 'Logged' : pending ? 'Confirmed · learned' : 'Saved');
        });
      } else if (b.dataset.act === 'toincome') {
        const rc = catsFor('income').find(isRefundCat);
        t.status = 'ignored';
        S.data.transactions = S.data.transactions.filter((x) => x !== t);
        saveInBackground(async () => { await api('/tx/' + t.id, { method: 'PATCH', body: { status: 'ignored', category_id: rc ? rc.id : null } }); toast('Back in income'); });
      } else if (b.dataset.act === 'skip') {
        t.status = 'ignored';
        saveInBackground(async () => { await api('/tx/' + t.id, { method: 'PATCH', body: { status: 'ignored' } }); toast('Hidden · will skip ones like it'); });
      } else if (b.dataset.act === 'delete') {
        if (!confirm('Delete this purchase?')) return;
        S.data.transactions = S.data.transactions.filter((x) => x !== t);
        saveInBackground(async () => { await api('/tx/' + t.id, { method: 'DELETE' }); toast('Deleted'); });
      } else return;
      close(); render();
    } catch (err) { toast(err.message); }
  };
  function close() { root.innerHTML = ''; root.onclick = null; }
}

// ---------- CSV import ----------
function parseCSV(text) {
  const rows = []; let row = [], cell = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) { if (ch === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += ch; }
    else if (ch === '"') q = true;
    else if (ch === ',') { row.push(cell); cell = ''; }
    else if (ch === '\n' || ch === '\r') { if (ch === '\r' && text[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = ''; }
    else cell += ch;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows;
}
const SYNONYMS = { travel: 'trips', trip: 'trips', dog: 'gusto', food: 'meals', uber: 'ubers', show: 'shows', hobby: 'hobby' };
// Bank exports: a date column, a description, and either one amount column (spending shown as
// negative or positive, whichever most rows are) or separate debit / credit columns.
function bankDate(v) {
  v = v.trim();
  let m = v.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (m) return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
  m = v.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2}|\d{4})\b/);
  if (m) return `${m[3].length === 2 ? '20' + m[3] : m[3]}-${m[1].padStart(2, '0')}-${m[2].padStart(2, '0')}`;
  return null;
}
function bankNum(v) {
  v = (v || '').trim(); if (!v) return null;
  const neg = /^\(.*\)$/.test(v) || /^-|-$|^\$?\s*-/.test(v);
  const n = parseFloat(v.replace(/[^0-9.]/g, ''));
  return Number.isNaN(n) ? null : Math.round(n * 100) * (neg ? -1 : 1);
}
function buildBankImport(text) {
  const rows = parseCSV(text.replace(/^﻿/, ''));
  const hi = rows.findIndex((r) => r.some((c) => /date/i.test(c)) && r.some((c) => /amount|debit|withdraw/i.test(c)));
  if (hi < 0) return { error: 'Could not find a header row with date and amount columns. Is this the CSV from your bank?' };
  const H = rows[hi].map((h) => h.trim().toLowerCase());
  const col = (...tests) => { for (const t of tests) { const i = H.findIndex((h) => t.test(h)); if (i >= 0) return i; } return -1; };
  const C = {
    date: col(/^trans\w*\.? ?date/, /^date$/, /^post\w* ?date/, /date/),
    desc: col(/^description$/, /desc/, /payee/, /merchant/, /^name$/, /memo/, /detail/),
    amount: col(/^amount/, /amount/),
    debit: col(/debit/, /withdraw/, /charge/), credit: col(/credit/, /deposit/),
  };
  if (C.desc < 0) return { error: 'Could not find a description column.' };
  const out = []; let skipped = 0;
  for (const r of rows.slice(hi + 1)) {
    const get = (i) => (i >= 0 ? (r[i] || '').trim() : '');
    const date = bankDate(get(C.date));
    if (!date) { if (r.some((c) => c.trim())) skipped++; continue; }
    let v;
    if (C.amount >= 0) v = bankNum(get(C.amount));
    else { const d = bankNum(get(C.debit)), c = bankNum(get(C.credit)); v = d == null && c == null ? null : Math.abs(d || 0) - Math.abs(c || 0); }
    if (!v) { skipped++; continue; }
    out.push({ date, raw: get(C.desc), v });
  }
  if (!out.length) return { error: 'No transactions found in that file.' };
  // one amount column: spending is whichever sign most rows have (cards: purchases outnumber payments)
  const negSpend = C.amount >= 0 && out.filter((r) => r.v < 0).length > out.filter((r) => r.v > 0).length;
  return { rows: out, negSpend, single: C.amount >= 0, skipped };
}
// ---------- bank statements (PDF) ----------
// Chase only offers CSVs for the last 2 years; older months come as PDF statements. The text is read in the
// browser (pdf.js, loaded only when a PDF is picked), then rows like "12/05 SQ *BLUE BOTTLE 6.50" are taken
// from it. The year comes from the statement period printed at the top.
const PDFJS = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/';
async function pdfLines(file) {
  const pdfjs = await import(PDFJS + 'pdf.min.mjs');
  pdfjs.GlobalWorkerOptions.workerSrc = PDFJS + 'pdf.worker.min.mjs';
  const doc = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
  const lines = [];
  for (let n = 1; n <= doc.numPages; n++) {
    const items = (await (await doc.getPage(n)).getTextContent()).items.filter((i) => i.str.trim());
    // group text pieces into lines by their height on the page, then read each line left to right
    const rows = [];
    for (const i of items) {
      const y = i.transform[5], x = i.transform[4];
      let r = rows.find((r) => Math.abs(r.y - y) < 2.5);
      if (!r) rows.push((r = { y, parts: [] }));
      r.parts.push({ x, s: i.str });
    }
    rows.sort((a, b) => b.y - a.y);
    for (const r of rows) lines.push(r.parts.sort((a, b) => a.x - b.x).map((p) => p.s.trim()).join(' ').replace(/\s+/g, ' ').trim());
  }
  return lines;
}
const MONTH_N = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
function parseStatement(lines) {
  const text = lines.join('\n');
  const yr = (y) => (y.length === 2 ? 2000 + Number(y) : Number(y));
  const iso = (y, m, d) => `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  // statement period: cards say "Opening/Closing Date 12/04/22 - 01/03/23", checking says "December 15, 2022 through January 13, 2023"
  let from, to;
  let m = text.match(/(\d{1,2})\/(\d{1,2})\/(\d{2,4})\s*-\s*(\d{1,2})\/(\d{1,2})\/(\d{2,4})/);
  if (m) { from = iso(yr(m[3]), m[1], m[2]); to = iso(yr(m[6]), m[4], m[5]); }
  else if ((m = text.match(/([A-Za-z]{3})[a-z]*\.? (\d{1,2}),? (\d{4})\s*(?:through|to|-)\s*([A-Za-z]{3})[a-z]*\.? (\d{1,2}),? (\d{4})/))) {
    from = iso(m[3], MONTH_N[m[1].toLowerCase()], m[2]); to = iso(m[6], MONTH_N[m[4].toLowerCase()], m[5]);
  }
  if (!from || !to || /NaN|undefined/.test(from + to) || from > to) return { error: "Couldn't find the statement dates in that PDF." };
  const fy = Number(from.slice(0, 4)), ty = Number(to.slice(0, 4)), fm = Number(from.slice(5, 7));
  const money = '-?\\$?\\(?[\\d,]+\\.\\d{2}\\)?';
  const re = new RegExp(`^(\\d{1,2})/(\\d{1,2})(?:/(\\d{2,4}))?\\s+(.+?)\\s+(${money})(?:\\s+(${money}))?$`);
  const num = (s) => { const neg = /^-|\(/.test(s); const v = Math.round(parseFloat(s.replace(/[^\d.]/g, '')) * 100); return neg ? -v : v; };
  const lo = new Date(Date.parse(from) - 7 * 864e5).toISOString().slice(0, 10), hi = new Date(Date.parse(to) + 7 * 864e5).toISOString().slice(0, 10);
  const out = []; let twoCols = 0;
  for (const line of lines) {
    const r = line.match(re);
    if (!r) continue;
    const mo = Number(r[1]), d = Number(r[2]);
    if (mo < 1 || mo > 12 || d < 1 || d > 31) continue;
    // a statement crossing new year: months from the opening month on belong to the opening year
    const y = r[3] ? yr(r[3]) : fy === ty ? fy : mo >= fm ? fy : ty;
    const date = iso(y, mo, d);
    if (date < lo || date > hi) continue;
    const raw = r[4].replace(/\s+\d{1,2}\/\d{1,2}\s*$/, '').trim();
    if (/^(total|balance|beginning|ending|previous|new balance)/i.test(raw)) continue;
    if (r[6]) twoCols++;
    out.push({ date, raw, v: num(r[5]) });
  }
  if (!out.length) return { error: 'No transactions found in that PDF.' };
  // checking statements list amount and running balance, with money out negative; card statements list purchases as positive
  const checking = twoCols > out.length / 2 || /checking/i.test(text) && !/opening\/closing date/i.test(text);
  return { rows: out, negSpend: checking, single: true, skipped: 0, from, to };
}
// Venmo statements: a few lines of account info, then a table with Datetime, Type, Status, Note, From, To
// and "Amount (total)" written like "- $12.50". Transfers to and from the bank are left out; the person
// on the other side is whichever of From / To isn't you (the name on most rows).
function venmoRows(text) {
  const rows = parseCSV(text.replace(/^\uFEFF/, ''));
  const hi = rows.findIndex((r) => r.some((c) => /^datetime$/i.test(c.trim())) && r.some((c) => /^amount \(total\)$/i.test(c.trim())));
  if (hi < 0) return null;
  const col = (n) => rows[hi].findIndex((c) => c.trim().toLowerCase() === n);
  const [cId, cDt, cTy, cSt, cNo, cFr, cTo, cAm] = ['id', 'datetime', 'type', 'status', 'note', 'from', 'to', 'amount (total)'].map(col);
  const body = rows.slice(hi + 1).filter((r) => r[cDt] && /^\d{4}-\d\d-\d\d/.test(r[cDt].trim()) && r[cAm]);
  const count = new Map();
  for (const r of body) for (const c of [cFr, cTo]) { const n = (r[c] || '').trim(); if (n) count.set(n, (count.get(n) || 0) + 1); }
  const me = [...count].sort((a, b) => b[1] - a[1])[0]?.[0];
  return body.filter((r) => !/transfer/i.test(r[cTy] || '') && !/fail|cancel|pending/i.test(r[cSt] || '')).map((r) => {
    const s = r[cAm].replace(/\s/g, ''), cents = Math.round(parseFloat(s.replace(/[^\d.]/g, '')) * 100);
    const dir = s.startsWith('-') ? 'out' : 'in';
    const from = (r[cFr] || '').trim(), to = (r[cTo] || '').trim();
    const name = from === me ? to : to === me ? from : dir === 'out' ? to : from;
    return { id: (r[cId] || '').trim(), date: r[cDt].trim().slice(0, 10), dir, name, amount: cents, note: (r[cNo] || '').trim() };
  }).filter((r) => r.amount > 0);
}
async function runVenmoImport(files) {
  const prev = $('#vimp-preview');
  const rows = [];
  for (const f of files) { const r = venmoRows(await f.text()); if (!r) { prev.textContent = `${f.name} doesn't look like a Venmo statement.`; return; } rows.push(...r); }
  const out = rows.filter((r) => r.dir === 'out'), inn = rows.filter((r) => r.dir === 'in');
  prev.innerHTML = `Found <b>${out.length}</b> sent (${money(out.reduce((a, r) => a + r.amount, 0), false)}) and <b>${inn.length}</b> received (${money(inn.reduce((a, r) => a + r.amount, 0), false)}).
    <div style="margin-top:10px"><button class="btn small" id="vimp-go">Import</button></div>`;
  $('#vimp-go').onclick = async () => {
    try {
      $('#vimp-go').disabled = true;
      const r = await api('/venmo/import', { body: { rows } });
      toast(`Added ${r.added} sent and ${r.income} income${r.dupes ? ` · ${r.dupes} already here` : ''}`);
      $('#vimp-file').value = ''; prev.textContent = ''; await load();
    } catch (e) { toast(e.message); $('#vimp-go').disabled = false; }
  };
}
async function runBankImport(files) {
  const prev = $('#bimp-preview');
  let res;
  const pdfs = files.filter((f) => /\.pdf$/i.test(f.name) || f.type === 'application/pdf');
  if (pdfs.length) {
    // statements: each one knows whether purchases are + or -, so rows are put in "spending is positive" form here
    prev.textContent = `Reading ${pdfs.length} statement${pdfs.length === 1 ? '' : 's'}…`;
    const rows = [], bad = [];
    for (const f of pdfs) {
      try {
        const r = parseStatement(await pdfLines(f));
        if (r.error) bad.push(`${f.name}: ${r.error}`);
        else rows.push(...r.rows.map((x) => ({ ...x, v: r.negSpend ? -x.v : x.v })));
      } catch (e) { bad.push(`${f.name}: couldn't read it (${e.message})`); }
    }
    if (!rows.length) { prev.innerHTML = esc(bad.join(' · ') || 'No transactions found.'); return; }
    res = { rows, negSpend: false, single: true, skipped: 0, notes: bad };
  } else res = buildBankImport(await files[0].text());
  if (res.error) { prev.textContent = res.error; return; }
  let flip = res.negSpend;
  const show = () => {
    const rows = res.rows.map((r) => ({ date: r.date, raw: r.raw, amount: flip ? -r.v : r.v }));
    const buys = rows.filter((r) => r.amount > 0), dates = rows.map((r) => r.date).sort();
    const sample = buys.slice(0, 3).map((r) => `${esc(r.raw)} ${money(r.amount, false)}`).join(' · ');
    prev.innerHTML = `Found <b>${buys.length}</b> purchases (${money(buys.reduce((a, r) => a + r.amount, 0), false)}) from ${dates[0]} to ${dates[dates.length - 1]}${rows.length - buys.length ? `, plus ${rows.length - buys.length} money in (hidden)` : ''}${res.skipped ? `, skipping ${res.skipped} other rows` : ''}.${res.notes?.length ? `<br>${esc(res.notes.join(' · '))}` : ''}
      ${sample ? `<br>For example: ${sample}` : ''}
      ${res.single ? `<br><label style="display:inline-flex;gap:6px;align-items:center;margin-top:6px"><input type="checkbox" id="bimp-flip" ${flip ? '' : 'checked'}> purchases are positive in this file</label>` : ''}
      <div style="margin-top:10px"><button class="btn small" id="bimp-go">Import</button></div>`;
    const fl = $('#bimp-flip'); if (fl) fl.onchange = () => { flip = !fl.checked; show(); };
    $('#bimp-go').onclick = async () => {
      try {
        $('#bimp-go').disabled = true;
        const out = await api('/import/bank', { body: { rows } });
        toast(`Added ${out.added}${out.dupes ? ` · ${out.dupes} already here` : ''}`);
        $('#bimp-file').value = ''; prev.textContent = ''; await load();
      } catch (e) { toast(e.message); $('#bimp-go').disabled = false; }
    };
  };
  show();
}

// ---------- events ----------
document.addEventListener('click', async (e) => {
  const el = e.target.closest('[data-act]');
  if (!el || el.closest('#sheet-root')) return;
  const a = el.dataset.act;
  try {
    if (a === 'delnote') {
      const notes = [...(S.data.guessNotes || [])]; notes.splice(Number(el.dataset.i), 1);
      S.notesOpen = true; await saveNotes(notes, 'Note removed'); return;
    }
    if (a === 'min20') { S.min20 = !S.min20; localStorage.min20 = S.min20 ? '1' : ''; render(); return; }
    if (a === 'sort') { S.sort = el.dataset.s; localStorage.sort = S.sort; render(); return; }
    if (a === 'trip') { S.trip = el.dataset.id ? Number(el.dataset.id) : null; S.sel = null; render(); window.scrollTo(0, 0); return; }
    if (a === 'gotrip') { S.view = 'trips'; localStorage.view = 'trips'; S.trip = Number(el.dataset.id); S.sel = null; render(); window.scrollTo(0, 0); return; }
    if (a === 'gocat') {
      const c = catById(Number(el.dataset.id)), tab = c ? c.tab : el.dataset.tab; if (!tab) return;
      S.view = tab; localStorage.view = tab; S.cat = c ? c.id : 'none'; if (tab === 'trips') S.trip = null; localStorage.cats = JSON.stringify({ ...savedCats(), [tab]: S.cat });
      S.sel = null; render(); window.scrollTo(0, 0); return;
    }
    if (a === 'newtrip') { openTripSheet(null); return; }
    if (a === 'tripdone') {
      const tr = tripById(Number(el.dataset.id)); if (!tr) return;
      tr.done = tr.done ? 0 : 1; render();
      try { await api(`/trips/${tr.id}/done`, { body: { done: !!tr.done } }); toast(tr.done ? `${tr.name} marked complete` : `${tr.name} reopened`); runGuess(); }
      catch (err) { toast(err.message); await load(); }
      return;
    }
    if (a === 'openinc') { const r = incomeRows().find((x) => x.id === Number(el.dataset.id)); if (r) openIncomeSheet(r); return; }
    if (a === 'triprate') {
      const tr = tripById(Number(el.dataset.id)); if (!tr) return;
      const v = Number(el.dataset.v); tr.rating = tr.rating === v ? null : v; render();
      try { await api(`/trips/${tr.id}/rating`, { body: { rating: tr.rating } }); } catch (err) { toast(err.message); await load(); }
      return;
    }
    if (a === 'edittrip') { openTripSheet(tripById(Number(el.dataset.id))); return; }
    if (a === 'menu') { S.menu = !S.menu; render(); }
    else if (a === 'menuclose') { S.menu = false; render(); }
    else if (a === 'insvote') {
      const b = S.ins?.[el.dataset.key]?.bullets?.[Number(el.dataset.i)];
      if (!b || typeof b === 'string') return;
      const votes = insVotes(), v = votes[b.h] === Number(el.dataset.v) ? 0 : Number(el.dataset.v);
      if (v) votes[b.h] = v; else delete votes[b.h];
      localStorage.insVotes = JSON.stringify(votes); render();
      api('/insights/feedback', { body: { tab: el.dataset.key.split('|')[0], h: b.h, t: b.t, vote: v } }).then(() => toast(v ? 'Thanks, noted for next time' : 'Vote removed')).catch((e) => toast(e.message));
    }
    else if (a === 'insfold') { localStorage.insFold = insFold() ? '0' : '1'; render(); }
    else if (a === 'insrefresh') {
      const tab = el.dataset.tab, summary = insightSummary(tab), key = insKey(tab);
      if (summary) { fetchInsights(tab, key, strHash(summary), summary, true); render(); }
    }
    else if (a === 'homesort') { S.homeSort = !S.homeSort; render(); }
    else if (a === 'tabup' || a === 'tabdown') { const t = el.dataset.tab; await moveTab(t, a === 'tabup' ? -1 : 1); $(`[data-act=${a}][data-tab="${t}"]:not([disabled])`)?.focus(); }
    else if (a === 'homefold') { const f = homeFold(); f[el.dataset.v] = !homeOpen(el.dataset.v); localStorage.homeFold = JSON.stringify(f); render(); }
    else if (a === 'view') { S.menu = false; if (el.dataset.v === 'trips' && S.view === 'trips') S.trip = null; S.view = el.dataset.v; restoreCat(); S.sel = null; localStorage.view = S.view; render(); window.scrollTo(0, 0); }
    else if (a === 'mode') { S.mode = el.dataset.m; localStorage.mode = S.mode; render(); }
    else if (a === 'round') { roundBy[S.view] = el.dataset.r; localStorage.roundBy = JSON.stringify(roundBy); render(); }
    else if (a === 'step') step(Number(el.dataset.d));
    else if (a === 'allfilter') { S.filter = el.dataset.f; localStorage.allFilter = S.filter; S.sel = null; render(); }
    else if (a === 'cat') { const c = el.dataset.c; S.cat = c === '' ? null : c === 'none' ? 'none' : Number(c); localStorage.cats = JSON.stringify({ ...savedCats(), [S.view]: S.cat }); render(); }
    else if (a === 'new') openSheet(null);
    else if (a === 'select') { S.sel = S.sel ? null : new Set(); render(); }
    else if (a === 'pick') { const id = Number(el.dataset.id); S.sel.has(id) ? S.sel.delete(id) : S.sel.add(id); render(); }
    else if (a === 'selall') { const ids = visibleIds(); const allOn = ids.every((id) => S.sel.has(id)); ids.forEach((id) => (allOn ? S.sel.delete(id) : S.sel.add(id))); render(); }
    else if (a === 'bulktag') openBulkSheet([...S.sel]);
    else if (a === 'bulkskip') {
      const ids = [...S.sel];
      if (!confirm(`Hide ${ids.length} as not spending?`)) return;
      await api('/tx/bulk', { body: { ids, status: 'ignored' } }); S.sel = null; toast(`Hid ${ids.length}`); await load();
    }
    else if (a === 'opentx') openSheet(S.data.transactions.find((t) => t.id === Number(el.dataset.id)));
    else if (a === 'open') {
      const id = Number(el.dataset.id);
      setFocus(id, visibleIds(), !!S.focus); // remembered for the arrows; highlighted only if you were using them
      const open = () => (S.data.transactions.find((t) => t.id === id) ? openSheet(S.data.transactions.find((t) => t.id === id)) : incById(id) && openIncomeSheet(incById(id)));
      // a double click / double tap on the name edits it in place; a single one still opens the sheet (after a short wait)
      if (!e.target.closest('.store')) open();
      else if (S.nameTap?.id === id) { clearTimeout(S.nameTap.timer); S.nameTap = null; editName(el, id); }
      else { clearTimeout(S.nameTap?.timer); S.nameTap = { id, timer: setTimeout(() => { S.nameTap = null; open(); }, 280) }; }
    }
    else if (a === 'confirm') {
      e.stopPropagation();
      const t = S.data.transactions.find((x) => x.id === Number(el.dataset.id));
      if (!t) { const r = incById(Number(el.dataset.id)); if (r) await acceptInc(r); return; }
      const tg = t.trip_id && !t.trip_set ? { trip_id: t.trip_id } : {}; // ✓ also keeps a guessed trip
      if (t.status !== 'pending') { await api('/tx/' + t.id, { method: 'PATCH', body: tg }); toast(`On ${tripById(t.trip_id)?.name || 'trip'}`); }
      else if (t.skip_suggested) { await api('/tx/' + t.id, { method: 'PATCH', body: { status: 'ignored' } }); toast('Hidden'); }
      else if (t.category_id == null) return openSheet(t);
      else { await api('/tx/' + t.id, { method: 'PATCH', body: { status: 'confirmed', ...tg } }); toast(`Confirmed · ${catById(t.category_id).name}`); }
      await load();
    }
    else if (a === 'incacceptall') {
      const rows = el.dataset.ids.split(',').map((id) => incById(Number(id))).filter(Boolean).map((r) => { const c = incGuess(r)?.cat; return c && (c.tab === 'income' ? { id: r.id, category_id: c.id } : { id: r.id, category_id: c.id, tab: c.tab }); }).filter(Boolean);
      await api('/tx/bulk-cat', { body: { rows } }); toast(`Accepted ${rows.length}`); await load();
    }
    else if (a === 'rejectall') { const ids = el.dataset.ids.split(',').map(Number); if (!confirm(`Reject ${ids.length} guess${ids.length === 1 ? '' : 'es'}? They stay to review with no guess.`)) return; await api('/tx/reject-guesses', { body: { ids } }); S.sel = null; toast('Rejected'); await load(); }
    else if (a === 'confirmall') { const ids = el.dataset.ids ? el.dataset.ids.split(',').map(Number) : undefined; await api('/tx/confirm-all', { body: ids ? { ids } : {} }); S.sel = null; toast('Accepted'); await load(); }
    else if (a === 'addcat') {
      const tab = el.dataset.tab;
      const name = prompt(`New category in ${tabMeta(tab).label}:`);
      if (name?.trim()) { await api('/categories', { body: { tab, name } }); await load(); }
    }
    else if (a === 'catup' || a === 'catdown') {
      const c = catById(Number(el.dataset.id));
      const ids = catsFor(c.tab).map((x) => x.id);
      const i = ids.indexOf(c.id), j = a === 'catup' ? i - 1 : i + 1;
      if (j < 0 || j >= ids.length) return;
      [ids[i], ids[j]] = [ids[j], ids[i]];
      // reorder locally right away, then save
      const all = S.data.categories, pos = Object.fromEntries(ids.map((id, k) => [id, k]));
      all.sort((x, y) => (x.tab === c.tab && y.tab === c.tab ? pos[x.id] - pos[y.id] : 0));
      ids.forEach((id, k) => { catById(id).sort = k; });
      render();
      $(`[data-act=${a}][data-id="${c.id}"]`)?.focus();
      await api('/categories/order', { method: 'PUT', body: { ids } });
    }
    else if (a === 'tabfocus') {
      const tab = el.dataset.tab, v = !tabFocus(tab);
      S.data.tabs = { ...S.data.tabs, [tab]: { ...tabCfg(tab), focus: v, hidden: !v } };
      render();
      $(`[data-act=tabfocus][data-tab="${tab}"]`)?.focus();
      await api('/tabs/' + tab, { method: 'PATCH', body: { focus: v, hidden: !v } });
    }
    else if (a === 'catsheet') { const c = catById(Number(el.dataset.id)); if (c) openCatSheet(c); }
    else if (a === 'delcat') {
      const c = catById(Number(el.dataset.id));
      if (confirm(`Remove "${c.name}"? Its purchases stay, uncategorized.`)) { await api('/categories/' + c.id, { method: 'DELETE' }); await load(); }
    }
    else if (a === 'connect') {
      const token = $('#sf-token').value.trim();
      if (!token) return toast('Paste your setup token first');
      el.disabled = true; el.textContent = 'Connecting…';
      const r = await api('/simplefin/connect', { body: { token } });
      if (r.error) throw new Error(r.error);
      toast(`Connected · ${r.seen} transactions found`); await load();
    }
    else if (a === 'sync') {
      el.disabled = true; el.textContent = 'Syncing…';
      const r = await api('/sync', { body: {} });
      if (r.error) throw new Error(r.error);
      toast(r.errors?.length ? r.errors.join(' ') : 'Synced'); await load();
      runGmail(true); runGuess();
    }
    else if (a === 'amzread') {
      const text = $('#amz-text').value;
      if (!text.trim()) return toast('Paste an order history page first');
      el.disabled = true; el.textContent = 'Reading…';
      const r = await api('/amazon/parse', { body: { text } });
      if (r.error) throw new Error(r.error);
      const seen = new Set(AMZ.orders.map((o) => `${o.date}|${o.total}|${o.items.join()}`));
      const fresh = r.orders.filter((o) => !seen.has(`${o.date}|${o.total}|${o.items.join()}`));
      AMZ.orders.push(...fresh); localStorage.amz = JSON.stringify(AMZ.orders);
      toast(r.orders.length ? `Read ${r.orders.length} orders${fresh.length < r.orders.length ? ` (${r.orders.length - fresh.length} already had)` : ''}` : 'No orders found in that text');
      render();
    }
    else if (a === 'amzfill') {
      const { matches } = amazonMatches();
      el.disabled = true;
      const r = await api('/tx/items', { body: { updates: matches.map((m) => ({ id: m.t.id, item: m.item })) } });
      toast(`Filled in ${r.updated} Amazon purchase${r.updated === 1 ? '' : 's'}`); await load();
    }
    else if (a === 'amzclear') { if (confirm('Forget the Amazon orders read so far?')) { AMZ.orders = []; localStorage.removeItem('amz'); render(); } }
    else if (a === 'gmailmatch') { el.disabled = true; el.textContent = 'Checking…'; await runGmail(true); }
    else if (a === 'gmaildisconnect') {
      if (confirm('Disconnect Gmail? Items already filled in stay.')) { await api('/gmail/disconnect', { body: {} }); await load(); }
    }
    else if (a === 'disconnect') {
      if (confirm('Disconnect SimpleFIN? Your saved purchases stay.')) { await api('/simplefin/disconnect', { body: {} }); await load(); }
    }
    else if (a === 'logout') { await api('/logout', { body: {} }); renderLogin(); }
  } catch (err) { if (err.message !== 'signed out') toast(err.message); render(); }
});
document.addEventListener('change', async (e) => {
  if (e.target.dataset.act === 'modepick') { S.mode = e.target.value; localStorage.mode = S.mode; render(); return; }
  if (e.target.id === 'bimp-file' && e.target.files[0]) runBankImport([...e.target.files]);
  if (e.target.id === 'vimp-file' && e.target.files[0]) runVenmoImport([...e.target.files]);
  if (e.target.dataset.act === 'renametab') {
    const { tab, f } = e.target.dataset; const v = e.target.value.trim();
    if (f === 'label' && !v) { e.target.value = tabMeta(tab).label; return; }
    try {
      await api('/tabs/' + tab, { method: 'PATCH', body: { [f]: v } });
      S.data.tabs = { ...S.data.tabs, [tab]: { ...S.data.tabs?.[tab], [f]: v } };
      applyTabNames(S.data.tabs); toast('Saved');
      if (f === 'label') render();
    } catch (err) { toast(err.message); }
  }


  if (e.target.dataset.act === 'cattab') {
    const c = catById(Number(e.target.dataset.id)); const tab = e.target.value;
    try {
      await api('/categories/' + c.id, { method: 'PATCH', body: { tab } });
      toast(`Moved ${c.name} to ${tabMeta(tab).label}`); await load();
    } catch (err) { toast(err.message); }
  }
  if (e.target.dataset.act === 'renamecat') {
    const name = e.target.value.trim(); if (!name) return;
    await api('/categories/' + e.target.dataset.id, { method: 'PATCH', body: { name } }).catch((err) => toast(err.message));
    catById(Number(e.target.dataset.id)).name = name.toLowerCase(); toast('Renamed');
  }
});
// Enter in any one-line field of a sheet saves it (same as tapping Save / Log it / Add trip)
document.getElementById('sheet-root').addEventListener('keydown', (e) => {
  if (e.key !== 'Enter' || e.isComposing || e.shiftKey || e.target.tagName !== 'INPUT' || /^(file|checkbox|radio|button)$/.test(e.target.type)) return;
  const save = e.currentTarget.querySelector('[data-act=save]');
  if (!save || save.disabled) return;
  e.preventDefault();
  save.click();
});
// the last highlighted row per view, so arrows pick up where you left off (even after a reload)
const kLast = () => { try { return JSON.parse(localStorage.kLast || '{}'); } catch { return {}; } };
function setFocus(id, ids = visibleIds(), show = true) {
  if (show) S.focus = id;
  if (id != null) localStorage.kLast = JSON.stringify({ ...kLast(), [S.view]: { id, i: ids.indexOf(id) } });
}
// where to land when nothing is highlighted: the last row you were on, or the one that took its place
function resumeIndex(ids) {
  const l = kLast()[S.view];
  if (!l) return 0;
  const at = ids.indexOf(l.id);
  return at >= 0 ? at : Math.max(0, Math.min(ids.length - 1, l.i));
}
// after a row is accepted or rated: highlight the next one (the list may have dropped the row)
function focusNext(id, i) {
  const ids = visibleIds();
  if (!ids.length) { S.focus = null; render(); return; }
  const at = ids.indexOf(id);
  setFocus(ids[at >= 0 ? Math.min(ids.length - 1, at + 1) : Math.min(ids.length - 1, i)], ids);
  render(); scrollToFocus();
}
// Enter on a grey row: accept the guess, like ✓ (a row with no guess opens instead)
async function acceptRow(t) {
  const tg = t.trip_id && !t.trip_set ? { trip_id: t.trip_id } : {};
  if (t.status !== 'pending') { await api('/tx/' + t.id, { method: 'PATCH', body: tg }); toast(`On ${tripById(t.trip_id)?.name || 'trip'}`); }
  else if (t.skip_suggested) { await api('/tx/' + t.id, { method: 'PATCH', body: { status: 'ignored' } }); toast('Hidden'); }
  else { await api('/tx/' + t.id, { method: 'PATCH', body: { status: 'confirmed', ...tg } }); toast(`Confirmed · ${catById(t.category_id).name}`); }
}
const isGuess = (t) => (t.status === 'pending' && (t.category_id != null || t.skip_suggested)) || (!!t.trip_id && !t.trip_set && !!tripById(t.trip_id));
document.addEventListener('keydown', async (e) => {
  if (e.key === 'Escape') { $('#sheet-root').innerHTML = ''; if (S.focus) { S.focus = null; render(); } return; }
  // Enter with a sheet open and nothing typed into: same as tapping Save / Confirm (fields handle their own Enter)
  if (e.key === 'Enter' && !e.isComposing && !e.shiftKey && $('#sheet-root').innerHTML && !/^(INPUT|TEXTAREA|SELECT|BUTTON|A)$/.test(document.activeElement?.tagName)) {
    const save = $('#sheet-root [data-act=save]');
    if (save && !save.disabled) { e.preventDefault(); save.click(); }
    return;
  }
  // Keyboard review: arrows (or j/k) move, Enter accepts a guess (or opens the row), 0-3 rate (and accept a guess),
  // e opens the highlighted row
  if ($('#sheet-root').innerHTML || e.metaKey || e.ctrlKey || e.altKey || /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName)) return;
  const ids = visibleIds();
  if (!ids.length) return;
  let i = ids.indexOf(S.focus);
  const move = ['ArrowDown', 'ArrowUp', 'j', 'k'].includes(e.key);
  if (!move && !/^[0-3]$/.test(e.key) && e.key !== 'Enter' && e.key !== 'e') return;
  e.preventDefault();
  if (i < 0) { // nothing highlighted yet: start where you left off
    i = resumeIndex(ids); setFocus(ids[i], ids); render(); scrollToFocus();
    if (move) return;
  } else if (move) {
    i = Math.max(0, Math.min(ids.length - 1, i + (e.key === 'ArrowDown' || e.key === 'j' ? 1 : -1)));
    setFocus(ids[i], ids); render(); scrollToFocus(); return;
  }
  const t = S.data.transactions.find((x) => x.id === S.focus);
  const dep = !t && incById(S.focus);
  if (dep) { // a deposit: Enter accepts its guess (or opens it), e opens it; there's nothing to rate
    if (/^[0-3]$/.test(e.key)) return;
    try { if (e.key === 'Enter' && incGuess(dep)) { await acceptInc(dep); focusNext(dep.id, i); } else openIncomeSheet(dep); } catch (err) { toast(err.message); }
    return;
  }
  if (!t) return;
  try {
    if (/^[0-3]$/.test(e.key)) {
      const rating = Number(e.key), clear = t.rating === rating;
      const accept = !clear && t.status === 'pending' && t.category_id != null && !t.skip_suggested;
      t.rating = clear ? null : rating;
      if (accept) t.status = 'confirmed';
      render(); scrollToFocus();
      await api('/tx/' + t.id, { method: 'PATCH', body: { rating: t.rating, ...(accept ? { status: 'confirmed' } : {}) } });
      if (accept) { toast(`Confirmed · ${catById(t.category_id).name} · ${RATINGS[rating][1]}`); await load(); }
      if (!clear) focusNext(t.id, i);
    } else if (e.key === 'Enter' && isGuess(t)) {
      await acceptRow(t); await load(); focusNext(t.id, i);
    } else openSheet(t);
  } catch (err) { toast(err.message); }
});
function scrollToFocus() { $(`#app .row[data-id="${S.focus}"]`)?.scrollIntoView({ block: 'nearest' }); }
document.addEventListener('submit', async (e) => {
  if (e.target.dataset.form !== 'note') return;
  e.preventDefault();
  const text = $('#note-in').value.trim();
  if (!text) return;
  try { await saveNotes([...(S.data.guessNotes || []), text], 'Got it. Re-sorting…'); }
  catch (err) { if (err.message !== 'signed out') toast(err.message); }
});
document.addEventListener('toggle', (e) => { if (e.target.classList?.contains('coach-notes')) S.notesOpen = e.target.open; }, true);

// ---------- login ----------
function renderLogin() {
  $('#sheet-root').innerHTML = '';
  $('#app').innerHTML = `<form class="login" id="login"><h1>spend</h1>
    <input class="input" type="password" id="pw" placeholder="password" autocomplete="current-password" autofocus>
    <button class="btn" type="submit">Open</button><div class="err" id="login-err"></div></form>`;
  $('#login').onsubmit = async (e) => {
    e.preventDefault();
    try { await api('/login', { body: { password: $('#pw').value } }); await load(); }
    catch (err) { $('#login-err').textContent = err.message; }
  };
}

const gmailReturn = new URLSearchParams(location.search).get('gmail');
if (gmailReturn) { history.replaceState(null, '', '/'); S.view = 'settings'; }
// first load: if the server can't answer, say so and try again (instead of a blank page)
async function start(tries = 0) {
  try { await load(); }
  catch (err) {
    if (err.message === 'signed out') return;
    if (!S.data) $('#app').innerHTML = `<div class="empty loadfail">couldn't load your spending${tries < 5 ? ', trying again…' : '. pull to refresh in a minute.'}<small>${esc(err.message)}</small></div>`;
    if (tries < 5) setTimeout(() => start(tries + 1), 1500 * (tries + 1));
    return;
  }
  const msg = { expired: 'Gmail sign-in timed out. Try again.', cancelled: 'Gmail not connected', failed: "Google didn't finish connecting. Try again." }[gmailReturn];
  if (msg) toast(msg);
  // catch up on receipts the daily sync didn't get to (loud right after connecting), then Venmo, then guesses:
  // one after another, so opening the app doesn't send the database a burst of work all at once
  try { await runGmail(gmailReturn === 'connected'); await runVenmo(); await runGuess(); } catch {}
}
start();
