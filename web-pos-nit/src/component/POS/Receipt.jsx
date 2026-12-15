import { useMemo } from "react";
import "./Receipt.css";

const formatAmount = (value) => {
  const amount = Number(value);
  return `$${Number.isFinite(amount) ? amount.toFixed(2) : "0.00"}`;
};

const formatQuantity = (value) => {
  const quantity = Number(value);
  return Number.isFinite(quantity) ? String(quantity) : "0";
};

const formatDate = (value) => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";

  return `${date.toLocaleDateString()} ${date.toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
  })}`;
};

function Receipt({
  cart_list = [],
  order_no = "",
  created_at = new Date(),
  cashier_name = "",
  customer_name = "",
  customer_discount_type = "none",
  customer_discount_value = 0,
  customer_discount_amount = 0,
  discount_amount,
  payment_method = "",
  paid_amount = 0,
  tax_amount = 0,
  remark = "",
}) {
  const receipt = useMemo(() => {
    const items = Array.isArray(cart_list) ? cart_list : [];

    return items.reduce(
      (summary, item) => {
        const quantity = Number(item.quantity ?? item.qty ?? 0);
        const price = Number(item.price ?? 0);
        const lineAmount = Number.isFinite(Number(item.total))
          ? Number(item.total)
          : price *
            (1 - Number(item.discount ?? 0) / 100) *
            quantity;

        if (
          Number.isFinite(quantity) &&
          quantity > 0 &&
          Number.isFinite(price) &&
          price >= 0 &&
          Number.isFinite(lineAmount)
        ) {
          const grossCents = Math.round(price * 100) * quantity;
          const amountCents = Math.round(lineAmount * 100);
          summary.quantity += quantity;
          summary.subtotalCents += grossCents;
          summary.amountCents += amountCents;
        }

        return summary;
      },
      { quantity: 0, subtotalCents: 0, amountCents: 0 }
    );
  }, [cart_list]);

  const subtotal = receipt.subtotalCents / 100;
  const discount = Number.isFinite(Number(discount_amount))
    ? Number(discount_amount)
    : (receipt.subtotalCents - receipt.amountCents) / 100;
  const tax = Number.isFinite(Number(tax_amount)) ? Number(tax_amount) : 0;
  const grandTotal = receipt.amountCents / 100 + tax;
  const cashReceived = Number.isFinite(Number(paid_amount))
    ? Number(paid_amount)
    : 0;
  const change = Math.max(0, cashReceived - grandTotal);

  return (
    <section className="receipt-print-root" aria-label="Sales receipt">
      <div className="receipt">
        <header className="receipt-header">
          {/* <img className="receipt-logo" src={Logo} alt="POS System logo" /> */}
          <h1 className="h1">C|S</h1>
          {/* <p>Computer Shop</p> */}
        </header>

        <div className="receipt-meta">
          <div>
            <span>Receipt No.</span>
            <strong>{order_no || "—"}</strong>
          </div>
          <div>
            <span>Date:</span>
            <strong>{formatDate(created_at) || "—"}</strong>
          </div>
          <div>
            <span>Cashier:</span>
            <strong>{cashier_name || "—"}</strong>
          </div>
          {customer_name && (
            <div>
              <span>Customer:</span>
              <strong>{customer_name}</strong>
            </div>
          )}
        </div>

        <table className="receipt-items">
          <thead>
            <tr>
              <th className="receipt-product">Product Name:</th>
              <th className="receipt-qty">Qty:</th>
              <th className="receipt-price">Price:</th>
              <th className="receipt-amount">Amount:</th>
            </tr>
          </thead>
          <tbody>
            {cart_list.map((item, index) => {
              const quantity = Number(item.quantity ?? item.qty ?? 0);
              const price = Number(item.price ?? 0);
              const amount = Number.isFinite(Number(item.total))
                ? Number(item.total)
                : price *
                  (1 - Number(item.discount ?? 0) / 100) *
                  quantity;

              return (
                <tr key={item.product_id ?? item.id ?? index}>
                  <td className="receipt-product">
                    <div>{item.name || "Item"}</div>
                  </td>
                  <td className="receipt-qty">{formatQuantity(quantity)}</td>
                  <td className="receipt-price">{formatAmount(price)}</td>
                  <td className="receipt-amount">{formatAmount(amount)}</td>
                </tr>
              );
            })}
            {!cart_list.length && (
              <tr>
                <td colSpan="4" className="receipt-empty">
                  No items
                </td>
              </tr>
            )}
          </tbody>
        </table>

        <section className="receipt-summary" aria-label="Payment summary">
          <div>
            <span>Subtotal</span>
            <strong>{formatAmount(subtotal)}</strong>
          </div>
          <div>
            <span>Total Qty</span>
            <strong>{formatQuantity(receipt.quantity)}</strong>
          </div>
          <div>
            <span>Discount</span>
            <strong>-{formatAmount(discount)}</strong>
          </div>
          {customer_discount_type === "percentage" && Number(customer_discount_value) > 0 && (
            <div>
              <span>Customer Discount ({Number(customer_discount_value).toFixed(2)}%)</span>
            </div>
          )}
          {customer_discount_type === "fixed" && Number(customer_discount_amount) > 0 && (
            <div>
              <span>Customer Fixed Discount</span>
              <strong>-{formatAmount(customer_discount_amount)}</strong>
            </div>
          )}
          <div>
            <span>Tax</span>
            <strong>{formatAmount(tax)}</strong>
          </div>
          <div className="receipt-grand-total">
            <span>Grand Total</span>
            <strong>{formatAmount(grandTotal)}</strong>
          </div>
          <div>
            <span>Cash Received</span>
            <strong>{formatAmount(cashReceived)}</strong>
          </div>
          <div>
            <span>Change</span>
            <strong>{formatAmount(change)}</strong>
          </div>
          <div>
            <span>Payment Method</span>
            <strong>{payment_method || "—"}</strong>
          </div>
        </section>

        {remark && (
          <p className="receipt-remark">
            <strong>Note:</strong> {remark}
          </p>
        )}
        <footer className="receipt-footer">Thank you for your purchase!</footer>
      </div>
    </section>
  );
}

export default Receipt;
