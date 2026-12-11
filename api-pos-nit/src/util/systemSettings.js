const { db } = require("./helper");

const defaultSystemSettings = {
    pos_enabled: true,
    ecommerce_enabled: true,
    crm_enabled: true,
    telegram_auto_enabled: false,
};

let schemaPromise;

const ensureSystemSettingsSchema = async () => {
    if (!schemaPromise) {
        schemaPromise = (async () => {
            await db.query(`
                CREATE TABLE IF NOT EXISTS system_setting (
                    setting_key VARCHAR(64) NOT NULL PRIMARY KEY,
                    setting_value VARCHAR(16) NOT NULL,
                    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
                        ON UPDATE CURRENT_TIMESTAMP
                )
            `);
            await db.query(`
                INSERT IGNORE INTO system_setting (setting_key, setting_value)
                VALUES
                    ('pos_enabled', '1'),
                    ('ecommerce_enabled', '1'),
                    ('crm_enabled', '1'),
                    ('telegram_auto_enabled', '0')
            `);
        })().catch((error) => {
            schemaPromise = null;
            throw error;
        });
    }

    await schemaPromise;
};

const getSystemSettings = async () => {
    await ensureSystemSettingsSchema();
    const [rows] = await db.query(
        `SELECT setting_key, setting_value
         FROM system_setting
         WHERE setting_key IN (
            'pos_enabled',
            'ecommerce_enabled',
            'crm_enabled',
            'telegram_auto_enabled'
         )`
    );
    const values = Object.fromEntries(
        rows.map((row) => [row.setting_key, row.setting_value])
    );

    return {
        pos_enabled:
            values.pos_enabled === undefined
                ? defaultSystemSettings.pos_enabled
                : values.pos_enabled === "1",
        ecommerce_enabled:
            values.ecommerce_enabled === undefined
                ? defaultSystemSettings.ecommerce_enabled
                : values.ecommerce_enabled === "1",
        crm_enabled:
            values.crm_enabled === undefined
                ? defaultSystemSettings.crm_enabled
                : values.crm_enabled === "1",
        telegram_auto_enabled:
            values.telegram_auto_enabled === undefined
                ? defaultSystemSettings.telegram_auto_enabled
                : values.telegram_auto_enabled === "1",
    };
};

const saveSystemSettings = async (settings) => {
    await ensureSystemSettingsSchema();
    await db.query(
        `INSERT INTO system_setting (setting_key, setting_value)
         VALUES
            ('pos_enabled', :pos_enabled),
            ('ecommerce_enabled', :ecommerce_enabled),
            ('crm_enabled', :crm_enabled),
            ('telegram_auto_enabled', :telegram_auto_enabled)
         ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value)`,
        {
            pos_enabled: settings.pos_enabled ? "1" : "0",
            ecommerce_enabled: settings.ecommerce_enabled ? "1" : "0",
            crm_enabled: settings.crm_enabled ? "1" : "0",
            telegram_auto_enabled: settings.telegram_auto_enabled ? "1" : "0",
        }
    );

    return getSystemSettings();
};

module.exports = {
    defaultSystemSettings,
    ensureSystemSettingsSchema,
    getSystemSettings,
    saveSystemSettings,
};
