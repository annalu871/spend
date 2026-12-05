CREATE TABLE IF NOT EXISTS categories (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  tab TEXT NOT NULL,            -- spaces | moments | experiences | longterm
  name TEXT NOT NULL,
  sort INTEGER NOT NULL DEFAULT 0,
  hidden INTEGER NOT NULL DEFAULT 0,  -- 1 = left off its tab
  target INTEGER NOT NULL DEFAULT 0,  -- 1 = an area to optimize, shown on home
  horizon INTEGER NOT NULL DEFAULT 1  -- months each purchase is spread over: 1, 3 or 12
);
-- on a database made before these three columns existed:
--   ALTER TABLE categories ADD COLUMN hidden INTEGER NOT NULL DEFAULT 0;
--   ALTER TABLE categories ADD COLUMN target INTEGER NOT NULL DEFAULT 0;
--   ALTER TABLE categories ADD COLUMN horizon INTEGER NOT NULL DEFAULT 1;
CREATE TABLE IF NOT EXISTS transactions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ext_id TEXT UNIQUE,           -- simplefin account:tx id
  account_id TEXT,
  date TEXT NOT NULL,           -- YYYY-MM-DD
  store TEXT NOT NULL DEFAULT '',
  item TEXT NOT NULL DEFAULT '',
  raw TEXT NOT NULL DEFAULT '', -- bank description, used for learning
  amount INTEGER NOT NULL,      -- cents, positive = money spent
  tab TEXT,                     -- null = unsorted
  category_id INTEGER,
  rating INTEGER,               -- 0..3
  note TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL,         -- pending | confirmed | ignored
  skip_suggested INTEGER NOT NULL DEFAULT 0,
  no_guess INTEGER NOT NULL DEFAULT 0, -- you rejected its guess: not guessed again
  confidence REAL,
  source TEXT NOT NULL,         -- simplefin | manual | import | bank
  gmail_checked TEXT,           -- date Gmail was last searched for this purchase's receipt
  ai_label TEXT,                -- AI category guess: category id, 'skip', or '' when unsure
  ai_key TEXT,                  -- what that guess was made from; a new guess is asked for when it changes
  trip_id INTEGER,              -- trip this purchase was part of (on top of its category)
  trip_key TEXT,                -- what the AI trip check was made from (store, item, open trips)
  trip_set INTEGER NOT NULL DEFAULT 0, -- 1 = trip chosen by hand, so the AI trip check leaves it alone
  refund_of INTEGER,            -- on a bank credit: the purchase it refunds
  my_share INTEGER,             -- paid for friends: cents that were yours (null = all yours)
  bank_pending INTEGER NOT NULL DEFAULT 0, -- 1 = not posted at the bank yet (simplefin pending)
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS tx_date ON transactions(date);
CREATE INDEX IF NOT EXISTS tx_status ON transactions(status);
CREATE INDEX IF NOT EXISTS tx_refund_of ON transactions(refund_of);
CREATE TABLE IF NOT EXISTS accounts (
  id TEXT PRIMARY KEY, name TEXT, org TEXT, balance INTEGER, balance_date TEXT
);
CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT);
CREATE TABLE IF NOT EXISTS returns (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  tx_id INTEGER NOT NULL UNIQUE,  -- the purchase being returned
  due_date TEXT,                  -- YYYY-MM-DD, last day to send it back
  method TEXT NOT NULL DEFAULT '',-- FedEx, Whole Foods, UPS...
  dropped_off INTEGER NOT NULL DEFAULT 0,
  refund_tx_id INTEGER,           -- bank credit that paid it back (found automatically)
  paid_manual INTEGER NOT NULL DEFAULT 0,
  gmail_id TEXT,                  -- email with the return QR code / label
  gmail_checked TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS trips (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  start_date TEXT NOT NULL,       -- YYYY-MM-DD
  end_date TEXT NOT NULL,         -- YYYY-MM-DD, inclusive
  done INTEGER NOT NULL DEFAULT 0, -- 1 once marked complete: no longer offered on purchases
  rating INTEGER,                 -- the trip overall, 0-3 like purchases
  category_id INTEGER,            -- its type: a category on the trips tab (big trips, small trips…)
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS venmo (
  gmail_id TEXT PRIMARY KEY,      -- the Venmo email, read once
  date TEXT NOT NULL,
  dir TEXT NOT NULL,              -- in | out | skip
  name TEXT NOT NULL DEFAULT '',
  amount INTEGER NOT NULL DEFAULT 0,
  note TEXT NOT NULL DEFAULT '',
  tx_id INTEGER                   -- for money in: the split purchase it paid back
);
