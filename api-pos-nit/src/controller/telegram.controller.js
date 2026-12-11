const crypto = require("crypto");
const { logError } = require("../util/helper");
const { linkCustomerFromTelegramStart } = require("../util/telegram");

exports.webhook = async (req, res) => {
    const expectedSecret = process.env.TELEGRAM_WEBHOOK_SECRET || "";
    const suppliedSecret = req.get("X-Telegram-Bot-Api-Secret-Token") || "";
    if (!expectedSecret) {
        return res.status(503).json({ error: "Telegram webhook is not configured." });
    }
    const expectedBuffer = Buffer.from(expectedSecret);
    const suppliedBuffer = Buffer.from(suppliedSecret);
    if (
        expectedBuffer.length !== suppliedBuffer.length ||
        !crypto.timingSafeEqual(expectedBuffer, suppliedBuffer)
    ) {
        return res.status(403).json({ error: "Invalid webhook secret." });
    }

    try {
        await linkCustomerFromTelegramStart(req.body);
        res.json({ ok: true });
    } catch (error) {
        logError("telegram.webhook", error, res);
    }
};
