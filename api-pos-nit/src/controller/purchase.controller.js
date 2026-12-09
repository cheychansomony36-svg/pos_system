const { db, logError } = require("../util/helper");

const purchaseStatuses = new Set(["Peding", "Approved", "Shiped", "Received"]);

const parseOptionalNumber = (value) =>
    value === undefined || value === null || value === "" ? 0 : Number(value);

const purchaseFields = (body) => ({
    supplier_id: body.supplier_id ? Number(body.supplier_id) : null,
    ref: typeof body.ref === "string" ? body.ref.trim() : "",
    shipp_company: typeof body.shipp_company === "string" ? body.shipp_company.trim() : "",
    shipp_cost: parseOptionalNumber(body.shipp_cost),
    paid_amount: parseOptionalNumber(body.paid_amount),
    paid_date: typeof body.paid_date === "string" ? body.paid_date : null,
    status: typeof body.status === "string" ? body.status.trim() : "",
});

const validatePurchase = (purchase) => {
    if (!Number.isInteger(purchase.supplier_id) || purchase.supplier_id < 1) {
        return "A valid supplier is required.";
    }
    if (!purchase.ref) return "Reference number is required.";
    if (purchase.ref.length > 255) return "Reference number must be 255 characters or fewer.";
    if (purchase.shipp_company.length > 255) return "Shipping company must be 255 characters or fewer.";
    if (!Number.isFinite(purchase.shipp_cost) || purchase.shipp_cost < 0) {
        return "A valid non-negative shipping cost is required.";
    }
    if (!Number.isFinite(purchase.paid_amount) || purchase.paid_amount < 0) {
        return "A valid non-negative paid amount is required.";
    }
    if (!purchaseStatuses.has(purchase.status)) {
        return "Choose a valid purchase status.";
    }
    if (purchase.paid_date && Number.isNaN(Date.parse(purchase.paid_date))) {
        return "A valid paid date is required.";
    }
    return null;
};

const getItems = (body) => {
    if (!Array.isArray(body.items)) return [];
    return body.items.map((item) => ({
        product_id: Number(item.product_id),
        qty: Number(item.qty),
        cost: Number(item.cost),
        discount: parseOptionalNumber(item.discount),
        retail_price: parseOptionalNumber(item.retail_price),
        remark: typeof item.remark === "string" ? item.remark.trim() : "",
        status: typeof item.status === "string" ? item.status.trim() : "",
    }));
};

const validateItems = (items) => {
    if (!items.length) return "At least one purchase product is required.";
    const productIds = new Set();
    for (const item of items) {
        if (!Number.isInteger(item.product_id) || item.product_id < 1) {
            return "A valid product is required.";
        }
        if (productIds.has(item.product_id)) {
            return "Each product can only be added once to a purchase.";
        }
        productIds.add(item.product_id);
        if (!Number.isInteger(item.qty) || item.qty < 1) {
            return "Purchase quantity must be a positive whole number.";
        }
        if (!Number.isFinite(item.cost) || item.cost < 0) {
            return "A valid product cost is required.";
        }
        if (!Number.isFinite(item.discount) || item.discount < 0 || item.discount > 100) {
            return "Product discount must be between 0 and 100.";
        }
        if (!Number.isFinite(item.retail_price) || item.retail_price < 0) {
            return "A valid retail price is required.";
        }
    }
    return null;
};

const calculateItemAmount = (item) =>
    Number((item.qty * item.cost * (1 - item.discount / 100)).toFixed(2));

