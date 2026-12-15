const {
    getList,
    markRead,
    markAllRead,
} = require("../controller/notification.controller");
const { Validate_token } = require("../controller/auth.controller");

module.exports = (app) => {
    app.get("/api/notifications", Validate_token(), getList);
    app.put("/api/notifications/read", Validate_token(), markRead);
    app.put("/api/notifications/read-all", Validate_token(), markAllRead);
};
