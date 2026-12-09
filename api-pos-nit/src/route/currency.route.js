const {
  getList,
  create,
  update,
  remove,
} = require("../controller/currency.controller");
const { Validate_token } = require("../controller/auth.controller");

module.exports = (app) => {
  app.get("/api/currency", Validate_token(), getList);
  app.post("/api/currency", Validate_token(), create);
  app.put("/api/currency", Validate_token(), update);
  app.delete("/api/currency", Validate_token(), remove);
};
