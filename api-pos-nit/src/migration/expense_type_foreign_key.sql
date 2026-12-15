ALTER TABLE expense
    MODIFY COLUMN expense_type_id INT(10) UNSIGNED DEFAULT NULL;

UPDATE expense e
JOIN (
    SELECT name, MIN(id) AS id
    FROM expense_type
    GROUP BY name
) et ON BINARY et.name = BINARY e.name
SET e.expense_type_id = et.id
WHERE e.expense_type_id IS NULL;

ALTER TABLE expense
    ADD CONSTRAINT fk_expense_expense_type
    FOREIGN KEY (expense_type_id) REFERENCES expense_type(id);
