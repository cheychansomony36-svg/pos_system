import { useEffect, useMemo, useState } from "react";
import {
  BankOutlined,
  CloseOutlined,
  CreditCardOutlined,
  DollarOutlined,
  EyeOutlined,
  ExclamationCircleOutlined,
  PercentageOutlined,
  PictureOutlined,
  ShoppingOutlined,
  TagOutlined,
} from "@ant-design/icons";
import {
  Button,
  Image,
  Input,
  InputNumber,
  message,
  Modal,
  Select,
  Space,
  Table,
  Tag,
} from "antd";
import MainPage from "../../component/layout/MainPage";
import { request } from "../../util/helper";
import { configStore } from "../../store/configStore";
import { getProfile } from "../../store/profile.store";
import { useNavigate } from "react-router-dom";
import "./OrderPage.css";

const formatAmount = (value) => {
  const amount = Number(value);
  return `$${Number.isFinite(amount) ? amount.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }) : "0.00"}`;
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
  return String(value).trim().toLowerCase() === "cash"
    ? "Cash"
    : value;
};

const getDateParts = (value) => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return {
    date: date.toLocaleDateString("en-US"),
    time: date.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }),
  };
};

function OrderSparkline({ values, color }) {
  const series = values.length ? values : [0, 0, 0, 0];
  const min = Math.min(...series);
  const max = Math.max(...series);
  const range = max - min || 1;
  const path = series.map((value, index) => {
    const x = series.length === 1 ? 2 : 2 + (index / (series.length - 1)) * 76;
    const y = 31 - ((value - min) / range) * 23;
    return `${index ? "L" : "M"}${x},${y}`;
  }).join(" ");

  return (
    <svg className="order-metric-sparkline" viewBox="0 0 80 38" aria-hidden="true">
      <path d={path} fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

function OrderMetric({ title, value, note, badge, tone, sparkline }) {
  return (
    <article className={`order-metric order-metric-${tone}`}>
      <div className="order-metric-heading">
        <span>{title}</span>
        <span className="order-metric-badge">{badge}</span>
      </div>
      <div className="order-metric-value-row">
        <strong>{value}</strong>
        <OrderSparkline values={sparkline} color={`var(--order-${tone}-accent)`} />
      </div>
      <div className="order-metric-footer">
        <span>{note}</span>
      </div>
    </article>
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
  ).trim().toLowerCase();
  const discountValue = Number(
    order?.current_customer_discount_value ??
      order?.customer_discount_value ??
      0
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
  const [currentPage, setCurrentPage] = useState(1);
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
  ).trim().toLowerCase();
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

  const filteredOrders = useMemo(() => {
    const search = searchText.trim().toLowerCase();
    return visibleOrders.filter((order) => {
      const matchesSearch =
        !search ||
        [
          order.order_no,
          order.customer_name,
          order.create_by,
          order.payment_method,
          order.remark,
        ].some((value) => String(value ?? "").toLowerCase().includes(search));
      const matchesStatus =
        statusFilter === "all" || getPaymentStatus(order).label === statusFilter;
      const matchesPaymentMethod =
        paymentMethodFilter === "all" ||
        formatPaymentMethod(order.payment_method) === paymentMethodFilter;
      return matchesSearch && matchesStatus && matchesPaymentMethod;
    });
  }, [visibleOrders, searchText, statusFilter, paymentMethodFilter]);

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

  const handleApplyAdditionalDiscount = () => {
    if (!selectedOrder) return;
    const percent = Number(discountPercent);
    const currentTotalCents = Math.round(
      Number(selectedOrder.total_amount) * 100
    );
    const paidAmountCents = Math.round(
      (Number(selectedOrder.paid_amount) || 0) * 100
    );
    if (!Number.isFinite(percent) || percent <= 0 || percent > 100) {
      message.error("Enter a discount greater than 0% and no more than 100%.");
      return;
    }

    const discountCents = Math.round(currentTotalCents * percent / 100);
    const updatedTotalCents = currentTotalCents - discountCents;
    if (updatedTotalCents < paidAmountCents) {
      message.error("The discount cannot reduce the total below the amount already paid.");
      return;
    }

    Modal.confirm({
      title: "Apply additional discount?",
      content: `Apply ${percent.toFixed(2)}% ($${(discountCents / 100).toFixed(2)}) to the current total of ${formatAmount(selectedOrder.total_amount)}? The new total will be ${formatAmount(updatedTotalCents / 100)}.`,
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
  const dueOrders = orders.filter(
    (order) => getPaymentStatus(order).label !== "Paid"
  );
  const dueAmount = dueOrders.reduce(
    (total, order) =>
      total + Math.max(0, (Number(order.total_amount) || 0) - (Number(order.paid_amount) || 0)),
    0
  );
  const averageOrderValue = orders.length ? totalRevenue / orders.length : 0;
  const recentOrders = [...orders].slice(0, 8).reverse();
  const paymentMethodOptions = [
    ...new Set(
      orders
        .map((order) => formatPaymentMethod(order.payment_method))
        .filter((method) => method !== "—")
    ),
  ].map((method) => ({ value: method, label: method }));

  return (
    <MainPage>
      <div className="order-page">
        <section className="order-page-heading">
          <div className="order-title-line">
            <h1 className="order-history-title">Order</h1>
            <span className="order-live-badge">
              <span />
              Live · {orders.length} {orders.length === 1 ? "Order" : "Orders"} · {formatAmount(totalRevenue)}
            </span>
          </div>
        </section>

        <section className="order-metrics" aria-label="Order summary">
          <OrderMetric
            title="Total Orders"
            value={orders.length}
            note={`${formatAmount(totalRevenue)} total revenue`}
            badge="Live"
            tone="green"
            sparkline={recentOrders.map((order) => Number(order.total_amount) || 0)}
          />
          <OrderMetric
            title="Paid Orders"
            value={fullyPaidCount}
            note={`${formatAmount(collectedAmount)} collected`}
            badge={`${totalRevenue ? ((collectedAmount / totalRevenue) * 100).toFixed(1) : "0.0"}% collected`}
            tone="neutral"
            sparkline={recentOrders.map((order) => Number(order.paid_amount) || 0)}
          />
          <OrderMetric
            title="Pending / Due"
            value={dueOrders.length}
            note={`${formatAmount(dueAmount)} pending`}
            badge={`${dueOrders.length} Due`}
            tone="red"
            sparkline={recentOrders.map((order) =>
              Math.max(0, (Number(order.total_amount) || 0) - (Number(order.paid_amount) || 0))
            )}
          />
          <OrderMetric
            title="Average Order Value"
            value={formatAmount(averageOrderValue)}
            note={`Across ${orders.length} ${orders.length === 1 ? "transaction" : "transactions"}`}
            badge="USD"
            tone="blue"
            sparkline={recentOrders.map((order) => Number(order.total_amount) || 0)}
          />
        </section>

        <section className="order-filter-bar">
          <Input.Search
            allowClear
            placeholder="Search orders, customers, payment..."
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
          <Select
            value={statusFilter}
            onChange={(value) => {
              setStatusFilter(value);
              setCurrentPage(1);
            }}
            aria-label="Filter by payment status"
            className="order-status-filter"
            options={[
              { value: "all", label: "Status: All Statuses" },
              { value: "Paid", label: "Status: Paid" },
              { value: "Partial", label: "Status: Partial" },
              { value: "Due", label: "Status: Due" },
            ]}
          />
          <Select
            value={paymentMethodFilter}
            onChange={(value) => {
              setPaymentMethodFilter(value);
              setCurrentPage(1);
            }}
            aria-label="Filter by payment method"
            className="order-payment-filter"
            options={[
              { value: "all", label: "Payment Method: All" },
              ...paymentMethodOptions,
            ]}
          />
          <Button onClick={resetFilters}>Reset</Button>
          <Button
            type="primary"
            className="order-history-primary-button"
            onClick={applyDateFilter}
            loading={loading}
          >
            Filter
          </Button>
          <Button
            className="order-history-primary-button order-new-button"
            type="primary"
            icon={<ShoppingOutlined />}
            onClick={() => navigate("/pos")}
          >
            New Order
          </Button>
        </section>

        <div className="order-history-table">
          <Table
            dataSource={filteredOrders}
            loading={loading}
            rowKey="id"
            scroll={{ x: 1320 }}
            pagination={{
              current: currentPage,
              pageSize: 6,
              total: filteredOrders.length,
              showSizeChanger: false,
              onChange: setCurrentPage,
              showTotal: (total, range) =>
                `Showing ${range[0]}–${range[1]} of ${total} orders`,
            }}
            locale={{ emptyText: loading ? " " : "No orders found" }}
            columns={[
              {
                title: "Order No",
                dataIndex: "order_no",
                key: "order_no",
                width: 82,
                render: (value) => <strong className="order-number">{value || "—"}</strong>,
              },
              {
                title: "Customer",
                dataIndex: "customer_name",
                key: "customer_name",
                width: 130,
                sorter: (left, right) =>
                  String(left.customer_name || "").localeCompare(String(right.customer_name || "")),
                render: (value) => {
                  const name = value || "Walk-in";
                  const initials = name.split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase();
                  return (
                    <div className="order-customer-cell">
                      <span className="order-customer-avatar">{initials}</span>
                      <span>{name}</span>
                    </div>
                  );
                },
              },
              {
                title: "Total Discount",
                dataIndex: "discount_amount",
                key: "discount_amount",
                align: "right",
                width: 105,
                render: formatAmount,
              },
              {
                title: "Total Amount",
                dataIndex: "total_amount",
                key: "total_amount",
                align: "right",
                width: 108,
                render: formatAmount,
              },
              {
                title: "Paid Amount",
                dataIndex: "paid_amount",
                key: "paid_amount",
                align: "right",
                width: 100,
                render: formatAmount,
              },
              {
                title: "Due Amount",
                key: "due",
                align: "right",
                width: 100,
                render: (_, order) =>
                  formatAmount(
                    Math.max(0, (Number(order.total_amount) || 0) - (Number(order.paid_amount) || 0))
                  ),
              },
              {
                title: "Payment Status",
                key: "payment_status",
                align: "center",
                width: 110,
                render: (_, order) => {
                  const status = getPaymentStatus(order);
                  return (
                    <Tag className={`order-payment-status order-payment-${status.label.toLowerCase()}`}>
                      {status.label.toUpperCase()}
                    </Tag>
                  );
                },
              },
              {
                title: "Payment Method",
                dataIndex: "payment_method",
                key: "payment_method",
                width: 120,
                render: (value) => {
                  const method = formatPaymentMethod(value);
                  const normalized = String(value || "").toLowerCase();
                  const isCard = /visa|card/.test(normalized);
                  const isCash = /cash/.test(normalized);
                  const label = /aba/.test(normalized)
                    ? "ABA"
                    : /acleda/.test(normalized)
                      ? "A"
                      : /wing/.test(normalized)
                        ? "W"
                        : null;
                  return (
                    <span className="order-payment-method">
                      <span className={`order-method-icon${label ? ` order-method-${label.toLowerCase()}` : ""}`}>
                        {label || (isCard ? <CreditCardOutlined /> : isCash ? <DollarOutlined /> : <BankOutlined />)}
                      </span>
                      <span>{method}</span>
                    </span>
                  );
                },
              },
              {
                title: "Remark",
                dataIndex: "remark",
                key: "remark",
                width: 210,
                render: (value) => (
                  <span className="order-remark" title={value || ""}>{value || "—"}</span>
                ),
              },
              {
                title: "User",
                dataIndex: "create_by",
                key: "create_by",
                width: 78,
                sorter: (left, right) =>
                  String(left.create_by || "").localeCompare(String(right.create_by || "")),
                render: (value) => value || "—",
              },
              {
                title: "Order Date",
                dataIndex: "create_at",
                key: "create_at",
                width: 120,
                sorter: (left, right) =>
                  new Date(left.create_at).getTime() - new Date(right.create_at).getTime(),
                render: (value) => {
                  const parts = getDateParts(value);
                  return parts ? (
                    <span className="order-date-cell">
                      <span>{parts.date},</span>
                      <small>{parts.time}</small>
                    </span>
                  ) : "—";
                },
              },
              {
                title: "Action",
                key: "action",
                align: "center",
                width: 62,
                render: (_, order) => (
                  <Button
                    className="order-view-button"
                    size="small"
                    icon={<EyeOutlined />}
                    aria-label={`View order ${order.order_no}`}
                    onClick={() => openOrderDetails(order)}
                  />
                ),
              },
            ]}
          />
        </div>
      <Modal
        title={
          <div className="order-details-modal-title">
            <span className="order-modal-title-icon"><ShoppingOutlined /></span>
            <span className="order-modal-title-text">Order Details</span>
            <span className="order-details-item-count">Total Items: {selectedOrderItemCount}</span>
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
              <span className="order-financial-label"><TagOutlined /> Total Discount</span>
              <strong>{formatAmount(selectedOrderDiscountTotal)}</strong>
            </div>
            <div className="order-financial-item order-financial-total">
              <span className="order-financial-label"><ShoppingOutlined /> Total</span>
              <strong>{formatAmount(selectedOrder?.total_amount)}</strong>
            </div>
            <div className="order-financial-item order-financial-paid">
              <span className="order-financial-label"><CreditCardOutlined /> Paid</span>
              <strong>{formatAmount(selectedOrder?.paid_amount)}</strong>
            </div>
            <div className="order-financial-item order-financial-due">
              <span className="order-financial-label"><ExclamationCircleOutlined /> Due</span>
              <strong>{formatAmount(selectedOrderDue)}</strong>
            </div>
          </div>
          <div className="order-cashier-row">
            <span className="order-cashier-avatar">
              {(selectedOrder?.create_by || "?").trim().charAt(0).toUpperCase()}
            </span>
            <span>Cashier: <strong>{selectedOrder?.create_by || "—"}</strong></span>
            <Tag>{getProfile()?.role_name || "Staff"}</Tag>
          </div>
          {(selectedOrderCustomerDiscountValue > 0 ||
            Number(selectedOrder?.customer_discount_amount) > 0 ||
            Number(selectedOrder?.manual_discount_amount) > 0) && (
            <div className="order-discount-extra-info">
              {selectedOrderCustomerDiscountType === "percentage" &&
                selectedOrderCustomerDiscountValue > 0 && (
                  <span>Customer discount: {selectedOrderCustomerDiscountValue.toFixed(2)}%</span>
                )}
              {(selectedOrder?.current_customer_discount_type ??
                selectedOrder?.customer_discount_type) === "fixed" &&
                Number(selectedOrder?.customer_discount_amount) > 0 && (
                  <span>Customer fixed discount: {formatAmount(selectedOrder.customer_discount_amount)}</span>
                )}
              {Number(selectedOrder?.manual_discount_amount) > 0 && (
                <span>Additional discount: {formatAmount(selectedOrder.manual_discount_amount)}</span>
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
                    Additional discount already applied. Change the percentage to add another.
                  </span>
                )}
            </div>
          )}
          {selectedOrderPaymentStatus && (
            <div className="order-modal-payment-status">
              <span>Payment Status:</span>
              <Tag className={`order-payment-status order-payment-${selectedOrderPaymentStatus.label.toLowerCase()}`}>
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
                    {[item.category_name, item.brand].filter(Boolean).join(" · ") || "Product"}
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
              render: (value) => Number.isFinite(Number(value)) ? (
                <Tag className="order-detail-discount-tag">{Number(value).toFixed(2)}%</Tag>
              ) : "—",
            },
            {
              title: "Total",
              dataIndex: "total",
              key: "total",
              align: "right",
              width: 140,
              render: (value) => <strong className="order-detail-total">{formatAmount(value)}</strong>,
            },
          ]}
        />
      </Modal>
      </div>
    </MainPage>
  );
}

export default OrderPage;
