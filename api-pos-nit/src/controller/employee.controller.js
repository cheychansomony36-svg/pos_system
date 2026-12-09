const { db, isEmail, logError } = require("../util/helper");

const employeeFields = (body) => ({
    firstname: typeof body.firstname === "string" ? body.firstname.trim() : "",
    lastname: typeof body.lastname === "string" ? body.lastname.trim() : "",
    card_id: typeof body.card_id === "string" ? body.card_id.trim() : "",
    dob: typeof body.dob === "string" ? body.dob : "",
    gender: Number(body.gender),
    tel: typeof body.tel === "string" ? body.tel.trim() : "",
    email: typeof body.email === "string" ? body.email.trim() : "",
    base_salary: Number(body.base_salary),
    position: typeof body.position === "string" ? body.position.trim() : "",
    address: typeof body.address === "string" ? body.address.trim() : "",
    status: Number(body.status),
});

const isValidDate = (value) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const date = new Date(`${value}T00:00:00.000Z`);
    return !Number.isNaN(date.getTime()) &&
        date.toISOString().slice(0, 10) === value;
};

const validateEmployee = (employee) => {
    if (!employee.firstname) return "First name is required.";
    if (!employee.lastname) return "Last name is required.";
    if (!employee.card_id) return "Card ID is required.";
    if (!isValidDate(employee.dob)) return "A valid date of birth is required.";
    if (![0, 1].includes(employee.gender)) return "A valid gender is required.";
    if (!employee.tel) return "Telephone number is required.";
    if (!employee.position) return "Position is required.";
    if (![0, 1].includes(employee.status)) return "A valid employee status is required.";
    if (employee.firstname.length > 255 || employee.lastname.length > 255) {
        return "Names must be 255 characters or fewer.";
    }
    if (employee.card_id.length > 120) return "Card ID must be 120 characters or fewer.";
    if (employee.tel.length > 18) return "Telephone must be 18 characters or fewer.";
    if (employee.email.length > 120) return "Email must be 120 characters or fewer.";
    if (employee.email && !isEmail(employee.email)) {
        return "Email must be a valid Gmail address ending in @gmail.com.";
    }
    if (employee.position.length > 120) return "Position must be 120 characters or fewer.";
    if (!Number.isFinite(employee.base_salary) || employee.base_salary < 0 || employee.base_salary > 9999.99) {
        return "A valid base salary is required.";
    }
    return null;
};

exports.getList = async (req, res) => {
    try {
        const [list] = await db.query(
            `SELECT id, firstname, lastname, card_id, dob, gender, tel, email,
                    base_salary, position, address, status, create_by, create_at, update_at
             FROM employee ORDER BY id DESC`
        );
        res.json({ list });
    } catch (error) {
        logError("employee.getList", error, res);
    }
};

exports.create = async (req, res) => {
    try {
        const employee = employeeFields(req.body || {});
        const validationError = validateEmployee(employee);
        if (validationError) return res.status(400).json({ error: validationError });

        const [data] = await db.query(
            `INSERT INTO employee
                (firstname, lastname, card_id, dob, gender, tel, email,
                 base_salary, position, address, status, create_by)
             VALUES
                (:firstname, :lastname, :card_id, :dob, :gender, :tel, :email,
                 :base_salary, :position, :address, :status, :create_by)`,
            {
                ...employee,
                create_by:
                    req.profile?.name ||
                    req.profile?.username ||
                    String(req.user_id),
            }
        );
        res.status(201).json({
            id: data.insertId,
            message: "Employee created successfully.",
        });
    } catch (error) {
        if (error.code === "ER_DUP_ENTRY") {
            return res.status(409).json({ error: "This card ID is already in use." });
        }
        logError("employee.create", error, res);
    }
};

exports.update = async (req, res) => {
    try {
        const id = Number(req.body?.Id);
        if (!Number.isInteger(id) || id < 1) {
            return res.status(400).json({ error: "A valid employee ID is required." });
        }

        const employee = employeeFields(req.body || {});
        const validationError = validateEmployee(employee);
        if (validationError) return res.status(400).json({ error: validationError });

        const [existing] = await db.query(
            "SELECT id FROM employee WHERE id = :id",
            { id }
        );
        if (!existing.length) {
            return res.status(404).json({ error: "Employee not found." });
        }

        const [data] = await db.query(
            `UPDATE employee
             SET firstname = :firstname, lastname = :lastname, card_id = :card_id,
                 dob = :dob, gender = :gender, tel = :tel, email = :email,
                 base_salary = :base_salary, position = :position, address = :address,
                 status = :status
             WHERE id = :id`,
            { ...employee, id }
        );
        if (!data.affectedRows) {
            return res.status(404).json({ error: "Employee not found." });
        }
        res.json({ data, message: "Employee updated successfully." });
    } catch (error) {
        if (error.code === "ER_DUP_ENTRY") {
            return res.status(409).json({ error: "This card ID is already in use." });
        }
        logError("employee.update", error, res);
    }
};

exports.remove = async (req, res) => {
    try {
        const id = Number(req.body?.Id);
        if (!Number.isInteger(id) || id < 1) {
            return res.status(400).json({ error: "A valid employee ID is required." });
        }

        const [data] = await db.query("DELETE FROM employee WHERE id = :id", { id });
        if (!data.affectedRows) {
            return res.status(404).json({ error: "Employee not found." });
        }
        res.json({ data, message: "Employee deleted successfully." });
    } catch (error) {
        if (
            error.code === "ER_ROW_IS_REFERENCED_2" ||
            error.code === "ER_ROW_IS_REFERENCED"
        ) {
            return res.status(409).json({
                error: "This employee cannot be deleted because payroll records exist.",
            });
        }
        logError("employee.remove", error, res);
    }
};
