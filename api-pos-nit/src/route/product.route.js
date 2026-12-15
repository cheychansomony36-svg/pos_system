const fs = require("fs");
const multer = require("multer");
const { getList, create, update, remove, newBarcode } =
    require("../controller/product.controller.js");
const { Validate_token } = require("../controller/auth.controller.js");
const { config } = require("../util/config");

const uploadDirectory = config.Image_path;
const allowedTypes = new Map([
    ["image/jpeg", ".jpg"],
    ["image/png", ".png"],
    ["image/webp", ".webp"],
    ["image/gif", ".gif"],
]);
const upload = multer({
    storage: multer.diskStorage({
        destination: (req, file, callback) => {
            fs.mkdirSync(uploadDirectory, { recursive: true });
            callback(null, uploadDirectory);
        },
        filename: (req, file, callback) => {
            callback(null, `${Date.now()}-${require("crypto").randomBytes(12).toString("hex")}${allowedTypes.get(file.mimetype)}`);
        },
    }),
    limits: { fileSize: 5 * 1024 * 1024, files: 6 },
    fileFilter: (req, file, callback) => {
        if (!allowedTypes.has(file.mimetype)) {
            return callback(new Error("Only JPEG, PNG, WEBP, and GIF images are allowed."));
        }
        callback(null, true);
    },
});

const parseProductImages = (req, res, next) => {
    upload.fields([
        { name: "main_image", maxCount: 1 },
        { name: "additional_images", maxCount: 5 },
    ])(req, res, (error) => {
        if (error) {
            return res.status(400).json({ error: error.message });
        }
        next();
    });
};

module.exports = (app) => {
    app.get("/api/product", Validate_token(), getList);
    app.post("/api/product", Validate_token(), parseProductImages, create);
    app.put("/api/product", Validate_token(), parseProductImages, update);
    app.delete("/api/product", Validate_token(), remove);
    app.get("/api/new_barcode", Validate_token(), newBarcode);
};
