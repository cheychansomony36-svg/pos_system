const {
    createTelegramLink,
    getList,
    sendTelegramMessage,
    updateStage,
} = require("../controller/crm.controller");
const { Validate_token } = require("../controller/auth.controller");

module.exports = (app) => {
    app.get("/api/crm", Validate_token(), getList);
    app.put("/api/crm/stage", Validate_token(), updateStage);
    app.post("/api/crm/telegram/link", Validate_token(), createTelegramLink);
    app.post("/api/crm/telegram/message", Validate_token(), sendTelegramMessage);
};
