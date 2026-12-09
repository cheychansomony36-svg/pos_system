const  { 
    getList,
    create,
    update,
    remove,
} = require('../controller/role.controller.js');
const { Validate_token } = require("../controller/auth.controller.js");

module.exports = (app) => {
    app.get("/api/role",Validate_token(),getList);
    app.post("/api/role",Validate_token(),create);
    app.put("/api/role",Validate_token(),update);
    app.delete("/api/role",Validate_token(),remove);
}