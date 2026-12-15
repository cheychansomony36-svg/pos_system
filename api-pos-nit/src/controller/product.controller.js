const { query } = require("../util/connection");
const { db, logError, removeFile } = require("../util/helper");
const path = require("path");

const productFields = (body) => ({
    category_id: Number(body.category_id),
    name: typeof body.name === "string" ? body.name.trim() : "",
    brand: typeof body.brand === "string" ? body.brand.trim() : "",
    Description: typeof body.Description === "string" ? body.Description.trim() : "",
    warranty: typeof body.warranty === "string" ? body.warranty.trim() : "",
    qty: Number(body.qty ?? 0),
    price: Number(body.price ?? 0),
    discount: Number(body.discount ?? 0),
    status: Number(body.status ?? 1),
    image: typeof body.image === "string" ? body.image.trim() : "",
});

exports.getList = async (req, res) => {
    try {
        const { txt_search, category_id, brand , is_list_all} = req.query;
        const conditions = [];
        const params = {};

        if (txt_search) {
            conditions.push("(p.name LIKE :txt_search OR p.barcode = :barcode)");
            params.txt_search = `%${txt_search}%`;
            params.barcode = txt_search;
        }
        if (category_id) {
            conditions.push("p.category_id = :category_id");
            params.category_id = category_id;
        }
        if (brand) {
            conditions.push("p.brand LIKE :brand");
            params.brand = `%${brand}%`;
        }

        const whereClause = conditions.length
            ? `WHERE ${conditions.join(" AND ")}`
            : "";
        const [list] = await db.query(`
            SELECT p.*, c.name AS category_name
            FROM product AS p
            LEFT JOIN category AS c ON c.id = p.category_id
            ${whereClause}
            ORDER BY p.id DESC
        `, params);
        const [images] = await db.query(
            "SELECT product_id, image FROM product_image ORDER BY id"
        );
        const imagesByProduct = new Map();
        for (const { product_id, image } of images) {
            const productImages = imagesByProduct.get(product_id) || [];
            productImages.push(image);
            imagesByProduct.set(product_id, productImages);
        }
        for (const product of list) {
            product.images = imagesByProduct.get(product.id) || [];
        }
        res.json({ list });
    } catch (error) {
        logError("product.getlist", error, res);
    }
};

exports.create = async (req, res) => {
    let connection;
    try {
        const product = productFields(req.body || {});
        if (!Number.isInteger(product.category_id) || product.category_id < 1) {
            return res.status(400).json({ error: "A valid category is required." });
        }
        if (!product.name) {
            return res.status(400).json({ error: "Product name is required." });
        }
        if (!product.brand) {
            return res.status(400).json({ error: "Brand is required." });
        }
        if (!Number.isFinite(product.qty) || product.qty < 0) {
            return res.status(400).json({ error: "A valid quantity is required." });
        }
        if (!Number.isFinite(product.price) || product.price < 0) {
            return res.status(400).json({ error: "A valid price is required." });
        }

        connection = await db.getConnection();
        await connection.beginTransaction();
        const [data] = await connection.query(`
            INSERT INTO product
            (category_id, barcode, name, brand, Description, warranty, qty, price, discount, status, image, create_by)
            VALUES
            (:category_id, '', :name, :brand, :Description, :warranty, :qty, :price, :discount, :status, :image, :create_by)
        `, {
            ...product,
            image: req.files?.main_image?.[0]
                ? `/uploads/products/${req.files.main_image[0].filename}`
                : product.image || null,
            create_by: req.profile?.name || req.profile?.username || String(req.user_id),
        });
        const barcode = `P${String(data.insertId).padStart(3, "0")}`;
        await connection.query(
            "UPDATE product SET barcode = :barcode WHERE id = :id",
            { barcode, id: data.insertId }
        );
        for (const file of req.files?.additional_images || []) {
            await connection.query(
                "INSERT INTO product_image (product_id, image) VALUES (:product_id, :image)",
                {
                    product_id: data.insertId,
                    image: `/uploads/products/${file.filename}`,
                }
            );
        }
        await connection.commit();
        res.status(201).json({
            id: data.insertId,
            barcode,
            message: "Product created successfully.",
        });
    } catch (error) {
        if (connection) {
            await connection.rollback();
        }
        logError("product.create", error, res);
    } finally {
        if (connection) {
            connection.release();
        }
    }
};

