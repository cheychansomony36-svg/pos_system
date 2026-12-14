const { db, logError } = require("../util/helper");
const { getSystemSettings } = require("../util/systemSettings");
const { ensureCustomerDiscountSchema } = require("./customer.controller");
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
const dealStages = ["lead", "qualified", "proposal", "negotiation", "won", "lost"];
const dealProbabilities = {
    lead: 20,
    qualified: 40,
    proposal: 60,
    negotiation: 80,
    won: 100,
    lost: 0,
};
const followupChannels = ["call", "email", "meeting"];
const followupPriorities = ["High", "Medium", "Low"];
const followupStatuses = ["pending", "completed"];

const getCustomerId = (value) => {
    const customerId = Number(value);
    return Number.isSafeInteger(customerId) && customerId > 0 && customerId <= 2147483647
        ? customerId
        : null;
};

const ensureCrmEnabled = async (res) => {
    const settings = await getSystemSettings();
    if (settings.crm_enabled) return true;
    res.status(403).json({
        error: "CRM Pipeline is disabled in shared system settings.",
    });
    return false;
};

const ensureCrmWorkspace = async (res) => {
    if (!(await ensureCrmEnabled(res))) return false;
    await ensureCrmSchema();
    return true;
};

const getCreator = (req) =>
    req.profile?.name ||
    req.profile?.username ||
    (req.user_id === undefined || req.user_id === null ? "System" : String(req.user_id));

const insertActivity = (executor, activity) =>
    executor.query(
        `INSERT INTO crm_activity
            (event_type, summary, customer_id, deal_id, followup_id, create_by)
         VALUES
            (:event_type, :summary, :customer_id, :deal_id, :followup_id, :create_by)`,
        {
            event_type: activity.event_type,
            summary: String(activity.summary).slice(0, 255),
            customer_id: activity.customer_id ?? null,
            deal_id: activity.deal_id ?? null,
            followup_id: activity.followup_id ?? null,
            create_by: activity.create_by ?? null,
        }
    );

const isValidDate = (value) => {
    if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    if (Number(value.slice(0, 4)) < 1000) return false;
    const date = new Date(`${value}T00:00:00.000Z`);
    return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
};

const normalizeDateTime = (value) => {
    if (typeof value !== "string") return null;
    const match = value.match(/^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/);
    if (!match || !isValidDate(match[1])) return null;
    const hour = Number(match[2]);
    const minute = Number(match[3]);
    const second = Number(match[4] || 0);
    if (hour > 23 || minute > 59 || second > 59) return null;
    return `${match[1]} ${match[2]}:${match[3]}:${match[4] || "00"}`;
};

const getDealId = (value) => {
    const id = Number(value);
    return Number.isSafeInteger(id) && id > 0 && id <= 2147483647 ? id : null;
};

const withTransaction = async (work) => {
    const connection = await db.getConnection();
    let transactionStarted = false;
    try {
        await connection.beginTransaction();
        transactionStarted = true;
        const result = await work(connection);
        await connection.commit();
        transactionStarted = false;
        return result;
    } catch (error) {
        if (transactionStarted) {
            try {
                await connection.rollback();
            } catch (rollbackError) {
                console.error("Could not roll back CRM transaction.", {
                    error: rollbackError.code || rollbackError.name || "UNKNOWN",
                });
            }
        }
        throw error;
    } finally {
        connection.release();
    }
};

