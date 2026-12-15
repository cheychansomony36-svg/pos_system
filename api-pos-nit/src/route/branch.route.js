const {
    getList,
    create,
    update,
    remove,
} = require("../controller/branch.controller");
const { Validate_token } = require("../controller/auth.controller");

module.exports = (app) => {
    app.get("/api/branch", Validate_token(), getList);
    app.post("/api/branch", Validate_token(), create);
    app.put("/api/branch", Validate_token(), update);
    app.delete("/api/branch", Validate_token(), remove);
};
