const {
    getList,
    create,
    update,
    remove,
} = require('../controller/employee.controller.js');
const { Validate_token } = require("../controller/auth.controller.js");

module.exports = (app) => {
    app.get("/api/employee", Validate_token(), getList);
    app.post("/api/employee", Validate_token(), create);
    app.put("/api/employee", Validate_token(), update);
    app.delete("/api/employee", Validate_token(), remove);
};