exports.getList = async (req, res) => {
    try {
        if (!(await ensureCrmEnabled(res))) return;
        await ensureCustomerDiscountSchema();
        await ensureCrmSchema();
        const [list] = await db.query(
            `SELECT c.id, c.name, c.tel, c.email, c.address,
                    c.customer_category, c.create_at,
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

        const previousStage = await withTransaction(async (connection) => {
            const [customers] = await connection.query(
                `SELECT c.id, c.name, COALESCE(cc.stage, 'New Lead') AS stage
                 FROM customer c
                 LEFT JOIN crm_customer cc ON cc.customer_id = c.id
                 WHERE c.id = :customer_id`,
                { customer_id: customerId }
            );
            if (!customers.length) {
                const error = new Error("Customer not found.");
                error.statusCode = 404;
                throw error;
            }
            await connection.query(
                `INSERT INTO crm_customer (customer_id, stage)
                 VALUES (:customer_id, :stage)
                 ON DUPLICATE KEY UPDATE stage = VALUES(stage)`,
                { customer_id: customerId, stage }
            );
            if (customers[0].stage !== stage) {
                await insertActivity(connection, {
                    event_type: "customer_stage",
                    summary: `Moved ${customers[0].name} from ${customers[0].stage} to ${stage}`,
                    customer_id: customerId,
                    create_by: getCreator(req),
                });
            }
            return customers[0].stage;
        });
        let telegramStatus = null;
        if (stage === "Follow-Up Due" && previousStage !== stage) {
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
        if (error.statusCode) return res.status(error.statusCode).json({ error: error.message });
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

exports.getDeals = async (req, res) => {
    try {
        if (!(await ensureCrmWorkspace(res))) return;
        const [list] = await db.query(
            `SELECT d.id, d.customer_id, c.name AS customer_name, c.email AS customer_email,
                    d.title, d.deal_value AS \`value\`, d.stage, d.probability,
                    d.close_date, d.won_at, d.tag, d.create_by, d.create_at, d.update_at
             FROM crm_deal d
             INNER JOIN customer c ON c.id = d.customer_id
             ORDER BY d.create_at DESC, d.id DESC`
        );
        res.json({ list });
    } catch (error) {
        logError("crm.getDeals", error, res);
    }
};

exports.createDeal = async (req, res) => {
    try {
        if (!(await ensureCrmWorkspace(res))) return;
        const customerId = getCustomerId(req.body?.customer_id);
        const title = typeof req.body?.title === "string" ? req.body.title.trim() : "";
        const value = Number(req.body?.value);
        const stage = typeof req.body?.stage === "string" ? req.body.stage.trim() : "lead";
        const probability = req.body?.probability === undefined
            ? dealProbabilities[stage]
            : Number(req.body.probability);
        const closeDate = req.body?.close_date || null;
        const tag = typeof req.body?.tag === "string" ? req.body.tag.trim() : "";

        if (!customerId) {
            return res.status(400).json({ error: "A valid customer ID is required." });
        }
        if (!title || title.length > 180) {
            return res.status(400).json({ error: "Deal title must contain between 1 and 180 characters." });
        }
        if (!Number.isFinite(value) || value < 0 || value > 9999999999.99) {
            return res.status(400).json({ error: "Deal value must be a non-negative amount." });
        }
        if (!dealStages.includes(stage)) {
            return res.status(400).json({ error: "A valid deal stage is required." });
        }
        if (!Number.isInteger(probability) || probability < 0 || probability > 100) {
            return res.status(400).json({ error: "Probability must be between 0 and 100." });
        }
        if (closeDate && !isValidDate(closeDate)) {
            return res.status(400).json({ error: "Expected close date must be a valid YYYY-MM-DD date." });
        }
        if (tag.length > 80) {
            return res.status(400).json({ error: "Deal tag cannot exceed 80 characters." });
        }

        const dealId = await withTransaction(async (connection) => {
            const [customers] = await connection.query(
                "SELECT id FROM customer WHERE id = :customer_id",
                { customer_id: customerId }
            );
            if (!customers.length) {
                const error = new Error("Customer not found.");
                error.statusCode = 404;
                throw error;
            }
            const [result] = await connection.query(
                `INSERT INTO crm_deal
                    (customer_id, title, deal_value, stage, probability, close_date,
                     won_at, tag, create_by)
                 VALUES
                    (:customer_id, :title, :deal_value, :stage, :probability, :close_date,
                     IF(:stage = 'won', NOW(), NULL), :tag, :create_by)`,
                {
                    customer_id: customerId,
                    title,
                    deal_value: value,
                    stage,
                    probability,
                    close_date: closeDate,
                    tag: tag || null,
                    create_by: getCreator(req),
                }
            );
            await insertActivity(connection, {
                event_type: "deal_created",
                summary: `Created deal "${title}"`,
                customer_id: customerId,
                deal_id: result.insertId,
                create_by: getCreator(req),
            });
            return result.insertId;
        });
        res.status(201).json({ id: dealId, message: "Deal created successfully." });
    } catch (error) {
        if (error.statusCode) return res.status(error.statusCode).json({ error: error.message });
        logError("crm.createDeal", error, res);
    }
};

