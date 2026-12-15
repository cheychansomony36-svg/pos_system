const { db, logError } = require("../util/helper");

const isPositiveInteger = (value) =>
    Number.isInteger(Number(value)) && Number(value) > 0;

exports.getList = async (req, res) => {
    try {
        const [list] = await db.query(
            `SELECT r.id, r.purchase_id, p.ref AS purchase_ref,
                    s.name AS supplier_name, r.settlement_type,
                    r.settlement_amount, r.reason, r.returned_at, r.create_by,
                    COUNT(i.id) AS line_count, COALESCE(SUM(i.qty), 0) AS total_qty
             FROM purchase_return r
             INNER JOIN purchase p ON p.id = r.purchase_id
             LEFT JOIN supplier s ON s.id = p.supplier_id
             LEFT JOIN purchase_return_item i ON i.purchase_return_id = r.id
             GROUP BY r.id, r.purchase_id, p.ref, s.name, r.settlement_type,
                      r.settlement_amount, r.reason, r.returned_at, r.create_by
             ORDER BY r.returned_at DESC, r.id DESC`
        );
        res.json({ list });
    } catch (error) {
        logError("purchase_return.getList", error, res);
    }
};

exports.getEligibleItems = async (req, res) => {
    try {
        let purchaseId = req.query?.purchase_id
            ? Number(req.query.purchase_id)
            : null;
        const returnId = req.query?.return_id
            ? Number(req.query.return_id)
            : null;
        if (purchaseId !== null && (!Number.isInteger(purchaseId) || purchaseId < 1)) {
            return res.status(400).json({ error: "A valid purchase ID is required." });
        }
        if (returnId !== null && (!Number.isInteger(returnId) || returnId < 1)) {
            return res.status(400).json({ error: "A valid return ID is required." });
        }

        const filters = [];
        const params = {};
        if (returnId !== null) {
            const [returns] = await db.query(
                "SELECT purchase_id FROM purchase_return WHERE id = :id",
                { id: returnId }
            );
            if (!returns.length) {
                return res.status(404).json({ error: "Purchase return not found." });
            }
            const returnPurchaseId = Number(returns[0].purchase_id);
            if (purchaseId !== null && purchaseId !== returnPurchaseId) {
                return res.status(400).json({ error: "Return does not belong to this purchase." });
            }
            purchaseId = returnPurchaseId;
            params.return_id = returnId;
        }
        if (purchaseId !== null) {
            filters.push("p.id = :purchase_id");
            params.purchase_id = purchaseId;
        }
        if (returnId === null) {
            filters.push("p.status = 'Received'");
        }

        const returnedQty = returnId === null
            ? "COALESCE(SUM(ri.qty), 0)"
            : "COALESCE(SUM(CASE WHEN ri.purchase_return_id <> :return_id THEN ri.qty ELSE 0 END), 0)";
        const currentReturnQty = returnId === null
            ? "0"
            : "COALESCE(SUM(CASE WHEN ri.purchase_return_id = :return_id THEN ri.qty ELSE 0 END), 0)";
        const stockQty = returnId === null
            ? "pr.qty"
            : `pr.qty + ${currentReturnQty}`;

        const [list] = await db.query(
            `SELECT p.id AS purchase_id, p.ref AS purchase_ref,
                    p.status AS purchase_status, s.name AS supplier_name,
                    pp.id AS purchase_product_id,
                    pp.product_id, pr.name AS product_name, pp.qty AS purchased_qty,
                    ${returnedQty} AS returned_qty,
                    pp.qty - ${returnedQty} AS remaining_qty,
                    ${currentReturnQty} AS current_return_qty,
                    ${stockQty} AS stock_qty, pp.cost, pp.discount, pp.amount
             FROM purchase p
             INNER JOIN purchase_product pp ON pp.purchase_id = p.id
             INNER JOIN product pr ON pr.id = pp.product_id
             LEFT JOIN supplier s ON s.id = p.supplier_id
             LEFT JOIN purchase_return_item ri ON ri.purchase_product_id = pp.id
             WHERE ${filters.length ? filters.join(" AND ") : "1 = 1"}
             GROUP BY p.id, p.ref, p.status, s.name, pp.id, pp.product_id, pr.name,
                      pp.qty, pr.qty, pp.cost, pp.discount, pp.amount
             HAVING remaining_qty > 0 AND stock_qty > 0
             ORDER BY p.id DESC, pp.id`,
            params
        );
        res.json({ list });
    } catch (error) {
        logError("purchase_return.getEligibleItems", error, res);
    }
};

