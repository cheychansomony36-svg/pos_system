const { webhook } = require("../controller/telegram.controller");

module.exports = (app) => {
    app.post("/api/telegram/webhook", webhook);
};
