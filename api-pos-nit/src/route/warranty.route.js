const {
    create,
    getList,
    notifyPickup,
    updateClaim,
} = require("../controller/warranty.controller");
const { Validate_token } = require("../controller/auth.controller");

module.exports = (app) => {
    app.get("/api/warranty", Validate_token(), getList);
    app.post("/api/warranty", Validate_token(), create);
    app.put("/api/warranty/claim", Validate_token(), updateClaim);
    app.post("/api/warranty/telegram/pickup", Validate_token(), notifyPickup);
};
