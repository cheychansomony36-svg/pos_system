import { useCallback, useEffect, useRef, useState } from "react";
import {
  Button,
  Input,
  message,
  Modal,
  Row,
  Select,
  Col,
  Empty,
} from "antd";
import {
  MdAdd,
  MdApps,
  MdCable,
  MdCalendarToday,
  MdCategory,
  MdBarChart,
  MdDelete,
  MdDesktopWindows,
  MdEdit,
  MdGamepad,
  MdHeadphones,
  MdKeyboard,
  MdKeyboardArrowDown,
  MdChevronRight,
  MdLaptopMac,
  MdLocalShipping,
  MdMemory,
  MdMonitor,
  MdMouse,
  MdOutlineNoteAdd,
  MdPauseCircle,
  MdPersonOutline,
  MdPersonAddAlt1,
  MdPhotoCamera,
  MdPointOfSale,
  MdPrint,
  MdQrCodeScanner,
  MdRouter,
  MdSdStorage,
  MdSearch,
  MdReceiptLong,
  MdShoppingCart,
  MdSmartphone,
  MdSpeaker,
  MdStorage,
  MdStore,
  MdTabletMac,
  MdUsb,
  MdVisibility,
  MdVisibilityOff,
  MdVolumeUp,
  MdVolumeOff,
  MdWatch,
} from "react-icons/md";
import MainPage from "../../component/layout/MainPage";
import { configStore } from "../../store/configStore";
import { request } from "../../util/helper";
import ProductItem from "../../component/POS/ProductItem";
import BillItem from "./BillItem";
import style from "./PosPage.module.css";
import Receipt from "../../component/POS/Receipt";
import InvoicePrint from "../../component/POS/InvoicePrint";
import TakePaymentModal from "../../component/POS/TakePaymentModal";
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

const CATEGORY_ICON_RULES = [
  [/external|hdd|hard\s*drive/i, MdStorage, "#2563eb", "#dbeafe"],
  [/ssd|nvme|m\.2/i, MdSdStorage, "#d97706", "#fef3c7"],
  [/printer|print|scanner/i, MdPrint, "#7c3aed", "#ede9fe"],
  [/mouse/i, MdMouse, "#db2777", "#fce7f3"],
  [/keyboard/i, MdKeyboard, "#0891b2", "#cffafe"],
  [/monitor|display|screen/i, MdMonitor, "#4f46e5", "#e0e7ff"],
  [/laptop|notebook|macbook/i, MdLaptopMac, "#059669", "#d1fae5"],
  [/computer|desktop|pc/i, MdDesktopWindows, "#ea580c", "#ffedd5"],
  [/ram|memory|cpu|processor/i, MdMemory, "#dc2626", "#fee2e2"],
  [/phone|mobile/i, MdSmartphone, "#0284c7", "#e0f2fe"],
  [/tablet|ipad/i, MdTabletMac, "#9333ea", "#f3e8ff"],
  [/headphone|earphone|audio|headset/i, MdHeadphones, "#e11d48", "#ffe4e6"],
  [/speaker/i, MdSpeaker, "#ca8a04", "#fef9c3"],
  [/camera|webcam/i, MdPhotoCamera, "#0d9488", "#ccfbf1"],
  [/router|network|wifi/i, MdRouter, "#4338ca", "#e0e7ff"],
  [/usb|flash/i, MdUsb, "#16a34a", "#dcfce7"],
  [/cable|adapter|charger/i, MdCable, "#65a30d", "#ecfccb"],
  [/watch/i, MdWatch, "#c026d3", "#fae8ff"],
  [/game|gaming|console/i, MdGamepad, "#7c3aed", "#ede9fe"],
];

const getCategoryVisual = (name) => {
  const label = String(name ?? "").trim();
  const match = CATEGORY_ICON_RULES.find(([pattern]) => pattern.test(label));
  const [, IconComponent, color, background] = match || [
    null,
    MdCategory,
    "#0f766e",
    "#ccfbf1",
  ];
  return {
    icon: <IconComponent aria-hidden="true" />,
    style: { color, backgroundColor: background },
  };
};

