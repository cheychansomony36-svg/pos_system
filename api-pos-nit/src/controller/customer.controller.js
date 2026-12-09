const { db, isEmail, logError } = require("../util/helper");

const ensureCustomerTypeSchema = async () => {
    await db.query(`
        CREATE TABLE IF NOT EXISTS customer_type (
            id INT NOT NULL PRIMARY KEY AUTO_INCREMENT,
            name VARCHAR(120) NOT NULL,
            discount DECIMAL(5,2) NOT NULL DEFAULT 0,
            status TINYINT(1) NOT NULL DEFAULT 1,
            create_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
            UNIQUE KEY uq_customer_type_name (name)
        )
    `);
    const [typeColumns] = await db.query(
        "SHOW COLUMNS FROM customer_type LIKE 'type'"
    );
    if (!typeColumns.length) {
        await db.query(
            "ALTER TABLE customer_type ADD COLUMN type VARCHAR(32) NULL AFTER name"
        );
    }
    await db.query(
        "UPDATE customer_type SET type = UPPER(name) WHERE type IS NULL AND UPPER(name) IN ('VIP', 'RICE', 'NORMAL')"
    );
    const [columns] = await db.query(
        "SHOW COLUMNS FROM customer LIKE 'customer_type_id'"
    );
    if (!columns.length) {
        await db.query(
            "ALTER TABLE customer ADD COLUMN customer_type_id INT NULL"
        );
    }
    await db.query(
        "UPDATE customer SET type = UPPER(TRIM(type)) WHERE type IS NOT NULL"
    );
    await db.query(
        `INSERT INTO customer_type (name, type, discount, status)
         SELECT category.name, category.type, 0, 1
         FROM (
             SELECT 'VIP' AS name, 'VIP' AS type
             UNION ALL SELECT 'RICE', 'RICE'
             UNION ALL SELECT 'NORMAL', 'NORMAL'
         ) category
         WHERE NOT EXISTS (
             SELECT 1 FROM customer_type ct
             WHERE UPPER(TRIM(COALESCE(ct.type, ct.name))) = category.type
         )`
    );
    await db.query(
        `UPDATE customer c
         JOIN customer_type ct
           ON UPPER(TRIM(COALESCE(ct.type, ct.name))) =
              UPPER(TRIM(COALESCE(c.type, '')))
         SET c.customer_type_id = (
             SELECT ct2.id
             FROM customer_type ct2
             WHERE UPPER(TRIM(COALESCE(ct2.type, ct2.name))) =
                   UPPER(TRIM(COALESCE(c.type, '')))
               AND ct2.status = 1
             ORDER BY
               CASE WHEN UPPER(TRIM(ct2.name)) = UPPER(TRIM(COALESCE(c.type, ''))) THEN 0 ELSE 1 END,
               ct2.id
             LIMIT 1
         )
         WHERE c.customer_type_id IS NULL
           AND UPPER(TRIM(COALESCE(c.type, ''))) IN ('VIP', 'RICE', 'NORMAL')`
    );
};

const resolveCustomerCategoryType = async (category) => {
    const normalizedCategory = String(category || "").trim().toUpperCase();
    if (!["VIP", "RICE", "NORMAL"].includes(normalizedCategory)) {
        return null;
    }
    const [types] = await db.query(
        `SELECT id, name, type, status
         FROM customer_type
         WHERE UPPER(TRIM(COALESCE(type, name))) = :category
           AND status = 1
         ORDER BY
           CASE WHEN UPPER(TRIM(name)) = :category THEN 0 ELSE 1 END,
           id
         LIMIT 1`,
        { category: normalizedCategory }
    );
    return types.length ? types[0] : null;
};

