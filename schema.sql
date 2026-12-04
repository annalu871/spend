CREATE TABLE IF NOT EXISTS categories (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  tab TEXT NOT NULL,            -- spaces | moments | longterm
  name TEXT NOT NULL,
  sort INTEGER NOT NULL DEFAULT 0
);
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
  confidence REAL,
  source TEXT NOT NULL,         -- simplefin | manual | import
  gmail_checked TEXT,           -- date Gmail was last searched for this purchase's receipt
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS tx_date ON transactions(date);
CREATE INDEX IF NOT EXISTS tx_status ON transactions(status);
CREATE TABLE IF NOT EXISTS accounts (
  id TEXT PRIMARY KEY, name TEXT, org TEXT, balance INTEGER, balance_date TEXT
);
CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT);
