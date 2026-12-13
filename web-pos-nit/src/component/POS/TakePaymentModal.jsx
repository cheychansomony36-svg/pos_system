import { useEffect, useMemo, useState } from "react";
import { Button, Input, Modal, Select } from "antd";
import { MdAdd, MdDeleteOutline, MdPlayArrow } from "react-icons/md";
import style from "./TakePaymentModal.module.css";

const PAYMENT_METHODS = [
  {
    key: "ABA Bank",
    label: "ABA Bank",
    icon: (
      <span className={`${style.methodBadge} ${style.badgeAba}`} aria-hidden="true">
        ABA
      </span>
    ),
  },
  {
    key: "Acleda Bank",
    label: "Acleda Bank",
    icon: (
      <span className={`${style.methodBadge} ${style.badgeAcleda}`} aria-hidden="true">
        <svg viewBox="0 0 24 24" width="14" height="14" fill="none">
          <path
            d="M4 15.5C7.5 14 10.5 10.5 12 5c1.5 5.5 4.5 9 8 10.5-3.2.2-5.7 1.3-8 3.5-2.3-2.2-4.8-3.3-8-3.5Z"
            fill="#eab308"
          />
        </svg>
      </span>
    ),
  },
  {
    key: "Cash",
    label: "Cash",
    icon: (
      <span className={`${style.methodBadge} ${style.badgeCash}`} aria-hidden="true">
        ៛
      </span>
    ),
  },
  {
    key: "Wing Bank",
    label: "Wing Bank",
    icon: (
      <span className={`${style.methodBadge} ${style.badgeWing}`} aria-hidden="true">
        Wing
      </span>
    ),
  },
];

const parseAmount = (value) => {
  const num = Number(value);
  return Number.isFinite(num) && num > 0 ? num : 0;
};

const formatUsd = (amount) => `$${Number(amount || 0).toFixed(2)}`;

const formatKhr = (amount, symbol = "៛") =>
  `${symbol} ${Math.round(Number(amount || 0)).toLocaleString("en-US")}`;

let nextRowId = 1;
const createPaymentRow = (method = "ABA Bank", currency = "USD", amount = 0) => ({
  id: nextRowId++,
  method,
  currency,
  amountText:
    amount > 0
      ? currency === "KHR"
        ? String(Math.round(amount))
        : amount.toFixed(2)
      : "0.00",
});

