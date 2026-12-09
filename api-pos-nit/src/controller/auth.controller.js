const config = require("../util/config");
const { logError, db } = require("../util/helper");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");

exports.getList = async (req,res) => {
    try{
        const sql = `
            SELECT u.id, u.name, u.username, u.role_id, u.branch_id,
                   u.is_active, r.name AS role_name, b.name AS branch_name
            FROM \`user\` AS u
            INNER JOIN \`role\` AS r ON u.role_id = r.id
            LEFT JOIN branch b ON b.id = u.branch_id
        `;
        const [list] = await db.query(sql) ;
        res.json({
            list,
        })
    }catch(error){
        logError("auth.log", error, res);
    }
}

exports.register = async (req, res) => {
    try {
        const body = req.body || {};
        const { password, username } = body;
        if (typeof password !== "string" || !password || typeof username !== "string" || !username.trim()) {
            return res.status(400).json({
                error: "Username and password are required.",
            });
        }

        const hashedPassword = await bcrypt.hash(password, 10);
        const sql = `
            INSERT INTO user (role_id, name, username, password, is_active, create_by)
            VALUES (:role_id, :name, :username, :password, :is_active, :create_by)
        `;
        const [data] = await db.query(sql, {
            role_id: body.role_id,
            name: body.name,
            username: username.trim(),
            password: hashedPassword,
            is_active: body.is_active,
            create_by: body.create_by,
        });
        res.json({
            message: "Create new Account success!",
            data,
        });
    } catch (error) {
        logError("auth.register", error, res);
    }
};

exports.createUser = async (req, res) => {
    try {
        const body = req.body || {};
        const name = typeof body.name === "string" ? body.name.trim() : "";
        const username = typeof body.username === "string" ? body.username.trim() : "";
        const roleId = Number(body.role_id);
        const branchId = Number(body.branch_id);
        const isActive = Number(body.is_active);

        if (!name || !username || typeof body.password !== "string" || !body.password) {
            return res.status(400).json({
                error: "Name, username, and password are required.",
            });
        }
        if (!Number.isInteger(roleId) || roleId < 1) {
            return res.status(400).json({ error: "A valid role is required." });
        }
        if (![0, 1].includes(isActive)) {
            return res.status(400).json({ error: "A valid user status is required." });
        }
        if (!Number.isInteger(branchId) || branchId < 1) {
            return res.status(400).json({ error: "A valid branch is required." });
        }

        const [roles] = await db.query(
            "SELECT id FROM role WHERE id = :role_id",
            { role_id: roleId }
        );
        if (!roles.length) {
            return res.status(400).json({ error: "The selected role does not exist." });
        }
        const [branches] = await db.query(
            "SELECT id FROM branch WHERE id = :branch_id AND status = 1",
            { branch_id: branchId }
        );
        if (!branches.length) {
            return res.status(400).json({ error: "The selected branch is not active." });
        }

        const hashedPassword = await bcrypt.hash(body.password, 10);
        const [data] = await db.query(
            "INSERT INTO `user` (role_id, branch_id, name, username, password, is_active, create_by) VALUES (:role_id, :branch_id, :name, :username, :password, :is_active, :create_by)",
            {
                role_id: roleId,
                branch_id: branchId,
                name,
                username,
                password: hashedPassword,
                is_active: isActive,
                create_by:
                    req.profile?.name || req.profile?.username || String(req.user_id),
            }
        );
        res.status(201).json({
            id: data.insertId,
            message: "User created successfully.",
        });
    } catch (error) {
        if (error.code === "ER_DUP_ENTRY") {
            return res.status(409).json({ error: "That username is already in use." });
        }
        logError("auth.createUser", error, res);
    }
};

