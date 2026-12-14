const crypto = require("crypto");
const { db } = require("./helper");
const { getSystemSettings } = require("./systemSettings");

let crmSchemaPromise;
let reminderSchemaPromise;
let reminderCycleActive = false;

const ensureCrmSchema = async () => {
    if (!crmSchemaPromise) {
        crmSchemaPromise = (async () => {
            await db.query(`
                CREATE TABLE IF NOT EXISTS crm_customer (
                    customer_id INT NOT NULL PRIMARY KEY,
                    stage VARCHAR(32) NOT NULL DEFAULT 'New Lead',
                    telegram_chat_id VARCHAR(64) DEFAULT NULL,
                    telegram_username VARCHAR(120) DEFAULT NULL,
                    telegram_linked_at DATETIME DEFAULT NULL,
                    telegram_last_auto_message_at DATETIME DEFAULT NULL,
                    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
                    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
                        ON UPDATE CURRENT_TIMESTAMP,
                    UNIQUE KEY uq_crm_customer_telegram_chat_id (telegram_chat_id)
                )
            `);
            const [columns] = await db.query("SHOW COLUMNS FROM crm_customer");
            if (!columns.some((column) => column.Field === "telegram_last_auto_message_at")) {
                await db.query(
                    "ALTER TABLE crm_customer ADD COLUMN telegram_last_auto_message_at DATETIME DEFAULT NULL"
                );
            }
            await db.query(`
                CREATE TABLE IF NOT EXISTS crm_telegram_link (
                    token_hash CHAR(64) NOT NULL PRIMARY KEY,
                    customer_id INT NOT NULL,
                    expires_at DATETIME NOT NULL,
                    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
                    KEY idx_crm_telegram_link_customer (customer_id),
                    KEY idx_crm_telegram_link_expiry (expires_at)
                )
            `);
            await db.query(`
                CREATE TABLE IF NOT EXISTS crm_deal (
                    id INT NOT NULL PRIMARY KEY AUTO_INCREMENT,
                    customer_id INT NOT NULL,
                    title VARCHAR(180) NOT NULL,
                    deal_value DECIMAL(12,2) NOT NULL DEFAULT 0,
                    stage VARCHAR(24) NOT NULL DEFAULT 'lead',
                    probability TINYINT UNSIGNED NOT NULL DEFAULT 20,
                    close_date DATE DEFAULT NULL,
                    won_at DATETIME DEFAULT NULL,
                    tag VARCHAR(80) DEFAULT NULL,
                    create_by VARCHAR(120) DEFAULT NULL,
                    create_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
                    update_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
                        ON UPDATE CURRENT_TIMESTAMP,
                    KEY idx_crm_deal_customer (customer_id),
                    KEY idx_crm_deal_stage (stage),
                    KEY idx_crm_deal_won_at (won_at),
                    KEY idx_crm_deal_create_at (create_at)
                )
            `);
            await db.query(`
                CREATE TABLE IF NOT EXISTS crm_followup (
                    id INT NOT NULL PRIMARY KEY AUTO_INCREMENT,
                    customer_id INT NOT NULL,
                    title VARCHAR(200) NOT NULL,
                    channel VARCHAR(16) NOT NULL DEFAULT 'call',
                    priority VARCHAR(16) NOT NULL DEFAULT 'Medium',
                    due_at DATETIME NOT NULL,
                    status VARCHAR(16) NOT NULL DEFAULT 'pending',
                    create_by VARCHAR(120) DEFAULT NULL,
                    create_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
                    update_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
                        ON UPDATE CURRENT_TIMESTAMP,
                    completed_at DATETIME DEFAULT NULL,
                    KEY idx_crm_followup_customer (customer_id),
                    KEY idx_crm_followup_status_due (status, due_at),
                    KEY idx_crm_followup_create_at (create_at)
                )
            `);
            await db.query(`
                CREATE TABLE IF NOT EXISTS crm_activity (
                    id INT NOT NULL PRIMARY KEY AUTO_INCREMENT,
                    event_type VARCHAR(32) NOT NULL,
                    summary VARCHAR(255) NOT NULL,
                    customer_id INT DEFAULT NULL,
                    deal_id INT DEFAULT NULL,
                    followup_id INT DEFAULT NULL,
                    create_by VARCHAR(120) DEFAULT NULL,
                    create_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
                    KEY idx_crm_activity_create_at (create_at),
                    KEY idx_crm_activity_customer (customer_id)
                )
            `);
        })().catch((error) => {
            crmSchemaPromise = null;
            throw error;
        });
    }

    await crmSchemaPromise;
};

