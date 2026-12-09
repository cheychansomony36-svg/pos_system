const { db, logError } = require("../util/helper");

const getRecipient = async (userId) => {
    const [rows] = await db.query(
        `SELECT role_id,
                COALESCE(
                    branch_id,
                    (SELECT id FROM branch WHERE is_main = 1 ORDER BY id LIMIT 1)
                ) AS branch_id
         FROM \`user\`
         WHERE id = :user_id AND is_active = 1`,
        { user_id: userId }
    );
    return rows[0] || null;
};

const recipientFilter = (recipient) => ({
    role_id: recipient.role_id,
    branch_id: recipient.branch_id,
});

exports.getList = async (req, res) => {
    try {
        const recipient = await getRecipient(req.user_id);
        if (!recipient) {
            return res.status(401).json({ error: "User is inactive or no longer exists." });
        }

        const replacements = {
            user_id: req.user_id,
            ...recipientFilter(recipient),
        };
        const branchScope = `(
            n.branch_id IS NULL
            OR :role_id = 1
            OR n.branch_id = :branch_id
        )`;
        const [list] = await db.query(
            `SELECT n.id, n.title, n.message, n.type, n.branch_id, n.link,
                    n.created_at, nr.read_at IS NOT NULL AS is_read
             FROM notifications n
             LEFT JOIN notification_reads nr
                ON nr.notification_id = n.id AND nr.user_id = :user_id
             WHERE n.role_id = :role_id AND ${branchScope}
             ORDER BY n.created_at DESC, n.id DESC
             LIMIT 30`,
            replacements
        );
        const [counts] = await db.query(
            `SELECT COUNT(*) AS unread_count
             FROM notifications n
             LEFT JOIN notification_reads nr
                ON nr.notification_id = n.id AND nr.user_id = :user_id
             WHERE n.role_id = :role_id
               AND ${branchScope}
               AND nr.notification_id IS NULL`,
            replacements
        );

        res.json({
            list,
            unread_count: Number(counts[0]?.unread_count) || 0,
        });
    } catch (error) {
        logError("notification.getlist", error, res);
    }
};

exports.markRead = async (req, res) => {
    try {
        const id = Number(req.body?.id);
        if (!Number.isInteger(id) || id < 1) {
            return res.status(400).json({ error: "A valid notification ID is required." });
        }

        const recipient = await getRecipient(req.user_id);
        if (!recipient) {
            return res.status(401).json({ error: "User is inactive or no longer exists." });
        }

        const [result] = await db.query(
            `INSERT IGNORE INTO notification_reads (notification_id, user_id)
             SELECT n.id, :user_id
             FROM notifications n
             WHERE n.id = :id
               AND n.role_id = :role_id
               AND (
                    n.branch_id IS NULL
                    OR :role_id = 1
                    OR n.branch_id = :branch_id
               )`,
            {
                id,
                user_id: req.user_id,
                ...recipientFilter(recipient),
            }
        );
        if (!result.affectedRows) {
            const [[existing]] = await db.query(
                `SELECT n.id
                 FROM notifications n
                 INNER JOIN notification_reads nr
                    ON nr.notification_id = n.id AND nr.user_id = :user_id
                 WHERE n.id = :id
                   AND n.role_id = :role_id
                   AND (
                        n.branch_id IS NULL
                        OR :role_id = 1
                        OR n.branch_id = :branch_id
                   )`,
                {
                    id,
                    user_id: req.user_id,
                    ...recipientFilter(recipient),
                }
            );
            if (!existing) {
                return res.status(404).json({ error: "Notification not found." });
            }
        }
        res.json({ message: "Notification marked as read." });
    } catch (error) {
        logError("notification.markread", error, res);
    }
};

exports.markAllRead = async (req, res) => {
    try {
        const recipient = await getRecipient(req.user_id);
        if (!recipient) {
            return res.status(401).json({ error: "User is inactive or no longer exists." });
        }

        await db.query(
            `INSERT IGNORE INTO notification_reads (notification_id, user_id)
             SELECT n.id, :user_id
             FROM notifications n
             LEFT JOIN notification_reads nr
                ON nr.notification_id = n.id AND nr.user_id = :user_id
             WHERE n.role_id = :role_id
               AND nr.notification_id IS NULL
               AND (
                    n.branch_id IS NULL
                    OR :role_id = 1
                    OR n.branch_id = :branch_id
               )`,
            {
                user_id: req.user_id,
                ...recipientFilter(recipient),
            }
        );
        res.json({ message: "All notifications marked as read." });
    } catch (error) {
        logError("notification.markallread", error, res);
    }
};
