ALTER TABLE expense
    ADD COLUMN payroll_id INT UNSIGNED NULL,
    ADD UNIQUE KEY uq_expense_payroll_id (payroll_id),
    ADD CONSTRAINT fk_expense_payroll
        FOREIGN KEY (payroll_id) REFERENCES payroll(id);

INSERT INTO expense_type (name, description, status)
SELECT 'Salaries', 'Employee payroll payments.', 'Active'
WHERE NOT EXISTS (
    SELECT 1
    FROM expense_type
    WHERE LOWER(name) IN ('salary', 'salaries', 'staff payroll')
);

INSERT INTO expense
    (payroll_id, expense_type_id, type, reference_no, name, amount, expense_date, note)
SELECT p.id,
       expense_type.id,
       expense_type.name,
       CONCAT('PAYROLL-', p.id),
       LEFT(CONCAT('Salary - ', e.firstname, ' ', e.lastname, ' (', p.payroll_month, ')'), 150),
       p.net_salary,
       CURDATE(),
       CONCAT('Payroll for ', p.payroll_month, ' (existing Paid record)')
FROM payroll p
INNER JOIN employee e ON e.id = p.employee_id
INNER JOIN (
    SELECT id, name
    FROM expense_type
    WHERE LOWER(name) IN ('salary', 'salaries', 'staff payroll')
    ORDER BY
        CASE LOWER(name)
            WHEN 'staff payroll' THEN 0
            WHEN 'salary' THEN 1
            ELSE 2
        END
    LIMIT 1
) AS expense_type
LEFT JOIN expense linked_expense ON linked_expense.payroll_id = p.id
WHERE p.status = 1
  AND linked_expense.id IS NULL;
