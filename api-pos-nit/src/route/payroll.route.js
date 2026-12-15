const {
    getList,
    create,
    update,
    remove,
} = require("../controller/payroll.controller.js");
const { Validate_token } = require("../controller/auth.controller.js");

module.exports = (app) => {
    app.get("/api/payroll", Validate_token(), getList);
    app.post("/api/payroll", Validate_token(), create);
    app.put("/api/payroll", Validate_token(), update);
    app.delete("/api/payroll", Validate_token(), remove);
};
