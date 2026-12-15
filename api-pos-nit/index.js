const express = require('express');
const cors = require('cors');
const fs = require('fs');
const path = require('path');
const app = express();
const envPath = path.join(__dirname, ".env");
if (fs.existsSync(envPath)) {
    process.loadEnvFile(envPath);
}
const { config } = require("./src/util/config");


app.use(express.json());
app.use(express.urlencoded({ extended: false }));
app.use(cors({ origin: '*' }));
app.use("/uploads/products", express.static(config.Image_path));
app.use("/uploads", express.static(path.join(__dirname, "uploads")));

app.get("/", (req, res) => {
    const list = [
        {  id: 1, name: 'Item 1',},
        {  id: 2, name: 'Item 2',},
        
    ];
    res.json({
        list,
    });
});

app.get("/api/home", (req, res) => {
    const data = [
        {  
          title : "Customer",
          obj:{
            total : 100,
            total_m : 50,
            total_f : 50,

          }

        },
        {  
          title : "Sale",
          obj:{
            total : 1000,
            due : 100,
          }
          
        },
        {  
          title : "Expense",
          obj:{
            total : 1000,
            due : 100,
          }
          
        },
        {  
          title : "Employee",
          obj:{
            total : 1000,
            due : 100,
          }
          
        },
        {  
          title : "Purchase",
          obj:{
            total : 1000,
            due : 100,
          }
          
        },
    ];
    res.json({
        list: data,
    });
});

require("./src/route/category.route")(app);
require("./src/route/auth.route")(app);
require("./src/route/role.route")(app);
require("./src/route/role_permission.route")(app);
require("./src/route/supplier.route")(app);
require("./src/route/config.route")(app);
require("./src/route/product.route")(app);
require("./src/route/customer.route")(app);
require("./src/route/order.route")(app);
require("./src/route/expanse.route")(app);
require("./src/route/employee.route")(app);
require("./src/route/payroll.route")(app);
require("./src/route/dashboard.route")(app);
require("./src/route/purchase.route")(app);
require("./src/route/purchase_return.route")(app);
require("./src/route/currency.route")(app);
require("./src/route/branch.route")(app);
require("./src/route/product_package.route")(app);
require("./src/route/stock_management.route")(app);
require("./src/route/stock_transfer.route")(app);
require("./src/route/notification.route")(app);
require("./src/route/system_settings.route")(app);
require("./src/route/crm.route")(app);
require("./src/route/telegram.route")(app);
require("./src/route/warranty.route")(app);

const { sendUnpaidOrderReminders } = require("./src/util/telegram");
setInterval(() => {
    sendUnpaidOrderReminders().catch((error) => {
        console.error(
            "Unpaid-order Telegram reminder cycle failed.",
            error.code || error.name || "UNKNOWN"
        );
    });
}, 60000);


const PORT = 8081;
app.listen(PORT, () => {
    console.log("http://localhost:" + PORT);
});
 