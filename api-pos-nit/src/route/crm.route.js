const {
    createTelegramLink,
    createDeal,
    createFollowup,
    getActivities,
    getDeals,
    getFollowups,
    getList,
    sendTelegramMessage,
    updateDealStage,
    updateFollowupStatus,
    updateStage,
} = require("../controller/crm.controller");
const { Validate_token } = require("../controller/auth.controller");

module.exports = (app) => {
    app.get("/api/crm", Validate_token(), getList);
    app.get("/api/crm/deals", Validate_token(), getDeals);
    app.post("/api/crm/deals", Validate_token(), createDeal);
    app.put("/api/crm/deals/stage", Validate_token(), updateDealStage);
    app.get("/api/crm/followups", Validate_token(), getFollowups);
    app.post("/api/crm/followups", Validate_token(), createFollowup);
    app.put("/api/crm/followups/status", Validate_token(), updateFollowupStatus);
    app.get("/api/crm/activities", Validate_token(), getActivities);
    app.put("/api/crm/stage", Validate_token(), updateStage);
    app.post("/api/crm/telegram/link", Validate_token(), createTelegramLink);
    app.post("/api/crm/telegram/message", Validate_token(), sendTelegramMessage);
};
