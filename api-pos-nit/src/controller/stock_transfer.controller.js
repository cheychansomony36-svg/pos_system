const { db, logError } = require("../util/helper");
const { createNotifications } = require("../util/notification");

const ensureStockTransferTables = async () => {
    await db.query(`
        CREATE TABLE IF NOT EXISTS branch_stock (
            branch_id INT NOT NULL,
            product_id INT NOT NULL,
            qty INT NOT NULL DEFAULT 0,
            PRIMARY KEY (branch_id, product_id),
            CONSTRAINT fk_branch_stock_branch FOREIGN KEY (branch_id) REFERENCES branch(id),
            CONSTRAINT fk_branch_stock_product FOREIGN KEY (product_id) REFERENCES product(id)
        )
    `);
    await db.query(`
        CREATE TABLE IF NOT EXISTS stock_transfer (
            id INT NOT NULL PRIMARY KEY AUTO_INCREMENT,
            transfer_no VARCHAR(80) NOT NULL,
            source_branch_id INT NOT NULL,
            destination_branch_id INT NOT NULL,
            status VARCHAR(30) NOT NULL DEFAULT 'Completed',
            remark TEXT NULL,
            create_by VARCHAR(120) NULL,
            create_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
            CONSTRAINT fk_stock_transfer_source FOREIGN KEY (source_branch_id) REFERENCES branch(id),
            CONSTRAINT fk_stock_transfer_destination FOREIGN KEY (destination_branch_id) REFERENCES branch(id)
        )
    `);
    await db.query(`
        CREATE TABLE IF NOT EXISTS stock_transfer_item (
            id INT NOT NULL PRIMARY KEY AUTO_INCREMENT,
            transfer_id INT NOT NULL,
            product_id INT NOT NULL,
            qty INT NOT NULL,
            CONSTRAINT fk_stock_transfer_item_transfer FOREIGN KEY (transfer_id) REFERENCES stock_transfer(id) ON DELETE CASCADE,
            CONSTRAINT fk_stock_transfer_item_product FOREIGN KEY (product_id) REFERENCES product(id)
        )
    `);

    await db.query(`
        INSERT IGNORE INTO branch_stock (branch_id, product_id, qty)
        SELECT b.id, p.id, p.qty
        FROM branch b
        CROSS JOIN product p
        WHERE b.is_main = 1
    `);
};

exports.getList = async (req, res) => {
    try {
        await ensureStockTransferTables();
        const [list] = await db.query(`
            SELECT st.*,
                   sb.name AS source_branch_name,
                   db.name AS destination_branch_name,
                   COALESCE(SUM(sti.qty), 0) AS total_qty,
                   COUNT(sti.id) AS item_count
            FROM stock_transfer st
            LEFT JOIN branch sb ON sb.id = st.source_branch_id
            LEFT JOIN branch db ON db.id = st.destination_branch_id
            LEFT JOIN stock_transfer_item sti ON sti.transfer_id = st.id
            GROUP BY st.id
            ORDER BY st.create_at DESC, st.id DESC
            LIMIT 500
        `);

        const [items] = await db.query(`
            SELECT sti.*, p.name AS product_name, p.barcode
            FROM stock_transfer_item sti
            LEFT JOIN product p ON p.id = sti.product_id
            ORDER BY sti.id
        `);
        const grouped = new Map();
        for (const item of items) {
            const rowList = grouped.get(item.transfer_id) || [];
            rowList.push(item);
            grouped.set(item.transfer_id, rowList);
        }
        res.json({
            list: list.map((item) => ({
                ...item,
                items: grouped.get(item.id) || [],
            })),
        });
    } catch (error) {
        logError("stock_transfer.getlist", error, res);
    }
};

exports.getStock = async (req, res) => {
    try {
        await ensureStockTransferTables();
        const branchId = Number(req.query.branch_id);
        if (!Number.isInteger(branchId) || branchId < 1) {
            return res.status(400).json({ error: "A valid branch is required." });
        }
        const [list] = await db.query(`
            SELECT p.id AS product_id, p.name, p.barcode, p.category_id,
                   c.name AS category_name, p.brand,
                   COALESCE(bs.qty, 0) AS qty
            FROM product p
            LEFT JOIN category c ON c.id = p.category_id
            LEFT JOIN branch_stock bs ON bs.product_id = p.id AND bs.branch_id = :branch_id
            WHERE p.status = 1
            ORDER BY p.name
        `, { branch_id: branchId });
        res.json({ list });
    } catch (error) {
        logError("stock_transfer.getstock", error, res);
    }
};

