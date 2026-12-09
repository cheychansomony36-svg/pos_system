const {
    getListExpanseType,
    createExpanseType,
    updateExpanseType,
    removeExpanseType,
    getList,
    create,
    update,
    remove,
} = require('../controller/expanse.controller.js');
const { Validate_token } = require("../controller/auth.controller.js");

module.exports = (app) => {
    app.get("/api/expanse_type", Validate_token(), getListExpanseType);
    app.post("/api/expanse_type", Validate_token(), createExpanseType);
    app.put("/api/expanse_type", Validate_token(), updateExpanseType);
    app.delete("/api/expanse_type", Validate_token(), removeExpanseType);
    app.get("/api/expanse", Validate_token(), getList);
    app.post("/api/expanse", Validate_token(), create);
    app.put("/api/expanse", Validate_token(), update);
    app.delete("/api/expanse", Validate_token(), remove);
}