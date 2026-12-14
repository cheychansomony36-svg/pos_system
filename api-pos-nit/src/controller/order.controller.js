const { db, logError } = require("../util/helper");
const {
    LOW_STOCK_THRESHOLD,
    createNotifications,
    getUserBranchId,
} = require("../util/notification");
const { getSystemSettings } = require("../util/systemSettings");
const { sendEcommerceOrderConfirmation } = require("../util/telegram");
const supplierFields = (body) => ({
    name: typeof body.name === "string" ? body.name.trim() : "",
    tel: typeof body.tel === "string" ? body.tel.trim() : "",
    code: typeof body.code === "string" ? body.code.trim() : "",
    email: typeof body.email === "string" ? body.email.trim() : "",
    address: typeof body.address === "string" ? body.address.trim() : "",
    website: typeof body.website === "string" ? body.website.trim() : "",
    note: typeof body.note === "string" ? body.note.trim() : "",
});

const validateOrder = (order) => {
    if (!order.name) {
        return "Order name is required.";
    }

    const limits = [
        ["name", 120, "Order name"],
        ["tel", 18, "Telephone"],
        ["code", 18, "Code"],
        ["email", 120, "Email"],
        ["website", 120, "Website"],
    ];
    for (const [field, limit, label] of limits) {
        if (order[field].length > limit) {
            return `${label} must be ${limit} characters or fewer.`;
        }
    }
    return null;
};

const isValidDate = (value) => {
    if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
        return false;
    }
    const date = new Date(`${value}T00:00:00.000Z`);
    return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
};

const ensureOrderDiscountSchema = async (executor = db) => {
    const [columns] = await executor.query("SHOW COLUMNS FROM `order`");
    const existingColumns = new Set(columns.map((column) => column.Field));
    const shouldBackfillDiscountAmount = !existingColumns.has("discount_amount");
    const requiredColumns = [
        ["customer_discount_type", "VARCHAR(16) NOT NULL DEFAULT 'none'"],
        ["customer_discount_value", "DECIMAL(12,2) NOT NULL DEFAULT 0"],
        ["customer_discount_amount", "DECIMAL(12,2) NOT NULL DEFAULT 0"],
        ["manual_discount_amount", "DECIMAL(12,2) NOT NULL DEFAULT 0"],
        ["discount_amount", "DECIMAL(12,2) NOT NULL DEFAULT 0"],
        ["sales_channel", "VARCHAR(16) NOT NULL DEFAULT 'pos'"],
    ];

    for (const [name, definition] of requiredColumns) {
        if (!existingColumns.has(name)) {
            await executor.query(
                `ALTER TABLE \`order\` ADD COLUMN \`${name}\` ${definition}`
            );
        }
    }
    if (shouldBackfillDiscountAmount) {
        await executor.query(
            `UPDATE \`order\` o
             SET o.discount_amount = COALESCE((
                 SELECT SUM(GREATEST(0, ROUND(od.price * 100) * od.qty - ROUND(od.total * 100))) / 100
                 FROM order_detail od
                 WHERE od.order_id = o.id
             ), 0)`
        );
    }

    const [detailColumns] = await executor.query("SHOW COLUMNS FROM order_detail");
    const existingDetailColumns = new Set(
        detailColumns.map((column) => column.Field)
    );
    if (!existingDetailColumns.has("manual_discount")) {
        await executor.query(
            "ALTER TABLE order_detail ADD COLUMN manual_discount DECIMAL(5,2) NOT NULL DEFAULT 0"
        );
    }
};