const customerFields = (body) => ({
    name: typeof body.name === "string" ? body.name.trim() : "",
    tel: typeof body.tel === "string" ? body.tel.trim() : "",
    email: typeof body.email === "string" ? body.email.trim() : "",
    address: typeof body.address === "string" ? body.address.trim() : "",
    gender:
        body.gender === null || body.gender === undefined || body.gender === ""
            ? null
            : Number(body.gender),
    type: typeof body.type === "string" ? body.type.trim() : "",
    customer_type_id:
        body.customer_type_id === null ||
        body.customer_type_id === undefined ||
        body.customer_type_id === ""
            ? null
            : Number(body.customer_type_id),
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
        ["type", 120, "Customer type"],
    ];
    for (const [field, limit, label] of limits) {
        if (customer[field].length > limit) {
            return `${label} must be ${limit} characters or fewer.`;
        }
    }
    if (customer.email && !isEmail(customer.email)) {
        return "Email must be a valid Gmail address ending in @gmail.com.";
    }
    return null;
};

exports.getList = async (req, res) => {
    try {
        await ensureCustomerTypeSchema();
        const [list] = await db.query(
            `SELECT c.id, c.name, c.tel, c.email, c.address, c.gender,
                    c.type, c.customer_type_id,
                    COALESCE(ct.name, c.type) AS type_name,
                    CASE
                        WHEN UPPER(COALESCE(NULLIF(ct.type, ''), NULLIF(ct.name, ''), NULLIF(c.type, ''))) IN ('VIP', 'RICE', 'NORMAL')
                        THEN UPPER(COALESCE(NULLIF(ct.type, ''), NULLIF(ct.name, ''), NULLIF(c.type, '')))
                        ELSE NULL
                    END AS customer_type,
                    CASE WHEN ct.status = 1 THEN GREATEST(
                        0,
                        LEAST(COALESCE(ct.discount, 0), 100)
                    ) ELSE 0 END AS customer_discount,
                    c.create_by, c.create_at
             FROM customer c
             LEFT JOIN customer_type ct ON ct.id = c.customer_type_id
             ORDER BY c.id DESC`
        );
        res.json({ list });
    } catch (error) {
        logError("customer.getlist", error, res);
    }
};

