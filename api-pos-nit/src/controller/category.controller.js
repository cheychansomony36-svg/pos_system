const { db, logError } = require("../util/helper");

// Use For getList
exports.getList = async (req, res) => {
    try {
        const [list] = await db.query("SELECT * FROM category ORDER BY Id DESC");
        res.json({
            list: list,
        });
    } catch (error) {
        logError("category.getlist", error, res);
    }
};

// Use For create
exports.create = async (req, res) => {
    try{
        const { name, description = "", status = 1, parent_id = null } = req.body;
        if (typeof name !== "string" || !name.trim()) {
            return res.status(400).json({ error: "Category name is required." });
        }

        const sql = `
            INSERT INTO category (name, description, status, parent_id)
            VALUES (:name, :description, :status, :parent_id)
        `;
        const [data] = await db.query(sql, {
            name: name.trim(),
            description,
            status,
            parent_id,
        });
        res.json({
            data: data,
        });
    } catch (error) {
        logError("category.create", error, res);
    }
};

// Use For update
exports.update = async (req, res) => {
    try {
        const { Id, name, description = "", status = 1, parent_id = null } = req.body;
        const id = Number(Id);
        if (!Number.isInteger(id) || id < 1) {
            return res.status(400).json({ error: "A valid category ID is required." });
        }
        if (typeof name !== "string" || !name.trim()) {
            return res.status(400).json({ error: "Category name is required." });
        }

        const sql = `
            UPDATE category
            SET name = :name, description = :description, status = :status, parent_id = :parent_id
            WHERE id = :id
        `;
        const [data] = await db.query(sql, {
            id,
            name: name.trim(),
            description,
            status,
            parent_id,
        });
        res.json({
            data: data,
            message: "Category updated successfully.",
        });
    } catch (error) {
        logError("category.update", error, res);
    }
};

// Use For remove
exports.remove = async (req, res) => {
    try {
        const id = Number(req.body.Id);
        if (!Number.isInteger(id) || id < 1) {
            return res.status(400).json({ error: "A valid category ID is required." });
        }

        const [data] = await db.query("DELETE FROM category WHERE id = :id", {
            id,
        });
        if (!data.affectedRows) {
            return res.status(404).json({ error: "Category not found." });
        }
        res.json({
            data: data,
            message: "Category removed successfully.",
        });
    } catch (error) {
        if (error.code === "ER_ROW_IS_REFERENCED_2") {
            return res.status(409).json({
                error: "Cannot remove a category that is assigned to products.",
            });
        }
        logError("category.remove", error, res);
    }
};