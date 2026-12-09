const { db, logError } = require("../util/helper");
const { createNotifications, getUserBranchId } = require("../util/notification");

const payrollFields = (body) => ({
    employee_id: Number(body.employee_id),
    payroll_month:
        typeof body.payroll_month === "string" ? body.payroll_month.trim() : "",
    base_salary: Number(body.base_salary),
    allowance: Number(body.allowance),
    deduction: Number(body.deduction),
    status: Number(body.status),
    remark: typeof body.remark === "string" ? body.remark.trim() : "",
});

const validatePayroll = (payroll) => {
    if (!Number.isInteger(payroll.employee_id) || payroll.employee_id < 1) {
        return "A valid employee is required.";
    }
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(payroll.payroll_month)) {
        return "A valid payroll month is required (YYYY-MM).";
    }
    if (
        !Number.isFinite(payroll.base_salary) ||
        payroll.base_salary < 0 ||
        !Number.isFinite(payroll.allowance) ||
        payroll.allowance < 0 ||
        !Number.isFinite(payroll.deduction) ||
        payroll.deduction < 0
    ) {
        return "Salary, allowance, and deduction must be valid non-negative amounts.";
    }
    if (payroll.deduction > payroll.base_salary + payroll.allowance) {
        return "Deduction cannot exceed the total salary.";
    }
    if (![0, 1, 2].includes(payroll.status)) {
        return "A valid payroll status is required.";
    }
    if (payroll.remark.length > 255) {
        return "Remark must be 255 characters or fewer.";
    }
    return null;
};

const getSalaryExpenseType = async (connection) => {
    const [types] = await connection.query(
        `SELECT id, name
         FROM expense_type
         WHERE LOWER(name) IN ('salary', 'salaries', 'staff payroll')
         ORDER BY
             CASE LOWER(name)
                 WHEN 'staff payroll' THEN 0
                 WHEN 'salary' THEN 1
                 ELSE 2
             END
         LIMIT 1
         FOR UPDATE`
    );
    if (types.length) return types[0];

    const [result] = await connection.query(
        `INSERT INTO expense_type (name, description, status)
         VALUES ('Salaries', 'Employee payroll payments.', 'Active')`
    );
    return { id: result.insertId, name: "Salaries" };
};

const syncPayrollExpense = async (connection, payrollId, payroll, employee) => {
    const expenseType = await getSalaryExpenseType(connection);
    const employeeName = `${employee.firstname} ${employee.lastname}`.trim();
    const expense = {
        payroll_id: payrollId,
        branch_id: payroll.branch_id,
        expense_type_id: expenseType.id,
        type: expenseType.name,
        reference_no: `PAYROLL-${payrollId}`,
        name: `Salary - ${employeeName} (${payroll.payroll_month})`.slice(0, 150),
        amount: payroll.net_salary,
        note: `Payroll for ${payroll.payroll_month}${payroll.remark ? ` - ${payroll.remark}` : ""}`.slice(0, 255),
    };
    const [linkedExpenses] = await connection.query(
        "SELECT id FROM expense WHERE payroll_id = :payroll_id FOR UPDATE",
        { payroll_id: payrollId }
    );

    if (linkedExpenses.length) {
        await connection.query(
            `UPDATE expense
             SET branch_id = :branch_id, expense_type_id = :expense_type_id, type = :type,
                 reference_no = :reference_no, name = :name,
                 amount = :amount, note = :note
             WHERE payroll_id = :payroll_id`,
            expense
        );
        return;
    }

    await connection.query(
        `INSERT INTO expense
            (payroll_id, branch_id, expense_type_id, type, reference_no, name, amount,
             expense_date, note)
         VALUES
            (:payroll_id, :branch_id, :expense_type_id, :type, :reference_no, :name, :amount,
             CURDATE(), :note)`,
        expense
    );
};

exports.getList = async (req, res) => {
    try {
        const [list] = await db.query(
            `SELECT p.id, p.employee_id,
                    CONCAT(e.firstname, ' ', e.lastname) AS employee_name,
                    e.position, p.payroll_month, p.base_salary, p.allowance,
                    p.deduction, p.net_salary, p.status, p.remark,
                    p.create_at, p.update_at
             FROM payroll p
             INNER JOIN employee e ON e.id = p.employee_id
             ORDER BY p.payroll_month DESC, p.id DESC`
        );
        res.json({ list });
    } catch (error) {
        logError("payroll.getList", error, res);
    }
};

