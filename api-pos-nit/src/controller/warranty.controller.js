const { db, logError } = require("../util/helper");
const { ensureCrmSchema, sendTelegramMessage } = require("../util/telegram");

let warrantySchemaPromise;

const claimStages = [
    "Received",
    "Diagnostic",
    "Repair / Part Replace",
    "Ready for Pickup",
];

const isValidDate = (value) => {
    if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
        return false;
    }
    const date = new Date(`${value}T00:00:00.000Z`);
    return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
};

const getPositiveId = (value) => {
    const id = Number(value);
    return Number.isInteger(id) && id > 0 ? id : null;
};

const ensureWarrantySchema = async () => {
    if (!warrantySchemaPromise) {
        warrantySchemaPromise = db.query(`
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
            )
        `).catch((error) => {
            warrantySchemaPromise = null;
            throw error;
        });
    }

    await warrantySchemaPromise;
};

exports.getList = async (req, res) => {
    try {
        await ensureWarrantySchema();
        await ensureCrmSchema();
        const search = typeof req.query.search === "string"
            ? req.query.search.trim()
            : "";
        const status = typeof req.query.status === "string"
            ? req.query.status.trim()
            : "";
        if (status && !["Active", "Expiring Soon", "Claimed", "Expired"].includes(status)) {
            return res.status(400).json({ error: "A valid warranty status is required." });
        }

        const conditions = [];
        const params = {};
        if (search) {
            conditions.push(`(
                w.serial_number LIKE :search
                OR w.order_reference LIKE :search
                OR p.name LIKE :search
                OR p.barcode LIKE :search
                OR c.name LIKE :search
                OR c.tel LIKE :search
            )`);
            params.search = `%${search}%`;
        }
        if (status) {
            conditions.push(`(
                CASE
                    WHEN w.status <> 'Claimed' AND w.expiry_date < CURDATE() THEN 'Expired'
                    WHEN w.status <> 'Claimed'
                         AND w.expiry_date <= DATE_ADD(CURDATE(), INTERVAL 30 DAY)
                        THEN 'Expiring Soon'
                    ELSE w.status
                END
            ) = :status`);
            params.status = status;
        }

        const whereClause = conditions.length
            ? `WHERE ${conditions.join(" AND ")}`
            : "";
        const [list] = await db.query(
            `SELECT
                w.id, w.serial_number, w.order_reference, w.product_id,
                w.customer_id, w.purchase_date, w.expiry_date,
                w.hardware_months, w.battery_months, w.status,
                w.claim_stage, w.claim_note, w.created_at, w.updated_at,
                p.name AS product_name, p.barcode AS product_barcode,
                c.name AS customer_name, c.tel AS customer_tel,
                c.email AS customer_email, cc.telegram_chat_id,
                CASE
                    WHEN w.status <> 'Claimed' AND w.expiry_date < CURDATE() THEN 'Expired'
                    WHEN w.status <> 'Claimed'
                         AND w.expiry_date <= DATE_ADD(CURDATE(), INTERVAL 30 DAY)
                        THEN 'Expiring Soon'
                    ELSE w.status
                END AS display_status
             FROM warranty_registry w
             INNER JOIN product p ON p.id = w.product_id
             INNER JOIN customer c ON c.id = w.customer_id
             LEFT JOIN crm_customer cc ON cc.customer_id = c.id
             ${whereClause}
             ORDER BY w.id DESC`,
            params
        );
        res.json({ list });
    } catch (error) {
        logError("warranty.getList", error, res);
    }
};