const reconcilePurchaseStock = async (connection, oldItems, newItems) => {
    const oldQuantities = new Map();
    const newQuantities = new Map();
    for (const item of oldItems) {
        const productId = Number(item.product_id);
        oldQuantities.set(
            productId,
            (oldQuantities.get(productId) || 0) + Number(item.qty)
        );
    }
    for (const item of newItems) {
        const productId = Number(item.product_id);
        newQuantities.set(
            productId,
            (newQuantities.get(productId) || 0) + Number(item.qty)
        );
    }

    const productIds = [...new Set([...oldQuantities.keys(), ...newQuantities.keys()])]
        .sort((a, b) => a - b);
    for (const productId of productIds) {
        const delta = (newQuantities.get(productId) || 0) -
            (oldQuantities.get(productId) || 0);
        if (delta === 0) continue;

        const [products] = await connection.query(
            "SELECT id, qty FROM product WHERE id = :product_id FOR UPDATE",
            { product_id: productId }
        );
        if (!products.length) {
            return "A product in this purchase no longer exists.";
        }

        if (delta < 0) {
            const quantityToRemove = Math.abs(delta);
            if (Number(products[0].qty) < quantityToRemove) {
                return "Cannot reduce or delete this purchase because the required quantity is no longer available in stock.";
            }
            await connection.query(
                `UPDATE product
                 SET qty = COALESCE(qty, 0) - :qty
                 WHERE id = :product_id AND COALESCE(qty, 0) >= :qty`,
                { qty: quantityToRemove, product_id: productId }
            );
        } else {
            await connection.query(
                "UPDATE product SET qty = COALESCE(qty, 0) + :qty WHERE id = :product_id",
                { qty: delta, product_id: productId }
            );
        }
    }
    return null;
};

const validatePaidAmount = (purchase, items) => {
    const totalCents = items.reduce(
        (total, item) => total + Math.round(calculateItemAmount(item) * 100),
        Math.round(purchase.shipp_cost * 100)
    );
    return Math.round(purchase.paid_amount * 100) > totalCents
        ? "Paid amount cannot exceed the purchase total."
        : null;
};

exports.getList = async (req, res) => {
    try {
        const [list] = await db.query(
            `SELECT p.id, p.supplier_id, s.name AS supplier_name, s.code AS supplier_code,
                    p.ref, p.shipp_company, p.shipp_cost, p.paid_amount, p.paid_date,
                    p.status, p.create_by, p.create_at,
                    COALESCE(SUM(pp.amount), 0) AS product_amount,
                    COALESCE(SUM(pp.qty), 0) AS product_qty,
                    (COALESCE(SUM(pp.amount), 0) + p.shipp_cost) AS total_amount,
                    COALESCE(MAX(return_summary.returned_qty), 0) AS returned_qty,
                    CASE
                        WHEN COALESCE(MAX(return_summary.returned_qty), 0) = 0
                            THEN 'Not Returned'
                        WHEN COALESCE(MAX(return_summary.returned_qty), 0)
                            >= COALESCE(SUM(pp.qty), 0)
                            THEN 'Returned'
                        ELSE 'Partially Returned'
                    END AS return_status
             FROM purchase p
             LEFT JOIN supplier s ON s.id = p.supplier_id
             LEFT JOIN purchase_product pp ON pp.purchase_id = p.id
             LEFT JOIN (
                 SELECT pp.purchase_id, SUM(ri.qty) AS returned_qty
                 FROM purchase_return_item ri
                 INNER JOIN purchase_product pp ON pp.id = ri.purchase_product_id
                 GROUP BY pp.purchase_id
             ) return_summary ON return_summary.purchase_id = p.id
             GROUP BY p.id
             ORDER BY p.create_at DESC, p.id DESC`
        );
        res.json({ list });
    } catch (error) {
        logError("purchase.getList", error, res);
    }
};

exports.getDetail = async (req, res) => {
    try {
        const id = Number(req.query?.id);
        if (!Number.isInteger(id) || id < 1) {
            return res.status(400).json({ error: "A valid purchase ID is required." });
        }
        const [purchases] = await db.query(
            `SELECT p.*, s.name AS supplier_name
             FROM purchase p
             LEFT JOIN supplier s ON s.id = p.supplier_id
             WHERE p.id = :id`,
            { id }
        );
        if (!purchases.length) return res.status(404).json({ error: "Purchase not found." });

        const [items] = await db.query(
            `SELECT pp.*, pr.name AS product_name, pr.barcode, pr.image,
                    pr.category_id, pr.brand
             FROM purchase_product pp
             LEFT JOIN product pr ON pr.id = pp.product_id
             WHERE pp.purchase_id = :id
             ORDER BY pp.id`,
            { id }
        );
        res.json({ list: items, purchase: purchases[0] });
    } catch (error) {
        logError("purchase.getDetail", error, res);
    }
};