exports.create = async (req, res) => {
    let connection;
    try {
        const payroll = payrollFields(req.body || {});
        const validationError = validatePayroll(payroll);
        if (validationError) return res.status(400).json({ error: validationError });
        if (payroll.status === 1) {
            return res.status(400).json({
                error: "Create payroll as Pending or Approved, then mark it as Paid.",
            });
        }

        connection = await db.getConnection();
        await connection.beginTransaction();
        const [employees] = await connection.query(
            "SELECT id FROM employee WHERE id = :employee_id",
            { employee_id: payroll.employee_id }
        );
        if (!employees.length) {
            await connection.rollback();
            return res.status(400).json({ error: "The selected employee does not exist." });
        }

        const branchId = await getUserBranchId(connection, req.user_id);
        const netSalary =
            payroll.base_salary + payroll.allowance - payroll.deduction;
        const [data] = await connection.query(
            `INSERT INTO payroll
                (employee_id, branch_id, payroll_month, base_salary, allowance, deduction,
                 net_salary, status, remark)
             VALUES
                (:employee_id, :branch_id, :payroll_month, :base_salary, :allowance, :deduction,
                 :net_salary, :status, :remark)`,
            { ...payroll, branch_id: branchId, net_salary: netSalary }
        );
        await createNotifications(connection, {
            roleIds: [1, 2, 3],
            branchId,
            title: "Payroll recorded",
            message: `Payroll for ${payroll.payroll_month} was recorded.`,
            type: "payroll_created",
            link: "/payroll",
        });
        await connection.commit();
        res.status(201).json({
            id: data.insertId,
            message: "Payroll created successfully.",
        });
    } catch (error) {
        if (connection) await connection.rollback();
        if (error.code === "ER_DUP_ENTRY") {
            return res.status(409).json({
                error: "A payroll record already exists for this employee and month.",
            });
        }
        logError("payroll.create", error, res);
    } finally {
        if (connection) connection.release();
    }
};

exports.update = async (req, res) => {
    const id = Number(req.body?.Id);
    if (!Number.isInteger(id) || id < 1) {
        return res.status(400).json({ error: "A valid payroll ID is required." });
    }

    const payroll = payrollFields(req.body || {});
    const validationError = validatePayroll(payroll);
    if (validationError) return res.status(400).json({ error: validationError });

    const connection = await db.getConnection();
    try {
        await connection.beginTransaction();
        const [records] = await connection.query(
            "SELECT id, status, branch_id FROM payroll WHERE id = :id FOR UPDATE",
            { id }
        );
        if (!records.length) {
            await connection.rollback();
            return res.status(404).json({ error: "Payroll record not found." });
        }

        const wasPaid = Number(records[0].status) === 1;
        if (wasPaid && payroll.status !== 1) {
            await connection.rollback();
            return res.status(409).json({
                error: "A Paid payroll cannot be moved back to another status.",
            });
        }

        const [employees] = await connection.query(
            `SELECT id, firstname, lastname
             FROM employee
             WHERE id = :employee_id`,
            { employee_id: payroll.employee_id }
        );
        if (!employees.length) {
            await connection.rollback();
            return res.status(400).json({ error: "The selected employee does not exist." });
        }

        const netSalary =
            payroll.base_salary + payroll.allowance - payroll.deduction;
        const savedPayroll = { ...payroll, net_salary: netSalary, id };
        const [result] = await connection.query(
            `UPDATE payroll
             SET employee_id = :employee_id, payroll_month = :payroll_month,
                 base_salary = :base_salary, allowance = :allowance,
                 deduction = :deduction, net_salary = :net_salary,
                 status = :status, remark = :remark
             WHERE id = :id`,
            savedPayroll
        );
        if (!result.affectedRows) {
            await connection.rollback();
            return res.status(404).json({ error: "Payroll record not found." });
        }

        if (payroll.status === 1) {
            await syncPayrollExpense(
                connection,
                id,
                { ...savedPayroll, branch_id: records[0].branch_id },
                employees[0]
            );
        }
        if (!wasPaid && payroll.status === 1) {
            await createNotifications(connection, {
                roleIds: [1, 2, 3],
                branchId: records[0].branch_id,
                title: "Payroll marked as paid",
                message: `Payroll for ${payroll.payroll_month} was marked as paid.`,
                type: "payroll_paid",
                link: "/payroll",
            });
        }
        await connection.commit();
        res.json({
            data: result,
            message:
                payroll.status === 1
                    ? wasPaid
                        ? "Payroll and linked expense updated successfully."
                        : "Payroll marked as Paid and expense created successfully."
                    : "Payroll updated successfully.",
        });
    } catch (error) {
        try {
            await connection.rollback();
        } catch (rollbackError) {
            console.error("Payroll update rollback failed:", rollbackError);
        }
        if (error.code === "ER_DUP_ENTRY") {
            return res.status(409).json({
                error: "A payroll record or linked expense already exists for this employee and month.",
            });
        }
        logError("payroll.update", error, res);
    } finally {
        connection.release();
    }
};

exports.remove = async (req, res) => {
    const id = Number(req.body?.Id);
    if (!Number.isInteger(id) || id < 1) {
        return res.status(400).json({ error: "A valid payroll ID is required." });
    }

    const connection = await db.getConnection();
    try {
        await connection.beginTransaction();
        const [records] = await connection.query(
            "SELECT id FROM payroll WHERE id = :id FOR UPDATE",
            { id }
        );
        if (!records.length) {
            await connection.rollback();
            return res.status(404).json({ error: "Payroll record not found." });
        }

        await connection.query(
            "DELETE FROM expense WHERE payroll_id = :payroll_id",
            { payroll_id: id }
        );
        await connection.query("DELETE FROM payroll WHERE id = :id", { id });
        await connection.commit();
        res.json({
            message: "Payroll and any linked expense deleted successfully.",
        });
    } catch (error) {
        try {
            await connection.rollback();
        } catch (rollbackError) {
            console.error("Payroll delete rollback failed:", rollbackError);
        }
        logError("payroll.remove", error, res);
    } finally {
        connection.release();
    }
};
