const  { 
    getList,
    create,
    update,
    remove,
} = require('../controller/category.controller.js');
const { Validate_token } = require("../controller/auth.controller.js");

module.exports = (app) => {
    app.get("/api/category",Validate_token(),getList);
    app.post("/api/category",Validate_token(),create);
    app.put("/api/category",update);
    app.delete("/api/category",remove);
}