exports.update = async (req, res) => {
    let connection;
    try {
        const id = Number(req.body?.Id);
        if (!Number.isInteger(id) || id < 1) {
            return res.status(400).json({ error: "A valid product ID is required." });
        }
        const product = productFields(req.body || {});
        if (!Number.isInteger(product.category_id) || product.category_id < 1) {
            return res.status(400).json({ error: "A valid category is required." });
        }
        if (!product.name || !product.brand) {
            return res.status(400).json({ error: "Product name and brand are required." });
        }
        if (!Number.isFinite(product.qty) || product.qty < 0) {
            return res.status(400).json({ error: "A valid quantity is required." });
        }
        if (!Number.isFinite(product.price) || product.price < 0) {
            return res.status(400).json({ error: "A valid price is required." });
        }

        connection = await db.getConnection();
        await connection.beginTransaction();
        const [existing] = await connection.query(
            "SELECT id, image FROM product WHERE id = :id",
            { id }
        );
        if (!existing.length) {
            await connection.rollback();
            return res.status(404).json({ error: "Product not found." });
        }

        const existingMainImage = existing[0].image;
        const newMainImage = req.files?.main_image?.[0]
            ? `/uploads/products/${req.files.main_image[0].filename}`
            : null;
        const removeMainImage = String(req.body?.remove_main_image || "") === "1";
        const mainImageAction = newMainImage || (removeMainImage ? null : "NO_CHANGE");

        const [data] = await connection.query(`
            UPDATE product
            SET category_id = :category_id, name = :name, brand = :brand,
                Description = :Description, warranty = :warranty,
                qty = :qty, price = :price,
                discount = :discount, status = :status,
                image = CASE
                    WHEN :main_image_action = 'NO_CHANGE' THEN image
                    ELSE :main_image_action
                END
            WHERE id = :id
        `, {
            ...product,
            main_image_action: mainImageAction,
            id,
        });

        const keepValue = req.body?.existing_additional_images;
        const updateAdditionalImages =
            String(req.body?.update_additional_images || "") === "1";
        if (keepValue !== undefined || updateAdditionalImages) {
            const keepList = (keepValue === undefined
                ? []
                : (Array.isArray(keepValue) ? keepValue : [keepValue]))
                .map((image) => String(image))
                .map((image) => {
                    try {
                        return new URL(image).pathname;
                    } catch {
                        return image;
                    }
                });
            const keepSet = new Set(keepList);
            const [currentAdditional] = await connection.query(
                "SELECT id, image FROM product_image WHERE product_id = :id",
                { id }
            );
            const removedAdditional = currentAdditional.filter(
                ({ image }) => !keepSet.has(image)
            );
            for (const removed of removedAdditional) {
                await connection.query(
                    "DELETE FROM product_image WHERE id = :image_id",
                    { image_id: removed.id }
                );
            }
            for (const file of req.files?.additional_images || []) {
                await connection.query(
                    "INSERT INTO product_image (product_id, image) VALUES (:product_id, :image)",
                    {
                        product_id: id,
                        image: `/uploads/products/${file.filename}`,
                    }
                );
            }
            for (const removed of removedAdditional) {
                await removeFile(path.basename(removed.image));
            }
        } else if (req.files?.additional_images?.length) {
            const [currentAdditional] = await connection.query(
                "SELECT image FROM product_image WHERE product_id = :id",
                { id }
            );
            await connection.query(
                "DELETE FROM product_image WHERE product_id = :id",
                { id }
            );
            for (const file of req.files.additional_images) {
                await connection.query(
                    "INSERT INTO product_image (product_id, image) VALUES (:product_id, :image)",
                    {
                        product_id: id,
                        image: `/uploads/products/${file.filename}`,
                    }
                );
            }
            for (const removed of currentAdditional) {
                await removeFile(path.basename(removed.image));
            }
        }

        await connection.commit();
        if (newMainImage && existingMainImage) {
            await removeFile(path.basename(existingMainImage));
        } else if (removeMainImage && existingMainImage) {
            await removeFile(path.basename(existingMainImage));
        }
        res.json({ data, message: "Product updated successfully." });
    } catch (error) {
        if (connection) {
            await connection.rollback();
        }
        logError("product.update", error, res);
    } finally {
        if (connection) {
            connection.release();
        }
    }
};

exports.remove = async (req, res) => {
    try {
        const id = Number(req.body?.Id);
        if (!Number.isInteger(id) || id < 1) {
            return res.status(400).json({ error: "A valid product ID is required." });
        }

        const [products] = await db.query(
            "SELECT image FROM product WHERE id = :id",
            { id }
        );
        if (!products.length) {
            return res.status(404).json({ error: "Product not found." });
        }

        const [additionalImages] = await db.query(
            "SELECT image FROM product_image WHERE product_id = :id",
            { id }
        );
        await db.query("DELETE FROM product_image WHERE product_id = :id", { id });
        const [data] = await db.query("DELETE FROM product WHERE id = :id", { id });
        if (!data.affectedRows) {
            return res.status(404).json({ error: "Product not found." });
        }

        const imageFiles = [...new Set([
            products[0].image,
            ...additionalImages.map(({ image }) => image),
        ]
            .filter((image) => typeof image === "string" && image.trim())
            .map((image) => path.basename(image.trim())))];
        await Promise.all(imageFiles.map((filename) => removeFile(filename)));

        res.json({ data, message: "Product deleted successfully." });
    } catch (error) {
        logError("product.remove", error, res);
    }
};

exports.newBarcode = async (req, res) => {
    try {
        const [data] = await db.query(`
            SELECT CONCAT('P', LPAD((SELECT COALESCE(MAX(id), 0) + 1 FROM product), 3, '0')) AS barcode
        `);
        res.json({ barcode: data[0].barcode });
    } catch (error) {
        logError("product.newBarcode", error, res);
    }
};