const { db, logError } = require("../util/helper");

exports.getList = async (req, res) => {
    try {
        const [roles] = await db.query(
            "SELECT id, name, code, status FROM role ORDER BY id ASC"
        );
        const [permissions] = await db.query(
            "SELECT id, name, `group`, is_menu_web, web_route_key FROM permissions ORDER BY id ASC"
        );
        const [assigned] = await db.query(
            "SELECT role_id, permission_id FROM permission_roles ORDER BY role_id, permission_id"
        );

        res.json({ roles, permissions, assigned });
    } catch (error) {
        logError("role_permission.getlist", error, res);
    }
};

exports.update = async (req, res) => {
    const roleId = Number(req.body?.role_id);
    const permissionIds = req.body?.permission_ids;

    if (!Number.isInteger(roleId) || roleId < 1) {
        return res.status(400).json({ error: "A valid role is required." });
    }
    if (!Array.isArray(permissionIds)) {
        return res.status(400).json({ error: "Permission IDs must be an array." });
    }

    const ids = [...new Set(permissionIds.map(Number).filter(
        (id) => Number.isInteger(id) && id > 0
    ))];
    const connection = await db.getConnection();

    try {
        await connection.beginTransaction();

        const [roles] = await connection.query(
            "SELECT id FROM role WHERE id = :roleId",
            { roleId }
        );
        if (!roles.length) {
            await connection.rollback();
            return res.status(404).json({ error: "Role not found." });
        }

        await connection.query(
            "DELETE FROM permission_roles WHERE role_id = :roleId",
            { roleId }
        );

        if (ids.length) {
            await connection.query(
                "INSERT IGNORE INTO permission_roles (role_id, permission_id) VALUES " +
                ids.map((_, index) => `(:roleId, :permissionId${index})`).join(", "),
                Object.fromEntries([
                    ["roleId", roleId],
                    ...ids.map((id, index) => [`permissionId${index}`, id]),
                ])
            );
        }

        await connection.commit();
        res.json({ message: "Role permissions updated successfully." });
    } catch (error) {
        await connection.rollback();
        logError("role_permission.update", error, res);
    } finally {
        connection.release();
    }
};
