const { db, logError } = require("../util/helper");

const branchFields = (body) => ({
    name: typeof body.name === "string" ? body.name.trim() : "",
    code: typeof body.code === "string" ? body.code.trim() : "",
    tel: typeof body.tel === "string" ? body.tel.trim() : "",
    email: typeof body.email === "string" ? body.email.trim() : "",
    address: typeof body.address === "string" ? body.address.trim() : "",
    status: Number(body.status ?? 1),
    is_main: body.is_main === true || Number(body.is_main) === 1 ? 1 : 0,
});

const validateBranch = (branch) => {
    if (!branch.name) {
        return "Branch name is required.";
    }

    const limits = [
        ["name", 120, "Branch name"],
        ["code", 30, "Branch code"],
        ["tel", 30, "Telephone"],
        ["email", 160, "Email"],
        ["address", 300, "Address"],
    ];
    for (const [field, limit, label] of limits) {
        if (branch[field].length > limit) {
            return `${label} must be ${limit} characters or fewer.`;
        }
    }
    if (
        branch.email &&
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(branch.email)
    ) {
        return "Please enter a valid email address.";
    }
    if (![0, 1].includes(branch.status)) {
        return "A valid branch status is required.";
    }
    return null;
};

exports.getList = async (req, res) => {
    try {
        const [list] = await db.query(
            `SELECT id, name, code, tel, email, address, status, is_main,
                    create_by, create_at
             FROM branch
             ORDER BY is_main DESC, id DESC`
        );
        res.json({ list });
    } catch (error) {
        logError("branch.getlist", error, res);
    }
};

exports.create = async (req, res) => {
    let connection;
    try {
        const branch = branchFields(req.body || {});
        const validationError = validateBranch(branch);
        if (validationError) {
            return res.status(400).json({ error: validationError });
        }

        connection = await db.getConnection();
        await connection.beginTransaction();
        if (branch.is_main) {
            await connection.query("UPDATE branch SET is_main = 0 WHERE is_main = 1");
        }
        const [data] = await connection.query(
            `INSERT INTO branch
                (name, code, tel, email, address, status, is_main, create_by)
             VALUES
                (:name, :code, :tel, :email, :address, :status, :is_main, :create_by)`,
            {
                 ...branch,
                create_by:
                    req.profile?.name ||
                    req.profile?.username ||
                    String(req.user_id),
            }
        );
        await connection.commit();
        res.status(201).json({
            id: data.insertId,
            message: "Branch created successfully.",
        });
    } catch (error) {
        if (connection) await connection.rollback();
        logError("branch.create", error, res);
    } finally {
        if (connection) connection.release();
    }
};

exports.update = async (req, res) => {
    let connection;
    try {
        const id = Number(req.body?.Id);
        if (!Number.isInteger(id) || id < 1) {
            return res.status(400).json({ error: "A valid branch ID is required." });
        }

        const branch = branchFields(req.body || {});
        const validationError = validateBranch(branch);
        if (validationError) {
            return res.status(400).json({ error: validationError });
        }

        connection = await db.getConnection();
        await connection.beginTransaction();
        const [existing] = await connection.query(
            "SELECT id FROM branch WHERE id = :id FOR UPDATE",
            { id }
        );
        if (!existing.length) {
            await connection.rollback();
            return res.status(404).json({ error: "Branch not found." });
        }
        if (branch.is_main) {
            await connection.query(
                "UPDATE branch SET is_main = 0 WHERE is_main = 1 AND id <> :id",
                { id }
            );
        }
        const [data] = await connection.query(
            `UPDATE branch
             SET name = :name, code = :code, tel = :tel, email = :email,
                 address = :address, status = :status, is_main = :is_main
             WHERE id = :id`,
            { ...branch, id }
        );
        await connection.commit();
        res.json({ data, message: "Branch updated successfully." });
    } catch (error) {
        if (connection) await connection.rollback();
        logError("branch.update", error, res);
    } finally {
        if (connection) connection.release();
    }
};

exports.remove = async (req, res) => {
    try {
        const id = Number(req.body?.Id);
        if (!Number.isInteger(id) || id < 1) {
            return res.status(400).json({ error: "A valid branch ID is required." });
        }

        const [data] = await db.query("DELETE FROM branch WHERE id = :id", { id });
        if (!data.affectedRows) {
            return res.status(404).json({ error: "Branch not found." });
        }
        res.json({ data, message: "Branch deleted successfully." });
    } catch (error) {
        if (
            error.code === "ER_ROW_IS_REFERENCED_2" ||
            error.code === "ER_ROW_IS_REFERENCED"
        ) {
            return res.status(409).json({
                error: "This branch cannot be deleted because stock or other records are assigned to it.",
            });
        }
        logError("branch.remove", error, res);
    }
};
