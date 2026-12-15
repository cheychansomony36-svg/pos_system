const { db, logError } = require("../util/helper");
const { createNotifications, getUserBranchId } = require("../util/notification");

const expenseFields = (body) => ({
    expense_type_id: body.expense_type_id ? Number(body.expense_type_id) : null,
    ref_no: typeof body.ref_no === "string" ? body.ref_no.trim() : "",
    name: typeof body.name === "string" ? body.name.trim() : "",
    amount: Number(body.amount),
    remark: typeof body.remark === "string" ? body.remark.trim() : "",
    expense_date: typeof body.expense_date === "string" ? body.expense_date : null,
});

const validateExpense = (expense) => {
    if (!expense.ref_no) return "Reference number is required.";
    if (!expense.name) return "Expense name is required.";
    if (expense.ref_no.length > 50) return "Reference number must be 50 characters or fewer.";
    if (expense.name.length > 150) return "Expense name must be 150 characters or fewer.";
    if (expense.remark.length > 255) return "Remark must be 255 characters or fewer.";
    if (!Number.isFinite(expense.amount) || expense.amount < 0) {
        return "A valid non-negative amount is required.";
    }
    if (!expense.expense_date || Number.isNaN(Date.parse(expense.expense_date))) {
        return "A valid expense date is required.";
    }
    if (expense.expense_type_id !== null &&
        (!Number.isInteger(expense.expense_type_id) || expense.expense_type_id < 1)) {
        return "A valid expense type is required.";
    }
    return null;
};

const getExpenseTypeName = async (expenseTypeId) => {
    if (expenseTypeId === null) return null;
    const [types] = await db.query(
        "SELECT name FROM expense_type WHERE id = :id",
        { id: expenseTypeId }
    );
    return types[0]?.name || null;
};

exports.getListExpanseType = async (req, res) => {
    try {
        const [list] = await db.query(
            `SELECT id, name, description,
                    CASE WHEN LOWER(status) = 'active' THEN 1 ELSE 0 END AS status
             FROM expense_type
             ORDER BY id DESC`
        );
        res.json({ list });
    } catch (error) {
        logError("expense.getListExpenseType", error, res);
    }
};

const standardExpenseDescriptions = {
    Maintenance: "Expenses for repairing and maintaining equipment, buildings, and facilities.",
    Insurance: "Payments for insurance policies covering company assets, employees, and business operations.",
    Rent: "Expenses for renting office space, buildings, or other business properties.",
    Salaries: "Payments made to employees for their work and services.",
    Marketing: "Expenses for advertising, promotions, social media, and marketing campaigns.",
    Meals: "Expenses for employee meals, business lunches, and food during meetings.",
    Entertainment: "Expenses for business entertainment, events, and client activities.",
    Travel: "Expenses for transportation, accommodation, and business trips.",
};

const expanseTypeFields = (body) => {
    const name = typeof body.name === "string" ? body.name.trim() : "";
    const description = typeof body.description === "string" ? body.description.trim() : "";
    return {
        name,
        description: description || standardExpenseDescriptions[name] || "",
        status: Number(body.status) === 1 ? "Active" : "Inactive",
    };
};

exports.createExpanseType = async (req, res) => {
    try {
        const expenseType = expanseTypeFields(req.body || {});
        if (!expenseType.name) {
            return res.status(400).json({ error: "Expense type name is required." });
        }
        if (expenseType.name.length > 100) {
            return res.status(400).json({ error: "Expense type name must be 100 characters or fewer." });
        }
        if (expenseType.description.length > 255) {
            return res.status(400).json({ error: "Expense type description must be 255 characters or fewer." });
        }

        const [data] = await db.query(
            "INSERT INTO expense_type (name, description, status) VALUES (:name, :description, :status)",
            expenseType
        );
        res.status(201).json({
            id: data.insertId,
            message: "Expense type created successfully.",
        });
    } catch (error) {
        logError("expense.createExpanseType", error, res);
    }
};

exports.updateExpanseType = async (req, res) => {
    try {
        const id = Number(req.body?.Id);
        if (!Number.isInteger(id) || id < 1) {
            return res.status(400).json({ error: "A valid expense type ID is required." });
        }

        const expenseType = expanseTypeFields(req.body || {});
        if (!expenseType.name) {
            return res.status(400).json({ error: "Expense type name is required." });
        }
        if (expenseType.name.length > 100) {
            return res.status(400).json({ error: "Expense type name must be 100 characters or fewer." });
        }
        if (expenseType.description.length > 255) {
            return res.status(400).json({ error: "Expense type description must be 255 characters or fewer." });
        }

        const [existing] = await db.query(
            "SELECT id FROM expense_type WHERE id = :id",
            { id }
        );
        if (!existing.length) {
            return res.status(404).json({ error: "Expense type not found." });
        }

        const [data] = await db.query(
            "UPDATE expense_type SET name = :name, description = :description, status = :status WHERE id = :id",
            { ...expenseType, id }
        );
        res.json({ data, message: "Expense type updated successfully." });
    } catch (error) {
        logError("expense.updateExpanseType", error, res);
    }
};

