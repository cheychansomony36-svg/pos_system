const { db, logError } = require("../util/helper");

exports.getList = async (req, res) => {
  try {
    const [list] = await db.query("SELECT * FROM currency ORDER BY id DESC");
    res.json({ list });
  } catch (error) {
    logError("currency.getlist", error, res);
  }
};

exports.create = async (req, res) => {
  try {
    const {
      name,
      code,
      symbol,
      exchange_rate = 1,
      status = 1,
    } = req.body;

    if (typeof name !== "string" || !name.trim()) {
      return res.status(400).json({ error: "Currency name is required." });
    }
    if (typeof code !== "string" || !code.trim()) {
      return res.status(400).json({ error: "Currency code is required." });
    }
    if (typeof symbol !== "string" || !symbol.trim()) {
      return res.status(400).json({ error: "Currency symbol is required." });
    }

    const [data] = await db.query(
      `INSERT INTO currency (name, code, symbol, exchange_rate, status)
       VALUES (:name, :code, :symbol, :exchange_rate, :status)`,
      {
        name: name.trim(),
        code: code.trim().toUpperCase(),
        symbol: symbol.trim(),
        exchange_rate,
        status,
      }
    );
    res.json({ data });
  } catch (error) {
    logError("currency.create", error, res);
  }
};

exports.update = async (req, res) => {
  try {
    const id = Number(req.body.Id);
    const {
      name,
      code,
      symbol,
      exchange_rate = 1,
      status = 1,
    } = req.body;

    if (!Number.isInteger(id) || id < 1) {
      return res.status(400).json({ error: "A valid currency ID is required." });
    }
    if (typeof name !== "string" || !name.trim()) {
      return res.status(400).json({ error: "Currency name is required." });
    }
    if (typeof code !== "string" || !code.trim()) {
      return res.status(400).json({ error: "Currency code is required." });
    }
    if (typeof symbol !== "string" || !symbol.trim()) {
      return res.status(400).json({ error: "Currency symbol is required." });
    }

    const [data] = await db.query(
      `UPDATE currency
       SET name = :name, code = :code, symbol = :symbol,
           exchange_rate = :exchange_rate, status = :status
       WHERE id = :id`,
      {
        id,
        name: name.trim(),
        code: code.trim().toUpperCase(),
        symbol: symbol.trim(),
        exchange_rate,
        status,
      }
    );
    res.json({ data, message: "Currency updated successfully." });
  } catch (error) {
    logError("currency.update", error, res);
  }
};

exports.remove = async (req, res) => {
  try {
    const id = Number(req.body.Id);
    if (!Number.isInteger(id) || id < 1) {
      return res.status(400).json({ error: "A valid currency ID is required." });
    }
    const [data] = await db.query("DELETE FROM currency WHERE id = :id", { id });
    if (!data.affectedRows) {
      return res.status(404).json({ error: "Currency not found." });
    }
    res.json({ data, message: "Currency removed successfully." });
  } catch (error) {
    logError("currency.remove", error, res);
  }
};
