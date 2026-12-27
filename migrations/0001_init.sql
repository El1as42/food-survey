-- One row, always there.
CREATE TABLE settings (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  title TEXT NOT NULL,
  deadline TEXT NOT NULL,
  open INTEGER NOT NULL CHECK (open IN (0, 1))
);
INSERT INTO settings (id, title, deadline, open) VALUES (1, 'Essen bestellen', '', 1);

CREATE TABLE people (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  -- Lower case name, so nobody is on the list twice.
  name_key TEXT NOT NULL UNIQUE,
  code TEXT NOT NULL UNIQUE
);

-- The primary key is the person, so there can only ever be one order each.
CREATE TABLE orders (
  person_id INTEGER PRIMARY KEY REFERENCES people (id) ON DELETE CASCADE,
  eating INTEGER NOT NULL CHECK (eating IN (0, 1)),
  items TEXT NOT NULL CHECK (json_valid(items)),
  -- Goes up with every save. The page uses it to notice an outdated draft.
  rev INTEGER NOT NULL DEFAULT 1
);

-- Counts wrong codes per sender. `client` is a keyed hash, not an address.
CREATE TABLE wrong_codes (
  client TEXT PRIMARY KEY,
  fails INTEGER NOT NULL,
  last_at INTEGER NOT NULL
);