exports.getDetail = async (req, res) => {
    try {
        const id = Number(req.query?.id);
        if (!Number.isInteger(id) || id < 1) {
            return res.status(400).json({ error: "A valid return ID is required." });
        }

        const [returns] = await db.query(
            `SELECT r.id, r.purchase_id, p.ref AS purchase_ref,
                    s.name AS supplier_name, r.settlement_type,
                    r.settlement_amount, r.reason, r.returned_at, r.create_by
             FROM purchase_return r
             INNER JOIN purchase p ON p.id = r.purchase_id
             LEFT JOIN supplier s ON s.id = p.supplier_id
             WHERE r.id = :id`,
            { id }
        );
        if (!returns.length) {
            return res.status(404).json({ error: "Purchase return not found." });
        }

        const [items] = await db.query(
            `SELECT i.id, i.purchase_product_id, i.product_id, pr.name AS product_name,
                    i.qty, i.cost, i.discount, i.amount
             FROM purchase_return_item i
             INNER JOIN product pr ON pr.id = i.product_id
             WHERE i.purchase_return_id = :id
             ORDER BY i.id`,
            { id }
        );
        res.json({ purchase_return: returns[0], list: items });
    } catch (error) {
        logError("purchase_return.getDetail", error, res);
    }
};

exports.create = async (req, res) => {
    const body = req.body || {};
    const purchaseId = Number(body.purchase_id);
    const settlementType = String(body.settlement_type || "").toLowerCase();
    const reason = typeof body.reason === "string" ? body.reason.trim() : "";
    const items = Array.isArray(body.items) ? body.items : [];

    if (!Number.isInteger(purchaseId) || purchaseId < 1) {
        return res.status(400).json({ error: "A valid purchase is required." });
    }
    if (!["refund", "credit"].includes(settlementType)) {
        return res.status(400).json({ error: "Choose refund or supplier credit." });
    }
    if (reason.length > 500) {
        return res.status(400).json({ error: "Return reason must be 500 characters or fewer." });
    }
    if (!items.length) {
        return res.status(400).json({ error: "Select at least one product to return." });
    }

    const itemIds = new Set();
    for (const item of items) {
        const purchaseProductId = Number(item?.purchase_product_id);
        if (!isPositiveInteger(purchaseProductId) || itemIds.has(purchaseProductId)) {
            return res.status(400).json({ error: "Return product lines must be valid and unique." });
        }
        if (!Number.isInteger(Number(item?.qty)) || Number(item.qty) < 1) {
            return res.status(400).json({ error: "Return quantities must be positive whole numbers." });
        }
        itemIds.add(purchaseProductId);
    }

    let connection;
    try {
        connection = await db.getConnection();
        await connection.beginTransaction();

        const [purchases] = await connection.query(
            "SELECT id, status FROM purchase WHERE id = :id FOR UPDATE",
            { id: purchaseId }
        );
        if (!purchases.length) {
            await connection.rollback();
            return res.status(404).json({ error: "Purchase not found." });
        }
        if (purchases[0].status !== "Received") {
            await connection.rollback();
            return res.status(409).json({
                error: "Only received purchases can be returned.",
            });
        }
        const validatedItems = [];
        let settlementAmountCents = 0;
        for (const item of items) {
            const purchaseProductId = Number(item.purchase_product_id);
            const qty = Number(item.qty);
            const [lines] = await connection.query(
                `SELECT pp.id, pp.purchase_id, pp.product_id, pp.qty AS purchased_qty,
                        pp.cost, pp.discount, pr.name AS product_name,
                        pr.qty AS stock_qty
                 FROM purchase_product pp
                 INNER JOIN product pr ON pr.id = pp.product_id
                 WHERE pp.id = :id AND pp.purchase_id = :purchase_id
                 FOR UPDATE`,
                { id: purchaseProductId, purchase_id: purchaseId }
            );
            if (!lines.length) {
                await connection.rollback();
                return res.status(400).json({ error: "A selected product does not belong to this purchase." });
            }

            const line = lines[0];
            const [previousReturns] = await connection.query(
                `SELECT qty
                 FROM purchase_return_item
                 WHERE purchase_product_id = :purchase_product_id
                 FOR UPDATE`,
                { purchase_product_id: purchaseProductId }
            );
            const returnedQty = previousReturns.reduce(
                (total, previous) => total + Number(previous.qty),
                0
            );
            const remainingQty = Number(line.purchased_qty) - returnedQty;
            if (qty > remainingQty) {
                await connection.rollback();
                return res.status(409).json({
                    error: `Return quantity for ${line.product_name} exceeds the remaining quantity (${remainingQty}).`,
                });
            }
            if (Number(line.stock_qty) < qty) {
                await connection.rollback();
                return res.status(409).json({
                    error: `Not enough stock to return ${line.product_name}. Available: ${Number(line.stock_qty)}.`,
                });
            }

            const cost = Number(line.cost);
            const discount = Number(line.discount) || 0;
            const amount = Number((qty * cost * (1 - discount / 100)).toFixed(2));
            settlementAmountCents += Math.round(amount * 100);
            validatedItems.push({
                purchase_product_id: purchaseProductId,
                product_id: Number(line.product_id),
                qty,
                cost,
                discount,
                amount: amount.toFixed(2),
                product_name: line.product_name,
            });
        }

        const creator = req.profile?.name || req.profile?.username || String(req.user_id || "");
        const [created] = await connection.query(
            `INSERT INTO purchase_return
                (purchase_id, settlement_type, settlement_amount, reason, create_by)
             VALUES
                (:purchase_id, :settlement_type, :settlement_amount, :reason, :create_by)`,
            {
                purchase_id: purchaseId,
                settlement_type: settlementType,
                settlement_amount: (settlementAmountCents / 100).toFixed(2),
                reason: reason || null,
                create_by: creator,
            }
        );

        for (const item of validatedItems) {
            await connection.query(
                `INSERT INTO purchase_return_item
                    (purchase_return_id, purchase_product_id, product_id, qty, cost, discount, amount)
                 VALUES
                    (:purchase_return_id, :purchase_product_id, :product_id, :qty, :cost, :discount, :amount)`,
                { ...item, purchase_return_id: created.insertId }
            );
            await connection.query(
                `UPDATE product
                 SET qty = qty - :qty
                 WHERE id = :product_id AND qty >= :qty`,
                { qty: item.qty, product_id: item.product_id }
            );
        }

        await connection.commit();
        res.status(201).json({
            id: created.insertId,
            settlement_amount: (settlementAmountCents / 100).toFixed(2),
            message: "Purchase return recorded successfully.",
        });
    } catch (error) {
        if (connection) await connection.rollback();
        logError("purchase_return.create", error, res);
    } finally {
        connection?.release();
    }
};