exports.create = async (req, res) => {
    const connection = await db.getConnection();
    try {
        await connection.beginTransaction();
        const purchase = purchaseFields(req.body || {});
        const items = getItems(req.body || {});
        const validationError =
            validatePurchase(purchase) ||
            validateItems(items) ||
            validatePaidAmount(purchase, items);
        if (validationError) {
            await connection.rollback();
            return res.status(400).json({ error: validationError });
        }
        const [suppliers] = await connection.query(
            "SELECT id FROM supplier WHERE id = :supplier_id",
            { supplier_id: purchase.supplier_id }
        );
        if (!suppliers.length) {
            await connection.rollback();
            return res.status(400).json({ error: "A valid supplier is required." });
        }
        for (const item of items) {
            const [products] = await connection.query(
                "SELECT id FROM product WHERE id = :product_id",
                { product_id: item.product_id }
            );
            if (!products.length) {
                await connection.rollback();
                return res.status(400).json({ error: "One or more purchase products do not exist." });
            }
        }
        const stockApplied = purchase.status === "Received";
        const stockError = await reconcilePurchaseStock(
            connection,
            [],
            stockApplied ? items : []
        );
        if (stockError) {
            await connection.rollback();
            return res.status(409).json({ error: stockError });
        }
        const creator = req.profile?.name || req.profile?.username || String(req.user_id);
        const [created] = await connection.query(
            `INSERT INTO purchase
             (supplier_id, ref, shipp_company, shipp_cost, paid_amount, paid_date,
              status, stock_applied, create_by)
             VALUES (:supplier_id, :ref, :shipp_company, :shipp_cost, :paid_amount,
                     :paid_date, :status, :stock_applied, :create_by)`,
            { ...purchase, stock_applied: stockApplied ? 1 : 0, create_by: creator }
        );

        for (const item of items) {
            await connection.query(
                `INSERT INTO purchase_product
                 (purchase_id, product_id, qty, cost, discount, amount, retail_price, remark, status, create_by)
                 VALUES (:purchase_id, :product_id, :qty, :cost, :discount, :amount,
                         :retail_price, :remark, :status, :create_by)`,
                {
                    ...item,
                    purchase_id: created.insertId,
                    amount: calculateItemAmount(item),
                    status: purchase.status,
                    create_by: creator,
                }
            );
        }
        await connection.commit();
        res.status(201).json({ id: created.insertId, message: "Purchase created successfully." });
    } catch (error) {
        await connection.rollback();
        logError("purchase.create", error, res);
    } finally {
        connection.release();
    }
};

