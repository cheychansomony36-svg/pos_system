const {
    getList,
} = require('../controller/config.controller.js');
const { Validate_token } = require("../controller/auth.controller.js");

module.exports = (app) => {
    app.get("/api/config", Validate_token(), getList);
}