-- Everything the evening left behind. Orders go together with their people.
DELETE FROM orders;
DELETE FROM people;
DELETE FROM wrong_codes;
UPDATE settings SET title = 'Essen bestellen', closes_at = NULL, expected = 0, open = 1;
