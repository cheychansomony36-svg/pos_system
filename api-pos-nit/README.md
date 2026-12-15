# E-Commerce, CRM, and Telegram setup

## Telegram bot

1. Create a Telegram bot with BotFather and keep its token private.
2. Copy `.env.example` to `.env` in this directory and set:

   ```powershell
   Copy-Item .env.example .env
   ```

   Then set:
   - `TELEGRAM_BOT_TOKEN`
   - `TELEGRAM_BOT_USERNAME` (without `@`)
   - `TELEGRAM_WEBHOOK_SECRET` (a private value of 1-256 characters using letters, numbers, `_`, or `-`)
3. Restart the API.
4. Configure Telegram to send updates to the publicly reachable HTTPS endpoint `https://YOUR_HOST/api/telegram/webhook`, using the same webhook secret. For example:

   ```powershell
   curl.exe -F "url=https://YOUR_HOST/api/telegram/webhook" `
     -F "secret_token=YOUR_WEBHOOK_SECRET" `
     "https://api.telegram.org/botYOUR_BOT_TOKEN/setWebhook"
   ```

5. In CRM, generate a one-time link for a customer and send it to them. They must open the link and press **Start** before the bot can message them.
6. Enable Telegram automation in General Settings. It sends a confirmation for new E-Commerce orders, a reminder for unpaid E-Commerce orders after 15 minutes, and a message when a CRM customer is moved to **Follow-Up Due**. POS sales do not trigger automation; automatic messages are limited to one per customer every 15 minutes.

The Telegram integration sends text messages only; Telegram bots cannot initiate voice calls. The E-Commerce screen is an internal order-entry/management module, not a public storefront or payment gateway.

## Warranty and serial tracking

The API creates the `warranty_registry` table the first time a Warranty endpoint is used. Alternatively, database administrators can run `src/migration/warranty_registry.sql` manually. Staff can register a product serial against an existing customer, record hardware and battery coverage, follow a claim through repair stages, view the warranty certificate, and explicitly send a Telegram pickup message after the claim is marked **Ready for Pickup**. Telegram messages require the customer to have linked the shop bot through CRM.

## Shared module settings

Admin and manager users can enable or disable POS, E-Commerce, and CRM Pipeline separately in General Settings. Disabled modules are hidden from navigation and blocked in their API routes; existing orders, customers, and CRM data are retained. The API creates the shared `system_setting`, `crm_customer`, and `crm_telegram_link` tables when first used and adds the `sales_channel`, CRM cooldown, and unpaid-reminder columns if needed. The SQL migration in `src/migration/ecommerce_crm_telegram.sql` is available for database administrators who manage schema changes manually.
