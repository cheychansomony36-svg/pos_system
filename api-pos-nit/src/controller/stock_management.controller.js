const { db, logError } = require("../util/helper");

const ensureStockTable = async () => {
    await db.query(`
        CREATE TABLE IF NOT EXISTS stock_adjustment (
            id INT NOT NULL PRIMARY KEY AUTO_INCREMENT,
            product_id INT NOT NULL,
            adjustment_type VARCHAR(20) NOT NULL,
            quantity INT NOT NULL,
            previous_qty INT NOT NULL,
            new_qty INT NOT NULL,
            reason VARCHAR(255) NULL,
            create_by VARCHAR(120) NULL,
            create_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
            CONSTRAINT fk_stock_adjustment_product
                FOREIGN KEY (product_id) REFERENCES product(id)
        )
    `);
};

exports.getList = async (req, res) => {
    try {
        await ensureStockTable();
        const [list] = await db.query(`
            SELECT sa.*, p.name AS product_name, p.barcode
            FROM stock_adjustment sa
            LEFT JOIN product p ON p.id = sa.product_id
            ORDER BY sa.create_at DESC, sa.id DESC
            LIMIT 500
        `);
        res.json({ list });
    } catch (error) {
        logError("stock_management.getlist", error, res);
    }
};

exports.adjust = async (req, res) => {
    let connection;
    try {
        await ensureStockTable();
        const productId = Number(req.body.product_id);
        const quantity = Number(req.body.quantity);
        const adjustmentType = String(req.body.adjustment_type || "").trim();
        const reason = typeof req.body.reason === "string" ? req.body.reason.trim() : "";

        if (!Number.isInteger(productId) || productId < 1) {
            return res.status(400).json({ error: "A valid product is required." });
        }
        if (!["IN", "OUT", "SET"].includes(adjustmentType)) {
            return res.status(400).json({ error: "Choose a valid adjustment type." });
        }
        if (!Number.isInteger(quantity) || quantity < 0) {
            return res.status(400).json({ error: "Quantity must be a non-negative whole number." });
        }
        if (adjustmentType !== "SET" && quantity < 1) {
            return res.status(400).json({ error: "Adjustment quantity must be greater than zero." });
        }

        connection = await db.getConnection();
        await connection.beginTransaction();
        const [products] = await connection.query(
            "SELECT id, name, qty FROM product WHERE id = :id FOR UPDATE",
            { id: productId }
        );
        if (!products.length) {
            await connection.rollback();
            return res.status(404).json({ error: "Product not found." });
        }

        const previousQty = Number(products[0].qty) || 0;
        const newQty =
            adjustmentType === "IN"
                ? previousQty + quantity
                : adjustmentType === "OUT"
                    ? previousQty - quantity
                    : quantity;
        if (newQty < 0) {
            await connection.rollback();
            return res.status(409).json({
                error: `Not enough stock. Available quantity: ${previousQty}.`,
            });
        }

        await connection.query(
            "UPDATE product SET qty = :qty WHERE id = :id",
            { qty: newQty, id: productId }
        );
        await connection.query(`
            INSERT INTO stock_adjustment
                (product_id, adjustment_type, quantity, previous_qty, new_qty, reason, create_by)
            VALUES
                (:product_id, :adjustment_type, :quantity, :previous_qty, :new_qty, :reason, :create_by)
        `, {
            product_id: productId,
            adjustment_type: adjustmentType,
            quantity,
            previous_qty: previousQty,
            new_qty: newQty,
            reason: reason || null,
            create_by: req.profile?.name || req.profile?.username || String(req.user_id),
        });
        await connection.commit();
        res.json({
            message: "Stock adjusted successfully.",
            previous_qty: previousQty,
            new_qty: newQty,
        });
    } catch (error) {
        if (connection) await connection.rollback();
        logError("stock_management.adjust", error, res);
    } finally {
        if (connection) connection.release();
    }
};