exports.update = async (req, res) => {
    const body = req.body || {};
    const id = Number(body.Id);
    const settlementType = String(body.settlement_type || "").toLowerCase();
    const reason = typeof body.reason === "string" ? body.reason.trim() : "";
    const items = Array.isArray(body.items) ? body.items : [];

    if (!Number.isInteger(id) || id < 1) {
        return res.status(400).json({ error: "A valid return ID is required." });
    }
    if (!["refund", "credit"].includes(settlementType)) {
        return res.status(400).json({ error: "Choose refund or supplier credit." });
    }
    if (reason.length > 500) {
        return res.status(400).json({ error: "Return reason must be 500 characters or fewer." });
    }
    if (!items.length) {
        return res.status(400).json({ error: "A purchase return must contain at least one product." });
    }

    const itemIds = new Set();
    for (const item of items) {
        const purchaseProductId = Number(item?.purchase_product_id);
        if (!isPositiveInteger(purchaseProductId) || itemIds.has(purchaseProductId)) {
            return res.status(400).json({ error: "Return product lines must be valid and unique." });
        }
        if (!Number.isInteger(Number(item?.qty)) || Number(item.qty) < 1) {
            return res.status(400).json({ error: "Return quantities must be positive whole numbers." });
        }
        itemIds.add(purchaseProductId);
    }

    let connection;
    try {
        connection = await db.getConnection();
        await connection.beginTransaction();

        const [returns] = await connection.query(
            "SELECT id, purchase_id FROM purchase_return WHERE id = :id FOR UPDATE",
            { id }
        );
        if (!returns.length) {
            await connection.rollback();
            return res.status(404).json({ error: "Purchase return not found." });
        }
        const purchaseId = Number(returns[0].purchase_id);
        const [purchases] = await connection.query(
            "SELECT id FROM purchase WHERE id = :id FOR UPDATE",
            { id: purchaseId }
        );
        if (!purchases.length) {
            await connection.rollback();
            return res.status(404).json({ error: "Purchase not found." });
        }

        const [oldItems] = await connection.query(
            `SELECT id, purchase_product_id, product_id, qty
             FROM purchase_return_item
             WHERE purchase_return_id = :id
             FOR UPDATE`,
            { id }
        );
        const oldItemsByLine = new Map(
            oldItems.map((item) => [Number(item.purchase_product_id), item])
        );
        const newItemsByLine = new Map(
            items.map((item) => [
                Number(item.purchase_product_id),
                Number(item.qty),
            ])
        );
        const purchaseProductIds = new Set([
            ...oldItemsByLine.keys(),
            ...newItemsByLine.keys(),
        ]);
        const updatedItems = [];
        let settlementAmountCents = 0;

        for (const purchaseProductId of purchaseProductIds) {
            const [lines] = await connection.query(
                `SELECT pp.id, pp.purchase_id, pp.product_id, pp.qty AS purchased_qty,
                        pp.cost, pp.discount, pr.name AS product_name, pr.qty AS stock_qty
                 FROM purchase_product pp
                 INNER JOIN product pr ON pr.id = pp.product_id
                 WHERE pp.id = :id AND pp.purchase_id = :purchase_id
                 FOR UPDATE`,
                { id: purchaseProductId, purchase_id: purchaseId }
            );
            if (!lines.length) {
                await connection.rollback();
                return res.status(409).json({
                    error: "A purchase product in this return no longer exists.",
                });
            }

            const line = lines[0];
            const oldQty = Number(oldItemsByLine.get(purchaseProductId)?.qty) || 0;
            const newQty = Number(newItemsByLine.get(purchaseProductId)) || 0;
            const [otherReturnRows] = await connection.query(
                `SELECT COALESCE(SUM(qty), 0) AS returned_qty
                 FROM purchase_return_item
                 WHERE purchase_product_id = :purchase_product_id
                   AND purchase_return_id <> :return_id`,
                { purchase_product_id: purchaseProductId, return_id: id }
            );
            const otherReturnedQty = Number(otherReturnRows[0].returned_qty) || 0;
            const maxReturnQty = Number(line.purchased_qty) - otherReturnedQty;
            if (newQty > maxReturnQty) {
                await connection.rollback();
                return res.status(409).json({
                    error: `Return quantity for ${line.product_name} exceeds the remaining quantity (${maxReturnQty}).`,
                });
            }

            const stockDelta = newQty - oldQty;
            if (stockDelta > 0) {
                const [stockUpdate] = await connection.query(
                    `UPDATE product
                     SET qty = COALESCE(qty, 0) - :qty
                     WHERE id = :product_id AND COALESCE(qty, 0) >= :qty`,
                    { qty: stockDelta, product_id: line.product_id }
                );
                if (!stockUpdate.affectedRows) {
                    await connection.rollback();
                    return res.status(409).json({
                        error: `Not enough stock to increase the return for ${line.product_name}.`,
                    });
                }
            } else if (stockDelta < 0) {
                await connection.query(
                    `UPDATE product
                     SET qty = COALESCE(qty, 0) + :qty
                     WHERE id = :product_id`,
                    { qty: Math.abs(stockDelta), product_id: line.product_id }
                );
            }

            if (newQty === 0) {
                continue;
            }
            const cost = Number(line.cost);
            const discount = Number(line.discount) || 0;
            const amount = Number((newQty * cost * (1 - discount / 100)).toFixed(2));
            settlementAmountCents += Math.round(amount * 100);
            updatedItems.push({
                id: oldItemsByLine.get(purchaseProductId)?.id,
                purchase_product_id: purchaseProductId,
                product_id: Number(line.product_id),
                qty: newQty,
                cost,
                discount,
                amount: amount.toFixed(2),
            });
        }

        for (const item of updatedItems) {
            if (item.id) {
                await connection.query(
                    `UPDATE purchase_return_item
                     SET qty = :qty, cost = :cost, discount = :discount, amount = :amount
                     WHERE id = :id`,
                    item
                );
            } else {
                await connection.query(
                    `INSERT INTO purchase_return_item
                        (purchase_return_id, purchase_product_id, product_id, qty, cost, discount, amount)
                     VALUES
                        (:purchase_return_id, :purchase_product_id, :product_id, :qty, :cost, :discount, :amount)`,
                    { ...item, purchase_return_id: id }
                );
            }
        }
        const retainedIds = new Set(updatedItems.map((item) => Number(item.id)).filter(Boolean));
        for (const item of oldItems) {
            if (!retainedIds.has(Number(item.id))) {
                await connection.query(
                    "DELETE FROM purchase_return_item WHERE id = :id",
                    { id: item.id }
                );
            }
        }
        await connection.query(
            `UPDATE purchase_return
             SET settlement_type = :settlement_type,
                 settlement_amount = :settlement_amount,
                 reason = :reason
             WHERE id = :id`,
            {
                id,
                settlement_type: settlementType,
                settlement_amount: (settlementAmountCents / 100).toFixed(2),
                reason: reason || null,
            }
        );

        await connection.commit();
        res.json({
            settlement_amount: (settlementAmountCents / 100).toFixed(2),
            message: "Purchase return updated successfully.",
        });
    } catch (error) {
        if (connection) await connection.rollback();
        logError("purchase_return.update", error, res);
    } finally {
        connection?.release();
    }
};

