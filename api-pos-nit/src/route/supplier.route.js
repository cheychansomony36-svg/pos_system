const {
    getList,
    create,
    update,
    remove,
} = require('../controller/supplier.controller.js');
const { Validate_token } = require("../controller/auth.controller.js");

module.exports = (app) => {
    app.get("/api/supplier", Validate_token(), getList);
    app.post("/api/supplier", Validate_token(), create);
    app.put("/api/supplier", Validate_token(), update);
    app.delete("/api/supplier", Validate_token(), remove);
}