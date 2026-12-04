// A small learner that guesses a category from the store name / bank description,
// trained on everything you have confirmed (or skipped) so far.
//  1. Exact store memory: if a store has always (mostly) gone to one category, use it.
//  2. Otherwise a naive Bayes classifier over the words in the store, item and bank description.
// Only purchases (amount > 0) are learned from: refunds and deposits are skipped automatically
// when they arrive, so they say nothing about whether a purchase from the same store is spending.

const STOP = new Set(['the', 'and', 'inc', 'llc', 'com', 'www', 'pos', 'debit', 'purchase', 'card', 'checkcard',
  'payment', 'online', 'store', 'usa', 'new', 'york', 'recurring', 'ach', 'web', 'trans', 'transaction',
  'des', 'pmts', 'ppd', 'ccd', 'indn', 'conf', 'for', 'from', 'with']);

export function tokens(str) {
  return [...new Set(String(str || '').toLowerCase().replace(/[^a-z]+/g, ' ').split(' ')
    .filter((w) => w.length >= 3 && !STOP.has(w)))];
}
/** A stable key for "the same merchant": first two meaningful words. */
export function storeKey(str) {
  return tokens(str).slice(0, 2).join(' ');
}
const labelOf = (t) => (t.status === 'ignored' ? 'skip' : t.category_id != null ? String(t.category_id) : null);

export function buildModel(rows) {
  const exact = new Map();   // storeKey -> Map(label -> count)
  const aliases = new Map(); // storeKey(raw) -> clean store name you used
  const labelCount = new Map();
  const tokCount = new Map(); // label -> Map(token -> count)
  const tokTotal = new Map();
  const vocab = new Set();
  let n = 0;
  for (const t of rows) {
    const label = labelOf(t);
    if (!label || !(t.amount == null || t.amount > 0)) continue;
    n++;
    for (const k of new Set([storeKey(t.store), storeKey(t.raw)].filter(Boolean))) {
      if (!exact.has(k)) exact.set(k, new Map());
      exact.get(k).set(label, (exact.get(k).get(label) || 0) + 1);
    }
    if (t.raw && t.store) aliases.set(storeKey(t.raw), t.store);
    labelCount.set(label, (labelCount.get(label) || 0) + 1);
    if (!tokCount.has(label)) tokCount.set(label, new Map());
    for (const w of tokens(`${t.store} ${t.item || ''} ${t.raw}`)) {
      vocab.add(w);
      tokCount.get(label).set(w, (tokCount.get(label).get(w) || 0) + 1);
      tokTotal.set(label, (tokTotal.get(label) || 0) + 1);
    }
  }
  return { exact, aliases, labelCount, tokCount, tokTotal, vocab, n };
}

/** Returns { label, confidence } or null when unsure. label is a category id string or 'skip'. */
export function suggest(model, t, threshold = 0.55) {
  return suggestExact(model, t) || suggestWords(model, t, threshold);
}

/** Same store as something you already sorted, and you (mostly) sorted it one way. */
export function suggestExact(model, t) {
  if (!model.n) return null;
  const key = storeKey(t.raw) || storeKey(t.store);
  const hit = key && model.exact.get(key);
  if (hit) {
    const total = [...hit.values()].reduce((a, b) => a + b, 0);
    const [label, c] = [...hit.entries()].sort((a, b) => b[1] - a[1])[0];
    const share = c / total;
    if (share >= 0.6) return { label, confidence: Math.min(0.99, share * (total >= 3 ? 1 : 0.9)) };
  }
  return null;
}

/** Word-based guess; weak until there are a good number of sorted purchases. */
export function suggestWords(model, t, threshold = 0.55) {
  if (!model.n) return null;
  const words = tokens(`${t.store} ${t.item || ''} ${t.raw}`).filter((w) => model.vocab.has(w));
  if (!words.length) return null;
  const V = model.vocab.size;
  const scores = [];
  for (const [label, lc] of model.labelCount) {
    let s = Math.log(lc / model.n);
    const tc = model.tokCount.get(label), tot = model.tokTotal.get(label) || 0;
    for (const w of words) s += Math.log(((tc.get(w) || 0) + 1) / (tot + V));
    scores.push([label, s]);
  }
  const max = Math.max(...scores.map((x) => x[1]));
  const z = scores.reduce((a, [, s]) => a + Math.exp(s - max), 0);
  const [label, s] = scores.sort((a, b) => b[1] - a[1])[0];
  const confidence = Math.exp(s - max) / z;
  return confidence >= threshold ? { label, confidence } : null;
}
