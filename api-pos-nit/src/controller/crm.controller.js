const { db, logError } = require("../util/helper");
const { getSystemSettings } = require("../util/systemSettings");
const {
    createCustomerTelegramLink,
    ensureCrmSchema,
    sendCrmFollowUpMessage,
    sendTelegramMessage,
} = require("../util/telegram");

const crmStages = [
    "New Lead",
    "VIP Lead",
    "Pending Quote",
    "Follow-Up Due",
    "Customer",
];

const getCustomerId = (value) => {
    const customerId = Number(value);
    return Number.isInteger(customerId) && customerId > 0 ? customerId : null;
};

const ensureCrmEnabled = async (res) => {
    const settings = await getSystemSettings();
    if (settings.crm_enabled) return true;
    res.status(403).json({
        error: "CRM Pipeline is disabled in shared system settings.",
    });
    return false;
};

exports.getList = async (req, res) => {
    try {
        if (!(await ensureCrmEnabled(res))) return;
        await ensureCrmSchema();
        const [list] = await db.query(
            `SELECT c.id, c.name, c.tel, c.email, c.address,
                    COALESCE(cc.stage, 'New Lead') AS stage,
                    cc.telegram_username,
                    (cc.telegram_chat_id IS NOT NULL) AS telegram_linked,
                    cc.telegram_linked_at
             FROM customer c
             LEFT JOIN crm_customer cc ON cc.customer_id = c.id
             ORDER BY c.id DESC`
        );
        res.json({ list });
    } catch (error) {
        logError("crm.getlist", error, res);
    }
};

exports.updateStage = async (req, res) => {
    try {
        if (!(await ensureCrmEnabled(res))) return;
        await ensureCrmSchema();
        const customerId = getCustomerId(req.body?.customer_id);
        const stage = typeof req.body?.stage === "string" ? req.body.stage.trim() : "";
        if (!customerId) {
            return res.status(400).json({ error: "A valid customer ID is required." });
        }
        if (!crmStages.includes(stage)) {
            return res.status(400).json({ error: "A valid CRM stage is required." });
        }

        const [customers] = await db.query(
            `SELECT c.id, COALESCE(cc.stage, 'New Lead') AS stage
             FROM customer c
             LEFT JOIN crm_customer cc ON cc.customer_id = c.id
             WHERE c.id = :customer_id`,
            { customer_id: customerId }
        );
        if (!customers.length) {
            return res.status(404).json({ error: "Customer not found." });
        }

        await db.query(
            `INSERT INTO crm_customer (customer_id, stage)
             VALUES (:customer_id, :stage)
             ON DUPLICATE KEY UPDATE stage = VALUES(stage)`,
            { customer_id: customerId, stage }
        );
        let telegramStatus = null;
        if (stage === "Follow-Up Due" && customers[0].stage !== stage) {
            try {
                const notification = await sendCrmFollowUpMessage(customerId);
                telegramStatus = notification.status;
            } catch (error) {
                console.error(
                    "Could not send the CRM follow-up Telegram message.",
                    { customer_id: customerId, error: error.code || error.name || "UNKNOWN" }
                );
                telegramStatus = "failed";
            }
        }
        res.json({
            telegram_status: telegramStatus,
            message: "CRM stage updated successfully.",
        });
    } catch (error) {
        logError("crm.updateStage", error, res);
    }
};

exports.createTelegramLink = async (req, res) => {
    try {
        if (!(await ensureCrmEnabled(res))) return;
        const customerId = getCustomerId(req.body?.customer_id);
        if (!customerId) {
            return res.status(400).json({ error: "A valid customer ID is required." });
        }

        const link = await createCustomerTelegramLink(customerId);
        if (!link) {
            return res.status(404).json({ error: "Customer not found." });
        }
        res.json({ ...link, message: "Telegram link created successfully." });
    } catch (error) {
        if (error.statusCode) {
            return res.status(error.statusCode).json({ error: error.message });
        }
        logError("crm.createTelegramLink", error, res);
    }
};

exports.sendTelegramMessage = async (req, res) => {
    try {
        if (!(await ensureCrmEnabled(res))) return;
        const customerId = getCustomerId(req.body?.customer_id);
        const text = typeof req.body?.message === "string" ? req.body.message.trim() : "";
        if (!customerId) {
            return res.status(400).json({ error: "A valid customer ID is required." });
        }
        if (!text || text.length > 4096) {
            return res.status(400).json({
                error: "Message must contain between 1 and 4096 characters.",
            });
        }

        await ensureCrmSchema();
        const [customers] = await db.query(
            `SELECT c.id, cc.telegram_chat_id
             FROM customer c
             LEFT JOIN crm_customer cc ON cc.customer_id = c.id
             WHERE c.id = :customer_id`,
            { customer_id: customerId }
        );
        if (!customers.length) {
            return res.status(404).json({ error: "Customer not found." });
        }
        if (!customers[0].telegram_chat_id) {
            return res.status(409).json({
                error: "This customer has not linked a Telegram account yet.",
            });
        }

        await sendTelegramMessage(customers[0].telegram_chat_id, text);
        res.json({ message: "Telegram message sent successfully." });
    } catch (error) {
        if (error.statusCode) {
            return res.status(error.statusCode).json({ error: error.message });
        }
        logError("crm.sendTelegramMessage", error, res);
    }
};
