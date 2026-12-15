ALTER TABLE `user`
    ADD COLUMN IF NOT EXISTS `branch_id` INT NULL AFTER `role_id`;

ALTER TABLE `order`
    ADD COLUMN IF NOT EXISTS `branch_id` INT NULL AFTER `user_id`;

ALTER TABLE `expense`
    ADD COLUMN IF NOT EXISTS `branch_id` INT NULL AFTER `expense_type_id`;

ALTER TABLE `payroll`
    ADD COLUMN IF NOT EXISTS `branch_id` INT NULL AFTER `employee_id`;

UPDATE `user` u
JOIN branch b ON b.is_main = 1
SET u.branch_id = b.id
WHERE u.branch_id IS NULL;

UPDATE `order` o
LEFT JOIN `user` u ON u.id = o.user_id
JOIN branch b ON b.is_main = 1
SET o.branch_id = COALESCE(o.branch_id, u.branch_id, b.id)
WHERE o.branch_id IS NULL;

UPDATE expense e
JOIN branch b ON b.is_main = 1
SET e.branch_id = b.id
WHERE e.branch_id IS NULL;

UPDATE payroll p
JOIN branch b ON b.is_main = 1
SET p.branch_id = b.id
WHERE p.branch_id IS NULL;

CREATE TABLE IF NOT EXISTS notifications (
    id INT NOT NULL PRIMARY KEY AUTO_INCREMENT,
    title VARCHAR(160) NOT NULL,
    message TEXT NOT NULL,
    type VARCHAR(50) NOT NULL,
    role_id INT NOT NULL,
    branch_id INT NULL,
    link VARCHAR(255) NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_notifications_inbox (role_id, branch_id, created_at)
);

CREATE TABLE IF NOT EXISTS notification_reads (
    notification_id INT NOT NULL,
    user_id INT NOT NULL,
    read_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (notification_id, user_id),
    CONSTRAINT fk_notification_reads_notification
        FOREIGN KEY (notification_id) REFERENCES notifications(id) ON DELETE CASCADE,
    CONSTRAINT fk_notification_reads_user
        FOREIGN KEY (user_id) REFERENCES `user`(id) ON DELETE CASCADE
);