exports.getList = async (req, res) => {
    try {
        await ensureOrderDiscountSchema();
        const {
            start_date: startDate,
            end_date: endDate,
            sales_channel: requestedSalesChannel,
        } = req.query;
        const salesChannel =
            typeof requestedSalesChannel === "string"
                ? requestedSalesChannel.trim().toLowerCase()
                : "";
        if (salesChannel && !["pos", "ecommerce"].includes(salesChannel)) {
            return res.status(400).json({ error: "A valid sales channel is required." });
        }
        if (salesChannel === "ecommerce") {
            const settings = await getSystemSettings();
            if (!settings.ecommerce_enabled) {
                return res.status(403).json({
                    error: "E-Commerce is disabled in shared system settings.",
                });
            }
        }
        if (startDate && !isValidDate(startDate)) {
            return res.status(400).json({ error: "Start date must use YYYY-MM-DD." });
        }
        if (endDate && !isValidDate(endDate)) {
            return res.status(400).json({ error: "End date must use YYYY-MM-DD." });
        }
        if (startDate && endDate && startDate > endDate) {
            return res.status(400).json({
                error: "Start date must be before or equal to end date.",
            });
        }

        const dateConditions = [];
        const queryParams = {};
        if (startDate) {
            dateConditions.push("o.create_at >= :start_date");
            queryParams.start_date = `${startDate} 00:00:00`;
        }
        if (endDate) {
            dateConditions.push("o.create_at < DATE_ADD(:end_date, INTERVAL 1 DAY)");
            queryParams.end_date = `${endDate} 00:00:00`;
        }
        if (salesChannel) {
            dateConditions.push("o.sales_channel = :sales_channel");
            queryParams.sales_channel = salesChannel;
        }
        const dateWhere = dateConditions.length
            ? `WHERE ${dateConditions.join(" AND ")}`
            : "";

        const [rows] = await db.query(
            `SELECT
                o.id, o.customer_id, o.order_no, o.sales_channel, o.total_amount, o.discount_amount,
                o.customer_discount_type, o.customer_discount_value,
                o.customer_discount_amount,
                o.manual_discount_amount,
                o.paid_amount, o.payment_method,
                o.remark, o.create_by, o.create_at, c.name AS customer_name,
                c.discount_type AS current_customer_discount_type,
                c.discount_value AS current_customer_discount_value,
                od.product_id AS detail_product_id, p.name AS product_name,
                p.category_id AS product_category_id, pc.name AS product_category_name,
                p.brand AS product_brand,
                COALESCE(
                    NULLIF(p.image, ''),
                    (
                        SELECT pi.image
                        FROM product_image pi
                        WHERE pi.product_id = p.id
                        ORDER BY pi.id
                        LIMIT 1
                    )
                ) AS product_image,
                (
                    SELECT ROUND(pp.cost * (1 - COALESCE(pp.discount, 0) / 100), 2)
                    FROM purchase_product pp
                    INNER JOIN purchase pu ON pu.id = pp.purchase_id
                    WHERE pp.product_id = od.product_id
                      AND UPPER(pu.status) = 'RECEIVED'
                      AND pu.create_at <= o.create_at
                    ORDER BY pu.create_at DESC, pu.id DESC, pp.id DESC
                    LIMIT 1
                ) AS detail_unit_cost,
                od.qty, od.price, od.discount, od.manual_discount,
                od.total AS item_total
             FROM \`order\` o
             LEFT JOIN customer c ON c.id = o.customer_id
             LEFT JOIN order_detail od ON od.order_id = o.id
             LEFT JOIN product p ON p.id = od.product_id
             LEFT JOIN category pc ON pc.id = p.category_id
             ${dateWhere}
             ORDER BY o.id DESC, od.product_id ASC`,
            queryParams
        );
        const orders = new Map();

        for (const row of rows) {
            let order = orders.get(row.id);
            if (!order) {
                order = {
                    id: row.id,
                    customer_id: row.customer_id,
                    order_no: row.order_no,
                    sales_channel: row.sales_channel,
                    total_amount: row.total_amount,
                    discount_amount: row.discount_amount,
                    customer_discount_type: row.customer_discount_type,
                    customer_discount_value: row.customer_discount_value,
                    customer_discount_amount: row.customer_discount_amount,
                    current_customer_discount_type:
                        row.current_customer_discount_type,
                    current_customer_discount_value:
                        row.current_customer_discount_value,
                    manual_discount_amount: row.manual_discount_amount,
                    paid_amount: row.paid_amount,
                    payment_method: row.payment_method,
                    remark: row.remark,
                    create_by: row.create_by,
                    create_at: row.create_at,
                    customer_name: row.customer_name,
                    items: [],
                };
                orders.set(row.id, order);
            }

            if (row.detail_product_id !== null) {
                order.items.push({
                    product_id: row.detail_product_id,
                    name: row.product_name || "Item",
                    category_id: row.product_category_id,
                    category_name: row.product_category_name,
                    brand: row.product_brand,
                    image: row.product_image,
                    cost: row.detail_unit_cost,
                    quantity: row.qty,
                    price: row.price,
                    discount: row.discount,
                    manual_discount: row.manual_discount,
                    total: row.item_total,
                });
            }
        }

        res.json({ list: Array.from(orders.values()) });
    } catch (error) {
        logError("order.getlist", error, res);
    }
};

