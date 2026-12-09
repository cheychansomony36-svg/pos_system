const LOW_STOCK_THRESHOLD = 5;

const getUserBranchId = async (executor, userId) => {
    const [rows] = await executor.query(
        `SELECT COALESCE(
                    u.branch_id,
                    (SELECT id FROM branch WHERE is_main = 1 ORDER BY id LIMIT 1)
                ) AS branch_id
         FROM \`user\` u
         WHERE u.id = :user_id`,
        { user_id: userId }
    );
    return rows[0]?.branch_id ?? null;
};

const createNotifications = async (executor, {
    roleIds,
    branchId = null,
    title,
    message,
    type,
    link,
}) => {
    for (const roleId of new Set(roleIds.map(Number))) {
        await executor.query(
            `INSERT INTO notifications
                (title, message, type, role_id, branch_id, link)
             VALUES
                (:title, :message, :type, :role_id, :branch_id, :link)`,
            {
                title,
                message,
                type,
                role_id: roleId,
                branch_id: branchId,
                link: link || null,
            }
        );
    }
};

module.exports = {
    LOW_STOCK_THRESHOLD,
    getUserBranchId,
    createNotifications,
};
