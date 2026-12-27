import { useEffect, useMemo, useRef, useState } from "react";
import {
  BankOutlined,
  CheckOutlined,
  ClockCircleOutlined,
  CloseOutlined,
  CreditCardOutlined,
  DeleteOutlined,
  DollarOutlined,
  DownOutlined,
  EditOutlined,
  EyeOutlined,
  ExclamationCircleOutlined,
  FilterOutlined,
  PercentageOutlined,
  PictureOutlined,
  PlusOutlined,
  ReloadOutlined,
  ShoppingOutlined,
  TagOutlined,
  UserOutlined,
} from "@ant-design/icons";
import {
  Button,
  Image,
  Input,
  InputNumber,
  message,
  Modal,
  Pagination,
  Space,
  Spin,
  Table,
  Tag,
} from "antd";
import {
  MdAccessTime,
  MdAccountBalanceWallet,
  MdCheckCircle,
  MdErrorOutline,
  MdFilterList,
} from "react-icons/md";
import MainPage from "../../component/layout/MainPage";
import { request } from "../../util/helper";
import { configStore } from "../../store/configStore";
import { getProfile } from "../../store/profile.store";
import { useNavigate } from "react-router-dom";
import "./OrderPage.css";

const AVATAR_PALETTE = [
  "#4f46e5",
  "#8b5cf6",
  "#0891b2",
  "#d97706",
  "#ec4899",
  "#2563eb",
  "#059669",
];

const formatAmount = (value) => {
  const amount = Number(value);
  return `$${
    Number.isFinite(amount)
      ? amount.toLocaleString("en-US", {
          minimumFractionDigits: 2,
          maximumFractionDigits: 2,
        })
      : "0.00"
  }`;
};

const getPaymentStatus = (order) => {
  const total = Number(order.total_amount) || 0;
  const paid = Number(order.paid_amount) || 0;
  if (paid >= total) return { label: "Paid", color: "green" };
  if (paid > 0) return { label: "Partial", color: "orange" };
  return { label: "Due", color: "red" };
};

const formatPaymentMethod = (value) => {
  if (!value) return "—";
  return String(value).trim().toLowerCase() === "cash" ? "Cash" : value;
};

const formatOrderDateTime = (value) => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  const d = date.toLocaleDateString("en-US");
  const t = date.toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
  });
  return `${d}, ${t}`;
};

