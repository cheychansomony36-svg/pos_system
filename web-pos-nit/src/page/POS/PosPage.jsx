import { useCallback, useEffect, useState } from "react";
import {
  Button,
  Input,
  message,
  Modal,
  Row,
  Select,
  Space,
  Col,
  Empty,
} from "antd";
import { MdDelete, MdPrint } from "react-icons/md";
import MainPage from "../../component/layout/MainPage";
import { configStore } from "../../store/configStore";
import { request } from "../../util/helper";
import ProductItem from "../../component/POS/ProductItem";
import BillItem from "./BillItem";
import style from "./PosPage.module.css";
import Receipt from "../../component/POS/Receipt";
import { getProfile } from "../../store/profile.store";

const fetchProducts = async () => {
  const res = await request("product", "get");
  if (!res || res.error) {
    message.error(res?.error || "Could not load products.");
    return null;
  }
  return Array.isArray(res?.list) ? res.list : null;
};

const fetchCustomers = async () => {
  const res = await request("customer", "get");
  if (!res || res.error) {
    message.error(res?.error || "Could not load customers.");
    return null;
  }
  return Array.isArray(res?.list) ? res.list : null;
};

const getEffectiveDiscount = (productDiscount, customerDiscountType, customerDiscountValue) => {
  const discount = Number(productDiscount ?? 0);
  return customerDiscountType === "percentage"
    ? Math.min(100, Math.max(0, discount + customerDiscountValue))
    : Math.min(100, Math.max(0, discount));
};

