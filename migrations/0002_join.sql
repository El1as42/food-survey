-- Ordering closes by itself at this moment (milliseconds), empty means never.
-- The free text in `deadline` is no longer used.
ALTER TABLE settings ADD COLUMN closes_at INTEGER;
-- How many people the organiser expects, 0 means unknown.
ALTER TABLE settings ADD COLUMN expected INTEGER NOT NULL DEFAULT 0;
-- 1 as soon as somebody uses this name. Before that, whoever types it takes it over.
ALTER TABLE people ADD COLUMN claimed INTEGER NOT NULL DEFAULT 0;
UPDATE people SET claimed = 1 WHERE id IN (SELECT person_id FROM orders);
