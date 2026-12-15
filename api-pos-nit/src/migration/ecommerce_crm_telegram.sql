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

CREATE TABLE IF NOT EXISTS crm_deal (
    id INT NOT NULL PRIMARY KEY AUTO_INCREMENT,
    customer_id INT NOT NULL,
    title VARCHAR(180) NOT NULL,
    deal_value DECIMAL(12,2) NOT NULL DEFAULT 0,
    stage VARCHAR(24) NOT NULL DEFAULT 'lead',
    probability TINYINT UNSIGNED NOT NULL DEFAULT 20,
    close_date DATE DEFAULT NULL,
    won_at DATETIME DEFAULT NULL,
    tag VARCHAR(80) DEFAULT NULL,
    create_by VARCHAR(120) DEFAULT NULL,
    create_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    update_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
        ON UPDATE CURRENT_TIMESTAMP,
    KEY idx_crm_deal_customer (customer_id),
    KEY idx_crm_deal_stage (stage),
    KEY idx_crm_deal_won_at (won_at),
    KEY idx_crm_deal_create_at (create_at)
);

CREATE TABLE IF NOT EXISTS crm_followup (
    id INT NOT NULL PRIMARY KEY AUTO_INCREMENT,
    customer_id INT NOT NULL,
    title VARCHAR(200) NOT NULL,
    channel VARCHAR(16) NOT NULL DEFAULT 'call',
    priority VARCHAR(16) NOT NULL DEFAULT 'Medium',
    due_at DATETIME NOT NULL,
    status VARCHAR(16) NOT NULL DEFAULT 'pending',
    create_by VARCHAR(120) DEFAULT NULL,
    create_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    update_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
        ON UPDATE CURRENT_TIMESTAMP,
    completed_at DATETIME DEFAULT NULL,
    KEY idx_crm_followup_customer (customer_id),
    KEY idx_crm_followup_status_due (status, due_at),
    KEY idx_crm_followup_create_at (create_at)
);

CREATE TABLE IF NOT EXISTS crm_activity (
    id INT NOT NULL PRIMARY KEY AUTO_INCREMENT,
    event_type VARCHAR(32) NOT NULL,
    summary VARCHAR(255) NOT NULL,
    customer_id INT DEFAULT NULL,
    deal_id INT DEFAULT NULL,
    followup_id INT DEFAULT NULL,
    create_by VARCHAR(120) DEFAULT NULL,
    create_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    KEY idx_crm_activity_create_at (create_at),
    KEY idx_crm_activity_customer (customer_id)
);
