const { db, logError } = require("../util/helper");

const ensurePackageTables = async () => {
    await db.query(`
        CREATE TABLE IF NOT EXISTS product_package (
            id INT NOT NULL PRIMARY KEY AUTO_INCREMENT,
            name VARCHAR(120) NOT NULL,
            description TEXT NULL,
            price DECIMAL(12,2) NOT NULL DEFAULT 0,
            status TINYINT(1) NOT NULL DEFAULT 1,
            create_by VARCHAR(120) NULL,
            create_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
        )
    `);
    await db.query(`
        CREATE TABLE IF NOT EXISTS product_package_item (
            id INT NOT NULL PRIMARY KEY AUTO_INCREMENT,
            package_id INT NOT NULL,
            product_id INT NOT NULL,
            qty INT NOT NULL DEFAULT 1,
            CONSTRAINT fk_product_package_item_package
                FOREIGN KEY (package_id) REFERENCES product_package(id)
                ON DELETE CASCADE,
            CONSTRAINT fk_product_package_item_product
                FOREIGN KEY (product_id) REFERENCES product(id)
        )
    `);
};

const normalizeItems = (items) => {
    if (!Array.isArray(items)) return [];
    return items
        .map((item) => ({
            product_id: Number(item.product_id),
            qty: Number(item.qty),
        }))
        .filter((item) => Number.isInteger(item.product_id) && item.product_id > 0 &&
            Number.isInteger(item.qty) && item.qty > 0);
};

exports.getList = async (req, res) => {
    try {
        await ensurePackageTables();
        const [packages] = await db.query(`
            SELECT id, name, description, price, status, create_by, create_at
            FROM product_package
            ORDER BY id DESC
        `);
        const [items] = await db.query(`
            SELECT pi.package_id, pi.product_id, pi.qty,
                   p.name AS product_name, p.barcode, p.price AS product_price
            FROM product_package_item pi
            LEFT JOIN product p ON p.id = pi.product_id
            ORDER BY pi.id
        `);
        const grouped = new Map();
        for (const item of items) {
            const list = grouped.get(item.package_id) || [];
            list.push(item);
            grouped.set(item.package_id, list);
        }
        res.json({
            list: packages.map((item) => ({
                ...item,
                items: grouped.get(item.id) || [],
            })),
        });
    } catch (error) {
        logError("product_package.getlist", error, res);
    }
};

exports.create = async (req, res) => {
    let connection;
    try {
        await ensurePackageTables();
        const name = typeof req.body.name === "string" ? req.body.name.trim() : "";
        const price = Number(req.body.price);
        const items = normalizeItems(req.body.items);
        if (!name) return res.status(400).json({ error: "Package name is required." });
        if (!Number.isFinite(price) || price < 0) return res.status(400).json({ error: "A valid package price is required." });
        if (!items.length) return res.status(400).json({ error: "Add at least one product to the package." });

        connection = await db.getConnection();
        await connection.beginTransaction();
        const [result] = await connection.query(`
            INSERT INTO product_package (name, description, price, status, create_by)
            VALUES (:name, :description, :price, :status, :create_by)
        `, {
            name,
            description: typeof req.body.description === "string" ? req.body.description.trim() : "",
            price,
            status: Number(req.body.status ?? 1),
            create_by: req.profile?.name || req.profile?.username || String(req.user_id),
        });
        for (const item of items) {
            await connection.query(`
                INSERT INTO product_package_item (package_id, product_id, qty)
                VALUES (:package_id, :product_id, :qty)
            `, { package_id: result.insertId, ...item });
        }
        await connection.commit();
        res.status(201).json({ id: result.insertId, message: "Package created successfully." });
    } catch (error) {
        if (connection) await connection.rollback();
        logError("product_package.create", error, res);
    } finally {
        if (connection) connection.release();
    }
};

exports.update = async (req, res) => {
    let connection;
    try {
        await ensurePackageTables();
        const id = Number(req.body.Id);
        const name = typeof req.body.name === "string" ? req.body.name.trim() : "";
        const price = Number(req.body.price);
        const items = normalizeItems(req.body.items);
        if (!Number.isInteger(id) || id < 1) return res.status(400).json({ error: "A valid package ID is required." });
        if (!name) return res.status(400).json({ error: "Package name is required." });
        if (!Number.isFinite(price) || price < 0) return res.status(400).json({ error: "A valid package price is required." });
        if (!items.length) return res.status(400).json({ error: "Add at least one product to the package." });

        connection = await db.getConnection();
        await connection.beginTransaction();
        const [existing] = await connection.query("SELECT id FROM product_package WHERE id = :id", { id });
        if (!existing.length) {
            await connection.rollback();
            return res.status(404).json({ error: "Package not found." });
        }
        await connection.query(`
            UPDATE product_package
            SET name = :name, description = :description, price = :price, status = :status
            WHERE id = :id
        `, {
            id,
            name,
            description: typeof req.body.description === "string" ? req.body.description.trim() : "",
            price,
            status: Number(req.body.status ?? 1),
        });
        await connection.query("DELETE FROM product_package_item WHERE package_id = :id", { id });
        for (const item of items) {
            await connection.query(`
                INSERT INTO product_package_item (package_id, product_id, qty)
                VALUES (:package_id, :product_id, :qty)
            `, { package_id: id, ...item });
        }
        await connection.commit();
        res.json({ message: "Package updated successfully." });
    } catch (error) {
        if (connection) await connection.rollback();
        logError("product_package.update", error, res);
    } finally {
        if (connection) connection.release();
    }
};

exports.remove = async (req, res) => {
    try {
        await ensurePackageTables();
        const id = Number(req.body.Id);
        if (!Number.isInteger(id) || id < 1) return res.status(400).json({ error: "A valid package ID is required." });
        const [data] = await db.query("DELETE FROM product_package WHERE id = :id", { id });
        if (!data.affectedRows) return res.status(404).json({ error: "Package not found." });
        res.json({ message: "Package deleted successfully." });
    } catch (error) {
        logError("product_package.remove", error, res);
    }
};
