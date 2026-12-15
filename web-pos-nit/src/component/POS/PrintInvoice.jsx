import React from "react";
import Logo from "../../assets/logo-nit.png";

const formatAmount = (value) => {
  const amount = Number(value);
  return Number.isFinite(amount) ? amount.toFixed(2) : "0.00";
};

const summaryRowStyle = {
  display: "flex",
  justifyContent: "space-between",
  padding: "2px 0",
  borderBottom: "1px dashed #999",
};

const PrintInvoice = React.forwardRef(
  (
    {
      cart_list = [],
      total_qty = 0,
      sub_total = 0,
      discount = 0,
      total = 0,
      order_no = "INV001",
      created_at = new Date(),
      customer_name = "",
      payment_method = "",
      paid_amount = 0,
      change_amount = 0,
      remark = "",
    },
    ref
  ) => {
    const date = new Date(created_at);
    const dateText = Number.isNaN(date.getTime())
      ? ""
      : `${String(date.getDate()).padStart(2, "0")}/${String(
          date.getMonth() + 1
        ).padStart(2, "0")}/${date.getFullYear()} ${date
          .toLocaleTimeString("en-US", {
            hour: "numeric",
            minute: "2-digit",
            second: "2-digit",
          })
          .toUpperCase()}`;
    const headerCellStyle = {
      padding: "2px 1px",
      borderTop: "1px solid #333",
      borderBottom: "1px solid #333",
      textAlign: "right",
      whiteSpace: "nowrap",
    };
    const itemCellStyle = {
      padding: "2px 1px",
      borderBottom: "1px dashed #999",
      textAlign: "right",
      verticalAlign: "top",
      whiteSpace: "nowrap",
    };

    return (
      <div
        ref={ref}
        style={{
          width: "58mm",
          boxSizing: "border-box",
          margin: "0",
          padding: "2mm 1.5mm 3mm",
          fontFamily: "'Courier New', monospace",
          fontSize: "7px",
          color: "#111",
          backgroundColor: "#fff",
          lineHeight: 1.18,
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "flex-start",
            gap: "2mm",
            paddingBottom: "1.5mm",
            borderBottom: "1px solid #111",
          }}
        >
          <img
            src={Logo}
            alt="NIT logo"
            style={{
              display: "block",
              flex: "0 0 9mm",
              width: "9mm",
              height: "9mm",
              objectFit: "contain",
              borderRadius: "50%",
            }}
          />
          <div style={{ textAlign: "left" }}>
            <h2
              style={{
                fontSize: "8px",
                letterSpacing: "0.2px",
                margin: "0 0 1px",
                whiteSpace: "nowrap",
              }}
            >
              NIT COMPUTER SHOP
            </h2>
            <div style={{ fontSize: "6.5px" }}>Address : TK</div>
          </div>
        </div>
        <div
          style={{
            margin: "1mm 0",
            paddingBottom: "1mm",
            borderBottom: "1px dashed #555",
          }}
        >
          <div><b>Invoice:</b> {order_no}</div>
          <div>{dateText}</div>
          {customer_name && <div><b>Customer:</b> {customer_name}</div>}
        </div>
        <table
          style={{
            width: "100%",
            tableLayout: "fixed",
            borderCollapse: "collapse",
          }}
        >
          <colgroup>
            <col style={{ width: "32%" }} />
            <col style={{ width: "8%" }} />
            <col style={{ width: "20%" }} />
            <col style={{ width: "14%" }} />
            <col style={{ width: "26%" }} />
          </colgroup>
          <thead>
            <tr>
              <th style={{ ...headerCellStyle, textAlign: "left" }}>Item:</th>
              <th style={headerCellStyle}>Qty:</th>
              <th style={headerCellStyle}>Price:</th>
              <th style={headerCellStyle}>Dis(%):</th>
              <th style={headerCellStyle}>Total:</th>
            </tr>
          </thead>
          <tbody>
            {cart_list.map((item, index) => (
              <tr key={item.product_id ?? index}>
                <td
                  style={{
                    ...itemCellStyle,
                    textAlign: "left",
                    overflowWrap: "anywhere",
                  }}
                >
                  {item.name}
                </td>
                <td style={itemCellStyle}>{item.quantity}</td>
                <td style={itemCellStyle}>${formatAmount(item.price)}</td>
                <td style={itemCellStyle}>{formatAmount(item.discount)}</td>
                <td style={itemCellStyle}>${formatAmount(item.total)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <div
          style={{
            marginTop: "2mm",
            borderTop: "1px dashed #555",
            paddingTop: "1mm",
          }}
        >
          <div style={summaryRowStyle}>
            <span>Total Qty</span>
            <span>{total_qty} PCS</span>
          </div>
          <div style={summaryRowStyle}>
            <span>Sub total</span>
            <span>${formatAmount(sub_total)}</span>
          </div>
          <div style={summaryRowStyle}>
            <span>Discount</span>
            <span>${formatAmount(discount)}</span>
          </div>
          <div
            style={{
              ...summaryRowStyle,
              fontWeight: "bold",
              borderTop: "1px dashed #555",
              borderBottom: "none",
              marginTop: "1mm",
              paddingTop: "2mm",
            }}
          >
            <span>Total</span>
            <span>${formatAmount(total)}</span>
          </div>
          {payment_method && (
            <div style={summaryRowStyle}>
              <span>Payment</span>
              <span>{payment_method}</span>
            </div>
          )}
          {Number(paid_amount) > 0 && (
            <div style={summaryRowStyle}>
              <span>Cash</span>
              <span>${formatAmount(paid_amount)}</span>
            </div>
          )}
          {Number(paid_amount) > 0 && (
            <div style={summaryRowStyle}>
              <span>Change</span>
              <span>${formatAmount(change_amount)}</span>
            </div>
          )}
        </div>
        {remark && (
          <p style={{ margin: "8px 0 0" }}>
            <b>Remark:</b> {remark}
          </p>
        )}
        <p style={{ textAlign: "center", margin: "8px 0 0", fontSize: "7px" }}>
          Thank you for your purchase!
        </p>
      </div>
    );
  }
);

export default PrintInvoice;
