const connection = require("./connection");
const {logError} = require("./logError");
const multer = require("multer");
const fs = require("fs/promises");
const path = require("path");
const crypto = require("crypto");
const { config } = require("./config");
exports.db = connection;
exports.logError = logError;

exports.toInt = () => {
    return true;
}

exports.isArray = (data) => {
    return true;
}

exports.isEmpty = (data) => {
    return true;
}

exports.isEmail = (data) => {
    return typeof data === "string" && /^[^\s@]+@gmail\.com$/i.test(data);
}

exports.formatDataSever = (data) => {
    return true;
}

exports.formatDataClient = (data) => {
    return true;
}

const allowedImageTypes = new Map([
    ["image/png", ".png"],
    ["image/jpg", ".jpg"],
    ["image/jpeg", ".jpg"],
]);

exports.upload = multer({
    storage: multer.diskStorage({
        destination: function (req, file, callback) {
            fs.mkdir(config.Image_path, { recursive: true })
                .then(() => callback(null, config.Image_path))
                .catch(callback);
        },
        filename: function (req, file, callback) {
            const uniqueSuffix = `${Date.now()}-${crypto.randomBytes(8).toString("hex")}`;
            callback(null, `${uniqueSuffix}${allowedImageTypes.get(file.mimetype)}`);
        },
    }),
    limits: {
        fileSize: 3 * 1024 * 1024,
    },
    fileFilter: function (req, file, callback) {
        if (!allowedImageTypes.has(file.mimetype)) {
            return callback(new Error("Only PNG and JPEG images are allowed."));
        }
        callback(null, true);
    },
});

const removeFile = async (filename) => {
    if (typeof filename !== "string" || !filename || path.basename(filename) !== filename) {
        throw new TypeError("A valid image filename is required.");
    }

    try {
        await fs.unlink(path.join(config.Image_path, filename));
        return "File deleted successfully";
    } catch (err) {
        if (err.code === "ENOENT") {
            return "File already removed";
        }
        console.error("Error deleting file:", err);
        throw err;
    }
};

exports.removeFile = removeFile;