exports.create = async (req, res) => {
    try {
        await ensureCustomerTypeSchema();
        const customer = customerFields(req.body || {});
        const validationError = validateCustomer(customer);
        if (validationError) {
            return res.status(400).json({ error: validationError });
        }
        const requestedCategory = String(
            req.body?.customer_type || req.body?.type || ""
        ).trim().toUpperCase();
        if (["VIP", "RICE", "NORMAL"].includes(requestedCategory)) {
            const resolvedType = await resolveCustomerCategoryType(requestedCategory);
            customer.customer_type_id = resolvedType?.id ?? null;
            customer.type = requestedCategory;
        } else if (customer.customer_type_id !== null) {
            const [types] = await db.query(
                "SELECT id, name FROM customer_type WHERE id = :id AND status = 1",
                { id: customer.customer_type_id }
            );
            if (!types.length) {
                return res.status(400).json({ error: "A valid active customer type is required." });
            }
            const category = String(types[0].type || "").trim().toUpperCase();
            customer.type = ["VIP", "RICE", "NORMAL"].includes(category)
                ? category
                : types[0].name;
        }

        const [data] = await db.query(
            `INSERT INTO customer
                (name, tel, email, address, gender, type, customer_type_id, create_by)
             VALUES
                (:name, :tel, :email, :address, :gender, :type, :customer_type_id, :create_by)`,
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
        await ensureCustomerTypeSchema();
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
            "SELECT id, customer_type_id FROM customer WHERE id = :id",
            { id }
        );
        if (!existing.length) {
            return res.status(404).json({ error: "Customer not found." });
        }

        const requestedCategory = String(
            req.body?.customer_type || req.body?.type || ""
        ).trim().toUpperCase();
        if (["VIP", "RICE", "NORMAL"].includes(requestedCategory)) {
            const resolvedType = await resolveCustomerCategoryType(requestedCategory);
            customer.customer_type_id = resolvedType?.id ?? null;
            customer.type = requestedCategory;
        } else if (customer.customer_type_id !== null) {
            const [types] = await db.query(
                "SELECT id, name, status FROM customer_type WHERE id = :id",
                { id: customer.customer_type_id }
            );
            const isExistingInactiveType =
                types.length &&
                Number(types[0].status) !== 1 &&
                Number(existing[0].customer_type_id) === customer.customer_type_id;
            if (!types.length || (Number(types[0].status) !== 1 && !isExistingInactiveType)) {
                return res.status(400).json({ error: "A valid active customer type is required." });
            }
            const category = String(types[0].type || "").trim().toUpperCase();
            customer.type = ["VIP", "RICE", "NORMAL"].includes(category)
                ? category
                : types[0].name;
        }

        const [data] = await db.query(
            `UPDATE customer
             SET name = :name, tel = :tel, email = :email,
                 address = :address, gender = :gender, type = :type,
                 customer_type_id = :customer_type_id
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

exports.getTypes = async (req, res) => {
    try {
        await ensureCustomerTypeSchema();
        const [list] = await db.query(
            `SELECT id,
                    CASE
                        WHEN UPPER(type) IN ('VIP', 'RICE', 'NORMAL') THEN UPPER(type)
                        WHEN UPPER(name) IN ('VIP', 'RICE', 'NORMAL') THEN UPPER(name)
                        ELSE NULL
                    END AS type,
                    name,
                    GREATEST(0, LEAST(discount, 100)) AS discount,
                    status
             FROM customer_type
             ORDER BY type, name`
        );
        res.json({ list });
    } catch (error) {
        logError("customer_type.getlist", error, res);
    }
};

exports.saveType = async (req, res) => {
    try {
        await ensureCustomerTypeSchema();
        const id = req.body?.Id == null ? null : Number(req.body.Id);
        const type = typeof req.body?.type === "string" ? req.body.type.trim().toUpperCase() : "";
        const name = typeof req.body?.name === "string" ? req.body.name.trim() : "";
        const discount = Number(req.body?.discount ?? 0);
        const status = Number(req.body?.status ?? 1);
        if (!["VIP", "RICE", "NORMAL"].includes(type)) {
            return res.status(400).json({ error: "A valid type is required." });
        }
        if (!name) return res.status(400).json({ error: "Customer type name is required." });
        if (!Number.isFinite(discount) || discount < 0 || discount > 100) {
            return res.status(400).json({
                error: "Discount must be between 0 and 100%.",
            });
        }
        if (![0, 1].includes(status)) {
            return res.status(400).json({ error: "A valid status is required." });
        }

        if (id) {
            const [existing] = await db.query(
                "SELECT id, type, name FROM customer_type WHERE id = :id",
                { id }
            );
            if (!existing.length) return res.status(404).json({ error: "Customer type not found." });
            await db.query(
                "UPDATE customer_type SET type = :type, name = :name, discount = :discount, status = :status WHERE id = :id",
                { id, type, name, discount, status }
            );
            if (existing[0].name !== name || existing[0].type !== type) {
                await db.query(
                    "UPDATE customer SET type = :type WHERE customer_type_id = :id",
                    { id, type }
                );
            }
        } else {
            await db.query(
                "INSERT INTO customer_type (type, name, discount, status) VALUES (:type, :name, :discount, :status)",
                { type, name, discount, status }
            );
        }
        res.json({ message: id ? "Customer type updated successfully." : "Customer type created successfully." });
    } catch (error) {
        if (error.code === "ER_DUP_ENTRY") {
            return res.status(409).json({ error: "This customer type name already exists." });
        }
        logError("customer_type.save", error, res);
    }
};

exports.removeType = async (req, res) => {
    try {
        await ensureCustomerTypeSchema();
        const id = Number(req.body?.Id);
        if (!Number.isInteger(id) || id < 1) {
            return res.status(400).json({ error: "A valid customer type ID is required." });
        }
        const [data] = await db.query(
            "DELETE FROM customer_type WHERE id = :id",
            { id }
        );
        if (!data.affectedRows) return res.status(404).json({ error: "Customer type not found." });
        await db.query(
            "UPDATE customer SET customer_type_id = NULL, type = '' WHERE customer_type_id = :id",
            { id }
        );
        res.json({ message: "Customer type deleted successfully." });
    } catch (error) {
        logError("customer_type.remove", error, res);
    }
};