const getTelegramBotConfig = () => ({
    token: process.env.TELEGRAM_BOT_TOKEN || "",
    username: String(process.env.TELEGRAM_BOT_USERNAME || "")
        .trim()
        .replace(/^@/, ""),
    webhookSecret: process.env.TELEGRAM_WEBHOOK_SECRET || "",
});

const createCustomerTelegramLink = async (customerId) => {
    await ensureCrmSchema();
    const bot = getTelegramBotConfig();
    if (
        !bot.token ||
        !bot.webhookSecret ||
        !/^[A-Za-z0-9_]{5,32}$/.test(bot.username)
    ) {
        const error = new Error("Telegram bot is not fully configured.");
        error.statusCode = 503;
        throw error;
    }

    const [customers] = await db.query(
        "SELECT id FROM customer WHERE id = :customer_id",
        { customer_id: customerId }
    );
    if (!customers.length) return null;

    const token = crypto.randomBytes(32).toString("base64url");
    const tokenHash = crypto.createHash("sha256").update(token).digest("hex");
    await db.query(
        `DELETE FROM crm_telegram_link
         WHERE customer_id = :customer_id OR expires_at <= NOW()`,
        { customer_id: customerId }
    );
    await db.query(
        `INSERT INTO crm_telegram_link (token_hash, customer_id, expires_at)
         VALUES (:token_hash, :customer_id, DATE_ADD(NOW(), INTERVAL 30 MINUTE))`,
        { token_hash: tokenHash, customer_id: customerId }
    );

    return {
        url: `https://t.me/${bot.username}?start=${token}`,
        expires_in_minutes: 30,
    };
};

const sendTelegramMessage = async (chatId, text) => {
    const { token } = getTelegramBotConfig();
    if (!token) {
        const error = new Error("Telegram bot token is not configured.");
        error.statusCode = 503;
        throw error;
    }

    let response;
    try {
        response = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                chat_id: chatId,
                text,
                disable_web_page_preview: true,
            }),
            signal: AbortSignal.timeout(10000),
        });
    } catch {
        throw new Error("Telegram API request failed.");
    }

    let result;
    try {
        result = await response.json();
    } catch {
        throw new Error("Telegram returned an invalid response.");
    }
    if (!response.ok || !result?.ok) {
        throw new Error(`Telegram could not send the message (HTTP ${response.status}).`);
    }
};

const sendAutomatedCustomerMessage = async (customerId, text) => {
    await ensureCrmSchema();
    const [customers] = await db.query(
        `SELECT telegram_chat_id, telegram_last_auto_message_at,
                (telegram_last_auto_message_at > DATE_SUB(NOW(), INTERVAL 15 MINUTE))
                    AS in_cooldown
         FROM crm_customer
         WHERE customer_id = :customer_id`,
        { customer_id: customerId }
    );
    const customer = customers[0];
    if (!customer?.telegram_chat_id) return { status: "not_linked" };
    if (Number(customer.in_cooldown)) return { status: "cooldown" };

    const [claim] = await db.query(
        `UPDATE crm_customer
         SET telegram_last_auto_message_at = NOW()
         WHERE customer_id = :customer_id
           AND telegram_chat_id = :chat_id
           AND (
                telegram_last_auto_message_at IS NULL
                OR telegram_last_auto_message_at <= DATE_SUB(NOW(), INTERVAL 15 MINUTE)
           )`,
        { customer_id: customerId, chat_id: customer.telegram_chat_id }
    );
    if (!claim.affectedRows) return { status: "cooldown" };

    try {
        await sendTelegramMessage(customer.telegram_chat_id, text);
    } catch (error) {
        await db.query(
            `UPDATE crm_customer
             SET telegram_last_auto_message_at = :previous_message_at
             WHERE customer_id = :customer_id
               AND telegram_chat_id = :chat_id`,
            {
                customer_id: customerId,
                chat_id: customer.telegram_chat_id,
                previous_message_at: customer.telegram_last_auto_message_at,
            }
        );
        throw error;
    }

    return { status: "sent" };
};

