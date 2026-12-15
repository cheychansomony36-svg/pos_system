const fs = require("fs/promises");
const path = require("path");

exports.logError = async (controller, message_error, res) => {
    try {
        const logDirectory = path.join(process.cwd(), "logs");
        const logFile = path.join(logDirectory, `${controller}.text`);
        const timestamp = new Date().toISOString();
        const errorMessage = message_error instanceof Error
            ? message_error.stack || message_error.message
            : String(message_error);
        await fs.mkdir(logDirectory, { recursive: true });
        await fs.appendFile(logFile, `[${timestamp}] ${errorMessage}\n`);
    } catch (error) {
        console.error("Error writing to log file:", error);
    }
    res.status(500).json({ error: "Internal server error." });
};