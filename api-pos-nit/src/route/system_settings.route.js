const {
    get,
    update,
} = require("../controller/system_settings.controller");
const { Validate_token } = require("../controller/auth.controller");

module.exports = (app) => {
    app.get("/api/system-settings", Validate_token(), get);
    app.put("/api/system-settings", Validate_token(), update);
};
