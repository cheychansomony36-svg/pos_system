const {
    getList,
    create,
    update,
    remove,
} = require('../controller/order.controller.js');
const { Validate_token } = require("../controller/auth.controller.js");

module.exports = (app) => {
    app.get("/api/order", Validate_token(), getList);
    app.post("/api/order", Validate_token(), create);
    app.put("/api/order", Validate_token(), update);
    app.delete("/api/order", Validate_token(), remove);
}