const sendEcommerceOrderConfirmation = async ({ customerId, orderNo, total }) => {
    const settings = await getSystemSettings();
    if (!settings.ecommerce_enabled) return { status: "disabled" };
    if (!settings.telegram_auto_enabled) return { status: "disabled" };
    if (!getTelegramBotConfig().token) return { status: "not_configured" };
    if (!customerId) return { status: "no_customer" };

    const [customers] = await db.query(
        `SELECT c.name
         FROM customer c
         WHERE c.id = :customer_id`,
        { customer_id: customerId }
    );
    const customer = customers[0];
    if (!customer) return { status: "no_customer" };

    const amount = Number(total);
    return sendAutomatedCustomerMessage(
        customerId,
        `Hello ${customer.name}, we received your online order ${orderNo} totaling $${amount.toFixed(2)}. Thank you!`
    );
};

const sendCrmFollowUpMessage = async (customerId) => {
    const settings = await getSystemSettings();
    if (!settings.crm_enabled) return { status: "disabled" };
    if (!settings.telegram_auto_enabled) return { status: "disabled" };
    if (!getTelegramBotConfig().token) return { status: "not_configured" };

    const [customers] = await db.query(
        `SELECT c.name
         FROM customer c
         WHERE c.id = :customer_id`,
        { customer_id: customerId }
    );
    const customer = customers[0];
    if (!customer) return { status: "no_customer" };
    return sendAutomatedCustomerMessage(
        customerId,
        `Hello ${customer.name}, this is C|S Computer Shop following up. Please let us know if you need any help.`
    );
};

const ensureUnpaidReminderSchema = async () => {
    if (!reminderSchemaPromise) {
        reminderSchemaPromise = (async () => {
            const [columns] = await db.query("SHOW COLUMNS FROM `order`");
            if (!columns.some((column) => column.Field === "telegram_unpaid_notified_at")) {
                await db.query(
                    "ALTER TABLE `order` ADD COLUMN telegram_unpaid_notified_at DATETIME DEFAULT NULL"
                );
            }
        })().catch((error) => {
            reminderSchemaPromise = null;
            throw error;
        });
    }

    await reminderSchemaPromise;
};

