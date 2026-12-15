const { getList, getStock, create } = require("../controller/stock_transfer.controller");
const { Validate_token } = require("../controller/auth.controller");

module.exports = (app) => {
    app.get("/api/stock_transfer", Validate_token(), getList);
    app.get("/api/stock_transfer/stock", Validate_token(), getStock);
    app.post("/api/stock_transfer", Validate_token(), create);
};
