const { getList, adjust } = require("../controller/stock_management.controller");
const { Validate_token } = require("../controller/auth.controller");

module.exports = (app) => {
    app.get("/api/stock_adjustment", Validate_token(), getList);
    app.post("/api/stock_adjustment", Validate_token(), adjust);
};
