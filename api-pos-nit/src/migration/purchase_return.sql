CREATE TABLE IF NOT EXISTS purchase_return (
    id INT(11) NOT NULL PRIMARY KEY AUTO_INCREMENT,
    purchase_id INT(11) NOT NULL,
    settlement_type VARCHAR(20) NOT NULL,
    settlement_amount DECIMAL(12,2) NOT NULL DEFAULT 0,
    reason VARCHAR(500) DEFAULT NULL,
    returned_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    create_by VARCHAR(120) DEFAULT NULL,
    create_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    KEY idx_purchase_return_purchase_id (purchase_id),
    CONSTRAINT fk_purchase_return_purchase
        FOREIGN KEY (purchase_id) REFERENCES purchase(id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS purchase_return_item (
    id INT(11) NOT NULL PRIMARY KEY AUTO_INCREMENT,
    purchase_return_id INT(11) NOT NULL,
    purchase_product_id INT(11) NOT NULL,
    product_id INT(11) NOT NULL,
    qty INT(11) NOT NULL,
    cost DECIMAL(7,2) NOT NULL,
    discount DECIMAL(7,2) NOT NULL DEFAULT 0,
    amount DECIMAL(12,2) NOT NULL,
    UNIQUE KEY uq_purchase_return_line (purchase_return_id, purchase_product_id),
    KEY idx_purchase_return_item_purchase_product (purchase_product_id),
    KEY idx_purchase_return_item_product (product_id),
    CONSTRAINT fk_purchase_return_item_return
        FOREIGN KEY (purchase_return_id)
        REFERENCES purchase_return(id) ON DELETE CASCADE,
    CONSTRAINT fk_purchase_return_item_purchase_product
        FOREIGN KEY (purchase_product_id)
        REFERENCES purchase_product(id) ON DELETE RESTRICT,
    CONSTRAINT fk_purchase_return_item_product
        FOREIGN KEY (product_id) REFERENCES product(id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