const sendUnpaidOrderReminders = async () => {
    if (reminderCycleActive) return;
    reminderCycleActive = true;
    try {
        const settings = await getSystemSettings();
        if (
            !settings.ecommerce_enabled ||
            !settings.telegram_auto_enabled ||
            !getTelegramBotConfig().token
        ) return;

        await ensureCrmSchema();
        await ensureUnpaidReminderSchema();
        const [orders] = await db.query(
            `SELECT o.id, o.order_no, o.total_amount, o.paid_amount,
                    c.id AS customer_id, c.name AS customer_name
             FROM \`order\` o
             INNER JOIN customer c ON c.id = o.customer_id
             INNER JOIN crm_customer cc ON cc.customer_id = c.id
             WHERE o.sales_channel = 'ecommerce'
               AND o.paid_amount < o.total_amount
               AND o.create_at <= DATE_SUB(NOW(), INTERVAL 15 MINUTE)
               AND o.telegram_unpaid_notified_at IS NULL
               AND cc.telegram_chat_id IS NOT NULL
             ORDER BY o.id
             LIMIT 50`
        );

        for (const order of orders) {
            const [claim] = await db.query(
                `UPDATE \`order\`
                 SET telegram_unpaid_notified_at = NOW()
                 WHERE id = :id
                   AND sales_channel = 'ecommerce'
                   AND paid_amount < total_amount
                   AND telegram_unpaid_notified_at IS NULL`,
                { id: order.id }
            );
            if (!claim.affectedRows) continue;

            const amountDue = (
                Number(order.total_amount) - Number(order.paid_amount)
            ).toFixed(2);
            try {
                const notification = await sendAutomatedCustomerMessage(
                    order.customer_id,
                    `Hello ${order.customer_name}, a reminder that E-Commerce order ${order.order_no} has an outstanding balance of $${amountDue}. Please contact C|S Computer Shop if you need help.`
                );
                if (notification.status !== "sent") {
                    await db.query(
                        `UPDATE \`order\`
                         SET telegram_unpaid_notified_at = NULL
                         WHERE id = :id AND sales_channel = 'ecommerce'`,
                        { id: order.id }
                    );
                }
            } catch (error) {
                await db.query(
                    `UPDATE \`order\`
                     SET telegram_unpaid_notified_at = NULL
                     WHERE id = :id AND sales_channel = 'ecommerce'`,
                    { id: order.id }
                );
                console.error(
                    "Could not send the unpaid-order Telegram reminder.",
                    { order_no: order.order_no }
                );
            }
        }
    } finally {
        reminderCycleActive = false;
    }
};

const linkCustomerFromTelegramStart = async (update) => {
    const message = update?.message;
    const chatId = message?.chat?.id;
    const text = typeof message?.text === "string" ? message.text : "";
    const match = text.match(/^\/start(?:@\w+)?\s+([A-Za-z0-9_-]{20,128})/);
    if (chatId === undefined || !match) return false;
    const settings = await getSystemSettings();
    if (!settings.crm_enabled) return false;

    await ensureCrmSchema();
    const tokenHash = crypto.createHash("sha256").update(match[1]).digest("hex");
    const connection = await db.getConnection();
    try {
        await connection.beginTransaction();
        const [links] = await connection.query(
            `SELECT customer_id
             FROM crm_telegram_link
             WHERE token_hash = :token_hash AND expires_at > NOW()
             FOR UPDATE`,
            { token_hash: tokenHash }
        );
        if (!links.length) {
            await connection.rollback();
            return false;
        }

        const username =
            typeof message.from?.username === "string"
                ? message.from.username.slice(0, 120)
                : null;
        await connection.query(
            `INSERT INTO crm_customer
                (customer_id, stage, telegram_chat_id, telegram_username, telegram_linked_at)
             VALUES
                (:customer_id, 'New Lead', :chat_id, :username, NOW())
             ON DUPLICATE KEY UPDATE
                telegram_chat_id = VALUES(telegram_chat_id),
                telegram_username = VALUES(telegram_username),
                telegram_linked_at = NOW()`,
            {
                customer_id: links[0].customer_id,
                chat_id: String(chatId),
                username,
            }
        );
        await connection.query(
            "DELETE FROM crm_telegram_link WHERE token_hash = :token_hash",
            { token_hash: tokenHash }
        );
        await connection.commit();
        return true;
    } catch (error) {
        await connection.rollback();
        throw error;
    } finally {
        connection.release();
    }
};

module.exports = {
    createCustomerTelegramLink,
    ensureCrmSchema,
    getTelegramBotConfig,
    linkCustomerFromTelegramStart,
    sendCrmFollowUpMessage,
    sendEcommerceOrderConfirmation,
    sendTelegramMessage,
    sendUnpaidOrderReminders,
};
