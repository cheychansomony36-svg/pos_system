const { db, isEmail, logError } = require("../util/helper");

const ensureCustomerDiscountSchema = async () => {
    const [columns] = await db.query("SHOW COLUMNS FROM customer");
    const existing = new Set(columns.map((column) => column.Field));
    if (!existing.has("discount_type")) {
        await db.query(
            "ALTER TABLE customer ADD COLUMN discount_type VARCHAR(16) NOT NULL DEFAULT 'none'"
        );
    }
    if (!existing.has("discount_value")) {
        await db.query(
            "ALTER TABLE customer ADD COLUMN discount_value DECIMAL(12,2) NOT NULL DEFAULT 0"
        );
    }
    if (!existing.has("customer_category")) {
        await db.query(
            "ALTER TABLE customer ADD COLUMN customer_category VARCHAR(16) NULL"
        );
        if (existing.has("type")) {
            await db.query(
                `UPDATE customer
                 SET customer_category = UPPER(TRIM(type))
                 WHERE customer_category IS NULL
                   AND UPPER(TRIM(COALESCE(type, ''))) IN ('VIP', 'RICE', 'NORMAL')`
            );
        }
        if (existing.has("customer_type_id")) {
            const [typeTables] = await db.query("SHOW TABLES LIKE 'customer_type'");
            if (typeTables.length) {
                await db.query(
                    `UPDATE customer c
                     INNER JOIN customer_type ct ON ct.id = c.customer_type_id
                     SET c.customer_category = UPPER(COALESCE(NULLIF(ct.type, ''), ct.name))
                     WHERE c.customer_category IS NULL
                       AND UPPER(COALESCE(NULLIF(ct.type, ''), ct.name))
                           IN ('VIP', 'RICE', 'NORMAL')`
                );
            }
        }
    }
};

exports.ensureCustomerDiscountSchema = ensureCustomerDiscountSchema;

const customerFields = (body) => ({
    name: typeof body.name === "string" ? body.name.trim() : "",
    tel: typeof body.tel === "string" ? body.tel.trim() : "",
    email: typeof body.email === "string" ? body.email.trim() : "",
    address: typeof body.address === "string" ? body.address.trim() : "",
    gender:
        body.gender === null || body.gender === undefined || body.gender === ""
            ? null
            : Number(body.gender),
    customer_category:
        typeof body.customer_category === "string"
            ? body.customer_category.trim().toUpperCase()
            : "",
    discount_type:
        typeof body.discount_type === "string"
            ? body.discount_type.trim().toLowerCase()
            : "none",
    discount_value: Number(body.discount_value ?? 0),
});

const validateCustomer = (customer) => {
    if (!customer.name) {
        return "Customer name is required.";
    }
    if (![0, 1].includes(customer.gender)) {
        return "A valid customer gender is required.";
    }

    const limits = [
        ["name", 120, "Customer name"],
        ["tel", 18, "Telephone"],
        ["email", 120, "Email"],
        ["customer_category", 16, "Customer type"],
    ];
    for (const [field, limit, label] of limits) {
        if (customer[field].length > limit) {
            return `${label} must be ${limit} characters or fewer.`;
        }
    }
    if (customer.email && !isEmail(customer.email)) {
        return "Email must be a valid Gmail address ending in @gmail.com.";
    }
    if (!["", "VIP", "RICE", "NORMAL"].includes(customer.customer_category)) {
        return "A valid customer type is required.";
    }
    if (!["none", "percentage", "fixed"].includes(customer.discount_type)) {
        return "A valid discount type is required.";
    }
    if (!Number.isFinite(customer.discount_value) || customer.discount_value < 0) {
        return "Discount value must be zero or greater.";
    }
    if (customer.discount_type === "percentage" && customer.discount_value > 100) {
        return "Percentage discount must be between 0 and 100.";
    }
    if (customer.discount_type === "none") {
        customer.discount_value = 0;
    }
    return null;
};

exports.getList = async (req, res) => {
    try {
        await ensureCustomerDiscountSchema();
        const [list] = await db.query(
            `SELECT c.id, c.name, c.tel, c.email, c.address, c.gender,
                    c.customer_category, c.discount_type, c.discount_value,
                    c.create_by, c.create_at
             FROM customer c
             ORDER BY c.id DESC`
        );
        res.json({ list });
    } catch (error) {
        logError("customer.getlist", error, res);
    }
};

exports.create = async (req, res) => {
    try {
        await ensureCustomerDiscountSchema();
        const customer = customerFields(req.body || {});
        const validationError = validateCustomer(customer);
        if (validationError) {
            return res.status(400).json({ error: validationError });
        }
        const [data] = await db.query(
            `INSERT INTO customer
                (name, tel, email, address, gender, customer_category,
                 discount_type, discount_value, create_by)
             VALUES
                (:name, :tel, :email, :address, :gender, :customer_category,
                 :discount_type, :discount_value, :create_by)`,
            {
                ...customer,
                create_by:
                    req.profile?.name ||
                    req.profile?.username ||
                    String(req.user_id),
            }
        );
        res.status(201).json({
            id: data.insertId,
            message: "Customer created successfully.",
        });
    } catch (error) {
        logError("customer.create", error, res);
    }
};

exports.update = async (req, res) => {
    try {
        await ensureCustomerDiscountSchema();
        const id = Number(req.body?.Id);
        if (!Number.isInteger(id) || id < 1) {
            return res.status(400).json({ error: "A valid customer ID is required." });
        }

        const customer = customerFields(req.body || {});
        const validationError = validateCustomer(customer);
        if (validationError) {
            return res.status(400).json({ error: validationError });
        }

        const [existing] = await db.query(
            "SELECT id FROM customer WHERE id = :id",
            { id }
        );
        if (!existing.length) {
            return res.status(404).json({ error: "Customer not found." });
        }

        const [data] = await db.query(
            `UPDATE customer
             SET name = :name, tel = :tel, email = :email,
                 address = :address, gender = :gender,
                 customer_category = :customer_category,
                 discount_type = :discount_type, discount_value = :discount_value
             WHERE id = :id`,
            { ...customer, id }
        );
        res.json({
            data,
            message: "Customer updated successfully.",
        });
    } catch (error) {
        logError("customer.update", error, res);
    }
};

exports.remove = async (req, res) => {
    try {
        const id = Number(req.body?.Id);
        if (!Number.isInteger(id) || id < 1) {
            return res.status(400).json({ error: "A valid customer ID is required." });
        }

        const [data] = await db.query(
            "DELETE FROM customer WHERE id = :id",
            { id }
        );
        if (!data.affectedRows) {
            return res.status(404).json({ error: "Customer not found." });
        }
        res.json({
            data,
            message: "Customer deleted successfully.",
        });
    } catch (error) {
        if (
            error.code === "ER_ROW_IS_REFERENCED_2" ||
            error.code === "ER_ROW_IS_REFERENCED"
        ) {
            return res.status(409).json({
                error: "This customer cannot be deleted because it is used by a sale.",
            });
        }
        logError("customer.remove", error, res);
    }
};