exports.create = async (req, res) => {
    try {
        await ensureWarrantySchema();
        const body = req.body || {};
        const serialNumber = typeof body.serial_number === "string"
            ? body.serial_number.trim().toUpperCase()
            : "";
        const orderReference = typeof body.order_reference === "string"
            ? body.order_reference.trim()
            : "";
        const productId = getPositiveId(body.product_id);
        const customerId = getPositiveId(body.customer_id);
        const purchaseDate = body.purchase_date;
        const hardwareMonths = Number(body.hardware_months);
        const batteryMonths = Number(body.battery_months ?? 0);

        if (!serialNumber || serialNumber.length > 100) {
            return res.status(400).json({
                error: "Serial number is required and must be 100 characters or fewer.",
            });
        }
        if (orderReference.length > 80) {
            return res.status(400).json({
                error: "Order reference must be 80 characters or fewer.",
            });
        }
        if (!productId || !customerId) {
            return res.status(400).json({
                error: "A valid product and customer are required.",
            });
        }
        if (!isValidDate(purchaseDate)) {
            return res.status(400).json({ error: "Purchase date must use YYYY-MM-DD." });
        }
        if (
            !Number.isInteger(hardwareMonths) ||
            hardwareMonths < 1 ||
            hardwareMonths > 120 ||
            !Number.isInteger(batteryMonths) ||
            batteryMonths < 0 ||
            batteryMonths > 120
        ) {
            return res.status(400).json({
                error: "Warranty durations must be whole months from 0 to 120; hardware must be at least 1 month.",
            });
        }

        const [products] = await db.query(
            "SELECT id FROM product WHERE id = :product_id",
            { product_id: productId }
        );
        if (!products.length) {
            return res.status(404).json({ error: "Product not found." });
        }
        const [customers] = await db.query(
            "SELECT id FROM customer WHERE id = :customer_id",
            { customer_id: customerId }
        );
        if (!customers.length) {
            return res.status(404).json({ error: "Customer not found." });
        }

        const [result] = await db.query(
            `INSERT INTO warranty_registry
                (serial_number, order_reference, product_id, customer_id,
                 purchase_date, expiry_date, hardware_months, battery_months,
                 status, claim_stage, claim_note)
             VALUES
                (:serial_number, :order_reference, :product_id, :customer_id,
                 :purchase_date, DATE_ADD(:purchase_date, INTERVAL :hardware_months MONTH),
                 :hardware_months, :battery_months, 'Active', 'Received', '')`,
            {
                serial_number: serialNumber,
                order_reference: orderReference,
                product_id: productId,
                customer_id: customerId,
                purchase_date: purchaseDate,
                hardware_months: hardwareMonths,
                battery_months: batteryMonths,
            }
        );
        res.status(201).json({
            id: result.insertId,
            message: "Warranty registered successfully.",
        });
    } catch (error) {
        if (error.code === "ER_DUP_ENTRY") {
            return res.status(409).json({
                error: "This serial number is already registered.",
            });
        }
        logError("warranty.create", error, res);
    }
};

exports.updateClaim = async (req, res) => {
    try {
        await ensureWarrantySchema();
        const id = getPositiveId(req.body?.id);
        const stage = typeof req.body?.claim_stage === "string"
            ? req.body.claim_stage.trim()
            : "";
        const note = typeof req.body?.claim_note === "string"
            ? req.body.claim_note.trim()
            : "";
        if (!id) {
            return res.status(400).json({ error: "A valid warranty ID is required." });
        }
        if (!claimStages.includes(stage)) {
            return res.status(400).json({ error: "A valid claim stage is required." });
        }
        if (note.length > 2000) {
            return res.status(400).json({
                error: "Claim notes must be 2000 characters or fewer.",
            });
        }

        const [result] = await db.query(
            `UPDATE warranty_registry
             SET claim_stage = :claim_stage,
                 claim_note = :claim_note,
                 status = CASE
                    WHEN expiry_date < CURDATE() THEN 'Expired'
                    ELSE 'Claimed'
                 END
             WHERE id = :id`,
            { id, claim_stage: stage, claim_note: note }
        );
        if (!result.affectedRows) {
            const [records] = await db.query(
                "SELECT id FROM warranty_registry WHERE id = :id",
                { id }
            );
            if (!records.length) {
                return res.status(404).json({ error: "Warranty record not found." });
            }
        }
        res.json({ message: "Warranty claim updated successfully." });
    } catch (error) {
        logError("warranty.updateClaim", error, res);
    }
};

exports.notifyPickup = async (req, res) => {
    try {
        await ensureWarrantySchema();
        await ensureCrmSchema();
        const id = getPositiveId(req.body?.id);
        if (!id) {
            return res.status(400).json({ error: "A valid warranty ID is required." });
        }

        const [records] = await db.query(
            `SELECT w.serial_number, w.claim_stage, p.name AS product_name,
                    c.name AS customer_name, cc.telegram_chat_id
             FROM warranty_registry w
             INNER JOIN product p ON p.id = w.product_id
             INNER JOIN customer c ON c.id = w.customer_id
             LEFT JOIN crm_customer cc ON cc.customer_id = c.id
             WHERE w.id = :id`,
            { id }
        );
        const record = records[0];
        if (!record) {
            return res.status(404).json({ error: "Warranty record not found." });
        }
        if (record.claim_stage !== "Ready for Pickup") {
            return res.status(409).json({
                error: "Set the claim stage to Ready for Pickup before notifying the customer.",
            });
        }
        if (!record.telegram_chat_id) {
            return res.status(409).json({
                error: "This customer has not linked a Telegram account.",
            });
        }

        await sendTelegramMessage(
            record.telegram_chat_id,
            `Hello ${record.customer_name}, your ${record.product_name} (serial ${record.serial_number}) is ready for pickup at C|S Computer Shop.`
        );
        res.json({ message: "Pickup notification sent via Telegram." });
    } catch (error) {
        if (error.statusCode) {
            return res.status(error.statusCode).json({ error: error.message });
        }
        logError("warranty.notifyPickup", error, res);
    }
};
