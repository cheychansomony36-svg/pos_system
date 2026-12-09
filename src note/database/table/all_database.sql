CREATE TABLE role (
    id INT(11) NOT NULL PRIMARY KEY AUTO_INCREMENT,
    name VARCHAR(120) NOT NULL,
    code VARCHAR(120) NOT NULL,
    status TINYINT(1) NOT NULL DEFAULT 0
);

INSERT INTO role (name,code) VALUES
("Admin",'admin'),
("Manager",'manager'),
("Account",'account'),
("Cashier",'cashier');

-- --------------------------------------------------------
CREATE TABLE user (
    id INT(11) NOT NULL PRIMARY KEY AUTO_INCREMENT,
    role_id INT(11) DEFAULT NULL, -- FK
    name VARCHAR(120) DEFAULT NULL,
    username VARCHAR(255) NOT NULL UNIQUE,
    password VARCHAR(255) DEFAULT NULL,
    is_active TINYINT(1) DEFAULT NULL,
    create_by VARCHAR(120) DEFAULT NULL,
    create_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP()
);

-- --------------------------------------------------------

CREATE TABLE `category` (
  `id` int(11) NOT NULL,
  `name` varchar(120) NOT NULL,
  `description` text DEFAULT NULL,
  `parent_id` int(11) DEFAULT NULL,
  `status` tinyint(1) DEFAULT NULL,
  `create_at` timestamp NOT NULL DEFAULT current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

INSERT INTO `category` (`id`, `name`, `description`, `parent_id`, `status`, `create_at`) VALUES
(1, 'Computer', 'Des Computers', NULL, 1, '2024-08-07 14:28:45'),
(2, 'Phone', 'Des Phone', NULL, 1, '2024-08-07 14:31:19'),
(3, 'Monitor', 'Des Monitor', NULL, 1, '2024-08-07 14:32:19'),
(4, 'Test101', 'Des Test 101', NULL, 1, '2024-08-07 14:35:02'),
(5, 'Test102', 'Des Test 102', NULL, 1, '2024-08-07 14:35:02'),
(6, 'Test104', 'Des Test104', NULL, 0, '2024-08-07 14:35:02'),
(8, 'Test105', 'De 104', NULL, 1, '2024-08-12 14:41:16'),
(9, 'Test105', 'De 104', NULL, 1, '2024-08-12 14:42:18'),
(10, 'Test106', 'De 106', NULL, 0, '2024-08-12 14:43:35'),
(11, 'Sok', 'Som', NULL, 1, '2024-08-12 14:53:21'),
(12, 'Printer101', 'Des ', NULL, NULL, '2024-08-12 14:54:53'),
(13, 'Printer102', 'Des ', NULL, NULL, '2024-08-12 14:55:08'),
(15, 'Test update', 'Test update', NULL, 1, '2024-08-12 15:00:42'),
(16, 'Test107', 'Des ', NULL, NULL, '2024-08-15 13:57:30'),
(17, 'Test108', NULL, NULL, NULL, '2024-08-15 14:04:52');

-- --------------------------------------------------------

CREATE TABLE customer (
    id INT(11) NOT NULL PRIMARY KEY AUTO_INCREMENT,
    name VARCHAR(120) NOT NULL,
    tel VARCHAR(18) DEFAULT NULL,
    email VARCHAR(120) DEFAULT NULL,
    address TEXT DEFAULT NULL,
    gender TINYINT(1) DEFAULT NULL,
    type VARCHAR(120) DEFAULT NULL,
    create_by VARCHAR(120) DEFAULT NULL,
    create_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP()
);
-- --------------------------------------------------------

CREATE TABLE supplier (
    id INT(11) NOT NULL PRIMARY KEY AUTO_INCREMENT,
    name VARCHAR(120) NOT NULL,
    tel VARCHAR(18) DEFAULT NULL,
    code VARCHAR(18) DEFAULT NULL,
    email VARCHAR(120) DEFAULT NULL,
    address TEXT DEFAULT NULL,
    website VARCHAR(120) DEFAULT NULL,
    note TEXT DEFAULT NULL,
    create_by VARCHAR(120) DEFAULT NULL,
    create_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP()
);
-- --------------------------------------------------------

CREATE TABLE product (
    id INT(11) NOT NULL PRIMARY KEY AUTO_INCREMENT,
    category_id INT(11) NOT NULL,
    name VARCHAR(120) NOT NULL,
    brand VARCHAR(120) NOT NULL,
    Description TEXT DEFAULT NULL,
    qty INT(6) DEFAULT 0 NOT NULL,
    price DECIMAL(7,2) DEFAULT 0 NOT NULL,
    discount DECIMAL(3,2) DEFAULT 0 NOT NULL,
    status TINYINT(1) DEFAULT 0,
    image VARCHAR(255) DEFAULT NULL,
    create_by VARCHAR(120) DEFAULT NULL,
    create_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP()
);
-- --------------------------------------------------------

CREATE TABLE product_image (
    id INT(11) NOT NULL PRIMARY KEY AUTO_INCREMENT,
    product_id INT(11),
    image VARCHAR(255) NOT NULL
);
-- --------------------------------------------------------

CREATE TABLE `order` (
    id INT(11) NOT NULL PRIMARY KEY AUTO_INCREMENT,
    order_no VARCHAR(120) NOT NULL,
    customer_id INT(11) DEFAULT NULL,
    user_id INT(11) DEFAULT NULL,
    paid_amount DECIMAL(7,2) DEFAULT 0 NOT NULL,
    payment_method VARCHAR(120) DEFAULT NULL,
    remark TEXT DEFAULT NULL,
    create_by VARCHAR(120) DEFAULT NULL,
    create_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP()
);
-- --------------------------------------------------------

CREATE TABLE order_detail (
    id INT(11) NOT NULL PRIMARY KEY AUTO_INCREMENT,
    order_id INT(11),
    product_id INT(11),
    qty INT(6) DEFAULT 0 NOT NULL,
    price DECIMAL(7,2) DEFAULT 0 NOT NULL,
    discount DECIMAL(7,2) DEFAULT 0 NOT NULL,
    total DECIMAL(7,2) DEFAULT 0
);
-- --------------------------------------------------------

CREATE TABLE purchase (
    id INT(11) NOT NULL PRIMARY KEY AUTO_INCREMENT,
    supplier_id INT(11),
    ref VARCHAR(255) NOT NULL,
    shipp_company VARCHAR(255) NOT NULL,
    shipp_cost DECIMAL(7,2) DEFAULT 0,
    paid_amount DECIMAL(7,2) DEFAULT 0,
    paid_date DATETIME,
    status VARCHAR(120) DEFAULT NULL,
    create_by VARCHAR(120) DEFAULT NULL,
    create_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);
-- --------------------------------------------------------

CREATE TABLE purchase_product (
    id INT(11) NOT NULL PRIMARY KEY AUTO_INCREMENT,
    purchase_id INT(11),
    product_id INT(11),
    qty INT(11) DEFAULT 0,
    cost DECIMAL(7,2) DEFAULT 0,
    discount DECIMAL(7,2) DEFAULT 0,
    amount DECIMAL(7,2) DEFAULT 0,
    retail_price DECIMAL(7,2) DEFAULT 0,
    remark TEXT DEFAULT NULL,
    status VARCHAR(120) DEFAULT NULL,
    create_by VARCHAR(120) DEFAULT NULL,
    create_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);
-- --------------------------------------------------------

CREATE TABLE expense_type (
    id INT(10) UNSIGNED NOT NULL PRIMARY KEY AUTO_INCREMENT,
    name VARCHAR(255) NOT NULL,
    code VARCHAR(255) DEFAULT NULL
);
-- --------------------------------------------------------

CREATE TABLE expense (
    id INT(11) NOT NULL PRIMARY KEY AUTO_INCREMENT,
    expense_type_id INT(10) UNSIGNED DEFAULT NULL,
    ref_no VARCHAR(255) NOT NULL,
    name VARCHAR(255) NOT NULL,
    amount DECIMAL(7,2) DEFAULT 0,
    remark TEXT DEFAULT NULL,
    expense_date datetime,
    create_by VARCHAR(120) DEFAULT NULL,
    create_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);