function PosPage({ salesChannel = "pos" }) {
  const config = configStore((state) => state.config);
  const baseUrl = configStore((state) => state.baseUrl);
  const setConfig = configStore((state) => state.setConfig);
  const [state, setState] = useState({
    cart_list: [],
    // total: 0,
  });
  const [list, setList] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [customersLoading, setCustomersLoading] = useState(true);
  const [customerId, setCustomerId] = useState(null);
  const [paymentMethod, setPaymentMethod] = useState(null);
  const [remark, setRemark] = useState("");
  const [searchText, setSearchText] = useState("");
  const [selectedCategoryId, setSelectedCategoryId] = useState(null);
  const [selectedBrand, setSelectedBrand] = useState(null);
  const [appliedFilters, setAppliedFilters] = useState({
    searchText: "",
    categoryId: null,
    brand: null,
  });
  const [paidAmount, setPaidAmount] = useState(0);
  const [autoPrintInvoice, setAutoPrintInvoice] = useState(null);
  useEffect(() => {
    let active = true;

    Promise.all([
      fetchProducts(),
      fetchCustomers(),
      request("config", "get"),
    ]).then(([products, customers, configResponse]) => {
        if (!active) return;
        if (products) setList(products);
        if (customers) setCustomers(customers);
        setCustomersLoading(false);
        if (configResponse && !configResponse.error) {
          setConfig(configResponse);
        }
      });

    return () => {
      active = false;
    };
  }, [setConfig]);

  const term = appliedFilters.searchText.trim().toLowerCase();
  const filteredProducts = list.filter((product) => {
    const matchesSearch =
      !term ||
      [
        product.name,
        product.barcode,
        product.Description,
        product.category_name,
        product.brand,
        product.status === 1 ? "Active" : "Inactive",
      ].some((value) => String(value ?? "").toLowerCase().includes(term));
    const matchesCategory =
      appliedFilters.categoryId === null ||
      Number(product.category_id) === appliedFilters.categoryId;
    const matchesBrand =
      !appliedFilters.brand ||
      String(product.brand ?? "").toLowerCase() ===
        appliedFilters.brand.toLowerCase();
    return matchesSearch && matchesCategory && matchesBrand;
  });

  const applyFilters = () => {
    setAppliedFilters({
      searchText,
      categoryId: selectedCategoryId,
      brand: selectedBrand,
    });
  };

  const handleAdd = (item) => {
    const stockQuantity = Number(item.qty);
    if (!Number.isFinite(stockQuantity) || stockQuantity <= 0) return;

    setState((pre) => {
      const existingItem = pre.cart_list.find((cartItem) => cartItem.id === item.id);
      if (existingItem && existingItem.cart_qty >= stockQuantity) return pre;

      const cart_list = existingItem
        ? pre.cart_list.map((cartItem) =>
            cartItem.id === item.id
              ? { ...cartItem, cart_qty: cartItem.cart_qty + 1 }
              : cartItem
          )
        : [...pre.cart_list, { ...item, cart_qty: 1 }];

      return { ...pre, cart_list };
    });
  }

  const changeCartQty = (itemId, change) => {
    setState((pre) => ({
      ...pre,
      cart_list: pre.cart_list
        .map((item) => {
          if (item.id !== itemId) return item;

          const nextQuantity = item.cart_qty + change;
          const stockQuantity = Number(item.qty);
          if (
            change > 0 &&
            (!Number.isFinite(stockQuantity) || nextQuantity > stockQuantity)
          ) {
            return item;
          }
          return { ...item, cart_qty: nextQuantity };
        })
        .filter((item) => item.cart_qty > 0),
    }));
  };

  const removeCartItem = (itemId) => {
    setState((pre) => ({
      ...pre,
      cart_list: pre.cart_list.filter((item) => item.id !== itemId),
    }));
  };

  const clearCart = () => {
    if (!state.cart_list.length) return;

    Modal.confirm({
      title: "Clear cart?",
      content: "Remove all items from the cart?",
      okText: "Clear",
      cancelText: "Cancel",
      okButtonProps: { danger: true },
      onOk: () => setState((pre) => ({ ...pre, cart_list: [] })),
    });
  };

  const selectedCustomer = customers.find(
    (customer) => Number(customer.id) === Number(customerId)
  );
  const customerDiscountType = String(selectedCustomer?.discount_type ?? "none").toLowerCase();
  const customerDiscountValue = Number(selectedCustomer?.discount_value) || 0;
  const cartSummary = state.cart_list.reduce(
    (summary, item) => {
      const quantity = Number(item.cart_qty);
      if (Number.isFinite(quantity) && quantity > 0) {
        summary.quantity += quantity;
      }

      const price = Number(item.price);
      const discount = getEffectiveDiscount(
        item.discount,
        customerDiscountType,
        customerDiscountValue
      );
      if (
        Number.isFinite(quantity) &&
        quantity > 0 &&
        Number.isFinite(price) &&
        price >= 0 &&
        Number.isFinite(discount) &&
        discount >= 0
      ) {
        const unitPrice = Number((price * (1 - discount / 100)).toFixed(2));
        const originalCents = Math.round(price * 100);
        const unitCents = Math.round(unitPrice * 100);
        summary.grossCents += originalCents * quantity;
        summary.subtotalCents += unitCents * quantity;
        summary.savingsCents += (originalCents - unitCents) * quantity;
      }

      return summary;
    },
    {
      quantity: 0,
      grossCents: 0,
      subtotalCents: 0,
      savingsCents: 0,
      fixedDiscountCents: 0,
    }
  );
  const fixedDiscountCents = customerDiscountType === "fixed"
    ? Math.round(Math.min(
        Math.max(0, customerDiscountValue) * 100,
        Math.max(0, cartSummary.subtotalCents)
      ))
    : 0;
  const finalTotalCents = Math.max(0, cartSummary.subtotalCents - fixedDiscountCents);
  cartSummary.fixedDiscountCents = fixedDiscountCents;
  const formatCurrency = (cents) => `$${(cents / 100).toFixed(2)}`;
  const invoiceItems = state.cart_list.map((item) => {
    const quantity = Number(item.cart_qty);
    const price = Number(item.price);
    const discount = getEffectiveDiscount(
      item.discount,
      customerDiscountType,
      customerDiscountValue
    );
    const unitPrice = Number((price * (1 - discount / 100)).toFixed(2));
    return {
      product_id: item.id,
      name: item.name,
      quantity,
      price,
      discount,
      total: Number((unitPrice * quantity).toFixed(2)),
    };
  });

  const handleClickOut = async () => {
    if (!state.cart_list.length) {
      message.warning("Add items to the cart before confirming the order.");
      return;
    }
    if (customerId === null) {
      message.warning("Select a customer before checkout.");
      return;
    }
    if (!paymentMethod) {
      message.warning("Select a payment method before checkout.");
      return;
    }

    const orderProducts = state.cart_list.map((item) => ({
      product_id: item.id,
      qty: Number(item.cart_qty),
    }));

    const totalAmount = finalTotalCents / 100;
    const res = await request("order", "post", {
      order: {
        sales_channel: salesChannel,
        customer_id: customerId,
        total_amount: totalAmount,
        paid_amount: Number(paidAmount) || 0,
        payment_method: paymentMethod,
        remark,
      },
      order_products: orderProducts,
    });

    if (!res || res === false || res.error) {
      message.error(res?.error || "Order was not completed.");
      return;
    }

    message.success(res.message || "Order created successfully.");
    if (salesChannel === "ecommerce") {
      if (res.telegram_status === "sent") {
        message.success("Telegram order confirmation sent.");
      } else if (res.telegram_status === "not_linked") {
        message.info("Order saved. Link this customer to the Telegram bot to send confirmations.");
      } else if (res.telegram_status === "failed") {
        message.warning("Order saved, but Telegram could not send the confirmation.");
      } else if (res.telegram_status === "not_configured") {
        message.warning("Order saved, but the Telegram bot is not configured.");
      } else if (res.telegram_status === "cooldown") {
        message.info("Order saved. Telegram confirmation was skipped by the customer cooldown.");
      }
    }
    const paidAmountValue = Number(paidAmount) || 0;
    const changeAmount = Math.max(0, paidAmountValue - totalAmount);
    setAutoPrintInvoice({
      cart_list: invoiceItems,
      total_qty: cartSummary.quantity,
      sub_total: cartSummary.grossCents / 100,
      discount: (cartSummary.savingsCents + fixedDiscountCents) / 100,
      total: finalTotalCents / 100,
      order_no: res.order?.order_no || "INV001",
      created_at: new Date(),
      cashier_name: res.order?.create_by || getProfile()?.name || "",
      customer_name: selectedCustomer?.name || "",
      customer_discount_type: customerDiscountType,
      customer_discount_value: customerDiscountValue,
      customer_discount_amount: fixedDiscountCents / 100,
      discount_amount: Number.isFinite(Number(res.order?.discount_amount))
        ? Number(res.order.discount_amount)
        : cartSummary.savingsCents / 100,
      payment_method: paymentMethod || "",
      paid_amount: paidAmountValue,
      change_amount: changeAmount,
      remark,
    });
    setState((pre) => ({ ...pre, cart_list: [] }));
    setPaidAmount(0);
    setCustomerId(null);
    setPaymentMethod(null);
    setRemark("");
    const updatedProducts = await fetchProducts();
    if (updatedProducts) setList(updatedProducts);
  };
  const handlePrintInvoice = useCallback(() => {
    window.print();
  }, []);

  useEffect(() => {
    if (autoPrintInvoice) {
      handlePrintInvoice();
    }
  }, [autoPrintInvoice, handlePrintInvoice]);

  useEffect(() => {
    const handleAfterPrint = () => setAutoPrintInvoice(null);
    window.addEventListener("afterprint", handleAfterPrint);
    return () => window.removeEventListener("afterprint", handleAfterPrint);
  }, []);

  return (
    <MainPage>
      <div className={style.printInvoice}>
        <Receipt
          cart_list={autoPrintInvoice?.cart_list ?? invoiceItems}
          order_no={autoPrintInvoice?.order_no}
          created_at={autoPrintInvoice?.created_at}
          cashier_name={autoPrintInvoice?.cashier_name ?? getProfile()?.name}
          customer_name={
            autoPrintInvoice?.customer_name ||
            customers.find(
              (customer) => Number(customer.id) === Number(customerId)
            )?.name ||
            ""
          }
          customer_discount_type={
            autoPrintInvoice?.customer_discount_type ?? customerDiscountType
          }
          customer_discount_value={
            autoPrintInvoice?.customer_discount_value ?? customerDiscountValue
          }
          customer_discount_amount={
            autoPrintInvoice?.customer_discount_amount ?? fixedDiscountCents / 100
          }
          payment_method={autoPrintInvoice?.payment_method ?? paymentMethod ?? ""}
          discount_amount={
            autoPrintInvoice?.discount_amount ??
            (cartSummary.savingsCents + fixedDiscountCents) / 100
          }
          paid_amount={
            autoPrintInvoice?.paid_amount ?? (Number(paidAmount) || 0)
          }
          remark={autoPrintInvoice?.remark ?? remark}
        />
      </div>
      <div className={style.mobileBillHeader}>
        <div className={style.billTitle}>
          Items ({state.cart_list.length})
        </div>
        <Button
          className={style.clearButton}
          danger
          icon={<MdDelete />}
          onClick={clearCart}
          disabled={!state.cart_list.length}
        >
          Clear
        </Button>
      </div>
      <Row gutter={24} className={style.posLayout}>
        <Col xs={24} lg={18} className={style.grid1}>
          <div className={style.toolbar}>
            <div className={style.productHeading}>
              <h1 className={style.productTitle}>
                {salesChannel === "ecommerce" ? "E-Commerce Order Entry" : "Product"}
              </h1>
              <p className={style.productSummary}>
                Total: {list.length} {list.length === 1 ? "Product" : "Products"}
              </p>
            </div>
            <Space size="small" wrap className={style.filters}>
              <Input.Search
                allowClear
                placeholder="Search"
                value={searchText}
                onChange={(event) => setSearchText(event.target.value)}
                onSearch={applyFilters}
                className={style.search}
              />
              <Select
                allowClear
                placeholder="Category"
                value={selectedCategoryId}
                onChange={(id) => setSelectedCategoryId(id ?? null)}
                className={style.filterSelect}
                options={(config.category || []).map((item) => ({
                  label: item.name,
                  value: Number(item.id),
                }))}
              />
              <Select
                allowClear
                placeholder="Brand"
                value={selectedBrand}
                onChange={(brand) => setSelectedBrand(brand ?? null)}
                className={style.filterSelect}
                options={(config.brand || []).map((item) => ({
                  label: item.name,
                  value: item.name,
                }))}
              />
              <Button
                type="primary"
                className={style.filterButton}
                onClick={applyFilters}
              >
                Filter
              </Button>
            </Space>
          </div>

      <Row gutter={[12,12]} className={style.productGrid}>
       {filteredProducts.map((item, index)=>(
        <Col key={index} xs={24} sm={12} md={8} xl={6}>
          <ProductItem
            {...item}
            discount={getEffectiveDiscount(
              item.discount,
              customerDiscountType,
              customerDiscountValue
            )}
            cart_qty={
              state.cart_list.find((cartItem) => cartItem.id === item.id)
                ?.cart_qty ?? 0
            }
            baseUrl={baseUrl}
            handleAdd={() => handleAdd(item)}
          />
        </Col>
      ))}
      </Row>

        </Col>
        <Col xs={24} lg={6}>
          <div className={style.billPanel}>
            <div className={style.billHeader}>
              <div className={style.billTitle}>
                Items ({state.cart_list.length})
              </div>
              <Button
                className={style.clearButton}
                danger
                icon={<MdDelete />}
                onClick={clearCart}
                disabled={!state.cart_list.length}
              >
                Clear
              </Button>
            </div>
            <div className={style.cartItemsList} aria-label="Cart items">
              {state.cart_list.map((item) => (
                <BillItem
                  key={item.id}
                  {...item}
                  baseUrl={baseUrl}
                  quantity={item.cart_qty}
                  canIncrease={Number(item.cart_qty) < Number(item.qty)}
                  onIncrease={() => changeCartQty(item.id, 1)}
                  onDecrease={() => changeCartQty(item.id, -1)}
                  onRemove={() => removeCartItem(item.id)}
                />
              ))}
              {!state.cart_list.length && <Empty />}
            </div>
            <div className={style.cartSummary} aria-label="Cart summary">
              <div className={style.summaryRow}>
                <span>Total Qty</span>
                <span>{cartSummary.quantity} PCS</span>
              </div>
              <div className={style.summaryRow}>
                <span>Subtotal</span>
                <span>{formatCurrency(cartSummary.grossCents)}</span>
              </div>
              <div className={style.summaryRow}>
                <span>Discount</span>
                <span>{formatCurrency(cartSummary.savingsCents)}</span>
              </div>
              {fixedDiscountCents > 0 && (
                <div className={style.summaryRow}>
                  <span>Customer Fixed Discount</span>
                  <span>{formatCurrency(fixedDiscountCents)}</span>
                </div>
              )}
              <div className={`${style.summaryRow} ${style.summaryTotal}`}>
                <span>Total</span>
                <strong>{formatCurrency(finalTotalCents)}</strong>
              </div>
            </div>
            <div className={style.checkoutDetails}>
              <Select
                allowClear
                showSearch
                optionFilterProp="label"
                placeholder="Select Customer"
                aria-label="Customer"
                value={customerId}
                loading={customersLoading}
                onChange={(value) => setCustomerId(value ?? null)}
                options={customers.map((customer) => ({
                  value: Number(customer.id),
                  label: [
                    customer.name,
                    customer.tel,
                    customer.discount_type === "percentage" && Number(customer.discount_value) > 0
                      ? `${Number(customer.discount_value)}% discount`
                      : customer.discount_type === "fixed" && Number(customer.discount_value) > 0
                        ? `$${Number(customer.discount_value).toFixed(2)} discount`
                        : null,
                  ].filter(Boolean).join(" • "),
                }))}
              />
              <Select
                className={style.paymentSelect}
                aria-label="Payment method"
                placeholder="Cash"
                value={paymentMethod}
                onChange={setPaymentMethod}
                options={[
                  // { value: "cash", label: "Cash" },
                  { value: "ABA", label: "ABA" },
                  { value: "ACLEDA", label: "ACLEDA" },
                  { value: "Wing", label: "Wing" },
                  { value: "Visa Card", label: "Visa Card" },
                ]}
              />
            </div>
            <Input.TextArea
              className={style.checkoutRemark}
              rows={2}
              placeholder="Remark (Optional)"
              aria-label="Order remark"
              value={remark}
              onChange={(event) => setRemark(event.target.value)}
            />
            <div className={style.checkoutRow}>
              {/* <InputNumber
                className={style.checkoutAmount}
                min={0}
                placeholder="0"
                aria-label="Cash received"
                value={paidAmount}
                onChange={(value) => {
                  setPaidAmount(value ?? 0);
                }}
              /> */}
              <Button
                type="primary"
                className={style.checkoutButton}
                onClick={handleClickOut}
              >
                {salesChannel === "ecommerce" ? "Create Online Order" : "Checkout"}
              </Button>
            </div>
            <Button
              className={style.printReceiptButton}
              icon={<MdPrint />}
              onClick={handlePrintInvoice}
            >
              Print Receipt
            </Button>
          </div>
        </Col>
      </Row>
    </MainPage>
  );
}


export default PosPage;