exports.updateDealStage = async (req, res) => {
    try {
        if (!(await ensureCrmWorkspace(res))) return;
        const dealId = getDealId(req.body?.deal_id);
        const stage = typeof req.body?.stage === "string" ? req.body.stage.trim() : "";
        const probability = req.body?.probability === undefined
            ? dealProbabilities[stage]
            : Number(req.body.probability);
        if (!dealId) {
            return res.status(400).json({ error: "A valid deal ID is required." });
        }
        if (!dealStages.includes(stage)) {
            return res.status(400).json({ error: "A valid deal stage is required." });
        }
        if (!Number.isInteger(probability) || probability < 0 || probability > 100) {
            return res.status(400).json({ error: "Probability must be between 0 and 100." });
        }

        await withTransaction(async (connection) => {
            const [deals] = await connection.query(
                "SELECT id, customer_id, title, stage FROM crm_deal WHERE id = :deal_id",
                { deal_id: dealId }
            );
            if (!deals.length) {
                const error = new Error("Deal not found.");
                error.statusCode = 404;
                throw error;
            }
            const deal = deals[0];
            await connection.query(
                `UPDATE crm_deal
                 SET stage = :stage, probability = :probability,
                     won_at = IF(:stage = 'won', COALESCE(won_at, NOW()), NULL)
                 WHERE id = :deal_id`,
                { stage, probability, deal_id: dealId }
            );
            if (deal.stage !== stage) {
                await insertActivity(connection, {
                    event_type: "deal_stage",
                    summary: `Moved deal "${deal.title}" from ${deal.stage} to ${stage}`,
                    customer_id: deal.customer_id,
                    deal_id: dealId,
                    create_by: getCreator(req),
                });
            }
        });
        res.json({ message: "Deal stage updated successfully." });
    } catch (error) {
        if (error.statusCode) return res.status(error.statusCode).json({ error: error.message });
        logError("crm.updateDealStage", error, res);
    }
};

exports.getFollowups = async (req, res) => {
    try {
        if (!(await ensureCrmWorkspace(res))) return;
        const [list] = await db.query(
            `SELECT f.id, f.customer_id, c.name AS customer_name, c.email AS customer_email,
                    f.title, f.channel, f.priority, f.due_at, f.status,
                    f.create_by, f.create_at, f.completed_at
             FROM crm_followup f
             INNER JOIN customer c ON c.id = f.customer_id
             ORDER BY (f.status = 'pending') DESC, f.due_at ASC, f.id DESC`
        );
        res.json({ list });
    } catch (error) {
        logError("crm.getFollowups", error, res);
    }
};

