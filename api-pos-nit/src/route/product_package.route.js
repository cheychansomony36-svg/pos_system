const {
    getList,
    create,
    update,
    remove,
} = require("../controller/product_package.controller");
const { Validate_token } = require("../controller/auth.controller");

module.exports = (app) => {
    app.get("/api/product_package", Validate_token(), getList);
    app.post("/api/product_package", Validate_token(), create);
    app.put("/api/product_package", Validate_token(), update);
    app.delete("/api/product_package", Validate_token(), remove);
};
