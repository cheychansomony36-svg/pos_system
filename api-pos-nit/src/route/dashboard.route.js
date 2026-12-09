const  { 
    getList,
} = require('../controller/dashboard.controller.js');
const { Validate_token } = require("../controller/auth.controller.js");

module.exports = (app) => {
    app.get("/api/dashboard",Validate_token(),getList);
}