const getEffectiveDiscount = (productDiscount, customerDiscountType, customerDiscountValue) => {
  const discount = Number(productDiscount ?? 0);
  return customerDiscountType === "percentage"
    ? Math.min(100, Math.max(0, discount + customerDiscountValue))
    : Math.min(100, Math.max(0, discount));
};

function PosPage({ salesChannel = "pos" }) {
  const searchInputRef = useRef(null);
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
  const [checkoutModalOpen, setCheckoutModalOpen] = useState(false);
  const [submittingPaymentFormat, setSubmittingPaymentFormat] = useState(null);
  const [remarkOpen, setRemarkOpen] = useState(false);
  const [pricesVisible, setPricesVisible] = useState(true);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [customerPickerOpen, setCustomerPickerOpen] = useState(false);
  const [customerSearchText, setCustomerSearchText] = useState("");
  const customerPickerRef = useRef(null);
  useEffect(() => {
    let active = true;

    Promise.all([
      fetchProducts(),
      fetchCustomers(),
      request("config", "get"),
    ]).then(([products, customers, configResponse]) => {
        if (!active) return;
        if (products) setList(products);
        if (customers) {
          setCustomers(customers);
          const walkInCustomer = customers.find((customer) =>
            /walk[\s-]*in/i.test(String(customer.name ?? ""))
          );
          if (walkInCustomer) {
            setCustomerId((current) => current ?? Number(walkInCustomer.id));
          }
        }
        setCustomersLoading(false);
        if (configResponse && !configResponse.error) {
          setConfig(configResponse);
        }
      });

    return () => {
      active = false;
    };
  }, [setConfig]);

  useEffect(() => {
    if (!customerPickerOpen) return undefined;

    const closeCustomerPicker = (event) => {
      if (
        customerPickerRef.current &&
        !customerPickerRef.current.contains(event.target)
      ) {
        setCustomerPickerOpen(false);
      }
    };

    document.addEventListener("mousedown", closeCustomerPicker);
    return () => document.removeEventListener("mousedown", closeCustomerPicker);
  }, [customerPickerOpen]);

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
  const filteredCustomers = customers.filter((customer) =>
    `${customer.name ?? ""} ${customer.tel ?? ""}`
      .toLowerCase()
      .includes(customerSearchText.trim().toLowerCase())
  );
  const hasWalkInCustomer = customers.some((customer) =>
    /walk[\s-]*in/i.test(String(customer.name ?? ""))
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
  const khrCurrency = config.currency.find(
    (currency) =>
      String(currency.code ?? "").toUpperCase() === "KHR" &&
      Number(currency.status) !== 0
  );
  const khrExchangeRate = Number(khrCurrency?.exchange_rate);
  const effectiveKhrRate =
    Number.isFinite(khrExchangeRate) && khrExchangeRate > 0
      ? khrExchangeRate
      : 4100;
  const khrSymbol = khrCurrency?.symbol || "៛";
  const formatKhr = (cents) =>
    `${khrSymbol} ${Math.round(
      (Math.abs(Number(cents)) / 100) * effectiveKhrRate
    ).toLocaleString("en-US")}`;
  const exchangeRateLabel = `($1 = ${effectiveKhrRate.toLocaleString("en-US")}${khrSymbol})`;
  const todayLabel = new Date().toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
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

  const handleOpenCheckout = () => {
    if (!state.cart_list.length) {
      message.warning("Add items to the cart before confirming the order.");
      return;
    }
    if (customerId === null) {
      message.warning("Select a customer before checkout.");
      return;
    }
    setCheckoutModalOpen(true);
  };

  const handleConfirmPayment = async ({
    printFormat = "80mm",
    paymentMethod: chosenPaymentMethod,
    paidAmountUsd = 0,
  }) => {
    if (!state.cart_list.length) {
      message.warning("Add items to the cart before confirming the order.");
      return;
    }
    if (customerId === null) {
      message.warning("Select a customer before checkout.");
      return;
    }
    if (!chosenPaymentMethod) {
      message.warning("Select a payment method before checkout.");
      return;
    }

    const orderProducts = state.cart_list.map((item) => ({
      product_id: item.id,
      qty: Number(item.cart_qty),
    }));

    const totalAmount = finalTotalCents / 100;
    const paidAmountValue = Number(paidAmountUsd) || 0;
    setSubmittingPaymentFormat(printFormat);
    try {
      const res = await request("order", "post", {
        order: {
          sales_channel: salesChannel,
          customer_id: customerId,
          total_amount: totalAmount,
          paid_amount: paidAmountValue,
          payment_method: chosenPaymentMethod,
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

      const changeAmount = Math.max(0, paidAmountValue - totalAmount);
      setCheckoutModalOpen(false);
      setAutoPrintInvoice({
        print_format: printFormat,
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
        payment_method: chosenPaymentMethod || "",
        paid_amount: paidAmountValue,
        change_amount: changeAmount,
        remark,
      });
      setState((pre) => ({ ...pre, cart_list: [] }));
      setPaidAmount(0);
      const walkInCustomer = customers.find((customer) =>
        /walk[\s-]*in/i.test(String(customer.name ?? ""))
      );
      setCustomerId(walkInCustomer ? Number(walkInCustomer.id) : null);
      setPaymentMethod(null);
      setRemark("");
      setRemarkOpen(false);
      const updatedProducts = await fetchProducts();
      if (updatedProducts) setList(updatedProducts);
    } finally {
      setSubmittingPaymentFormat(null);
    }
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
        {autoPrintInvoice &&
        (autoPrintInvoice.print_format === "a4" ||
          autoPrintInvoice.print_format === "a5") ? (
          <InvoicePrint
            format={autoPrintInvoice.print_format}
            cart_list={autoPrintInvoice.cart_list}
            order_no={autoPrintInvoice.order_no}
            created_at={autoPrintInvoice.created_at}
            cashier_name={autoPrintInvoice.cashier_name}
            customer_name={autoPrintInvoice.customer_name}
            discount_amount={autoPrintInvoice.discount_amount}
            payment_method={autoPrintInvoice.payment_method}
            paid_amount={autoPrintInvoice.paid_amount}
            change_amount={autoPrintInvoice.change_amount}
            exchange_rate={effectiveKhrRate}
            khr_symbol={khrSymbol}
            remark={autoPrintInvoice.remark}
          />
        ) : (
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
        )}
      </div>
      <section className={style.registerBar} aria-label="POS register">
        <div className={style.registerTitleGroup}>
          <h2 className={style.registerHeading}>
            {salesChannel === "ecommerce" ? "Online Order Entry" : "Point of Sale"}
          </h2>
          <span className={style.registerSessionPill}>
            Station 01 • Active Session
          </span>
        </div>
        <div className={style.registerMetrics}>
          <div className={style.registerMetric}>
            <span className={style.registerMetricIcon}><MdBarChart aria-hidden="true" /></span>
            <span><small>Products</small><strong>{list.length}</strong></span>
          </div>
          <div className={style.registerMetric}>
            <span className={style.registerMetricIcon}><MdReceiptLong aria-hidden="true" /></span>
            <span><small>Cart Lines</small><strong>{state.cart_list.length}</strong></span>
          </div>
          <div className={style.registerMetric}>
            <span className={style.registerMetricIcon}><MdShoppingCart aria-hidden="true" /></span>
            <span><small>Units</small><strong>{cartSummary.quantity}</strong></span>
          </div>
          <div className={style.registerMetric}>
            <span className={`${style.registerMetricIcon} ${style.registerMetricIconOpen}`}>
              <MdStore aria-hidden="true" />
            </span>
            <span><small>Register</small><strong>Open</strong></span>
          </div>
        </div>
      </section>
      <div className={style.posWorkspace}>
        <section className={style.catalog}>
          <div className={style.priceToolbar}>
            <div className={style.priceTierGroup} aria-label="Price tier">
              <span className={`${style.priceTierOption} ${style.priceTierSelected}`}>Retail</span>
              <span
                className={`${style.priceTierOption} ${style.priceTierUnavailable}`}
                title="Wholesale pricing is not configured"
                aria-disabled="true"
              >
                Wholesale
              </span>
            </div>
            <span className={style.priceTierLabel}>Price tier: Retail</span>
            <div className={style.priceToolbarRight}>
              <Select
                allowClear
                placeholder="All Brands"
                value={selectedBrand}
                onChange={(brand) => {
                  const nextBrand = brand ?? null;
                  setSelectedBrand(nextBrand);
                  setAppliedFilters((filters) => ({ ...filters, brand: nextBrand }));
                }}
                className={style.filterSelect}
                options={(config.brand || []).map((item) => ({
                  label: item.name,
                  value: item.name,
                }))}
              />
              <Button
                className={style.quickAddButton}
                icon={<MdAdd />}
                onClick={() => searchInputRef.current?.focus()}
              >
                Quick Add Item
              </Button>
            </div>
          </div>
          <div className={style.toolbar}>
            <Input
              ref={searchInputRef}
              allowClear
              placeholder="ស្វែងរកផលិតផល ឬ SKU / Search by Name or SKU..."
              aria-label="Search products by name or SKU"
              value={searchText}
              prefix={<MdSearch aria-hidden="true" />}
              onChange={(event) => {
                const value = event.target.value;
                setSearchText(value);
                setAppliedFilters((filters) => ({ ...filters, searchText: value }));
              }}
              onPressEnter={applyFilters}
              className={style.search}
            />
            <Button
              className={style.scanButton}
              aria-label="Focus barcode or SKU search"
              title="Scan or enter a barcode / SKU"
              onClick={() => searchInputRef.current?.focus()}
            >
              <MdQrCodeScanner aria-hidden="true" />
            </Button>
            <Button
              className={style.soundButton}
              aria-label={soundEnabled ? "Mute sounds" : "Enable sounds"}
              aria-pressed={soundEnabled}
              title={soundEnabled ? "Mute sounds" : "Enable sounds"}
              onClick={() => setSoundEnabled((enabled) => !enabled)}
            >
              {soundEnabled ? (
                <MdVolumeUp aria-hidden="true" />
              ) : (
                <MdVolumeOff aria-hidden="true" />
              )}
            </Button>
          </div>

          <div className={style.catalogWorkspace}>
            <nav className={style.categoryPanel} aria-label="Product categories">
              <button
                type="button"
                className={`${style.categoryButton} ${selectedCategoryId === null ? style.categoryButtonActive : ""}`}
                onClick={() => {
                  setSelectedCategoryId(null);
                  setAppliedFilters((filters) => ({ ...filters, categoryId: null }));
                }}
              >
                <span
                  className={style.categoryIcon}
                  style={{ color: "#0284c7", backgroundColor: "#e0f2fe" }}
                >
                  <MdApps aria-hidden="true" />
                </span>
                All Categories
              </button>
              {(config.category || []).map((category) => {
                const categoryId = Number(category.id);
                const isSelected = selectedCategoryId === categoryId;
                const categoryVisual = getCategoryVisual(category.name);
                return (
                  <button
                    type="button"
                    key={category.id}
                    className={`${style.categoryButton} ${isSelected ? style.categoryButtonActive : ""}`}
                    onClick={() => {
                      setSelectedCategoryId(categoryId);
                      setAppliedFilters((filters) => ({
                        ...filters,
                        categoryId,
                      }));
                    }}
                  >
                    <span className={style.categoryIcon} style={categoryVisual.style}>
                      {categoryVisual.icon}
                    </span>
                    {category.name}
                  </button>
                );
              })}
            </nav>

            <div className={style.productArea}>
              <div className={style.catalogHeading}>
                <div>
                  <h1 className={style.productTitle}>
                    {salesChannel === "ecommerce" ? "E-Commerce Order Entry" : "Point of Sale"}
                  </h1>
                  <p className={style.productSummary}>
                    {filteredProducts.length} of {list.length} products
                  </p>
                </div>
              </div>

              {filteredProducts.length ? (
                <Row gutter={[12, 12]} className={style.productGrid}>
                  {filteredProducts.map((item) => (
                    <Col key={item.id} xs={12} sm={8} xl={6}>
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
              ) : (
                <div className={style.emptyProducts}>
                  <Empty
                    image={Empty.PRESENTED_IMAGE_SIMPLE}
                    description={list.length ? "No matching products found" : "No products available"}
                  />
                  {list.length > 0 && (
                    <Button
                      type="primary"
                      className={style.filterButton}
                      onClick={() => {
                        setSearchText("");
                        setSelectedCategoryId(null);
                        setSelectedBrand(null);
                        setAppliedFilters({ searchText: "", categoryId: null, brand: null });
                      }}
                    >
                      Reset Filters
                    </Button>
                  )}
                </div>
              )}
            </div>
          </div>
        </section>

        <aside className={style.billPanel} aria-label="Order cart and checkout">
          <div className={style.billHeader}>
            <div className={style.billHeaderMain}>
              <div className={style.billTitle}>
                <span>Cart</span>
                <small>({cartSummary.quantity} items)</small>
                <Button
                  type="text"
                  className={style.priceVisibilityButton}
                  aria-label={pricesVisible ? "Hide item prices" : "Show item prices"}
                  aria-pressed={!pricesVisible}
                  title={pricesVisible ? "Hide item prices" : "Show item prices"}
                  onClick={() => setPricesVisible((visible) => !visible)}
                  icon={pricesVisible ? <MdVisibility /> : <MdVisibilityOff />}
                />
                <span className={style.exchangeRate}>{exchangeRateLabel}</span>
              </div>
              <div className={style.billHeaderTools}>
                <span className={style.orderType} aria-label="Order type: Walk-in">
                  Walk-in
                  <MdKeyboardArrowDown aria-hidden="true" />
                </span>
              </div>
            </div>
          </div>

          <div className={style.customerRow} ref={customerPickerRef}>
            <Button
              className={style.customerAction}
              icon={<MdCalendarToday />}
              title={`Order date: ${todayLabel}`}
              aria-label={`Order date: ${todayLabel}`}
            />
            <button
              type="button"
              className={style.customerTrigger}
              aria-haspopup="listbox"
              aria-expanded={customerPickerOpen}
              onClick={() => setCustomerPickerOpen((open) => !open)}
            >
              <MdPersonOutline aria-hidden="true" />
              <span>{selectedCustomer?.name || (hasWalkInCustomer ? "Walk-in customer" : "Select customer")}</span>
              <MdKeyboardArrowDown aria-hidden="true" />
            </button>
            {customerPickerOpen && (
              <div className={style.customerPicker} role="dialog" aria-label="Select customer">
                <label className={style.customerSearch}>
                  <MdSearch aria-hidden="true" />
                  <Input
                    value={customerSearchText}
                    placeholder="Search customer / phone"
                    aria-label="Search customer"
                    onChange={(event) => setCustomerSearchText(event.target.value)}
                    autoFocus
                  />
                </label>
                <div className={style.customerOptions} role="listbox">
                  {customersLoading ? (
                    <div className={style.customerEmpty}>Loading customers...</div>
                  ) : (
                    <>
                      {filteredCustomers.map((customer) => {
                        const isWalkIn = /walk[\s-]*in/i.test(String(customer.name ?? ""));
                        const isSelected = Number(customer.id) === Number(customerId);
                        return (
                          <button
                            type="button"
                            role="option"
                            aria-selected={isSelected}
                            key={customer.id}
                            className={`${style.customerOption} ${isSelected ? style.customerOptionSelected : ""}`}
                            onClick={() => {
                              setCustomerId(Number(customer.id));
                              setCustomerPickerOpen(false);
                              setCustomerSearchText("");
                            }}
                          >
                            <span className={style.customerName}>{customer.name}</span>
                            {isWalkIn && <small>Walk-in customer</small>}
                            {customer.tel && <small>{customer.tel}</small>}
                          </button>
                        );
                      })}
                      {!filteredCustomers.length && (
                        <div className={style.customerEmpty}>No customer found</div>
                      )}
                    </>
                  )}
                </div>
              </div>
            )}
            <Button
              className={style.customerAction}
              icon={<MdPersonAddAlt1 />}
              disabled
              title="Customer creation is managed from the Customers page"
              aria-label="Add customer"
            />
            <Button
              className={style.customerAction}
              icon={<MdLocalShipping />}
              disabled
              title="Delivery orders are not available"
              aria-label="Delivery"
            />
          </div>

          <div className={style.cartItemsList} aria-label="Cart items">
            {state.cart_list.map((item) => (
              <BillItem
                key={item.id}
                {...item}
                quantity={item.cart_qty}
                canIncrease={Number(item.cart_qty) < Number(item.qty)}
                pricesVisible={pricesVisible}
                onIncrease={() => changeCartQty(item.id, 1)}
                onDecrease={() => changeCartQty(item.id, -1)}
                onRemove={() => removeCartItem(item.id)}
              />
            ))}
            {!state.cart_list.length && (
              <div className={style.emptyCart}>
                <span className={style.emptyCartIcon} aria-hidden="true">
                  <svg viewBox="0 0 96 96" width="76" height="76" fill="none">
                    <defs>
                      <linearGradient id="posBagFront" x1="18" y1="30" x2="68" y2="82" gradientUnits="userSpaceOnUse">
                        <stop offset="0%" stopColor="#f5a7e8" />
                        <stop offset="48%" stopColor="#a78bfa" />
                        <stop offset="100%" stopColor="#38bdf8" />
                      </linearGradient>
                      <linearGradient id="posBagSide" x1="60" y1="30" x2="78" y2="80" gradientUnits="userSpaceOnUse">
                        <stop offset="0%" stopColor="#9333ea" />
                        <stop offset="100%" stopColor="#4f46e5" />
                      </linearGradient>
                    </defs>
                    {/* Sparkles */}
                    <path d="M72 21L74.2 26.8L80 29L74.2 31.2L72 37L69.8 31.2L64 29L69.8 26.8L72 21Z" fill="#fbbf24" />
                    <path d="M59 15L60.2 18.2L63.5 19.5L60.2 20.8L59 24L57.8 20.8L54.5 19.5L57.8 18.2L59 15Z" fill="#6ee7b7" />
                    <path d="M18 32L19.6 36.4L24 38L19.6 39.6L18 44L16.4 39.6L12 38L16.4 36.4L18 32Z" fill="#38bdf8" />
                    <path d="M27 21L28 23.5L30.5 24.5L28 25.5L27 28L26 25.5L23.5 24.5L26 23.5L27 21Z" fill="#f472b6" />
                    <path d="M80 46L81.2 49L84 50.2L81.2 51.4L80 54.4L78.8 51.4L76 50.2L78.8 49L80 46Z" fill="#f472b6" />
                    {/* Back handle */}
                    <path d="M40 34C40 23 44 19 49 19C54 19 58 23 58 34" stroke="#7c3aed" strokeWidth="2.8" strokeLinecap="round" />
                    {/* Side fold */}
                    <path d="M62 32H70.5C72.2 32 73.6 33.3 73.8 35L76.6 73.5C76.8 76.2 74.7 78.5 72 78.5H62V32Z" fill="url(#posBagSide)" stroke="#6d28d9" strokeWidth="2.2" strokeLinejoin="round" />
                    <path d="M62 78.5L69.5 67.5L76.2 75.5" stroke="#38bdf8" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" opacity="0.7" />
                    {/* Front body */}
                    <path d="M26.5 35C26.7 33.3 28.1 32 29.8 32H61.5C63.2 32 64.6 33.3 64.8 35L68 74C68.2 76.5 66.2 78.5 63.7 78.5H27.6C25.1 78.5 23.1 76.5 23.3 74L26.5 35Z" fill="url(#posBagFront)" stroke="#6d28d9" strokeWidth="2.3" strokeLinejoin="round" />
                    {/* Front handle & smiley curve */}
                    <path d="M35 34C35 23 39.2 19 44.5 19C49.8 19 54 23 54 34" stroke="#6d28d9" strokeWidth="2.8" strokeLinecap="round" />
                    <path d="M36 42.5C36 49.5 40 54.5 45.5 54.5C51 54.5 55 49.5 55 42.5" stroke="#ffffff" strokeWidth="3.2" strokeLinecap="round" opacity="0.92" />
                    <circle cx="36" cy="42" r="2.2" fill="#6d28d9" />
                    <circle cx="55" cy="42" r="2.2" fill="#6d28d9" />
                  </svg>
                </span>
                <span>Tap a product to add it to the cart.</span>
              </div>
            )}
          </div>

          <div className={style.cartFooter}>
            <div className={style.cartMeta}>
              <Button
                type="text"
                icon={<MdOutlineNoteAdd />}
                onClick={() => setRemarkOpen((open) => !open)}
              >
                {remarkOpen ? "Hide order note" : "Add order note"}
              </Button>
            </div>
            {remarkOpen && (
              <Input.TextArea
                className={style.checkoutRemark}
                rows={2}
                placeholder="Enter an order remark..."
                aria-label="Order remark"
                value={remark}
                onChange={(event) => setRemark(event.target.value)}
              />
            )}

            <div className={style.cartSummary} aria-label="Cart summary">
              <div className={style.summaryRow}>
                <span>Subtotal ({cartSummary.quantity} items)</span>
                <span className={style.summaryAmounts}>
                  {formatCurrency(cartSummary.grossCents)}
                  <small>{formatKhr(cartSummary.grossCents)}</small>
                </span>
              </div>
              <div className={`${style.summaryRow} ${style.summaryDiscount}`}>
                <span className={style.discountLabel}>
                  Invoice discount
                  <Button
                    type="text"
                    className={style.discountEditButton}
                    icon={<MdEdit />}
                    disabled
                    title="Invoice discounts are not available"
                    aria-label="Edit invoice discount"
                  />
                </span>
                <span className={style.summaryAmounts}>
                  -{formatCurrency(cartSummary.savingsCents + fixedDiscountCents)}
                  <small>-{formatKhr(cartSummary.savingsCents + fixedDiscountCents)}</small>
                </span>
              </div>
              <div className={style.summaryRow}>
                <span>Tax</span>
                <span className={style.summaryAmounts}>
                  {formatCurrency(0)}
                  <small>{formatKhr(0)}</small>
                </span>
              </div>
              <div className={`${style.summaryRow} ${style.summaryTotal}`}>
                <span>TOTAL</span>
                <strong className={style.summaryAmounts}>
                  {formatCurrency(finalTotalCents)}
                  <small>{formatKhr(finalTotalCents)}</small>
                </strong>
              </div>
            </div>

            <Button
              type="primary"
              className={`${style.checkoutButton} ${state.cart_list.length ? style.checkoutButtonReady : ""}`}
              onClick={handleOpenCheckout}
            >
              <span>
                {salesChannel === "ecommerce" ? "Create Online Order" : "Checkout"} · {formatCurrency(finalTotalCents)}
              </span>
              <MdChevronRight aria-hidden="true" />
            </Button>
            <div className={style.cartActions}>
              <Button
                className={style.printReceiptButton}
                icon={<MdPrint />}
                onClick={handlePrintInvoice}
              >
                Print receipt
              </Button>
              <Button
                className={style.holdOrderButton}
                icon={<MdPauseCircle />}
                disabled
                title="Held orders are not available"
              >
                Hold
              </Button>
              <Button
                className={style.clearFooterButton}
                icon={<MdDelete />}
                onClick={clearCart}
                disabled={!state.cart_list.length}
              >
                Clear
              </Button>
            </div>
          </div>
        </aside>
      </div>
      <TakePaymentModal
        open={checkoutModalOpen}
        onCancel={() => setCheckoutModalOpen(false)}
        onConfirm={handleConfirmPayment}
        submitting={Boolean(submittingPaymentFormat)}
        submittingFormat={submittingPaymentFormat}
        customerName={selectedCustomer?.name || "Walk-in guest"}
        items={invoiceItems}
        totalQuantity={cartSummary.quantity}
        subtotalCents={cartSummary.grossCents}
        discountCents={cartSummary.savingsCents + fixedDiscountCents}
        taxCents={0}
        totalCents={finalTotalCents}
        exchangeRate={effectiveKhrRate}
        khrSymbol={khrSymbol}
        initialMethod={paymentMethod || "ABA Bank"}
      />
    </MainPage>
  );
}


export default PosPage;