exports.createFollowup = async (req, res) => {
    try {
        if (!(await ensureCrmWorkspace(res))) return;
        const customerId = getCustomerId(req.body?.customer_id);
        const title = typeof req.body?.title === "string" ? req.body.title.trim() : "";
        const channel = typeof req.body?.channel === "string" ? req.body.channel.trim() : "call";
        const priority = typeof req.body?.priority === "string" ? req.body.priority.trim() : "Medium";
        const dueAt = normalizeDateTime(req.body?.due_at);
        if (!customerId) {
            return res.status(400).json({ error: "A valid customer ID is required." });
        }
        if (!title || title.length > 200) {
            return res.status(400).json({ error: "Follow-up title must contain between 1 and 200 characters." });
        }
        if (!followupChannels.includes(channel)) {
            return res.status(400).json({ error: "Follow-up channel must be call, email, or meeting." });
        }
        if (!followupPriorities.includes(priority)) {
            return res.status(400).json({ error: "A valid follow-up priority is required." });
        }
        if (!dueAt) {
            return res.status(400).json({ error: "A valid follow-up date and time are required." });
        }

        const followupId = await withTransaction(async (connection) => {
            const [customers] = await connection.query(
                "SELECT id FROM customer WHERE id = :customer_id",
                { customer_id: customerId }
            );
            if (!customers.length) {
                const error = new Error("Customer not found.");
                error.statusCode = 404;
                throw error;
            }
            const [result] = await connection.query(
                `INSERT INTO crm_followup
                    (customer_id, title, channel, priority, due_at, status, create_by)
                 VALUES
                    (:customer_id, :title, :channel, :priority, :due_at, 'pending', :create_by)`,
                {
                    customer_id: customerId,
                    title,
                    channel,
                    priority,
                    due_at: dueAt,
                    create_by: getCreator(req),
                }
            );
            await insertActivity(connection, {
                event_type: "followup_created",
                summary: `Scheduled follow-up "${title}"`,
                customer_id: customerId,
                followup_id: result.insertId,
                create_by: getCreator(req),
            });
            return result.insertId;
        });
        res.status(201).json({ id: followupId, message: "Follow-up scheduled successfully." });
    } catch (error) {
        if (error.statusCode) return res.status(error.statusCode).json({ error: error.message });
        logError("crm.createFollowup", error, res);
    }
};

exports.updateFollowupStatus = async (req, res) => {
    try {
        if (!(await ensureCrmWorkspace(res))) return;
        const followupId = getDealId(req.body?.followup_id);
        const status = typeof req.body?.status === "string" ? req.body.status.trim() : "";
        if (!followupId) {
            return res.status(400).json({ error: "A valid follow-up ID is required." });
        }
        if (!followupStatuses.includes(status)) {
            return res.status(400).json({ error: "Follow-up status must be pending or completed." });
        }

        await withTransaction(async (connection) => {
            const [followups] = await connection.query(
                `SELECT id, customer_id, title, status
                 FROM crm_followup WHERE id = :followup_id`,
                { followup_id: followupId }
            );
            if (!followups.length) {
                const error = new Error("Follow-up not found.");
                error.statusCode = 404;
                throw error;
            }
            const followup = followups[0];
            await connection.query(
                `UPDATE crm_followup
                 SET status = :status,
                     completed_at = IF(:status = 'completed', COALESCE(completed_at, NOW()), NULL)
                 WHERE id = :followup_id`,
                { status, followup_id: followupId }
            );
            if (followup.status !== status) {
                await insertActivity(connection, {
                    event_type: status === "completed" ? "followup_completed" : "followup_reopened",
                    summary: `${status === "completed" ? "Completed" : "Reopened"} follow-up "${followup.title}"`,
                    customer_id: followup.customer_id,
                    followup_id: followupId,
                    create_by: getCreator(req),
                });
            }
        });
        res.json({ message: "Follow-up status updated successfully." });
    } catch (error) {
        if (error.statusCode) return res.status(error.statusCode).json({ error: error.message });
        logError("crm.updateFollowupStatus", error, res);
    }
};

exports.getActivities = async (req, res) => {
    try {
        if (!(await ensureCrmWorkspace(res))) return;
        const [list] = await db.query(
            `SELECT a.id, a.event_type, a.summary, a.customer_id, c.name AS customer_name,
                    a.deal_id, d.title AS deal_title, a.followup_id, a.create_by, a.create_at
             FROM crm_activity a
             LEFT JOIN customer c ON c.id = a.customer_id
             LEFT JOIN crm_deal d ON d.id = a.deal_id
             ORDER BY a.create_at DESC, a.id DESC
             LIMIT 30`
        );
        res.json({ list });
    } catch (error) {
        logError("crm.getActivities", error, res);
    }
};
