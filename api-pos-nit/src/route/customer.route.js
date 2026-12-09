const {
    getList,
    create,
    update,
    remove,
    getTypes,
    saveType,
    removeType,
} = require('../controller/customer.controller.js');
const { Validate_token } = require("../controller/auth.controller.js");

module.exports = (app) => {
    app.get("/api/customer", Validate_token(), getList);
    app.post("/api/customer", Validate_token(), create);
    app.put("/api/customer", Validate_token(), update);
    app.delete("/api/customer", Validate_token(), remove);
    app.get("/api/customer_type", Validate_token(), getTypes);
    app.post("/api/customer_type", Validate_token(), saveType);
    app.put("/api/customer_type", Validate_token(), saveType);
    app.delete("/api/customer_type", Validate_token(), removeType);
}