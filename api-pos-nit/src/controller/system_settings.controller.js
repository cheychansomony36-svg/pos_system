const { logError } = require("../util/helper");
const {
    getSystemSettings,
    saveSystemSettings,
} = require("../util/systemSettings");
const { getTelegramBotConfig } = require("../util/telegram");

exports.get = async (req, res) => {
    try {
        const settings = await getSystemSettings();
        const telegram = getTelegramBotConfig();
        res.json({
            settings,
            telegram_configured: Boolean(
                telegram.token && telegram.username && telegram.webhookSecret
            ),
            telegram_bot_username: telegram.username,
        });
    } catch (error) {
        logError("system_settings.get", error, res);
    }
};

exports.update = async (req, res) => {
    try {
        const roleName = String(req.profile?.role_name || "").trim().toLowerCase();
        if (!["admin", "manager"].includes(roleName)) {
            return res.status(403).json({
                error: "Only an admin or manager can update shared system settings.",
            });
        }

        const {
            pos_enabled: posEnabled,
            ecommerce_enabled: ecommerceEnabled,
            crm_enabled: crmEnabled,
            telegram_auto_enabled: telegramAutoEnabled,
        } = req.body || {};
        if (
            typeof posEnabled !== "boolean" ||
            typeof telegramAutoEnabled !== "boolean" ||
            (ecommerceEnabled !== undefined && typeof ecommerceEnabled !== "boolean") ||
            (crmEnabled !== undefined && typeof crmEnabled !== "boolean")
        ) {
            return res.status(400).json({
                error: "Module and Telegram settings must be boolean values.",
            });
        }

        const currentSettings = await getSystemSettings();
        const settings = await saveSystemSettings({
            pos_enabled: posEnabled,
            ecommerce_enabled: ecommerceEnabled ?? currentSettings.ecommerce_enabled,
            crm_enabled: crmEnabled ?? currentSettings.crm_enabled,
            telegram_auto_enabled: telegramAutoEnabled,
        });
        res.json({ settings, message: "System settings saved successfully." });
    } catch (error) {
        logError("system_settings.update", error, res);
    }
};