exports.removeExpanseType = async (req, res) => {
    try {
        const id = Number(req.body?.Id);
        if (!Number.isInteger(id) || id < 1) {
            return res.status(400).json({ error: "A valid expense type ID is required." });
        }

        const [data] = await db.query(
            "DELETE FROM expense_type WHERE id = :id",
            { id }
        );
        if (!data.affectedRows) {
            return res.status(404).json({ error: "Expense type not found." });
        }
        res.json({ data, message: "Expense type deleted successfully." });
    } catch (error) {
        if (
            error.code === "ER_ROW_IS_REFERENCED_2" ||
            error.code === "ER_ROW_IS_REFERENCED"
        ) {
            return res.status(409).json({
                error: "This expense type cannot be deleted because it is used by an expense.",
            });
        }
        logError("expense.removeExpanseType", error, res);
    }
};

exports.getList = async (req, res) => {
    try {
        const [list] = await db.query(
            `SELECT e.id,
                    e.expense_type_id, COALESCE(et.name, e.type) AS expense_type_name,
                    e.reference_no AS ref_no,
                    e.name, e.amount, e.note AS remark, e.expense_date
             FROM expense e
             LEFT JOIN expense_type et ON et.id = e.expense_type_id
             ORDER BY e.expense_date DESC, e.id DESC`
        );
        res.json({ list });
    } catch (error) {
        logError("expense.getList", error, res);
    }
};

exports.create = async (req, res) => {
    let connection;
    try {
        const expense = expenseFields(req.body || {});
        const validationError = validateExpense(expense);
        if (validationError) return res.status(400).json({ error: validationError });

        const expenseTypeName = await getExpenseTypeName(expense.expense_type_id);
        if (expense.expense_type_id !== null && !expenseTypeName) {
            return res.status(400).json({ error: "A valid expense type is required." });
        }
        if (expenseTypeName && expenseTypeName.length > 50) {
            return res.status(400).json({ error: "Expense type name must be 50 characters or fewer." });
        }

        connection = await db.getConnection();
        await connection.beginTransaction();
        const branchId = await getUserBranchId(connection, req.user_id);
        const [data] = await connection.query(
            `INSERT INTO expense
                (expense_type_id, branch_id, type, reference_no, name, amount, note, expense_date)
             VALUES
                (:expense_type_id, :branch_id, :type, :ref_no, :name, :amount, :remark, :expense_date)`,
            {
                ...expense,
                branch_id: branchId,
                type: expenseTypeName || "",
            }
        );
        await createNotifications(connection, {
            roleIds: [1, 2, 3],
            branchId,
            title: "Expense recorded",
            message: `${expense.name} was recorded for ${Number(expense.amount).toFixed(2)}.`,
            type: "expense_created",
            link: "/expanse",
        });
        await connection.commit();
        res.status(201).json({
            id: data.insertId,
            message: "Expense created successfully.",
        });
    } catch (error) {
        if (connection) await connection.rollback();
        logError("expense.create", error, res);
    } finally {
        if (connection) connection.release();
    }
};

exports.update = async (req, res) => {
    try {
        const id = Number(req.body?.Id);
        if (!Number.isInteger(id) || id < 1) {
            return res.status(400).json({ error: "A valid expense ID is required." });
        }

        const expense = expenseFields(req.body || {});
        const validationError = validateExpense(expense);
        if (validationError) return res.status(400).json({ error: validationError });

        const expenseTypeName = await getExpenseTypeName(expense.expense_type_id);
        if (expense.expense_type_id !== null && !expenseTypeName) {
            return res.status(400).json({ error: "A valid expense type is required." });
        }
        if (expenseTypeName && expenseTypeName.length > 50) {
            return res.status(400).json({ error: "Expense type name must be 50 characters or fewer." });
        }

        let typeName = expenseTypeName;
        if (typeName === null) {
            const [existing] = await db.query(
                "SELECT type, expense_type_id FROM expense WHERE id = :id",
                { id }
            );
            if (!existing.length) {
                return res.status(404).json({ error: "Expense not found." });
            }
            typeName = existing[0].expense_type_id === null
                ? existing[0].type
                : "";
        }

        const [data] = await db.query(
            `UPDATE expense
             SET expense_type_id = :expense_type_id, type = :type,
                 reference_no = :ref_no, name = :name,
                 amount = :amount, note = :remark, expense_date = :expense_date
             WHERE id = :id`,
            { ...expense, type: typeName, id }
        );
        if (!data.affectedRows) {
            return res.status(404).json({ error: "Expense not found." });
        }
        res.json({ data, message: "Expense updated successfully." });
    } catch (error) {
        logError("expense.update", error, res);
    }
};

exports.remove = async (req, res) => {
    try {
        const id = Number(req.body?.Id);
        if (!Number.isInteger(id) || id < 1) {
            return res.status(400).json({ error: "A valid expense ID is required." });
        }

        const [data] = await db.query("DELETE FROM expense WHERE id = :id", { id });
        if (!data.affectedRows) {
            return res.status(404).json({ error: "Expense not found." });
        }
        res.json({ data, message: "Expense deleted successfully." });
    } catch (error) {
        logError("expense.remove", error, res);
    }
};
