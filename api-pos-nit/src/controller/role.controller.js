const { db, logError } = require("../util/helper");

// Use For getList
exports.getList = async (req, res) => {
    try {
        const [list] = await db.query(
            "SELECT id, name, code, status FROM role ORDER BY id DESC"
        );
        res.json({
            list: list,
        });
    } catch (error) {
        logError("role.getlist", error, res);
    }
};

// Use For create
exports.create = async (req, res) => {
    try {
        const { name, code } = req.body;
        if (typeof name !== "string" || !name.trim()) {
            return res.status(400).json({ error: "Role name is required." });
        }
        if (typeof code !== "string" || !code.trim()) {
            return res.status(400).json({ error: "Role code is required." });
        }

        const [data] = await db.query(
            "INSERT INTO role (name, code) VALUES (:name, :code)",
            { name: name.trim(), code: code.trim() }
        );
        res.status(201).json({
            id: data.insertId,
            message: "Role created successfully.",
        });
    } catch (error) {
        logError("role.create", error, res);
    }
};

// Use For update
exports.update = async (req, res) => {
    try {
        const { Id, name, code } = req.body;
        const id = Number(Id);
        if (!Number.isInteger(id) || id < 1) {
            return res.status(400).json({ error: "A valid role ID is required." });
        }
        if (typeof name !== "string" || !name.trim()) {
            return res.status(400).json({ error: "Role name is required." });
        }
        if (typeof code !== "string" || !code.trim()) {
            return res.status(400).json({ error: "Role code is required." });
        }

        const [existing] = await db.query(
            "SELECT id FROM role WHERE id = :id",
            { id }
        );
        if (!existing.length) {
            return res.status(404).json({ error: "Role not found." });
        }

        const [data] = await db.query(
            "UPDATE role SET name = :name, code = :code WHERE id = :id",
            { id, name: name.trim(), code: code.trim() }
        );
        res.json({
            data: data,
            message: "Role updated successfully.",
        });
    } catch (error) {
        logError("role.update", error, res);
    }
};

// Use For remove
exports.remove = async (req, res) => {
    try {
        const id = Number(req.body?.Id);
        if (!Number.isInteger(id) || id < 1) {
            return res.status(400).json({ error: "A valid role ID is required." });
        }

        const [data] = await db.query("DELETE FROM role WHERE id = :id", { id });
        if (!data.affectedRows) {
            return res.status(404).json({ error: "Role not found." });
        }
        res.json({
            data: data,
            message: "Role deleted successfully.",
        });
    } catch (error) {
        if (
            error.code === "ER_ROW_IS_REFERENCED_2" ||
            error.code === "ER_ROW_IS_REFERENCED"
        ) {
            return res.status(409).json({
                error: "This role cannot be deleted because it is assigned to users.",
            });
        }
        logError("role.remove", error, res);
    }
};