function TakePaymentModal({
  open,
  onCancel,
  onConfirm,
  submitting = false,
  submittingFormat = null,
  customerName = "Walk-in guest",
  items = [],
  totalQuantity = 0,
  subtotalCents = 0,
  discountCents = 0,
  taxCents = 0,
  totalCents = 0,
  exchangeRate = 4100,
  khrSymbol = "៛",
  initialMethod = "ABA Bank",
}) {
  const safeRate =
    Number.isFinite(Number(exchangeRate)) && Number(exchangeRate) > 0
      ? Number(exchangeRate)
      : 4100;
  const amountDueUsd = Math.max(0, totalCents) / 100;
  const amountDueKhr = Math.round(amountDueUsd * safeRate);

  const [breakdownOpen, setBreakdownOpen] = useState(false);
  const [payments, setPayments] = useState(() => [
    createPaymentRow(initialMethod || "ABA Bank", "USD", amountDueUsd),
  ]);

  useEffect(() => {
    if (!open) return;
    const method = PAYMENT_METHODS.some((m) => m.key === initialMethod)
      ? initialMethod
      : "ABA Bank";
    setPayments([createPaymentRow(method, "USD", amountDueUsd)]);
    setBreakdownOpen(false);
  }, [open, initialMethod, amountDueUsd]);

  const totals = useMemo(() => {
    let receivedUsdRaw = 0;
    let receivedKhrRaw = 0;

    for (const row of payments) {
      const value = parseAmount(row.amountText);
      if (row.currency === "KHR") {
        receivedKhrRaw += value;
        receivedUsdRaw += value / safeRate;
      } else {
        receivedUsdRaw += value;
        receivedKhrRaw += value * safeRate;
      }
    }

    const receivedCents = Math.round(receivedUsdRaw * 100);
    const receivedUsd = receivedCents / 100;
    const receivedKhr = Math.round(receivedKhrRaw);

    const remainingCents = Math.max(0, totalCents - receivedCents);
    const remainingUsd = remainingCents / 100;
    const remainingKhr = Math.max(0, amountDueKhr - receivedKhr);

    const changeCents = Math.max(0, receivedCents - totalCents);
    const changeUsd = changeCents / 100;
    const changeKhr = changeCents > 0 ? Math.max(0, receivedKhr - amountDueKhr) : 0;

    return {
      receivedUsd,
      receivedKhr,
      remainingUsd,
      remainingKhr,
      changeUsd,
      changeKhr,
    };
  }, [payments, safeRate, totalCents, amountDueKhr]);

  const updateRow = (id, patch) => {
    setPayments((prev) =>
      prev.map((row) => (row.id === id ? { ...row, ...patch } : row))
    );
  };

  const handleCurrencyChange = (row, nextCurrency) => {
    if (row.currency === nextCurrency) return;
    const currentVal = parseAmount(row.amountText);
    let nextText = nextCurrency === "KHR" ? "0" : "0.00";
    if (currentVal > 0) {
      nextText =
        nextCurrency === "KHR"
          ? String(Math.round(currentVal * safeRate))
          : (currentVal / safeRate).toFixed(2);
    }
    updateRow(row.id, { currency: nextCurrency, amountText: nextText });
  };

  const handleRemoveRow = (id) => {
    setPayments((prev) => {
      if (prev.length <= 1) {
        return prev.map((row) => ({
          ...row,
          amountText: row.currency === "KHR" ? "0" : "0.00",
        }));
      }
      return prev.filter((row) => row.id !== id);
    });
  };

  const handleAddSplitPayment = () => {
    const usedMethods = new Set(payments.map((row) => row.method));
    const nextMethod =
      PAYMENT_METHODS.find((m) => !usedMethods.has(m.key))?.key || "Cash";
    setPayments((prev) => [
      ...prev,
      createPaymentRow(nextMethod, "USD", totals.remainingUsd),
    ]);
  };

  const handleConfirm = (printFormat) => {
    const activeLines = payments
      .map((row) => {
        const raw = parseAmount(row.amountText);
        const usdAmount = row.currency === "KHR" ? raw / safeRate : raw;
        return {
          method: row.method,
          currency: row.currency,
          amount: raw,
          usdAmount,
        };
      })
      .filter((line) => line.amount > 0);

    const methodList = activeLines.length
      ? Array.from(new Set(activeLines.map((line) => line.method)))
      : [payments[0]?.method || "Cash"];

    onConfirm({
      printFormat,
      paymentMethod: methodList.join(" + "),
      paidAmountUsd: Number(totals.receivedUsd.toFixed(2)),
      changeAmountUsd: Number(totals.changeUsd.toFixed(2)),
      paymentLines: activeLines,
    });
  };

  return (
    <Modal
      open={open}
      onCancel={submitting ? undefined : onCancel}
      footer={null}
      width={472}
      centered
      destroyOnHidden
      maskClosable={!submitting}
      closable={!submitting}
      className={style.takePaymentModal}
      title={<span className={style.modalTitle}>Take payment</span>}
    >
      <div className={style.subHeader}>
        <span className={style.customerLabel}>{customerName || "Walk-in guest"}</span>
        <span className={style.itemCountLabel}>{totalQuantity} items</span>
      </div>

      <div className={style.summaryCard}>
        <div className={style.summaryHead}>
          <span />
          <span>USD</span>
          <span>Riel (KHR)</span>
        </div>

        <div className={`${style.summaryRow} ${style.rowDue}`}>
          <span>Amount due</span>
          <strong>{formatUsd(amountDueUsd)}</strong>
          <strong>{formatKhr(amountDueKhr, khrSymbol)}</strong>
        </div>

        <div className={style.summaryRow}>
          <span>Received</span>
          <span>{formatUsd(totals.receivedUsd)}</span>
          <span>{formatKhr(totals.receivedKhr, khrSymbol)}</span>
        </div>

        <div className={`${style.summaryRow} ${style.rowRemaining}`}>
          <span>Remaining</span>
          <span>{formatUsd(totals.remainingUsd)}</span>
          <span>{formatKhr(totals.remainingKhr, khrSymbol)}</span>
        </div>

        <div className={style.summaryDivider} />

        <div className={`${style.summaryRow} ${style.rowChange}`}>
          <strong>Change</strong>
          <strong>{formatUsd(totals.changeUsd)}</strong>
          <strong>{formatKhr(totals.changeKhr, khrSymbol)}</strong>
        </div>

        <div className={style.summaryDivider} />

        <div className={style.exchangeRateLine}>
          Exchange rate: 1 USD = {safeRate.toLocaleString("en-US")} KHR
        </div>
      </div>

      <div className={style.breakdownSection}>
        <button
          type="button"
          className={style.breakdownToggle}
          onClick={() => setBreakdownOpen((prev) => !prev)}
          aria-expanded={breakdownOpen}
        >
          <MdPlayArrow
            className={`${style.breakdownChevron} ${breakdownOpen ? style.breakdownChevronOpen : ""}`}
            aria-hidden="true"
          />
          <span>Order breakdown</span>
        </button>

        {breakdownOpen && (
          <div className={style.breakdownPanel}>
            {items.map((item, idx) => (
              <div key={item.product_id ?? idx} className={style.breakdownItem}>
                <span>
                  {item.name} × {item.quantity}
                </span>
                <strong>{formatUsd(item.total)}</strong>
              </div>
            ))}
            <div className={style.breakdownTotals}>
              <div>
                <span>Subtotal</span>
                <span>{formatUsd(subtotalCents / 100)}</span>
              </div>
              {discountCents > 0 && (
                <div className={style.breakdownDiscount}>
                  <span>Discount</span>
                  <span>-{formatUsd(discountCents / 100)}</span>
                </div>
              )}
              {taxCents > 0 && (
                <div>
                  <span>Tax</span>
                  <span>{formatUsd(taxCents / 100)}</span>
                </div>
              )}
              <div className={style.breakdownGrand}>
                <strong>Total</strong>
                <strong>{formatUsd(amountDueUsd)}</strong>
              </div>
            </div>
          </div>
        )}
      </div>

      <div className={style.paymentRows}>
        {payments.map((row, index) => (
          <div key={row.id} className={style.paymentCard}>
            <div className={style.paymentLabel}>
              {index === 0 ? "Payment method" : `Split payment #${index + 1}`}
            </div>

            <div className={style.methodGrid}>
              {PAYMENT_METHODS.map((method) => {
                const isSelected = row.method === method.key;
                return (
                  <button
                    key={method.key}
                    type="button"
                    className={`${style.methodButton} ${isSelected ? style.methodButtonActive : ""}`}
                    onClick={() => updateRow(row.id, { method: method.key })}
                  >
                    {method.icon}
                    <span>{method.label}</span>
                  </button>
                );
              })}
            </div>

            <div className={style.amountRow}>
              <Input
                type="number"
                min="0"
                step={row.currency === "KHR" ? "100" : "0.01"}
                value={row.amountText}
                aria-label="Payment amount"
                className={style.amountInput}
                onFocus={(event) => event.target.select()}
                onChange={(event) =>
                  updateRow(row.id, { amountText: event.target.value })
                }
              />

              <Select
                value={row.currency}
                className={style.currencySelect}
                aria-label="Payment currency"
                onChange={(nextCurrency) => handleCurrencyChange(row, nextCurrency)}
                options={[
                  { label: "USD", value: "USD" },
                  { label: "KHR", value: "KHR" },
                ]}
              />

              <button
                type="button"
                className={style.deleteRowButton}
                aria-label={
                  payments.length > 1
                    ? "Remove split payment"
                    : "Clear payment amount"
                }
                title={
                  payments.length > 1
                    ? "Remove split payment"
                    : "Reset amount"
                }
                onClick={() => handleRemoveRow(row.id)}
              >
                <MdDeleteOutline />
              </button>
            </div>
          </div>
        ))}
      </div>

      <button
        type="button"
        className={style.addSplitButton}
        onClick={handleAddSplitPayment}
        disabled={submitting}
      >
        <MdAdd aria-hidden="true" />
        <span>Add split payment</span>
      </button>

      <div className={style.actionButtons}>
        <Button
          className={style.secondaryPayButton}
          loading={submitting && submittingFormat === "a4"}
          disabled={submitting}
          onClick={() => handleConfirm("a4")}
        >
          Pay + A4 invoice
        </Button>
        <Button
          type="primary"
          className={style.primaryPayButton}
          loading={submitting && submittingFormat === "a5"}
          disabled={submitting}
          onClick={() => handleConfirm("a5")}
        >
          Pay + A5 invoice
        </Button>
        <Button
          className={style.secondaryPayButton}
          loading={submitting && submittingFormat === "80mm"}
          disabled={submitting}
          onClick={() => handleConfirm("80mm")}
        >
          Pay + receipt 80mm
        </Button>
      </div>
    </Modal>
  );
}

export default TakePaymentModal;
