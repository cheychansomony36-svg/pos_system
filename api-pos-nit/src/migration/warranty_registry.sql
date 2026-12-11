CREATE TABLE IF NOT EXISTS warranty_registry (
    id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    serial_number VARCHAR(100) NOT NULL,
    order_reference VARCHAR(80) NOT NULL DEFAULT '',
    product_id INT NOT NULL,
    customer_id INT NOT NULL,
    purchase_date DATE NOT NULL,
    expiry_date DATE NOT NULL,
    hardware_months SMALLINT UNSIGNED NOT NULL,
    battery_months SMALLINT UNSIGNED NOT NULL DEFAULT 0,
    status ENUM('Active', 'Claimed', 'Expired') NOT NULL DEFAULT 'Active',
    claim_stage VARCHAR(32) NOT NULL DEFAULT 'Received',
    claim_note TEXT NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
        ON UPDATE CURRENT_TIMESTAMP,
    UNIQUE KEY uq_warranty_registry_serial_number (serial_number),
    KEY idx_warranty_registry_customer (customer_id),
    KEY idx_warranty_registry_product (product_id),
    KEY idx_warranty_registry_expiry (expiry_date)
);
