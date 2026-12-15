import { useCallback, useEffect, useMemo, useState } from "react";
import { message } from "antd";
import {
  MdAdd,
  MdCalendarToday,
  MdChevronRight,
  MdDarkMode,
  MdDelete,
  MdEdit,
  MdHeadsetMic,
  MdLaptopMac,
  MdLanguage,
  MdLightMode,
  MdLocalShipping,
  MdNotificationsNone,
  MdOutlineNoteAdd,
  MdPerson,
  MdPersonAddAlt1,
  MdPersonOutline,
  MdPrint,
  MdQrCodeScanner,
  MdSearch,
  MdShoppingBag,
  MdShoppingCart,
  MdStore,
  MdTune,
  MdVisibility,
  MdKeyboardArrowDown,
} from "react-icons/md";
import MainPage from "../../component/layout/MainPage";
import InvoicePrint from "../../component/POS/InvoicePrint";
import Receipt from "../../component/POS/Receipt";
import TakePaymentModal from "../../component/POS/TakePaymentModal";
import { configStore } from "../../store/configStore";
import { getProfile } from "../../store/profile.store";
import { request } from "../../util/helper";
import style from "./EcommerceOrdersPage.module.css";

const sampleProducts = [
  { id: 29, barcode: "P029", name: "Macbook 2026", brand: "Apple", category_name: "Laptop", Description: "32GB|512SSD|14inch", warranty: "2 Year", qty: 12, price: 1176, discount: 2 },
  { id: 28, barcode: "P028", name: "Macbook 2017 Pro", brand: "Apple", category_name: "Laptop", Description: "32GB|512SSD|15inch", warranty: "2 Year", qty: 10, price: 715, discount: 3 },
  { id: 27, barcode: "P027", name: "Macbook 2026", brand: "Apple", category_name: "Laptop", Description: "8GB|256SSD|15inch", warranty: "2 Year", qty: 13, price: 1500, discount: 5 },
  { id: 26, barcode: "P026", name: "Acer 2016", brand: "Acer", category_name: "Laptop", Description: "8GB|256SSD|14inch", warranty: "2 Year", qty: 6, price: 540, discount: 3 },
];

const categories = ["All", "SSD", "External Hard Drive", "Printer", "Mouse", "Keyboard", "Monitor", "Laptop", "Retail / Wholesale"];
const money = (amount) => `$${Number(amount || 0).toFixed(2)}`;
const getEffectiveDiscount = (productDiscount, customerDiscountType, customerDiscountValue) => {
  const discount = Number(productDiscount ?? 0);
  return customerDiscountType === "percentage"
    ? Math.min(100, Math.max(0, discount + customerDiscountValue))
    : Math.min(100, Math.max(0, discount));
};

