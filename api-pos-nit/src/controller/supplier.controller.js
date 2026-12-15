const { db, isEmail, logError } = require("../util/helper");

const supplierFields = (body) => ({
    name: typeof body.name === "string" ? body.name.trim() : "",
    tel: typeof body.tel === "string" ? body.tel.trim() : "",
    code: typeof body.code === "string" ? body.code.trim() : "",
    email: typeof body.email === "string" ? body.email.trim() : "",
    address: typeof body.address === "string" ? body.address.trim() : "",
    website: typeof body.website === "string" ? body.website.trim() : "",
    note: typeof body.note === "string" ? body.note.trim() : "",
});

const validateSupplier = (supplier) => {
    if (!supplier.name) {
        return "Supplier name is required.";
    }

    const limits = [
        ["name", 120, "Supplier name"],
        ["tel", 18, "Telephone"],
        ["code", 18, "Code"],
        ["email", 120, "Email"],
        ["website", 120, "Website"],
    ];
    for (const [field, limit, label] of limits) {
        if (supplier[field].length > limit) {
            return `${label} must be ${limit} characters or fewer.`;
        }
    }
    if (supplier.email && !isEmail(supplier.email)) {
        return "Email must be a valid Gmail address ending in @gmail.com.";
    }
    return null;
};

exports.getList = async (req, res) => {
    try {
        const [list] = await db.query(
            "SELECT id, name, tel, code, email, address, website, note, create_by, create_at FROM supplier ORDER BY id DESC"
        );
        res.json({ list });
    } catch (error) {
        logError("supplier.getlist", error, res);
    }
};

exports.create = async (req, res) => {
    try {
        const supplier = supplierFields(req.body || {});
        const validationError = validateSupplier(supplier);
        if (validationError) {
            return res.status(400).json({ error: validationError });
        }

        const [data] = await db.query(
            `INSERT INTO supplier (name, tel, code, email, address, website, note, create_by)
             VALUES (:name, :tel, :code, :email, :address, :website, :note, :create_by)`,
            {
                ...supplier,
                create_by:
                    req.profile?.name ||
                    req.profile?.username ||
                    String(req.user_id),
            }
        );
        res.status(201).json({
            id: data.insertId,
            message: "Supplier created successfully.",
        });
    } catch (error) {
        logError("supplier.create", error, res);
    }
};

exports.update = async (req, res) => {
    try {
        const id = Number(req.body?.Id);
        if (!Number.isInteger(id) || id < 1) {
            return res.status(400).json({ error: "A valid supplier ID is required." });
        }

        const supplier = supplierFields(req.body || {});
        const validationError = validateSupplier(supplier);
        if (validationError) {
            return res.status(400).json({ error: validationError });
        }

        const [existing] = await db.query(
            "SELECT id FROM supplier WHERE id = :id",
            { id }
        );
        if (!existing.length) {
            return res.status(404).json({ error: "Supplier not found." });
        }

        const [data] = await db.query(
            `UPDATE supplier
             SET name = :name, tel = :tel, code = :code, email = :email,
                 address = :address, website = :website, note = :note
             WHERE id = :id`,
            { ...supplier, id }
        );
        res.json({
            data,
            message: "Supplier updated successfully.",
        });
    } catch (error) {
        logError("supplier.update", error, res);
    }
};

exports.remove = async (req, res) => {
    try {
        const id = Number(req.body?.Id);
        if (!Number.isInteger(id) || id < 1) {
            return res.status(400).json({ error: "A valid supplier ID is required." });
        }

        const [data] = await db.query(
            "DELETE FROM supplier WHERE id = :id",
            { id }
        );
        if (!data.affectedRows) {
            return res.status(404).json({ error: "Supplier not found." });
        }
        res.json({
            data,
            message: "Supplier deleted successfully.",
        });
    } catch (error) {
        if (
            error.code === "ER_ROW_IS_REFERENCED_2" ||
            error.code === "ER_ROW_IS_REFERENCED"
        ) {
            return res.status(409).json({
                error: "This supplier cannot be deleted because it is used by a purchase.",
            });
        }
        logError("supplier.remove", error, res);
    }
};