exports.create = async (req, res) => {
    let connection;
    try {
        await ensureOrderDiscountSchema();
        const order = req.body?.order;
        const orderProducts = req.body?.order_products;
        if (!order || typeof order !== "object" || Array.isArray(order)) {
            return res.status(400).json({ error: "Order details are required." });
        }
        if (!Array.isArray(orderProducts) || !orderProducts.length) {
            return res.status(400).json({ error: "At least one order item is required." });
        }

        const totalAmount = Number(order.total_amount);
        const paidAmount = Number(order.paid_amount ?? 0);
        const customerId = order.customer_id == null ? null : Number(order.customer_id);
        const salesChannel = String(order.sales_channel || "pos").trim().toLowerCase();
        if (!["pos", "ecommerce"].includes(salesChannel)) {
            return res.status(400).json({ error: "A valid sales channel is required." });
        }
        const settings = await getSystemSettings();
        if (
            (salesChannel === "pos" && !settings.pos_enabled) ||
            (salesChannel === "ecommerce" && !settings.ecommerce_enabled)
        ) {
            const moduleName = salesChannel === "pos" ? "POS" : "E-Commerce";
            return res.status(403).json({
                error: `${moduleName} is disabled in shared system settings.`,
            });
        }
        if (!Number.isFinite(totalAmount) || totalAmount < 0) {
            return res.status(400).json({ error: "A valid order total is required." });
        }
        if (!Number.isFinite(paidAmount) || paidAmount < 0) {
            return res.status(400).json({ error: "A valid paid amount is required." });
        }
        if (
            customerId !== null &&
            (!Number.isInteger(customerId) || customerId < 1)
        ) {
            return res.status(400).json({ error: "A valid customer is required." });
        }

        const productQuantities = new Map();
        for (const item of orderProducts) {
            const productId = Number(item?.product_id);
            const qty = Number(item?.qty);
            if (
                !Number.isInteger(productId) ||
                productId < 1 ||
                !Number.isInteger(qty) ||
                qty < 1 ||
                productQuantities.has(productId)
            ) {
                return res.status(400).json({ error: "An order item is invalid." });
            }
            productQuantities.set(productId, { qty });
        }

        connection = await db.getConnection();
        await connection.beginTransaction();
        const branchId = await getUserBranchId(connection, req.user_id);
        let customerDiscountType = "none";
        let customerDiscountValue = 0;
        if (customerId !== null) {
            const [customers] = await connection.query(
                `SELECT c.id, c.discount_type, c.discount_value
                 FROM customer c
                 WHERE c.id = :customer_id
                 FOR UPDATE`,
                { customer_id: customerId }
            );
            if (!customers.length) {
                await connection.rollback();
                return res.status(404).json({ error: "Customer not found." });
            }
            const customer = customers[0];
            const discountType = String(customer.discount_type ?? "none").trim().toLowerCase();
            customerDiscountType = ["percentage", "fixed"].includes(discountType) ? discountType : "none";
            customerDiscountValue = Number(customer.discount_value) || 0;
            if (customerDiscountType === "percentage") {
                customerDiscountValue = Math.min(100, Math.max(0, customerDiscountValue));
            } else if (customerDiscountType === "fixed") {
                customerDiscountValue = Math.max(0, customerDiscountValue);
            } else {
                customerDiscountValue = 0;
            }
        }

        const details = [];
        let calculatedTotalCents = 0;
        let grossTotalCents = 0;
        let totalCostCents = 0;
        for (const [productId, { qty }] of productQuantities) {
            const [products] = await connection.query(
                `SELECT p.id, p.name, p.price, p.discount, p.qty,
                        (
                            SELECT ROUND(pp.cost * (1 - COALESCE(pp.discount, 0) / 100), 2)
                            FROM purchase_product pp
                            INNER JOIN purchase pu ON pu.id = pp.purchase_id
                            WHERE pp.product_id = p.id
                              AND UPPER(pu.status) = 'RECEIVED'
                            ORDER BY pu.id DESC, pp.id DESC
                            LIMIT 1
                        ) AS unit_cost
                 FROM product p
                 WHERE p.id = :product_id
                 FOR UPDATE`,
                { product_id: productId }
            );
            if (!products.length) {
                await connection.rollback();
                return res.status(404).json({ error: "An order product no longer exists." });
            }
            const product = products[0];
            if (qty > Number(product.qty)) {
                await connection.rollback();
                return res.status(409).json({
                    error: `Not enough stock for ${product.name}. Available quantity: ${product.qty}.`,
                });
            }
            const price = Number(product.price);
            const productDiscount = Number(product.discount ?? 0);
            const cost =
                product.unit_cost === null || product.unit_cost === undefined
                    ? NaN
                    : Number(product.unit_cost);
            if (
                !Number.isFinite(price) ||
                price < 0 ||
                !Number.isFinite(productDiscount) ||
                productDiscount < 0 ||
                productDiscount > 100
            ) {
                await connection.rollback();
                return res.status(409).json({
                    error: `Price or product discount is invalid for ${product.name}.`,
                });
            }
            if (!Number.isFinite(cost) || cost < 0) {
                await connection.rollback();
                return res.status(409).json({
                    error: `Cannot verify the cost of ${product.name}. Record a received purchase with its cost before checkout.`,
                });
            }

            const discount = customerDiscountType === "percentage"
                ? Math.min(100, Math.max(0, productDiscount + customerDiscountValue))
                : Math.min(100, Math.max(0, productDiscount));
            const unitPrice = Number((price * (1 - discount / 100)).toFixed(2));
            const unitPriceCents = Math.round(unitPrice * 100);
            const costCents = Math.round(cost * 100);
            if (unitPriceCents < costCents) {
                await connection.rollback();
                return res.status(409).json({
                    error: `Discount would lower ${product.name} below its cost (${cost.toFixed(2)}).`,
                });
            }

            const lineTotalCents = unitPriceCents * qty;
            const originalUnitCents = Math.round(price * 100);
            grossTotalCents += originalUnitCents * qty;
            totalCostCents += costCents * qty;
            calculatedTotalCents += lineTotalCents;
            details.push({
                product_id: productId,
                qty,
                price,
                discount,
                total: lineTotalCents / 100,
                name: product.name,
                previous_qty: Number(product.qty),
            });
        }
        let customerDiscountAmountCents = 0;
        if (customerDiscountType === "fixed") {
            customerDiscountAmountCents = Math.round(customerDiscountValue * 100);
            const allowableFixedCents = Math.max(
                0,
                calculatedTotalCents - totalCostCents
            );
            if (customerDiscountAmountCents > allowableFixedCents) {
                await connection.rollback();
                return res.status(400).json({
                    error: "Fixed discount would lower the order below product cost.",
                });
            }
            let remainingFixedCents = customerDiscountAmountCents;
            for (const detail of details) {
                if (remainingFixedCents <= 0) break;
                const lineCents = Math.round(detail.total * 100);
                const lineReduction = Math.min(lineCents, remainingFixedCents);
                detail.total = (lineCents - lineReduction) / 100;
                remainingFixedCents -= lineReduction;
            }
            calculatedTotalCents -= customerDiscountAmountCents;
        } else if (customerDiscountType === "percentage") {
            customerDiscountAmountCents = Math.max(
                0,
                grossTotalCents - calculatedTotalCents
            );
        }

        if (Math.round(totalAmount * 100) !== calculatedTotalCents) {
            await connection.rollback();
            return res.status(400).json({ error: "Order total does not match its items." });
        }

        const [latestOrders] = await connection.query(
            "SELECT COALESCE(MAX(id), 0) + 1 AS next_id FROM `order`"
        );
        const orderPrefix = salesChannel === "ecommerce" ? "E" : "P";
        const orderNo = `${orderPrefix}${String(latestOrders[0].next_id).padStart(3, "0")}`;
        const cashierName =
            req.profile?.name ||
            req.profile?.username ||
            String(req.user_id || "");
        const [data] = await connection.query(
            `INSERT INTO \`order\`
                (order_no, customer_id, sales_channel,
                 customer_discount_type, customer_discount_value,
                 customer_discount_amount, manual_discount_amount,
                 discount_amount, branch_id,
                 total_amount, paid_amount, payment_method, remark, user_id, create_by)
             VALUES
                (:order_no, :customer_id, :sales_channel,
                 :customer_discount_type, :customer_discount_value,
                 :customer_discount_amount, :manual_discount_amount,
                 :discount_amount, :branch_id,
                 :total_amount, :paid_amount, :payment_method, :remark, :user_id, :create_by)`,
            {
                order_no: orderNo,
                customer_id: customerId,
                sales_channel: salesChannel,
                customer_discount_type: customerDiscountType,
                customer_discount_value: customerDiscountValue,
                customer_discount_amount: customerDiscountAmountCents / 100,
                manual_discount_amount: 0,
                discount_amount: (grossTotalCents - calculatedTotalCents) / 100,
                branch_id: branchId,
                total_amount: totalAmount,
                paid_amount: paidAmount,
                payment_method: order.payment_method || "cash",
                remark: order.remark || "",
                user_id: req.user_id || null,
                create_by: cashierName,
            }
        );

        for (const item of details) {
            await connection.query(
                `INSERT INTO order_detail
                    (order_id, product_id, qty, price, discount, manual_discount, total)
                 VALUES
                    (:order_id, :product_id, :qty, :price, :discount, :manual_discount, :total)`,
                {
                    product_id: item.product_id,
                    qty: item.qty,
                    price: item.price,
                    discount: item.discount,
                    manual_discount: 0,
                    total: item.total,
                    order_id: data.insertId,
                }
            );
            const [stockUpdate] = await connection.query(
                `UPDATE product
                 SET qty = qty - :order_qty
                 WHERE id = :product_id AND qty >= :order_qty`,
                {
                    order_qty: item.qty,
                    product_id: item.product_id,
                }
            );
            if (!stockUpdate.affectedRows) {
                const [[product]] = await connection.query(
                    "SELECT name, qty FROM product WHERE id = :product_id FOR UPDATE",
                    { product_id: item.product_id }
                );
                await connection.rollback();
                if (!product) {
                    return res.status(404).json({
                        error: "An order product no longer exists.",
                    });
                }
                return res.status(409).json({
                    error: `Not enough stock for ${product.name}. Available quantity: ${product.qty}.`,
                });
            }
            const remainingQty = item.previous_qty - item.qty;
            if (
                item.previous_qty > LOW_STOCK_THRESHOLD &&
                remainingQty <= LOW_STOCK_THRESHOLD
            ) {
                await createNotifications(connection, {
                    roleIds: [1, 2, 5],
                    branchId,
                    title: `Low stock: ${item.name}`,
                    message: `${item.name} has ${remainingQty} left after order ${orderNo}.`,
                    type: "low_stock",
                    link: "/product/stock",
                });
            }
        }

        await connection.commit();
        let telegramStatus = null;
        if (salesChannel === "ecommerce") {
            try {
                const notification = await sendEcommerceOrderConfirmation({
                    customerId,
                    orderNo,
                    total: totalAmount,
                });
                telegramStatus = notification.status;
            } catch (error) {
                console.error(
                    "Could not send the Telegram confirmation for e-commerce order.",
                    { order_no: orderNo }
                );
                telegramStatus = "failed";
            }
        }
        res.status(201).json({
            order: {
                id: data.insertId,
                order_no: orderNo,
                sales_channel: salesChannel,
                total_amount: totalAmount,
                paid_amount: paidAmount,
                discount_amount: (grossTotalCents - calculatedTotalCents) / 100,
                create_by: cashierName,
            },
            telegram_status: telegramStatus,
            message: "Order created successfully.",
        });
    } catch (error) {
        if (connection) await connection.rollback();
        logError("order.create", error, res);
    } finally {
        if (connection) connection.release();
    }
};

