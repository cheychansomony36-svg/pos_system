const { db, isArray, isEmpty, logError } = require("../util/helper");

exports.getList = async (req, res) => {
    try {
        const [category] = await db.query("select id,name,description from category");
        const [role] = await db.query("select id,name,code from role");
        const [supplier] = await db.query("select id,name,code from supplier");
        const purchase_status = [
            {
              label:"Peding",
              value:"Peding",

            },
            {
              label:"Approved",
              value:"Approved",

            },
            {
              label:"Shiped",
              value:"Shiped",

            },
            {
              label:"Received",
              value:"Received",

            }
        ]
        const [expense_type] = await db.query("SELECT * FROM expense_type");
        let currency = [];
        try {
          [currency] = await db.query("SELECT * FROM currency WHERE status = 1 ORDER BY name");
        } catch (currencyError) {
          if (currencyError.code !== "ER_NO_SUCH_TABLE") {
            throw currencyError;
          }
        }
        const brand = [
          { name: "Apple", country: "USA"},
          { name: "Samsung", country: "South Korea"},
          { name: "Dell", country: "USA"},
          { name: "HP", country: "USA"},
          { name: "Lenovo", country: "China"},
          { name: "Asus", country: "Taiwan"},
          { name: "Acer", country: "Taiwan"},
          { name: "Microsoft", country: "USA"},
        ]
        res.json({ 
            category,
            role,
            supplier,
            expense_type,
            currency,
            brand,
            purchase_status,
         });
    } catch (error) {
        logError("config.getlist", error, res);
    }
};
