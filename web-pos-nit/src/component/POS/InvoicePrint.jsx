import { useMemo } from "react";
import "./InvoicePrint.css";

const formatAmount = (value) => {
  const amount = Number(value);
  return `$${Number.isFinite(amount) ? amount.toFixed(2) : "0.00"}`;
};

const formatDate = (value) => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return `${date.toLocaleDateString()} ${date.toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
  })}`;
};

function InvoicePrint({
  format = "a5",
  cart_list = [],
  order_no = "",
  created_at = new Date(),
  cashier_name = "",
  customer_name = "",
  discount_amount,
  payment_method = "",
  paid_amount = 0,
  change_amount = 0,
  tax_amount = 0,
  exchange_rate = 4100,
  khr_symbol = "៛",
  remark = "",
}) {
  const isA4 = format === "a4";

  const totals = useMemo(() => {
    const items = Array.isArray(cart_list) ? cart_list : [];
    return items.reduce(
      (acc, item) => {
        const qty = Number(item.quantity ?? item.qty ?? 0);
        const price = Number(item.price ?? 0);
        const lineAmount = Number.isFinite(Number(item.total))
          ? Number(item.total)
          : price * (1 - Number(item.discount ?? 0) / 100) * qty;

        if (Number.isFinite(qty) && qty > 0 && Number.isFinite(price)) {
          acc.qty += qty;
          acc.subtotalCents += Math.round(price * 100) * qty;
          acc.amountCents += Math.round(lineAmount * 100);
        }
        return acc;
      },
      { qty: 0, subtotalCents: 0, amountCents: 0 }
    );
  }, [cart_list]);

  const subtotal = totals.subtotalCents / 100;
  const discount = Number.isFinite(Number(discount_amount))
    ? Number(discount_amount)
    : (totals.subtotalCents - totals.amountCents) / 100;
  const tax = Number.isFinite(Number(tax_amount)) ? Number(tax_amount) : 0;
  const grandTotal = totals.amountCents / 100 + tax;
  const paid = Number.isFinite(Number(paid_amount)) ? Number(paid_amount) : 0;
  const change = Number.isFinite(Number(change_amount))
    ? Number(change_amount)
    : Math.max(0, paid - grandTotal);
  const safeRate =
    Number.isFinite(Number(exchange_rate)) && Number(exchange_rate) > 0
      ? Number(exchange_rate)
      : 4100;
  const grandTotalKhr = Math.round(grandTotal * safeRate);

  return (
    <section
      className={`invoice-print-root ${isA4 ? "invoice-a4" : "invoice-a5"}`}
      aria-label={`Sales invoice (${format.toUpperCase()})`}
    >
      <style>
        {`@page { size: ${isA4 ? "A4 portrait" : "A5 portrait"}; margin: ${isA4 ? "12mm" : "8mm"}; }`}
      </style>
      <div className="invoice-sheet">
        <header className="invoice-header">
          <div>
            <h1 className="invoice-brand">NACHAK TECH</h1>
            <p className="invoice-subtitle">Official Sales Invoice ({format.toUpperCase()})</p>
          </div>
          <div className="invoice-meta-box">
            <div>
              <span>Invoice No:</span>
              <strong>{order_no || "—"}</strong>
            </div>
            <div>
              <span>Date:</span>
              <strong>{formatDate(created_at)}</strong>
            </div>
            <div>
              <span>Customer:</span>
              <strong>{customer_name || "Walk-in guest"}</strong>
            </div>
            <div>
              <span>Cashier:</span>
              <strong>{cashier_name || "—"}</strong>
            </div>
          </div>
        </header>

        <table className="invoice-table">
          <thead>
            <tr>
              <th className="col-no">#</th>
              <th className="col-name">Item</th>
              <th className="col-qty">Qty</th>
              <th className="col-price">Price</th>
              <th className="col-disc">Disc %</th>
              <th className="col-total">Total</th>
            </tr>
          </thead>
          <tbody>
            {cart_list.map((item, index) => {
              const qty = Number(item.quantity ?? item.qty ?? 0);
              const price = Number(item.price ?? 0);
              const disc = Number(item.discount ?? 0);
              const amount = Number.isFinite(Number(item.total))
                ? Number(item.total)
                : price * (1 - disc / 100) * qty;

              return (
                <tr key={item.product_id ?? item.id ?? index}>
                  <td className="col-no">{index + 1}</td>
                  <td className="col-name">{item.name || "Item"}</td>
                  <td className="col-qty">{qty}</td>
                  <td className="col-price">{formatAmount(price)}</td>
                  <td className="col-disc">{disc > 0 ? `${disc.toFixed(0)}%` : "0%"}</td>
                  <td className="col-total">{formatAmount(amount)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>

        <div className="invoice-footer-grid">
          <div className="invoice-notes">
            <div>
              <strong>Payment Method:</strong> {payment_method || "—"}
            </div>
            <div>
              <strong>Exchange Rate:</strong> 1 USD = {safeRate.toLocaleString("en-US")} KHR
            </div>
            {remark && (
              <div>
                <strong>Note:</strong> {remark}
              </div>
            )}
          </div>

          <div className="invoice-summary">
            <div>
              <span>Subtotal ({totals.qty} items)</span>
              <strong>{formatAmount(subtotal)}</strong>
            </div>
            <div>
              <span>Discount</span>
              <strong>-{formatAmount(discount)}</strong>
            </div>
            <div>
              <span>Tax</span>
              <strong>{formatAmount(tax)}</strong>
            </div>
            <div className="invoice-grand-total">
              <span>Grand Total (USD)</span>
              <strong>{formatAmount(grandTotal)}</strong>
            </div>
            <div className="invoice-grand-khr">
              <span>Grand Total (KHR)</span>
              <strong>
                {khr_symbol} {grandTotalKhr.toLocaleString("en-US")}
              </strong>
            </div>
            <div>
              <span>Received</span>
              <strong>{formatAmount(paid)}</strong>
            </div>
            <div>
              <span>Change</span>
              <strong>{formatAmount(change)}</strong>
            </div>
          </div>
        </div>

        <footer className="invoice-thankyou">Thank you for your purchase!</footer>
      </div>
    </section>
  );
}

export default InvoicePrint;