exports.update = async (req, res) => {
    const connection = await db.getConnection();
    try {
        await connection.beginTransaction();
        const id = Number(req.body?.Id);
        if (!Number.isInteger(id) || id < 1) {
            await connection.rollback();
            return res.status(400).json({ error: "A valid purchase ID is required." });
        }
        const purchase = purchaseFields(req.body || {});
        const items = getItems(req.body || {});
        const validationError =
            validatePurchase(purchase) ||
            validateItems(items) ||
            validatePaidAmount(purchase, items);
        if (validationError) {
            await connection.rollback();
            return res.status(400).json({ error: validationError });
        }

        const [existing] = await connection.query(
            "SELECT id, stock_applied FROM purchase WHERE id = :id FOR UPDATE",
            { id }
        );
        if (!existing.length) {
            await connection.rollback();
            return res.status(404).json({ error: "Purchase not found." });
        }
        const [existingReturns] = await connection.query(
            "SELECT id FROM purchase_return WHERE purchase_id = :id LIMIT 1",
            { id }
        );
        if (existingReturns.length) {
            await connection.rollback();
            return res.status(409).json({
                error: "Purchases with recorded returns cannot be edited.",
            });
        }
        const [suppliers] = await connection.query(
            "SELECT id FROM supplier WHERE id = :supplier_id",
            { supplier_id: purchase.supplier_id }
        );
        if (!suppliers.length) {
            await connection.rollback();
            return res.status(400).json({ error: "A valid supplier is required." });
        }
        for (const item of items) {
            const [products] = await connection.query(
                "SELECT id FROM product WHERE id = :product_id",
                { product_id: item.product_id }
            );
            if (!products.length) {
                await connection.rollback();
                return res.status(400).json({ error: "One or more purchase products do not exist." });
            }
        }
        const [oldItems] = await connection.query(
            "SELECT product_id, qty FROM purchase_product WHERE purchase_id = :id",
            { id }
        );
        const stockApplied = purchase.status === "Received";
        const oldStockItems = Number(existing[0].stock_applied) === 1 ? oldItems : [];
        const stockError = await reconcilePurchaseStock(
            connection,
            oldStockItems,
            stockApplied ? items : []
        );
        if (stockError) {
            await connection.rollback();
            return res.status(409).json({ error: stockError });
        }
        await connection.query("DELETE FROM purchase_product WHERE purchase_id = :id", { id });
        await connection.query(
            `UPDATE purchase SET supplier_id = :supplier_id, ref = :ref,
             shipp_company = :shipp_company, shipp_cost = :shipp_cost,
             paid_amount = :paid_amount, paid_date = :paid_date, status = :status,
             stock_applied = :stock_applied
             WHERE id = :id`,
            { ...purchase, stock_applied: stockApplied ? 1 : 0, id }
        );

        const creator = req.profile?.name || req.profile?.username || String(req.user_id);
        for (const item of items) {
            await connection.query(
                `INSERT INTO purchase_product
                 (purchase_id, product_id, qty, cost, discount, amount, retail_price, remark, status, create_by)
                 VALUES (:purchase_id, :product_id, :qty, :cost, :discount, :amount,
                         :retail_price, :remark, :status, :create_by)`,
                {
                    ...item,
                    purchase_id: id,
                    amount: calculateItemAmount(item),
                    status: purchase.status,
                    create_by: creator,
                }
            );
        }
        await connection.commit();
        res.json({ message: "Purchase updated successfully." });
    } catch (error) {
        await connection.rollback();
        logError("purchase.update", error, res);
    } finally {
        connection.release();
    }
};

exports.remove = async (req, res) => {
    const connection = await db.getConnection();
    try {
        await connection.beginTransaction();
        const id = Number(req.body?.Id);
        if (!Number.isInteger(id) || id < 1) {
            await connection.rollback();
            return res.status(400).json({ error: "A valid purchase ID is required." });
        }
        const [purchase] = await connection.query(
            "SELECT id, stock_applied FROM purchase WHERE id = :id FOR UPDATE",
            { id }
        );
        if (!purchase.length) {
            await connection.rollback();
            return res.status(404).json({ error: "Purchase not found." });
        }
        const [existingReturns] = await connection.query(
            "SELECT id FROM purchase_return WHERE purchase_id = :id LIMIT 1",
            { id }
        );
        if (existingReturns.length) {
            await connection.rollback();
            return res.status(409).json({
                error: "Purchases with recorded returns cannot be deleted.",
            });
        }
        const [items] = await connection.query(
            "SELECT product_id, qty FROM purchase_product WHERE purchase_id = :id",
            { id }
        );
        const stockItems = Number(purchase[0].stock_applied) === 1 ? items : [];
        const stockError = await reconcilePurchaseStock(connection, stockItems, []);
        if (stockError) {
            await connection.rollback();
            return res.status(409).json({ error: stockError });
        }
        await connection.query("DELETE FROM purchase_product WHERE purchase_id = :id", { id });
        const [removed] = await connection.query("DELETE FROM purchase WHERE id = :id", { id });
        if (!removed.affectedRows) {
            await connection.rollback();
            return res.status(404).json({ error: "Purchase not found." });
        }
        await connection.commit();
        res.json({ message: "Purchase deleted successfully." });
    } catch (error) {
        await connection.rollback();
        logError("purchase.remove", error, res);
    } finally {
        connection.release();
    }
};