exports.applyAdditionalDiscount = async (req, res) => {
    let connection;
    try {
        await ensureOrderDiscountSchema();
        const roleName = String(req.profile?.role_name ?? "").trim().toLowerCase();
        if (!["admin", "manager"].includes(roleName)) {
            return res.status(403).json({
                error: "Only an admin or manager can change a saved order discount.",
            });
        }

        const id = Number(req.body?.id);
        const percent = Number(req.body?.percent);
        if (!Number.isInteger(id) || id < 1) {
            return res.status(400).json({ error: "A valid order ID is required." });
        }
        if (!Number.isFinite(percent) || percent <= 0 || percent > 100) {
            return res.status(400).json({
                error: "Additional discount must be greater than 0 and no more than 100%.",
            });
        }

        connection = await db.getConnection();
        await connection.beginTransaction();
        const [orders] = await connection.query(
            `SELECT id, order_no, total_amount, paid_amount, discount_amount,
                    manual_discount_amount, remark
             FROM \`order\`
             WHERE id = :id
             FOR UPDATE`,
            { id }
        );
        if (!orders.length) {
            await connection.rollback();
            return res.status(404).json({ error: "Order not found." });
        }

        const order = orders[0];
        const currentTotalCents = Math.round(Number(order.total_amount) * 100);
        const paidAmountCents = Math.round(Number(order.paid_amount || 0) * 100);
        const additionalDiscountCents = Math.round(
            currentTotalCents * percent / 100
        );
        const updatedTotalCents = currentTotalCents - additionalDiscountCents;
        if (additionalDiscountCents <= 0) {
            await connection.rollback();
            return res.status(400).json({
                error: "The discount is too small to change this order total.",
            });
        }
        if (updatedTotalCents < paidAmountCents) {
            await connection.rollback();
            return res.status(409).json({
                error: "The discount cannot reduce the order total below the amount already paid.",
            });
        }

        const discountAmountCents =
            Math.round(Number(order.discount_amount || 0) * 100) +
            additionalDiscountCents;
        const manualDiscountAmountCents =
            Math.round(Number(order.manual_discount_amount || 0) * 100) +
            additionalDiscountCents;
        const actor =
            req.profile?.name ||
            req.profile?.username ||
            String(req.user_id || "User");
        const auditRemark =
            `Additional discount ${percent.toFixed(2)}% ($${(additionalDiscountCents / 100).toFixed(2)}) applied by ${actor}.`;
        const remark = [order.remark, auditRemark]
            .filter((value) => typeof value === "string" && value.trim())
            .join("\n");

        await connection.query(
            `UPDATE \`order\`
             SET total_amount = :total_amount,
                 discount_amount = :discount_amount,
                 manual_discount_amount = :manual_discount_amount,
                 remark = :remark
             WHERE id = :id`,
            {
                id,
                total_amount: updatedTotalCents / 100,
                discount_amount: discountAmountCents / 100,
                manual_discount_amount: manualDiscountAmountCents / 100,
                remark,
            }
        );
        await connection.commit();
        res.json({
            order: {
                id,
                order_no: order.order_no,
                total_amount: updatedTotalCents / 100,
                paid_amount: paidAmountCents / 100,
                discount_amount: discountAmountCents / 100,
                manual_discount_amount: manualDiscountAmountCents / 100,
                remark,
            },
            message: "Additional discount applied successfully.",
        });
    } catch (error) {
        if (connection) await connection.rollback();
        logError("order.applyAdditionalDiscount", error, res);
    } finally {
        if (connection) connection.release();
    }
};

