SET @employee_has_update_at = (
    SELECT COUNT(*)
    FROM information_schema.columns
    WHERE table_schema = DATABASE()
      AND table_name = 'employee'
      AND column_name = 'update_at'
);

SET @employee_update_at_sql = IF(
    @employee_has_update_at = 0,
    'ALTER TABLE employee ADD COLUMN update_at TIMESTAMP NULL DEFAULT NULL ON UPDATE CURRENT_TIMESTAMP',
    'SELECT 1'
);

PREPARE employee_update_at_statement FROM @employee_update_at_sql;
EXECUTE employee_update_at_statement;
DEALLOCATE PREPARE employee_update_at_statement;
