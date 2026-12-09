const {
    getList,
    getDetail,
    create,
    update,
    remove,
} = require("../controller/purchase.controller");
const { Validate_token } = require("../controller/auth.controller");

module.exports = (app) => {
    app.get("/api/purchase", Validate_token(), getList);
    app.get("/api/purchase/detail", Validate_token(), getDetail);
    app.post("/api/purchase", Validate_token(), create);
    app.put("/api/purchase", Validate_token(), update);
    app.delete("/api/purchase", Validate_token(), remove);
};