exports.create = async (req, res) => {
    let connection;
    try {
        await ensureStockTransferTables();
        const sourceBranchId = Number(req.body.source_branch_id);
        const destinationBranchId = Number(req.body.destination_branch_id);
        const remark = typeof req.body.remark === "string" ? req.body.remark.trim() : "";
        const items = Array.isArray(req.body.items)
            ? req.body.items.map((item) => ({
                product_id: Number(item.product_id),
                qty: Number(item.qty),
            }))
            : [];

        if (!Number.isInteger(sourceBranchId) || sourceBranchId < 1 ||
            !Number.isInteger(destinationBranchId) || destinationBranchId < 1) {
            return res.status(400).json({ error: "Source and destination branches are required." });
        }
        if (Number(sourceBranchId) === Number(destinationBranchId)) {
            return res.status(400).json({ error: "Source and destination branches must be different." });
        }
        if (!items.length) {
            return res.status(400).json({ error: "Add at least one product to transfer." });
        }
        const productIds = new Set();
        for (const item of items) {
            if (!Number.isInteger(item.product_id) || item.product_id < 1 ||
                !Number.isInteger(item.qty) || item.qty < 1) {
                return res.status(400).json({ error: "Each transfer item must have a valid product and quantity." });
            }
            if (productIds.has(item.product_id)) {
                return res.status(400).json({ error: "Each product can only be added once." });
            }
            productIds.add(item.product_id);
        }

        connection = await db.getConnection();
        await connection.beginTransaction();
        const [branches] = await connection.query(
            "SELECT id, name FROM branch WHERE id IN (:source, :destination) AND status = 1",
            { source: sourceBranchId, destination: destinationBranchId }
        );
        if (branches.length !== 2) {
            await connection.rollback();
            return res.status(400).json({ error: "A valid active source and destination branch is required." });
        }

        for (const item of items) {
            const [stockRows] = await connection.query(
                `SELECT qty FROM branch_stock
                 WHERE branch_id = :branch_id AND product_id = :product_id
                 FOR UPDATE`,
                { branch_id: sourceBranchId, product_id: item.product_id }
            );
            const available = Number(stockRows[0]?.qty) || 0;
            if (available < item.qty) {
                await connection.rollback();
                return res.status(409).json({
                    error: `Not enough stock. Available at source branch: ${available}.`,
                });
            }
        }

        const transferNo = `ST-${Date.now()}`;
        const [transferResult] = await connection.query(`
            INSERT INTO stock_transfer
                (transfer_no, source_branch_id, destination_branch_id, status, remark, create_by)
            VALUES
                (:transfer_no, :source_branch_id, :destination_branch_id, 'Completed', :remark, :create_by)
        `, {
            transfer_no: transferNo,
            source_branch_id: sourceBranchId,
            destination_branch_id: destinationBranchId,
            remark: remark || null,
            create_by: req.profile?.name || req.profile?.username || String(req.user_id),
        });

        for (const item of items) {
            await connection.query(`
                UPDATE branch_stock
                SET qty = qty - :qty
                WHERE branch_id = :branch_id AND product_id = :product_id
            `, { branch_id: sourceBranchId, product_id: item.product_id, qty: item.qty });
            await connection.query(`
                INSERT INTO branch_stock (branch_id, product_id, qty)
                VALUES (:branch_id, :product_id, :qty)
                ON DUPLICATE KEY UPDATE qty = qty + VALUES(qty)
            `, { branch_id: destinationBranchId, product_id: item.product_id, qty: item.qty });
            await connection.query(`
                INSERT INTO stock_transfer_item (transfer_id, product_id, qty)
                VALUES (:transfer_id, :product_id, :qty)
            `, { transfer_id: transferResult.insertId, ...item });
        }

        const sourceBranch = branches.find((branch) => Number(branch.id) === sourceBranchId);
        const destinationBranch = branches.find((branch) => Number(branch.id) === destinationBranchId);
        const totalQty = items.reduce((total, item) => total + item.qty, 0);
        const productLabel = items.length === 1 ? "product" : "products";
        await createNotifications(connection, {
            roleIds: [1, 2, 5],
            branchId: sourceBranchId,
            title: "Stock transfer sent",
            message: `${totalQty} ${productLabel} sent to ${destinationBranch.name} (${transferNo}).`,
            type: "stock_transfer",
            link: "/product/stock-transfer",
        });
        await createNotifications(connection, {
            roleIds: [1, 2, 5],
            branchId: destinationBranchId,
            title: "Stock transfer received",
            message: `${totalQty} ${productLabel} received from ${sourceBranch.name} (${transferNo}).`,
            type: "stock_transfer",
            link: "/product/stock-transfer",
        });

        await connection.commit();
        res.status(201).json({ id: transferResult.insertId, transfer_no: transferNo, message: "Stock transferred successfully." });
    } catch (error) {
        if (connection) await connection.rollback();
        logError("stock_transfer.create", error, res);
    } finally {
        if (connection) connection.release();
    }
};
