const {
    getList,
    update,
} = require("../controller/role_permission.controller");
const { Validate_token } = require("../controller/auth.controller");

module.exports = (app) => {
    app.get("/api/role_permission", Validate_token(), getList);
    app.put("/api/role_permission", Validate_token(), update);
};
