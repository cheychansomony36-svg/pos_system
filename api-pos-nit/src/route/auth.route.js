const {
    register,
    getList,
    login,
    profile,
    createUser,
    updateUser,
    removeUser,
    Validate_token,
} = require("../controller/auth.controller");

module.exports = (app) => {
    app.get("/api/auth/register",(req,res) => {
        res.status(405).json({
            message: "Use POST to register an account.",
        });
    });
    app.get("/api/auth/get-list", Validate_token(), getList);
    app.post("/api/auth/create", Validate_token(), createUser);
    app.put("/api/auth/update", Validate_token(), updateUser);
    app.delete("/api/auth/delete", Validate_token(), removeUser);
    app.post("/api/auth/register",register);
    app.post("/api/auth/login",login);
    app.put("/api/auth/profile", Validate_token(),profile);
}