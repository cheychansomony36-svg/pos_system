const { db, logError } = require("../util/helper");

// Use For getList
exports.getList = async (req, res) => {
    try {
        const [customer] = await db.query(
            `SELECT COUNT(id) AS total,
                    COALESCE(SUM(gender = 1), 0) AS male,
                    COALESCE(SUM(gender = 0), 0) AS female
             FROM customer`
        );
        const [employee] = await db.query(
            `SELECT COUNT(id) AS total,
                    COALESCE(SUM(gender = 1), 0) AS male,
                    COALESCE(SUM(gender = 0), 0) AS female
             FROM employee`
        );
        const [expense] = await db.query(
            `SELECT COALESCE(SUM(amount), 0) AS total, COUNT(id) AS total_expense
             FROM expense
             WHERE MONTH(expense_date) = MONTH(CURRENT_DATE)
               AND YEAR(expense_date) = YEAR(CURRENT_DATE)`
        );
        const [sale] = await db.query(
            `SELECT COALESCE(SUM(r.total_amount), 0) AS total,
                    COUNT(r.id) AS total_order
             FROM \`order\` r
             WHERE MONTH(r.create_at) = MONTH(CURRENT_DATE)
               AND YEAR(r.create_at) = YEAR(CURRENT_DATE)`
        );

        const genderSummary = (record) => ({
            Total: record.total,
            Male: record.male,
            Female: record.female,
        });

        const [sale_summary_by_month] = await db.query(
            `SELECT DATE_FORMAT(r.create_at, '%M') AS month,
                    SUM(r.total_amount) AS total,
                    COUNT(r.id) AS total_order
             FROM \`order\` r
             WHERE YEAR(r.create_at) = YEAR(CURRENT_DATE)
             GROUP BY MONTH(r.create_at), DATE_FORMAT(r.create_at, '%M')
             ORDER BY MONTH(r.create_at)
             LIMIT 0, 25`
        );

        const [expense_summary_by_month] = await db.query(
            `SELECT DATE_FORMAT(e.expense_date, '%M') AS month,
                    SUM(e.amount) AS total,
                    COUNT(e.id) AS total_expense
             FROM expense e
             WHERE YEAR(e.expense_date) = YEAR(CURRENT_DATE)
             GROUP BY MONTH(e.expense_date), DATE_FORMAT(e.expense_date, '%M')
             ORDER BY MONTH(e.expense_date)
             LIMIT 0, 25`
        );

        const [recent_orders] = await db.query(
            `SELECT o.id, o.order_no, o.sales_channel, o.total_amount,
                    o.paid_amount, o.create_at,
                    COALESCE(c.name, 'Walk-in Customer') AS customer_name,
                    COALESCE((
                        SELECT GROUP_CONCAT(
                            CONCAT(p.name, ' x ', od.qty)
                            ORDER BY od.id SEPARATOR ', '
                        )
                        FROM order_detail od
                        INNER JOIN product p ON p.id = od.product_id
                        WHERE od.order_id = o.id
                    ), '') AS item_summary
             FROM \`order\` o
             LEFT JOIN customer c ON c.id = o.customer_id
             ORDER BY o.create_at DESC, o.id DESC
             LIMIT 5`
        );

        const [top_category_sales] = await db.query(
            `SELECT c.id AS category_id,
                    COALESCE(c.name, 'Uncategorized') AS category_name,
                    SUM(od.total) AS total_sales,
                    SUM(od.qty) AS quantity_sold
             FROM order_detail od
             INNER JOIN \`order\` o ON o.id = od.order_id
             LEFT JOIN product p ON p.id = od.product_id
             LEFT JOIN category c ON c.id = p.category_id
             WHERE YEAR(o.create_at) = YEAR(CURRENT_DATE)
             GROUP BY c.id, c.name
             ORDER BY total_sales DESC
             LIMIT 5`
        );
        const dashboard = [
            {
                title: "Customer",
                summary: {
                    Total: customer[0].total,
                    Male: customer[0].male,
                    Female: customer[0].female,
                },
            },
            {
                title: "Employee",
                summary: {
                    Total: employee[0].total,
                    Male: employee[0].male,
                    Female: employee[0].female,
                },
            },
            {
                title: "Sale",
                summary: {
                    Sale: "This Month",
                    Total: sale[0].total,
                    "Total Orders": sale[0].total_order,
                },
            },
            {
                title: "Expense",
                summary: {
                    Expense: "This Month",
                    Total: expense[0].total,
                    "Total Expenses": expense[0].total_expense,
                },
            },
        ];

        res.json({
            dashboard,
            sale_summary_by_month,
            expense_summary_by_month,
            recent_orders,
            top_category_sales,
        });
    } catch (error) {
        logError("dashboard.getlist", error, res);
    }
};

