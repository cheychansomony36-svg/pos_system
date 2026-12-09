const {
    getList,
    getEligibleItems,
    getDetail,
    create,
    update,
    remove,
} = require("../controller/purchase_return.controller");
const { Validate_token } = require("../controller/auth.controller");

module.exports = (app) => {
    app.get("/api/purchase-return", Validate_token(), getList);
    app.get("/api/purchase-return/eligible", Validate_token(), getEligibleItems);
    app.get("/api/purchase-return/detail", Validate_token(), getDetail);
    app.post("/api/purchase-return", Validate_token(), create);
    app.put("/api/purchase-return", Validate_token(), update);
    app.delete("/api/purchase-return", Validate_token(), remove);
};
