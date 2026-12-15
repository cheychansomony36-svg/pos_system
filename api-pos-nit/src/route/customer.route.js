const {
    getList,
    create,
    update,
    remove,
} = require('../controller/customer.controller.js');
const { Validate_token } = require("../controller/auth.controller.js");

module.exports = (app) => {
    app.get("/api/customer", Validate_token(), getList);
    app.post("/api/customer", Validate_token(), create);
    app.put("/api/customer", Validate_token(), update);
    app.delete("/api/customer", Validate_token(), remove);
}