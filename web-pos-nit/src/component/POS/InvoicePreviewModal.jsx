import { Button, message, Modal, Select, Tooltip } from "antd";
import {
  MdClose,
  MdContentCopy,
  MdDownload,
  MdPrint,
  MdShare,
} from "react-icons/md";
import InvoicePrint from "./InvoicePrint";
import style from "./InvoicePreviewModal.module.css";

function InvoicePreviewModal({
  open,
  invoice,
  onClose,
  onPrint,
  exchangeRate,
  khrSymbol,
}) {
  const invoiceText = invoice
    ? [
        `Invoice: ${invoice.order_no}`,
        `Customer: ${invoice.customer_name || "Walk-in guest"}`,
        ...invoice.cart_list.map(
          (item) => `${item.name} x ${item.quantity}: $${Number(item.total).toFixed(2)}`
        ),
        `Total: $${Number(invoice.total).toFixed(2)}`,
      ].join("\n")
    : "";

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(invoiceText);
      message.success("Invoice details copied.");
    } catch (error) {
      message.error("Could not copy invoice details.");
    }
  };

  const handlePrepareAttachment = async () => {
    if (!navigator.share) {
      message.info("Sharing is not supported in this browser.");
      return;
    }

    try {
      await navigator.share({
        title: `Invoice ${invoice.order_no}`,
        text: invoiceText,
      });
    } catch (error) {
      if (error.name !== "AbortError") {
        message.error("Could not prepare the invoice attachment.");
      }
    }
  };

  return (
    <Modal
      open={open}
      onCancel={onClose}
      footer={null}
      width={720}
      centered
      destroyOnHidden
      className={style.invoicePreviewModal}
      rootClassName={style.invoicePreviewModalRoot}
      title={<span>វិក្កយបត្រ A5 / A5 Invoice</span>}
      closeIcon={<MdClose aria-label="Close invoice preview" />}
    >
      {invoice && (
        <>
          <div className={style.previewCanvas}>
            <InvoicePrint
              format="a5"
              cart_list={invoice.cart_list}
              order_no={invoice.order_no}
              created_at={invoice.created_at}
              cashier_name={invoice.cashier_name}
              customer_name={invoice.customer_name}
              discount_amount={invoice.discount_amount}
              payment_method={invoice.payment_method}
              paid_amount={invoice.paid_amount}
              change_amount={invoice.change_amount}
              exchange_rate={exchangeRate}
              khr_symbol={khrSymbol}
              remark={invoice.remark}
            />
          </div>

          <div className={style.previewActions}>
            <div className={style.exportActions}>
              <Select
                aria-label="Invoice export format"
                value="PDF"
                options={[{ label: "PDF", value: "PDF" }]}
                className={style.formatSelect}
              />
              <Tooltip title="Print or save as PDF">
                <Button
                  aria-label="Download invoice PDF"
                  icon={<MdDownload />}
                  onClick={onPrint}
                />
              </Tooltip>
              <Tooltip title="Copy invoice details">
                <Button
                  aria-label="Copy invoice details"
                  icon={<MdContentCopy />}
                  onClick={handleCopy}
                />
              </Tooltip>
            </div>
            <Button
              type="primary"
              className={style.prepareBtn}
              icon={<MdShare />}
              onClick={handlePrepareAttachment}
            >
              Prepare attachment
            </Button>
          </div>

          <div className={style.footerActions}>
            <Button className={style.closeBtn} onClick={onClose}>បិទ / Close</Button>
            <Button
              type="primary"
              className={style.printBtn}
              icon={<MdPrint />}
              onClick={onPrint}
            >
              បោះពុម្ព A5 / Print
            </Button>
          </div>
        </>
      )}
    </Modal>
  );
}

export default InvoicePreviewModal;