exports.update = async (req, res) => {
    try {
        const id = Number(req.body?.Id);
        if (!Number.isInteger(id) || id < 1) {
            return res.status(400).json({ error: "A valid order ID is required." });
        }

        const order = orderFields(req.body || {});
        const validationError = validateOrder(order);
        if (validationError) {
            return res.status(400).json({ error: validationError });
        }

        const [existing] = await db.query(
            "SELECT id FROM order WHERE id = :id",
            { id }
        );
        if (!existing.length) {
            return res.status(404).json({ error: "Order not found." });
        }

        const [data] = await db.query(
            `UPDATE order
             SET name = :name, tel = :tel, code = :code, email = :email,
                 address = :address, website = :website, note = :note
             WHERE id = :id`,
            { ...order, id }
        );
        res.json({
            data,
            message: "Order updated successfully.",
        });
    } catch (error) {
        logError("order.update", error, res);
    }
};

exports.remove = async (req, res) => {
    let connection;
    try {
        const id = Number(req.body?.Id);
        if (!Number.isInteger(id) || id < 1) {
            return res.status(400).json({ error: "A valid order ID is required." });
        }

        connection = await db.getConnection();
        await connection.beginTransaction();
        const [orders] = await connection.query(
            "SELECT id, order_no, branch_id FROM `order` WHERE id = :id FOR UPDATE",
            { id }
        );
        if (!orders.length) {
            await connection.rollback();
            return res.status(404).json({ error: "Order not found." });
        }

        const [data] = await connection.query(
            "DELETE FROM `order` WHERE id = :id",
            { id }
        );
        if (!data.affectedRows) {
            await connection.rollback();
            return res.status(404).json({ error: "Order not found." });
        }
        await createNotifications(connection, {
            roleIds: [1, 2, 3],
            branchId: orders[0].branch_id,
            title: "Invoice deleted",
            message: `Order ${orders[0].order_no} was deleted.`,
            type: "order_deleted",
            link: "/order",
        });
        await connection.commit();
        res.json({
            data,
            message: "Order deleted successfully.",
        });
    } catch (error) {
        if (connection) await connection.rollback();
        if (
            error.code === "ER_ROW_IS_REFERENCED_2" ||
            error.code === "ER_ROW_IS_REFERENCED"
        ) {
            return res.status(409).json({
                error: "This order cannot be deleted because it is used by a purchase.",
            });
        }
        logError("order.remove", error, res);
    } finally {
        if (connection) connection.release();
    }
};