export default function EcommerceOrdersPage() {
  const baseUrl = configStore((state) => state.baseUrl);
  const config = configStore((state) => state.config);
  const setConfig = configStore((state) => state.setConfig);
  const profile = getProfile();
  const [products, setProducts] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [customer, setCustomer] = useState(null);
  const [cart, setCart] = useState([]);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("All");
  const [loading, setLoading] = useState(true);
  const [pricesVisible, setPricesVisible] = useState(true);
  const [customerPicker, setCustomerPicker] = useState(false);
  const [checkoutModalOpen, setCheckoutModalOpen] = useState(false);
  const [submittingPaymentFormat, setSubmittingPaymentFormat] = useState(null);
  const [autoPrintInvoice, setAutoPrintInvoice] = useState(null);

  const refreshProducts = useCallback(async () => {
    const productRes = await request("product", "get");
    const productList = Array.isArray(productRes?.list) ? productRes.list : null;
    if (productList?.length) {
      setProducts(productList);
    }
  }, []);

  useEffect(() => {
    let active = true;
    Promise.allSettled([
      request("product", "get"),
      request("customer", "get"),
      request("config", "get"),
    ]).then(([productResult, customerResult, configResult]) => {
      if (!active) return;
      const productList = productResult.status === "fulfilled" && Array.isArray(productResult.value?.list)
        ? productResult.value.list
        : null;
      const customerList = customerResult.status === "fulfilled" && Array.isArray(customerResult.value?.list)
        ? customerResult.value.list
        : [];
      setProducts(productList?.length ? productList : sampleProducts);
      setCustomers(customerList);
      if (
        configResult.status === "fulfilled" &&
        configResult.value &&
        !configResult.value.error
      ) {
        setConfig(configResult.value);
      }
      setLoading(false);
    });
    return () => { active = false; };
  }, [setConfig]);

  const visibleProducts = useMemo(() => {
    const term = search.trim().toLowerCase();
    return products.filter((product) => {
      const matchesText = [product.name, product.barcode, product.brand, product.category_name, product.Description]
        .join(" ").toLowerCase().includes(term);
      const matchesCategory = category === "All"
        || String(product.category_name || "").toLowerCase().includes(category.toLowerCase());
      return matchesText && matchesCategory;
    });
  }, [products, search, category]);

  const imageUrl = (image) => {
    if (!image) return null;
    if (/^https?:\/\//i.test(image)) return image;
    return `${String(baseUrl || "").replace(/\/api\/?$/, "")}${image}`;
  };
  const addProduct = (product) => setCart((items) => {
    const existing = items.find((item) => item.id === product.id);
    return existing
      ? items.map((item) => item.id === product.id ? { ...item, cartQty: item.cartQty + 1 } : item)
      : [...items, { ...product, cartQty: 1 }];
  });
  const changeQuantity = (id, delta) => setCart((items) =>
    items.map((item) => item.id === id ? { ...item, cartQty: item.cartQty + delta } : item)
      .filter((item) => item.cartQty > 0)
  );
  const itemCount = cart.reduce((sum, item) => sum + item.cartQty, 0);
  const customerDiscountType = String(customer?.discount_type ?? "none").toLowerCase();
  const customerDiscountValue = Number(customer?.discount_value) || 0;
  const cartSummary = cart.reduce(
    (summary, item) => {
      const quantity = Number(item.cartQty);
      const price = Number(item.price || 0);
      const discount = getEffectiveDiscount(
        item.discount,
        customerDiscountType,
        customerDiscountValue
      );
      if (Number.isFinite(quantity) && quantity > 0 && Number.isFinite(price) && price >= 0) {
        const unitPrice = Number((price * (1 - discount / 100)).toFixed(2));
        const originalCents = Math.round(price * 100);
        const unitCents = Math.round(unitPrice * 100);
        summary.grossCents += originalCents * quantity;
        summary.subtotalCents += unitCents * quantity;
        summary.savingsCents += (originalCents - unitCents) * quantity;
      }
      return summary;
    },
    { grossCents: 0, subtotalCents: 0, savingsCents: 0 }
  );
  const fixedDiscountCents = customerDiscountType === "fixed"
    ? Math.round(Math.min(
        Math.max(0, customerDiscountValue) * 100,
        Math.max(0, cartSummary.subtotalCents)
      ))
    : 0;
  const finalTotalCents = Math.max(0, cartSummary.subtotalCents - fixedDiscountCents);
  const subtotal = cartSummary.subtotalCents / 100;
  const fixedDiscount = fixedDiscountCents / 100;
  const finalTotal = finalTotalCents / 100;
  const invoiceItems = cart.map((item) => {
    const quantity = Number(item.cartQty);
    const price = Number(item.price || 0);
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
  const khrCurrency = config.currency.find(
    (currency) =>
      String(currency.code ?? "").toUpperCase() === "KHR" &&
      Number(currency.status) !== 0
  );
  const configuredRate = Number(khrCurrency?.exchange_rate);
  const khrExchangeRate =
    Number.isFinite(configuredRate) && configuredRate > 0 ? configuredRate : 4100;
  const khrSymbol = khrCurrency?.symbol || "៛";
  const riel = (amount) =>
    `${Math.round(Number(amount || 0) * khrExchangeRate).toLocaleString("en-US")} ${khrSymbol}`;

  const handleOpenCheckout = () => {
    if (!cart.length) {
      message.warning("Add items to the cart before confirming the order.");
      return;
    }
    setCheckoutModalOpen(true);
  };

  const handleConfirmPayment = async ({
    printFormat = "80mm",
    paymentMethod: chosenPaymentMethod,
    paidAmountUsd = 0,
  }) => {
    if (!cart.length) {
      message.warning("Add items to the cart before confirming the order.");
      return;
    }
    if (!chosenPaymentMethod) {
      message.warning("Select a payment method before checkout.");
      return;
    }

    const orderProducts = cart.map((item) => ({
      product_id: item.id,
      qty: Number(item.cartQty),
    }));
    const paidAmountValue = Number(paidAmountUsd) || 0;

    setSubmittingPaymentFormat(printFormat);
    try {
      const res = await request("order", "post", {
        order: {
          sales_channel: "ecommerce",
          customer_id: customer?.id ? Number(customer.id) : null,
          total_amount: finalTotal,
          paid_amount: paidAmountValue,
          payment_method: chosenPaymentMethod,
          remark: "",
        },
        order_products: orderProducts,
      });

      if (!res || res === false || res.error) {
        message.error(res?.error || "Order was not completed.");
        return;
      }

      message.success(res.message || "Order created successfully.");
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

      const changeAmount = Math.max(0, paidAmountValue - finalTotal);
      setCheckoutModalOpen(false);
      setAutoPrintInvoice({
        print_format: printFormat,
        cart_list: invoiceItems,
        order_no: res.order?.order_no || "INV001",
        created_at: new Date(),
        cashier_name: res.order?.create_by || profile?.name || "",
        customer_name: customer?.name || "",
        customer_discount_type: customerDiscountType,
        customer_discount_value: customerDiscountValue,
        customer_discount_amount: fixedDiscount,
        discount_amount: Number.isFinite(Number(res.order?.discount_amount))
          ? Number(res.order.discount_amount)
          : cartSummary.savingsCents / 100,
        payment_method: chosenPaymentMethod || "",
        paid_amount: paidAmountValue,
        change_amount: changeAmount,
        remark: "",
      });
      setCart([]);
      setCustomer(null);
      await refreshProducts();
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
            exchange_rate={khrExchangeRate}
            khr_symbol={khrSymbol}
            remark={autoPrintInvoice.remark}
          />
        ) : (
          <Receipt
            cart_list={autoPrintInvoice?.cart_list ?? invoiceItems}
            order_no={autoPrintInvoice?.order_no}
            created_at={autoPrintInvoice?.created_at}
            cashier_name={autoPrintInvoice?.cashier_name ?? profile?.name}
            customer_name={autoPrintInvoice?.customer_name || customer?.name || ""}
            customer_discount_type={
              autoPrintInvoice?.customer_discount_type ?? customerDiscountType
            }
            customer_discount_value={
              autoPrintInvoice?.customer_discount_value ?? customerDiscountValue
            }
            customer_discount_amount={
              autoPrintInvoice?.customer_discount_amount ?? fixedDiscount
            }
            payment_method={autoPrintInvoice?.payment_method ?? ""}
            discount_amount={
              autoPrintInvoice?.discount_amount ??
              (cartSummary.savingsCents + fixedDiscountCents) / 100
            }
            paid_amount={autoPrintInvoice?.paid_amount ?? 0}
            remark={autoPrintInvoice?.remark ?? ""}
          />
        )}
      </div>
      <div className={style.page}>
        <header className={style.topbar}>
          <div className={style.brand}>
            <span className={style.logo} aria-hidden="true">
              <svg viewBox="0 0 36 36">
                <polygon points="10.5,13.5 13.5,11.7 13.5,22 10.5,20.3" fill="#ffffff" />
                <polygon points="13.5,11.7 16.5,13.5 16.5,17 13.5,15.2" fill="rgba(255,255,255,0.68)" />
                <polygon points="16.5,10.2 19.5,8.4 19.5,18.7 16.5,17" fill="#ffffff" />
                <polygon points="19.5,8.4 22.5,10.2 22.5,13.7 19.5,11.9" fill="rgba(255,255,255,0.68)" />
                <polygon points="22.5,6.9 25.5,5.1 25.5,15.4 22.5,13.7" fill="#ffffff" />
                <text x="18" y="28" textAnchor="middle" fill="#fff" fontSize="4.6" fontWeight="700" letterSpacing=".55" fontFamily="Inter, 'Segoe UI', sans-serif">
                  NACHAK
                </text>
                <rect x="11" y="30.2" width="14" height=".85" rx=".4" fill="rgba(255,255,255,.75)" />
              </svg>
            </span>
            <span><strong>NACHAK TECH</strong><small><MdShoppingCart /> 0999　<MdStore /> St 123</small></span>
          </div>
          <div className={style.headerActions}>
            <button type="button" className={style.outline}><MdLanguage /> English <MdKeyboardArrowDown /></button>
            <div className={style.appearance} aria-label="Appearance">
              <button type="button" aria-label="Light appearance"><MdLightMode /></button>
              <button type="button" aria-label="Dark appearance"><MdDarkMode /></button>
            </div>
            <button type="button" className={style.headerIcon} aria-label="Support"><MdHeadsetMic /></button>
            <button type="button" className={`${style.headerIcon} ${style.notification}`} aria-label="Notifications"><MdNotificationsNone /></button>
            <div className={style.profile}>
              <span className={style.avatar}><MdPerson /></span>
              <span><strong>{profile?.name || "MONY"}</strong><small>{profile?.role_name || "Admin"}</small></span>
            </div>
          </div>
        </header>
        <main className={style.catalog}>
          <section className={style.filters}>
            <div className={style.searchRow}>
              <div className={style.search}>
                <MdSearch />
                <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search products by name or SKU..." />
                <button type="button" aria-label="Scan barcode"><MdQrCodeScanner /></button>
              </div>
              <button type="button" className={style.iconButton} aria-label="More filters"><MdTune /></button>
            </div>
            <nav className={style.categories}>
              {categories.map((name) => (
                <button key={name} type="button" className={`${style.category} ${category === name ? style.selected : ""}`} onClick={() => setCategory(name)}>{name === "All" ? "All / ទាំងអស់" : name}</button>
              ))}
            </nav>
          </section>
          <section className={style.products}>
            <p className={style.count}>{loading ? "Loading products..." : `${visibleProducts.length} products`}</p>
            {visibleProducts.length ? <div className={style.grid}>
              {visibleProducts.map((product) => {
                const price = Number(product.price || 0);
                const discount = Number(product.discount || 0);
                const stock = Number(product.qty ?? 0);
                return (
                  <article className={style.card} key={product.id}>
                    <div className={style.meta}><span>{product.barcode || product.id}</span><span className={stock === 0 ? style.stockOut : stock <= 6 ? style.stockLow : style.stockOk}>Stock: {stock}</span></div>
                    <div className={style.image}>
                      {imageUrl(product.image) ? <img src={imageUrl(product.image)} alt={product.name} /> : <MdLaptopMac />}
                    </div>
                    <div className={style.details}>
                      <span className={style.categoryName}>{product.category_name || "Laptop"} · {product.brand || "—"}</span>
                      <strong>{product.name}{product.barcode ? ` | ${product.barcode}` : ""}</strong>
                      <span>{product.Description}</span>
                      <span>Warranty: {product.warranty || "—"}</span>
                      <span>Stock: {product.qty ?? 0}</span>
                    </div>
                    <div className={style.purchase}>
                      <div>{discount > 0 && <><del>{money(price)}</del> <em>-{discount}%</em></>}<strong>{pricesVisible ? money(price - price * discount / 100) : "****"}</strong></div>
                      <button type="button" onClick={() => addProduct(product)}><MdAdd /> Add</button>
                    </div>
                  </article>
                );
              })}
            </div> : !loading && (
              <div className={style.emptyProducts}>
                <MdSearch />
                <strong>No products found</strong>
                <span>Try another search or choose a different category.</span>
                <button type="button" onClick={() => { setSearch(""); setCategory("All"); }}>Clear filters</button>
              </div>
            )}
          </section>
        </main>
        <aside className={style.cart}>
          <header className={style.cartHeader}>
            <strong>Cart <small>({itemCount} items)</small></strong>
            <button type="button" className={style.visibilityButton} aria-label="Toggle prices" onClick={() => setPricesVisible((visible) => !visible)}><MdVisibility /></button>
            <span className={style.exchangeRate}>($1 = {khrExchangeRate.toLocaleString("en-US")}{khrSymbol})</span>
            <button type="button" className={style.outline}>Walk-in <MdKeyboardArrowDown /></button>
          </header>
          <div className={style.cartTools}>
            <button type="button" className={style.iconButton} aria-label="Order date"><MdCalendarToday /></button>
            <button type="button" className={style.customerButton} onClick={() => setCustomerPicker((open) => !open)}><MdPersonOutline />{customer?.name || "Select customer"}<MdKeyboardArrowDown /></button>
            <button type="button" className={style.iconButton} aria-label="Add customer"><MdPersonAddAlt1 /></button>
            <button type="button" className={style.iconButton} aria-label="Delivery options"><MdLocalShipping /></button>
          </div>
          {customerPicker && (
            <div className={style.customerPicker}>
              <button type="button" onClick={() => { setCustomer(null); setCustomerPicker(false); }}>Walk-in</button>
              {customers.map((entry) => <button key={entry.id} type="button" onClick={() => { setCustomer(entry); setCustomerPicker(false); }}>{entry.name}</button>)}
            </div>
          )}
          <div className={style.cartBody}>
            {!cart.length ? <div className={style.empty}><MdShoppingBag /><span>Tap a product to add it to the cart.</span></div> : cart.map((item) => (
              <div className={style.cartItem} key={item.id}>
                {imageUrl(item.image) ? <img src={imageUrl(item.image)} alt="" /> : <MdLaptopMac />}
                <div><strong>{item.name}</strong><div className={style.qty}><button type="button" onClick={() => changeQuantity(item.id, -1)}>−</button>{item.cartQty}<button type="button" onClick={() => changeQuantity(item.id, 1)}>+</button></div></div>
                <b>{money((Number(item.price || 0) * (1 - Number(item.discount || 0) / 100)) * item.cartQty)}</b>
              </div>
            ))}
          </div>
          <button type="button" className={style.note}><MdOutlineNoteAdd /> Add order note</button>
          <div className={style.totals}>
            <div><span>Subtotal ({itemCount} items)</span><strong>{money(subtotal)}</strong><small>{riel(subtotal)}</small></div>
            <div><span>Invoice discount <MdEdit /></span><strong className={style.discountAmount}>-{money(fixedDiscount)}</strong><small className={style.discountAmount}>-{riel(fixedDiscount)}</small></div>
            <div><span>Tax</span><strong>{money(0)}</strong><small>{riel(0)}</small></div>
            <div className={style.total}><strong>TOTAL</strong><strong>{money(finalTotal)}</strong><small>{riel(finalTotal)}</small></div>
            <button className={style.checkout} type="button" onClick={handleOpenCheckout} disabled={!itemCount}>Checkout · {money(finalTotal)} <MdChevronRight /></button>
            <div className={style.actions}><button type="button" onClick={handlePrintInvoice}><MdPrint /> Print receipt</button><button type="button" disabled>Hold</button><button type="button" onClick={() => setCart([])} disabled={!itemCount}><MdDelete /> Clear</button></div>
          </div>
        </aside>
      </div>
      <TakePaymentModal
        open={checkoutModalOpen}
        onCancel={() => setCheckoutModalOpen(false)}
        onConfirm={handleConfirmPayment}
        submitting={Boolean(submittingPaymentFormat)}
        submittingFormat={submittingPaymentFormat}
        customerName={customer?.name || "Walk-in guest"}
        items={invoiceItems}
        totalQuantity={itemCount}
        subtotalCents={cartSummary.grossCents}
        discountCents={cartSummary.savingsCents + fixedDiscountCents}
        taxCents={0}
        totalCents={finalTotalCents}
        exchangeRate={khrExchangeRate}
        khrSymbol={khrSymbol}
        initialMethod="ABA Bank"
      />
    </MainPage>
  );
}