exports.updateUser = async (req, res) => {
    try {
        const body = req.body || {};
        const id = Number(body.Id);
        const roleId = Number(body.role_id);
        const branchId = Number(body.branch_id);
        const isActive = Number(body.is_active);
        const name = typeof body.name === "string" ? body.name.trim() : "";
        const username = typeof body.username === "string" ? body.username.trim() : "";

        if (!Number.isInteger(id) || id < 1) {
            return res.status(400).json({ error: "A valid user ID is required." });
        }
        if (!name || !username) {
            return res.status(400).json({ error: "Name and username are required." });
        }
        if (!Number.isInteger(roleId) || roleId < 1) {
            return res.status(400).json({ error: "A valid role is required." });
        }
        if (![0, 1].includes(isActive)) {
            return res.status(400).json({ error: "A valid user status is required." });
        }
        if (!Number.isInteger(branchId) || branchId < 1) {
            return res.status(400).json({ error: "A valid branch is required." });
        }

        const [users] = await db.query(
            "SELECT id FROM `user` WHERE id = :id",
            { id }
        );
        if (!users.length) {
            return res.status(404).json({ error: "User not found." });
        }

        const [roles] = await db.query(
            "SELECT id FROM role WHERE id = :role_id",
            { role_id: roleId }
        );
        if (!roles.length) {
            return res.status(400).json({ error: "The selected role does not exist." });
        }
        const [branches] = await db.query(
            "SELECT id FROM branch WHERE id = :branch_id",
            { branch_id: branchId }
        );
        if (!branches.length) {
            return res.status(400).json({ error: "The selected branch does not exist." });
        }

        await db.query(
            "UPDATE `user` SET name = :name, username = :username, role_id = :role_id, branch_id = :branch_id, is_active = :is_active WHERE id = :id",
            {
                id,
                name,
                username,
                role_id: roleId,
                branch_id: branchId,
                is_active: isActive,
            }
        );
        res.json({ message: "User updated successfully." });
    } catch (error) {
        if (error.code === "ER_DUP_ENTRY") {
            return res.status(409).json({ error: "That username is already in use." });
        }
        logError("auth.updateUser", error, res);
    }
};

exports.removeUser = async (req, res) => {
    try {
        const id = Number(req.body?.Id);
        if (!Number.isInteger(id) || id < 1) {
            return res.status(400).json({ error: "A valid user ID is required." });
        }
        if (id === Number(req.user_id)) {
            return res.status(400).json({
                error: "You cannot delete the account currently signed in.",
            });
        }

        const [data] = await db.query(
            "DELETE FROM `user` WHERE id = :id",
            { id }
        );
        if (!data.affectedRows) {
            return res.status(404).json({ error: "User not found." });
        }
        res.json({ message: "User deleted successfully." });
    } catch (error) {
        logError("auth.removeUser", error, res);
    }
};

exports.login = async (req, res) => {
    try {
        const body = req.body || {};
        const { password, username } = body;
        if (typeof password !== "string" || !password || typeof username !== "string" || !username.trim()) {
            return res.status(400).json({
                error: "Username and password are required.",
            });
        }
        const sql = `
            SELECT u.*, r.name AS role_name, b.name AS branch_name
            FROM \`user\` AS u
            INNER JOIN \`role\` AS r ON u.role_id = r.id
            LEFT JOIN branch b ON b.id = u.branch_id
            WHERE u.username = :username
        `;

        const [data] = await db.query(sql, {
            username: username.trim(),
        });
        const user = data[0];
        if (!user || !(await bcrypt.compare(password, user.password))) {
            return res.status(401).json({
                error: "Invalid username or password.",
            });
        }

        const profile = { ...user };
        delete profile.password;
        const permissions = await getPermissionByUser(user.role_id);
        const tokenData = {
            profile,
        };
        res.json({
            message: "Login success",
            ...tokenData,
            permision: permissions,
            access_token: getAccessToken(tokenData),
        });
    } catch (error) {
        logError("auth.login", error, res);
    }
};

exports.profile = async (req, res) => {
    try {
        res.json({
            profile: req.profile,
        });
    } catch (error) {
        logError("auth.profile", error, res);
    }
};

const getPermissionByUser = async (user_id) => {
    let sql = `
        SELECT DISTINCT
            r.id AS role_id,
            r.name AS role_name,
            p.id AS permission_id,
            p.name AS permission_name,
            p.\`group\` AS permission_group,
            p.is_menu_web,
            p.web_route_key
            FROM \`role\` r
            INNER JOIN \`permission_roles\` rp ON r.id = rp.role_id
            INNER JOIN \`permissions\` p ON rp.permission_id = p.id
            WHERE r.id = :user_id
            ORDER BY p.id ASC
    `;
    const [permissions] = await db.query(sql, { user_id });
    return permissions;
};

const getAccessToken = (paramData) => {
    return jwt.sign({ data: paramData }, config.config.token.access_token_key, {
        expiresIn: "8h",
    });
};

exports.validate_token = () => {
    return (req, res, next) => {
        const authorization = req.headers.authorization || "";
        const [scheme, token] = authorization.trim().split(/\s+/);
        if (scheme !== "Bearer" || !token) {
            return res.status(401).json({
                message: "Unauthorized",
            });
        }

        jwt.verify(token, config.config.token.access_token_key, (error, result) => {
            if (error || !result || !result.data || !result.data.profile) {
                return res.status(401).json({
                    message: "Unauthorized",
                });
            }

            req.user = result.data;
            req.profile = result.data.profile;
            req.user_id = result.data.profile.id || result.data.profile.Id;
            next();
        });
    };
};

exports.Validate_token = exports.validate_token;