function WhiteSparkline({ values }) {
  const series = values.length > 1 ? values : [0, ...values, 1];
  const min = Math.min(...series, 0);
  const max = Math.max(...series, 1);
  const range = max - min || 1;
  const path = series
    .map((value, index) => {
      const x = 3 + (index / (series.length - 1)) * 68;
      const y = 25 - ((value - min) / range) * 19;
      return `${index ? "L" : "M"}${x},${y}`;
    })
    .join(" ");

  return (
    <svg className="order-metric-sparkline" viewBox="0 0 74 30" aria-hidden="true">
      <path
        d={path}
        fill="none"
        stroke="rgba(255,255,255,0.9)"
        strokeWidth="2.1"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

const canChangeSavedOrderDiscount = () => {
  const roleName = String(getProfile()?.role_name ?? "").trim().toLowerCase();
  return roleName === "admin" || roleName === "manager";
};

const getCustomerPercentageDiscount = (order) => {
  const discountType = String(
    order?.current_customer_discount_type ??
      order?.customer_discount_type ??
      "none"
  )
    .trim()
    .toLowerCase();
  const discountValue = Number(
    order?.current_customer_discount_value ?? order?.customer_discount_value ?? 0
  );
  return discountType === "percentage" && Number.isFinite(discountValue)
    ? Math.min(100, Math.max(0, discountValue))
    : 0;
};

const getImageUrl = (image) => {
  if (!image) return "";
  if (/^https?:\/\//i.test(image)) return image;
  const baseUrl = configStore.getState().baseUrl;
  return `${String(baseUrl || "").replace(/\/api\/?$/, "")}${image}`;
};

const loadOrders = async ({ start_date = "", end_date = "" } = {}) => {
  const response = await request("order", "get", { start_date, end_date });
  if (!response || response.error) {
    message.error(response?.error || "Could not load sales history.");
    return null;
  }
  if (!Array.isArray(response.list)) {
    message.error("The sales history response is invalid.");
    return null;
  }
  return response.list;
};

function OrderPage() {
  const navigate = useNavigate();
  const [orders, setOrders] = useState([]);
  const [visibleOrders, setVisibleOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchText, setSearchText] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [paymentMethodFilter, setPaymentMethodFilter] = useState("all");
  const [statusPickerOpen, setStatusPickerOpen] = useState(false);
  const [paymentPickerOpen, setPaymentPickerOpen] = useState(false);
  const statusPickerRef = useRef(null);
  const paymentPickerRef = useRef(null);
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(6);
  const [selectedOrder, setSelectedOrder] = useState(null);
  const [discountPercent, setDiscountPercent] = useState(0);
  const [discountPercentEdited, setDiscountPercentEdited] = useState(false);
  const [discountSubmitting, setDiscountSubmitting] = useState(false);

  const selectedOrderItems = useMemo(
    () => selectedOrder?.items || [],
    [selectedOrder]
  );
  const selectedOrderItemCount = useMemo(
    () =>
      selectedOrderItems.reduce(
        (total, item) => total + (Number(item.quantity) || 0),
        0
      ),
    [selectedOrderItems]
  );
  const selectedOrderCustomerDiscountType = String(
    selectedOrder?.current_customer_discount_type ??
      selectedOrder?.customer_discount_type ??
      "none"
  )
    .trim()
    .toLowerCase();
  const selectedOrderCustomerDiscountValue =
    getCustomerPercentageDiscount(selectedOrder);
  const selectedOrderDiscountTotal = Number(selectedOrder?.discount_amount) || 0;
  const selectedOrderDue = Math.max(
    0,
    (Number(selectedOrder?.total_amount) || 0) -
      (Number(selectedOrder?.paid_amount) || 0)
  );
  const selectedOrderPaymentStatus = selectedOrder
    ? getPaymentStatus(selectedOrder)
    : null;

  useEffect(() => {
    let active = true;
    loadOrders().then((list) => {
      if (!active) return;
      if (list) {
        setOrders(list);
        setVisibleOrders(list);
      }
      setLoading(false);
    });

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!statusPickerOpen && !paymentPickerOpen) return undefined;
    const handleOutside = (event) => {
      if (statusPickerRef.current && !statusPickerRef.current.contains(event.target)) {
        setStatusPickerOpen(false);
      }
      if (paymentPickerRef.current && !paymentPickerRef.current.contains(event.target)) {
        setPaymentPickerOpen(false);
      }
    };
    const handleEscape = (event) => {
      if (event.key === "Escape") {
        setStatusPickerOpen(false);
        setPaymentPickerOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleEscape);
    };
  }, [statusPickerOpen, paymentPickerOpen]);

  const filteredOrders = useMemo(() => {
    const search = searchText.trim().toLowerCase();
    return visibleOrders.filter((order) => {
      const dateStr = formatOrderDateTime(order.create_at).toLowerCase();
      const matchesSearch =
        !search ||
        [
          order.order_no,
          order.customer_name,
          order.create_by,
          order.payment_method,
          order.remark,
          dateStr,
        ].some((value) => String(value ?? "").toLowerCase().includes(search));
      const matchesStatus =
        statusFilter === "all" || getPaymentStatus(order).label === statusFilter;
      const matchesPaymentMethod =
        paymentMethodFilter === "all" ||
        formatPaymentMethod(order.payment_method) === paymentMethodFilter;
      return matchesSearch && matchesStatus && matchesPaymentMethod;
    });
  }, [visibleOrders, searchText, statusFilter, paymentMethodFilter]);

  const paginatedOrders = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredOrders.slice(start, start + pageSize);
  }, [filteredOrders, currentPage, pageSize]);

  const applyDateFilter = async () => {
    if (startDate && endDate && startDate > endDate) {
      message.warning("Start date must be before end date.");
      return;
    }
    setLoading(true);
    try {
      const list = await loadOrders({
        start_date: startDate,
        end_date: endDate,
      });
      if (list) {
        setOrders(list);
        setVisibleOrders(list);
        setCurrentPage(1);
      }
    } finally {
      setLoading(false);
    }
  };

  const resetFilters = async () => {
    setSearchText("");
    setStartDate("");
    setEndDate("");
    setStatusFilter("all");
    setPaymentMethodFilter("all");
    setCurrentPage(1);
    setLoading(true);
    try {
      const list = await loadOrders();
      if (list) {
        setOrders(list);
        setVisibleOrders(list);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteOrder = (order) => {
    Modal.confirm({
      title: "Delete order?",
      content: `Are you sure you want to delete order "${order.order_no || `#${order.id}`}"?`,
      okText: "Delete",
      cancelText: "Cancel",
      okButtonProps: { danger: true },
      onOk: async () => {
        const res = await request("order", "delete", { Id: order.id });
        if (!res || res === false || res.error) {
          message.error(res?.error || "Could not delete order.");
          return;
        }
        message.success(res.message || "Order deleted successfully.");
        const list = await loadOrders({
          start_date: startDate,
          end_date: endDate,
        });
        if (list) {
          setOrders(list);
          setVisibleOrders(list);
        }
      },
    });
  };

  const handleApplyAdditionalDiscount = () => {
    if (!selectedOrder) return;
    const percent = Number(discountPercent);
    const currentTotalCents = Math.round(Number(selectedOrder.total_amount) * 100);
    const paidAmountCents = Math.round(
      (Number(selectedOrder.paid_amount) || 0) * 100
    );
    if (!Number.isFinite(percent) || percent <= 0 || percent > 100) {
      message.error("Enter a discount greater than 0% and no more than 100%.");
      return;
    }

    const discountCents = Math.round((currentTotalCents * percent) / 100);
    const updatedTotalCents = currentTotalCents - discountCents;
    if (updatedTotalCents < paidAmountCents) {
      message.error(
        "The discount cannot reduce the total below the amount already paid."
      );
      return;
    }

    Modal.confirm({
      title: "Apply additional discount?",
      content: `Apply ${percent.toFixed(2)}% ($${(discountCents / 100).toFixed(
        2
      )}) to the current total of ${formatAmount(
        selectedOrder.total_amount
      )}? The new total will be ${formatAmount(updatedTotalCents / 100)}.`,
      okText: "Apply",
      cancelText: "Cancel",
      onOk: async () => {
        setDiscountSubmitting(true);
        try {
          const response = await request("order/discount", "patch", {
            id: selectedOrder.id,
            percent,
          });
          if (!response || response.error || !response.order) {
            message.error(response?.error || "Could not update the order discount.");
            return;
          }

          const updatedOrder = response.order;
          const mergeOrder = (order) =>
            Number(order.id) === Number(updatedOrder.id)
              ? { ...order, ...updatedOrder }
              : order;
          setOrders((current) => current.map(mergeOrder));
          setVisibleOrders((current) => current.map(mergeOrder));
          setSelectedOrder((current) =>
            current && Number(current.id) === Number(updatedOrder.id)
              ? { ...current, ...updatedOrder }
              : current
          );
          setDiscountPercent(0);
          setDiscountPercentEdited(false);
          message.success(response.message || "Order discount updated.");
        } finally {
          setDiscountSubmitting(false);
        }
      },
    });
  };

  const openOrderDetails = (order) => {
    setSelectedOrder(order);
    setDiscountPercent(getCustomerPercentageDiscount(order));
    setDiscountPercentEdited(false);
  };

  const totalRevenue = orders.reduce(
    (total, order) => total + (Number(order.total_amount) || 0),
    0
  );
  const collectedAmount = orders.reduce(
    (total, order) => total + (Number(order.paid_amount) || 0),
    0
  );
  const fullyPaidCount = orders.filter(
    (order) => getPaymentStatus(order).label === "Paid"
  ).length;
  const partialPaidCount = orders.filter(
    (order) => getPaymentStatus(order).label === "Partial"
  ).length;
  const unpaidDueCount = orders.filter(
    (order) => getPaymentStatus(order).label === "Due"
  ).length;
  const dueOrders = orders.filter(
    (order) => getPaymentStatus(order).label !== "Paid"
  );
  const dueAmount = dueOrders.reduce(
    (total, order) =>
      total +
      Math.max(
        0,
        (Number(order.total_amount) || 0) - (Number(order.paid_amount) || 0)
      ),
    0
  );
  const averageOrderValue = orders.length ? totalRevenue / orders.length : 0;
  const collectedPct = totalRevenue
    ? ((collectedAmount / totalRevenue) * 100).toFixed(1)
    : "0.0";
  const recentOrders = [...orders].slice(0, 8).reverse();
  const paymentMethodStats = useMemo(() => {
    const counts = new Map();
    orders.forEach((order) => {
      const label = formatPaymentMethod(order.payment_method);
      if (label === "—") return;
      counts.set(label, (counts.get(label) || 0) + 1);
    });
    return [...counts.entries()].map(([method, count]) => ({
      value: method,
      label: method,
      count,
      initial: method.charAt(0).toUpperCase(),
      tone: /wing/i.test(method)
        ? "wing"
        : /acleda/i.test(method)
          ? "acleda"
          : /aba/i.test(method)
            ? "aba"
            : /cash/i.test(method)
              ? "cash"
              : "bank",
    }));
  }, [orders]);

  const rangeStart = filteredOrders.length ? (currentPage - 1) * pageSize + 1 : 0;
  const rangeEnd = Math.min(currentPage * pageSize, filteredOrders.length);

  return (
    <MainPage loading={loading}>
      <div className="order-page">
        <section className="order-page-heading">
          <div className="order-title-line">
            <h1 className="order-history-title">Order Management Hub</h1>
            <span className="order-live-badge">
              <span />
              Live • {orders.length} {orders.length === 1 ? "Order" : "Orders"} •{" "}
              {formatAmount(totalRevenue)}
            </span>
          </div>
        </section>

        <section className="order-metrics" aria-label="Order summary">
          <article className="order-metric order-metric-green">
            <div className="order-metric-heading">
              <span className="order-metric-title-wrap">
                <span className="order-metric-icon">
                  <ShoppingOutlined />
                </span>
                <span>Total Orders</span>
              </span>
              <span className="order-metric-badge">
                <i />
                Live
              </span>
            </div>
            <div className="order-metric-value-row">
              <div className="order-metric-value-col">
                <strong>{orders.length}</strong>
                <span className="order-metric-footer">
                  Total Orders ({formatAmount(totalRevenue)} total revenue)
                </span>
              </div>
              <WhiteSparkline
                values={recentOrders.map((order) => Number(order.total_amount) || 0)}
              />
            </div>
          </article>

          <article className="order-metric order-metric-blue">
            <div className="order-metric-heading">
              <span className="order-metric-title-wrap">
                <span className="order-metric-icon">
                  <CreditCardOutlined />
                </span>
                <span>Paid Orders</span>
              </span>
            </div>
            <div className="order-metric-value-row">
              <div className="order-metric-value-col">
                <strong>{fullyPaidCount} Paid</strong>
                <span className="order-metric-footer">
                  {formatAmount(collectedAmount)} collected ({collectedPct}%)
                </span>
              </div>
              <WhiteSparkline
                values={recentOrders.map((order) => Number(order.paid_amount) || 0)}
              />
            </div>
          </article>

          <article className="order-metric order-metric-amber">
            <div className="order-metric-heading">
              <span className="order-metric-title-wrap">
                <span className="order-metric-icon">
                  <ClockCircleOutlined />
                </span>
                <span>Pending / Due</span>
              </span>
              <span className="order-metric-badge">{dueOrders.length} Due</span>
            </div>
            <div className="order-metric-value-row">
              <div className="order-metric-value-col">
                <strong>{dueOrders.length} Due</strong>
                <span className="order-metric-footer">
                  {formatAmount(dueAmount)} pending
                </span>
              </div>
              <WhiteSparkline
                values={recentOrders.map((order) =>
                  Math.max(
                    0,
                    (Number(order.total_amount) || 0) -
                      (Number(order.paid_amount) || 0)
                  )
                )}
              />
            </div>
          </article>

          <article className="order-metric order-metric-purple">
            <div className="order-metric-heading">
              <span className="order-metric-title-wrap">
                <span className="order-metric-icon">
                  <DollarOutlined />
                </span>
                <span>Average Order Value</span>
              </span>
            </div>
            <div className="order-metric-value-row">
              <div className="order-metric-value-col">
                <strong>{formatAmount(averageOrderValue)}</strong>
                <span className="order-metric-footer">
                  Across {orders.length}{" "}
                  {orders.length === 1 ? "transaction" : "transactions"}
                </span>
              </div>
              <WhiteSparkline
                values={recentOrders.map((order) => Number(order.total_amount) || 0)}
              />
            </div>
          </article>
        </section>

        <section className="order-filter-bar">
          <Input.Search
            allowClear
            placeholder="Search orders, customers, payment method, date..."
            aria-label="Search orders"
            value={searchText}
            onChange={(event) => {
              setSearchText(event.target.value);
              setCurrentPage(1);
            }}
            className="order-history-search"
          />
          <div className="order-date-range">
            <Input
              type="date"
              aria-label="Start date"
              value={startDate}
              onChange={(event) => setStartDate(event.target.value)}
              className="order-history-date"
            />
            <span>to</span>
            <Input
              type="date"
              aria-label="End date"
              value={endDate}
              onChange={(event) => setEndDate(event.target.value)}
              className="order-history-date"
            />
          </div>
          <div className="order-rich-filter-wrap" ref={statusPickerRef}>
            <button
              type="button"
              className={`order-rich-trigger order-status-filter ${statusPickerOpen ? "is-open" : ""}`}
              aria-haspopup="listbox"
              aria-expanded={statusPickerOpen}
              aria-label="Filter by payment status"
              onClick={() => {
                setPaymentPickerOpen(false);
                setStatusPickerOpen((open) => !open);
              }}
            >
              <span>
                {statusFilter === "all" ? "Status: All Statuses" : `Status: ${statusFilter}`}
              </span>
              <DownOutlined
                className={`order-rich-arrow ${statusPickerOpen ? "is-open" : ""}`}
              />
            </button>

            {statusPickerOpen && (
              <div className="order-rich-dropdown" role="dialog" aria-label="Filter by status">
                <div className="order-rich-kicker">FILTER BY STATUS</div>
                <div className="order-rich-list" role="listbox">
                  {[
                    {
                      value: "all",
                      label: "All Statuses",
                      pill: `${orders.length} ${orders.length === 1 ? "order" : "orders"}`,
                      tone: "all",
                      icon: MdFilterList,
                    },
                    {
                      value: "Paid",
                      label: "Paid",
                      pill: `${fullyPaidCount} Paid`,
                      tone: "paid",
                      icon: MdCheckCircle,
                    },
                    {
                      value: "Partial",
                      label: "Partial",
                      pill: `${partialPaidCount} Partial`,
                      tone: "partial",
                      icon: MdAccessTime,
                    },
                    {
                      value: "Due",
                      label: "Due",
                      pill: `${unpaidDueCount} Due`,
                      tone: "due",
                      icon: MdErrorOutline,
                    },
                  ].map((item) => {
                    const Icon = item.icon;
                    const active = statusFilter === item.value;
                    return (
                      <button
                        type="button"
                        role="option"
                        aria-selected={active}
                        key={item.value}
                        className={`order-rich-option ${active ? "is-active" : ""}`}
                        onClick={() => {
                          setStatusFilter(item.value);
                          setCurrentPage(1);
                          setStatusPickerOpen(false);
                        }}
                      >
                        <span className={`order-rich-ico tone-${item.tone}`}>
                          <Icon aria-hidden="true" />
                        </span>
                        <span className="order-rich-label">{item.label}</span>
                        <span className={`order-rich-pill tone-${item.tone}`}>{item.pill}</span>
                        <span className="order-rich-check" aria-hidden="true">
                          {active && <CheckOutlined />}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          <div className="order-rich-filter-wrap" ref={paymentPickerRef}>
            <button
              type="button"
              className={`order-rich-trigger order-payment-filter ${paymentPickerOpen ? "is-open" : ""}`}
              aria-haspopup="listbox"
              aria-expanded={paymentPickerOpen}
              aria-label="Filter by payment method"
              onClick={() => {
                setStatusPickerOpen(false);
                setPaymentPickerOpen((open) => !open);
              }}
            >
              <span>
                {paymentMethodFilter === "all"
                  ? "Payment: All Methods"
                  : `Payment: ${paymentMethodFilter}`}
              </span>
              <DownOutlined
                className={`order-rich-arrow ${paymentPickerOpen ? "is-open" : ""}`}
              />
            </button>

            {paymentPickerOpen && (
              <div className="order-rich-dropdown" role="dialog" aria-label="Filter by payment method">
                <div className="order-rich-kicker">FILTER BY PAYMENT</div>
                <div className="order-rich-list" role="listbox">
                  <button
                    type="button"
                    role="option"
                    aria-selected={paymentMethodFilter === "all"}
                    className={`order-rich-option ${paymentMethodFilter === "all" ? "is-active" : ""}`}
                    onClick={() => {
                      setPaymentMethodFilter("all");
                      setCurrentPage(1);
                      setPaymentPickerOpen(false);
                    }}
                  >
                    <span className="order-rich-ico tone-all">
                      <MdAccountBalanceWallet aria-hidden="true" />
                    </span>
                    <span className="order-rich-label">All Methods</span>
                    <span className="order-rich-pill tone-all">
                      {orders.length} {orders.length === 1 ? "order" : "orders"}
                    </span>
                    <span className="order-rich-check" aria-hidden="true">
                      {paymentMethodFilter === "all" && <CheckOutlined />}
                    </span>
                  </button>

                  {paymentMethodStats.map((item) => {
                    const active = paymentMethodFilter === item.value;
                    return (
                      <button
                        type="button"
                        role="option"
                        aria-selected={active}
                        key={item.value}
                        className={`order-rich-option ${active ? "is-active" : ""}`}
                        onClick={() => {
                          setPaymentMethodFilter(item.value);
                          setCurrentPage(1);
                          setPaymentPickerOpen(false);
                        }}
                      >
                        <span className={`order-rich-ico tone-${item.tone}`}>
                          {item.initial}
                        </span>
                        <span className="order-rich-label">{item.label}</span>
                        <span className={`order-rich-pill tone-${item.tone}`}>
                          {item.count} {item.count === 1 ? "order" : "orders"}
                        </span>
                        <span className="order-rich-check" aria-hidden="true">
                          {active && <CheckOutlined />}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
          <Button
            className="order-reset-button"
            icon={<ReloadOutlined />}
            onClick={resetFilters}
          >
            Reset
          </Button>
          <Button
            type="primary"
            className="order-filter-button"
            icon={<FilterOutlined />}
            onClick={applyDateFilter}
            loading={loading}
          >
            Filter
          </Button>
          <Button
            className="order-new-button"
            type="primary"
            icon={<PlusOutlined />}
            onClick={() => navigate("/pos")}
          >
            New Order
          </Button>
        </section>

        <Spin spinning={loading}>
          <div className="order-cards-grid">
            {paginatedOrders.length === 0 ? (
              <div className="order-empty-box">No orders found</div>
            ) : (
              paginatedOrders.map((order, index) => {
                const status = getPaymentStatus(order);
                const customerName = order.customer_name || "Walk-in";
                const initials =
                  customerName
                    .split(/\s+/)
                    .slice(0, 2)
                    .map((part) => part[0])
                    .join("")
                    .toUpperCase() || "W";
                const avatarColor =
                  AVATAR_PALETTE[(Number(order.id) || index) % AVATAR_PALETTE.length];
                const dueAmt = Math.max(
                  0,
                  (Number(order.total_amount) || 0) -
                    (Number(order.paid_amount) || 0)
                );

                const method = formatPaymentMethod(order.payment_method);
                const normalizedMethod = String(order.payment_method || "").toLowerCase();
                const isCard = /visa|card/.test(normalizedMethod);
                const isCash = /cash/.test(normalizedMethod);
                const methodLabel = /aba/.test(normalizedMethod)
                  ? "ABA"
                  : /acleda/.test(normalizedMethod)
                    ? "A"
                    : /wing/.test(normalizedMethod)
                      ? "W"
                      : null;

                return (
                  <article className="order-card" key={order.id}>
                    <div className="order-card-top">
                      <div className="order-card-identity">
                        <span className="order-code-text">
                          {order.order_no || `#${order.id}`}
                        </span>
                        <span
                          className="order-customer-avatar"
                          style={{ backgroundColor: avatarColor }}
                        >
                          {initials}
                        </span>
                        <div className="order-customer-meta">
                          <span className="order-customer-name">{customerName}</span>
                          <span className="order-customer-time">
                            {formatOrderDateTime(order.create_at)}
                          </span>
                        </div>
                      </div>

                      <div className="order-card-badges">
                        <Tag
                          className={`order-payment-status order-payment-${status.label.toLowerCase()}`}
                        >
                          [ {status.label.toUpperCase()} ]
                        </Tag>
                        <span className="order-payment-method">
                          <span
                            className={`order-method-icon${
                              methodLabel ? ` order-method-${methodLabel.toLowerCase()}` : ""
                            }`}
                          >
                            {methodLabel ||
                              (isCard ? (
                                <CreditCardOutlined />
                              ) : isCash ? (
                                <DollarOutlined />
                              ) : (
                                <BankOutlined />
                              ))}
                          </span>
                          <span>{method}</span>
                        </span>
                      </div>
                    </div>

                    <div className="order-card-amounts">
                      <div className="order-amt-item order-amt-item--total">
                        <span>Total:</span>
                        <strong>{formatAmount(order.total_amount)}</strong>
                      </div>
                      <div className="order-amt-item">
                        <span>Paid:</span>
                        <strong>{formatAmount(order.paid_amount)}</strong>
                      </div>
                      <div
                        className={`order-amt-item ${
                          dueAmt > 0 ? "order-amt-item--due" : ""
                        }`}
                      >
                        <span>Due:</span>
                        <strong>{formatAmount(dueAmt)}</strong>
                      </div>
                      <div className="order-amt-item">
                        <span>Discount:</span>
                        <strong>{formatAmount(order.discount_amount)}</strong>
                      </div>
                    </div>

                    <div className="order-card-footer">
                      <div className="order-card-actions">
                        <Button
                          className="order-view-btn"
                          icon={<EyeOutlined />}
                          onClick={() => openOrderDetails(order)}
                        >
                          View Details
                        </Button>
                        <Button
                          className="order-inline-btn"
                          icon={<EditOutlined />}
                          onClick={() => openOrderDetails(order)}
                        >
                          Edit
                        </Button>
                        <Button
                          className="order-inline-btn order-inline-btn--danger"
                          icon={<DeleteOutlined />}
                          onClick={() => handleDeleteOrder(order)}
                        >
                          Delete
                        </Button>
                      </div>
                      <span className="order-cashier-tag">
                        <UserOutlined />
                        <span>{order.create_by || "—"}</span>
                      </span>
                    </div>
                  </article>
                );
              })
            )}
          </div>
        </Spin>

        <div className="order-pagination-bar">
          <span>
            Showing {rangeStart}–{rangeEnd} of {filteredOrders.length} orders • Matrix
            Card View
          </span>
          <Pagination
            current={currentPage}
            pageSize={pageSize}
            total={filteredOrders.length}
            showSizeChanger
            pageSizeOptions={["6", "10", "20"]}
            onChange={(page, size) => {
              setCurrentPage(page);
              if (size !== pageSize) {
                setPageSize(size);
                setCurrentPage(1);
              }
            }}
          />
        </div>

        <Modal
          title={
            <div className="order-details-modal-title">
              <span className="order-modal-title-icon">
                <ShoppingOutlined />
              </span>
              <span className="order-modal-title-text">Order Details</span>
              <span className="order-details-item-count">
                Total Items: {selectedOrderItemCount}
              </span>
            </div>
          }
          className="order-details-modal"
          open={Boolean(selectedOrder)}
          onCancel={() => setSelectedOrder(null)}
          closeIcon={<CloseOutlined />}
          centered
          footer={null}
          width={1120}
          destroyOnHidden
        >
          <div className="order-financial-summary">
            <div className="order-financial-grid">
              <div className="order-financial-item order-financial-discount">
                <span className="order-financial-label">
                  <TagOutlined /> Total Discount
                </span>
                <strong>{formatAmount(selectedOrderDiscountTotal)}</strong>
              </div>
              <div className="order-financial-item order-financial-total">
                <span className="order-financial-label">
                  <ShoppingOutlined /> Total
                </span>
                <strong>{formatAmount(selectedOrder?.total_amount)}</strong>
              </div>
              <div className="order-financial-item order-financial-paid">
                <span className="order-financial-label">
                  <CreditCardOutlined /> Paid
                </span>
                <strong>{formatAmount(selectedOrder?.paid_amount)}</strong>
              </div>
              <div className="order-financial-item order-financial-due">
                <span className="order-financial-label">
                  <ExclamationCircleOutlined /> Due
                </span>
                <strong>{formatAmount(selectedOrderDue)}</strong>
              </div>
            </div>
            <div className="order-cashier-row">
              <span className="order-cashier-avatar">
                {(selectedOrder?.create_by || "?").trim().charAt(0).toUpperCase()}
              </span>
              <span>
                Cashier: <strong>{selectedOrder?.create_by || "—"}</strong>
              </span>
              <Tag>{getProfile()?.role_name || "Staff"}</Tag>
            </div>
            {(selectedOrderCustomerDiscountValue > 0 ||
              Number(selectedOrder?.customer_discount_amount) > 0 ||
              Number(selectedOrder?.manual_discount_amount) > 0) && (
              <div className="order-discount-extra-info">
                {selectedOrderCustomerDiscountType === "percentage" &&
                  selectedOrderCustomerDiscountValue > 0 && (
                    <span>
                      Customer discount:{" "}
                      {selectedOrderCustomerDiscountValue.toFixed(2)}%
                    </span>
                  )}
                {(selectedOrder?.current_customer_discount_type ??
                  selectedOrder?.customer_discount_type) === "fixed" &&
                  Number(selectedOrder?.customer_discount_amount) > 0 && (
                    <span>
                      Customer fixed discount:{" "}
                      {formatAmount(selectedOrder.customer_discount_amount)}
                    </span>
                  )}
                {Number(selectedOrder?.manual_discount_amount) > 0 && (
                  <span>
                    Additional discount:{" "}
                    {formatAmount(selectedOrder.manual_discount_amount)}
                  </span>
                )}
              </div>
            )}
          </div>
          <div className="order-details-actions">
            {canChangeSavedOrderDiscount() && (
              <div className="order-discount-controls">
                <Space.Compact className="order-discount-input">
                  <InputNumber
                    min={0.01}
                    max={100}
                    precision={2}
                    placeholder="0.00"
                    aria-label="Additional discount percentage"
                    value={discountPercent}
                    onChange={(value) => {
                      setDiscountPercent(value ?? 0);
                      setDiscountPercentEdited(true);
                    }}
                  />
                  <span className="order-discount-percent-suffix">%</span>
                </Space.Compact>
                <Button
                  type="primary"
                  className="order-history-primary-button"
                  icon={<PercentageOutlined />}
                  loading={discountSubmitting}
                  disabled={
                    !Number(discountPercent) ||
                    (Number(selectedOrder?.manual_discount_amount) > 0 &&
                      !discountPercentEdited)
                  }
                  onClick={handleApplyAdditionalDiscount}
                >
                  Apply Discount
                </Button>
                {Number(selectedOrder?.manual_discount_amount) > 0 &&
                  !discountPercentEdited && (
                    <span className="order-discount-applied-hint">
                      Additional discount already applied. Change the percentage to
                      add another.
                    </span>
                  )}
              </div>
            )}
            {selectedOrderPaymentStatus && (
              <div className="order-modal-payment-status">
                <span>Payment Status:</span>
                <Tag
                  className={`order-payment-status order-payment-${selectedOrderPaymentStatus.label.toLowerCase()}`}
                >
                  {selectedOrderPaymentStatus.label.toUpperCase()}
                </Tag>
              </div>
            )}
          </div>
          <Table
            className="order-details-table"
            dataSource={(selectedOrder?.items || []).map((item, index) => ({
              ...item,
              detail_key: `${item.product_id ?? "item"}-${index}`,
            }))}
            rowKey="detail_key"
            scroll={{ x: 950 }}
            pagination={{ pageSize: 5, showSizeChanger: false }}
            locale={{ emptyText: "No order items" }}
            columns={[
              {
                title: "Product",
                dataIndex: "name",
                key: "name",
                width: 280,
                render: (value, item) => (
                  <div className="order-detail-product-copy">
                    <strong>{value || "Item"}</strong>
                    <small>
                      {[item.category_name, item.brand].filter(Boolean).join(" · ") ||
                        "Product"}
                    </small>
                  </div>
                ),
              },
              {
                title: "Image",
                dataIndex: "image",
                key: "image",
                align: "center",
                width: 150,
                render: (image, item) =>
                  image ? (
                    <div className="order-detail-image-cell">
                      <Image
                        src={getImageUrl(image)}
                        alt={item.name || "Product"}
                        width={92}
                        height={62}
                        className="order-detail-image"
                        preview
                      />
                    </div>
                  ) : (
                    <div className="order-detail-image-placeholder">
                      <PictureOutlined />
                      <span>No image</span>
                    </div>
                  ),
              },
              {
                title: "Qty",
                dataIndex: "quantity",
                key: "quantity",
                align: "center",
                width: 90,
              },
              {
                title: "Price",
                dataIndex: "price",
                key: "price",
                align: "right",
                width: 130,
                render: formatAmount,
              },
              {
                title: "Discount",
                dataIndex: "discount",
                key: "discount",
                align: "center",
                width: 130,
                render: (value) =>
                  Number.isFinite(Number(value)) ? (
                    <Tag className="order-detail-discount-tag">
                      {Number(value).toFixed(2)}%
                    </Tag>
                  ) : (
                    "—"
                  ),
              },
              {
                title: "Total",
                dataIndex: "total",
                key: "total",
                align: "right",
                width: 140,
                render: (value) => (
                  <strong className="order-detail-total">{formatAmount(value)}</strong>
                ),
              },
            ]}
          />
        </Modal>
      </div>
    </MainPage>
  );
}

export default OrderPage;
