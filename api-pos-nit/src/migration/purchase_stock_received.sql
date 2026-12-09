ALTER TABLE purchase
    ADD COLUMN stock_applied TINYINT(1) NOT NULL DEFAULT 0;

UPDATE purchase
SET stock_applied = 1;