exports.remove = async (req, res) => {
    const id = Number(req.body?.Id);
    if (!Number.isInteger(id) || id < 1) {
        return res.status(400).json({ error: "A valid return ID is required." });
    }

    let connection;
    try {
        connection = await db.getConnection();
        await connection.beginTransaction();

        const [returns] = await connection.query(
            "SELECT id, purchase_id FROM purchase_return WHERE id = :id FOR UPDATE",
            { id }
        );
        if (!returns.length) {
            await connection.rollback();
            return res.status(404).json({ error: "Purchase return not found." });
        }
        const purchaseId = Number(returns[0].purchase_id);
        const [purchases] = await connection.query(
            "SELECT id FROM purchase WHERE id = :id FOR UPDATE",
            { id: purchaseId }
        );
        if (!purchases.length) {
            await connection.rollback();
            return res.status(404).json({ error: "Purchase not found." });
        }

        const [items] = await connection.query(
            `SELECT product_id, qty
             FROM purchase_return_item
             WHERE purchase_return_id = :id
             FOR UPDATE`,
            { id }
        );
        for (const item of items) {
            await connection.query(
                `UPDATE product
                 SET qty = COALESCE(qty, 0) + :qty
                 WHERE id = :product_id`,
                { qty: item.qty, product_id: item.product_id }
            );
        }

        const [deleted] = await connection.query(
            "DELETE FROM purchase_return WHERE id = :id",
            { id }
        );
        if (!deleted.affectedRows) {
            await connection.rollback();
            return res.status(404).json({ error: "Purchase return not found." });
        }

        await connection.commit();
        res.json({ message: "Purchase return deleted and stock restored." });
    } catch (error) {
        if (connection) await connection.rollback();
        logError("purchase_return.remove", error, res);
    } finally {
        connection?.release();
    }
};
