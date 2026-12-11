SET @sales_channel_exists = (
    SELECT COUNT(*)
    FROM information_schema.columns
    WHERE table_schema = DATABASE()
      AND table_name = 'order'
      AND column_name = 'sales_channel'
);
SET @sales_channel_ddl = IF(
    @sales_channel_exists = 0,
    'ALTER TABLE `order` ADD COLUMN sales_channel VARCHAR(16) NOT NULL DEFAULT ''pos''',
    'SELECT 1'
);
PREPARE sales_channel_statement FROM @sales_channel_ddl;
EXECUTE sales_channel_statement;
DEALLOCATE PREPARE sales_channel_statement;

SET @unpaid_reminder_column_exists = (
    SELECT COUNT(*)
    FROM information_schema.columns
    WHERE table_schema = DATABASE()
      AND table_name = 'order'
      AND column_name = 'telegram_unpaid_notified_at'
);
SET @unpaid_reminder_column_ddl = IF(
    @unpaid_reminder_column_exists = 0,
    'ALTER TABLE `order` ADD COLUMN telegram_unpaid_notified_at DATETIME DEFAULT NULL',
    'SELECT 1'
);
PREPARE unpaid_reminder_column_statement FROM @unpaid_reminder_column_ddl;
EXECUTE unpaid_reminder_column_statement;
DEALLOCATE PREPARE unpaid_reminder_column_statement;

CREATE TABLE IF NOT EXISTS system_setting (
    setting_key VARCHAR(64) NOT NULL PRIMARY KEY,
    setting_value VARCHAR(16) NOT NULL,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
        ON UPDATE CURRENT_TIMESTAMP
);

INSERT IGNORE INTO system_setting (setting_key, setting_value)
VALUES
    ('pos_enabled', '1'),
    ('ecommerce_enabled', '1'),
    ('crm_enabled', '1'),
    ('telegram_auto_enabled', '0');

CREATE TABLE IF NOT EXISTS crm_customer (
    customer_id INT NOT NULL PRIMARY KEY,
    stage VARCHAR(32) NOT NULL DEFAULT 'New Lead',
    telegram_chat_id VARCHAR(64) DEFAULT NULL,
    telegram_username VARCHAR(120) DEFAULT NULL,
    telegram_linked_at DATETIME DEFAULT NULL,
    telegram_last_auto_message_at DATETIME DEFAULT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
        ON UPDATE CURRENT_TIMESTAMP,
    UNIQUE KEY uq_crm_customer_telegram_chat_id (telegram_chat_id)
);

SET @crm_auto_message_column_exists = (
    SELECT COUNT(*)
    FROM information_schema.columns
    WHERE table_schema = DATABASE()
      AND table_name = 'crm_customer'
      AND column_name = 'telegram_last_auto_message_at'
);
SET @crm_auto_message_column_ddl = IF(
    @crm_auto_message_column_exists = 0,
    'ALTER TABLE crm_customer ADD COLUMN telegram_last_auto_message_at DATETIME DEFAULT NULL',
    'SELECT 1'
);
PREPARE crm_auto_message_column_statement FROM @crm_auto_message_column_ddl;
EXECUTE crm_auto_message_column_statement;
DEALLOCATE PREPARE crm_auto_message_column_statement;

CREATE TABLE IF NOT EXISTS crm_telegram_link (
    token_hash CHAR(64) NOT NULL PRIMARY KEY,
    customer_id INT NOT NULL,
    expires_at DATETIME NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    KEY idx_crm_telegram_link_customer (customer_id),
    KEY idx_crm_telegram_link_expiry (expires_at)
);
