import { useEffect, useMemo, useState } from "react";
import { EyeOutlined, PictureOutlined } from "@ant-design/icons";
import {
  Button,
  Image,
  Input,
  InputNumber,
  message,
  Modal,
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

const formatDate = (value) => {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : date.toLocaleString();
};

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
      return matchesSearch;
    });
  }, [visibleOrders, searchText]);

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
      if (list) setVisibleOrders(list);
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

  return (
    <MainPage>
      <div className="page-sticky-toolbar order-history-header">
        <div className="order-history-heading">
          <h1 className="order-history-title">Order</h1>
          <p className="order-history-summary">
            Total: {orders.length} {orders.length === 1 ? "Order" : "Orders"} |{" "}
            {formatAmount(
              orders.reduce(
                (total, order) => total + (Number(order.total_amount) || 0),
                0
              )
            )}
          </p>
        </div>
        <div className="order-history-controls">
          <Input.Search
            allowClear
            placeholder="Search"
            aria-label="Search orders"
            value={searchText}
            onChange={(event) => setSearchText(event.target.value)}
            className="order-history-search"
          />
          <Input
            type="date"
            aria-label="Start date"
            value={startDate}
            onChange={(event) => setStartDate(event.target.value)}
            className="order-history-date"
          />
          <Input
            type="date"
            aria-label="End date"
            value={endDate}
            onChange={(event) => setEndDate(event.target.value)}
            className="order-history-date"
          />
          <Button
            type="primary"
            className="order-history-primary-button"
            onClick={applyDateFilter}
          >
            Filter
          </Button>
        </div>
         <Button
           className="order_New order-history-primary-button"
           type="primary"
           onClick={() => navigate("/pos")}
         >
            + New
          </Button>
      </div>

      <Table
        className="order-history-table"
        dataSource={filteredOrders}
        loading={loading}
        rowKey="id"
        scroll={{ x: 1250 }}
        pagination={{ pageSize: 10, showSizeChanger: true }}
        locale={{ emptyText: loading ? " " : "No orders found" }}
        columns={[
          {
            title: "Order No",
            dataIndex: "order_no",
            key: "order_no",
            render: (value) => value || "—",
          },
          {
            title: "Customer",
            dataIndex: "customer_name",
            key: "customer_name",
            render: (value) => value || "Walk-in",
          },
          {
            title: "Total Discount",
            dataIndex: "discount_amount",
            key: "discount_amount",
            align: "right",
            render: formatAmount,
          },
          // {
          //   align: "right",
          //   render: formatAmount,
          // },
          {
            title: "Total",
            dataIndex: "total_amount",
            key: "total_amount",
            align: "right",
            render: formatAmount,
          },
          {
            title: "Paid",
            dataIndex: "paid_amount",
            key: "paid_amount",
            align: "right",
            render: formatAmount,
          },
          {
            title: "Due",
            key: "due",
            align: "right",
            render: (_, order) =>
              formatAmount(
                (Number(order.total_amount) || 0) -
                  (Number(order.paid_amount) || 0)
              ),
          },
          {
            title: "Payment Status",
            key: "payment_status",
            align: "center",
            width: 140,
            render: (_, order) => {
              const status = getPaymentStatus(order);
              return <Tag color={status.color}>{status.label}</Tag>;
            },
          },
          {
            title: "Payment Method",
            dataIndex: "payment_method",
            key: "payment_method",
            render: formatPaymentMethod,
          },
          {
            title: "Remark",
            dataIndex: "remark",
            key: "remark",
            render: (value) => value || "—",
          },
          {
            title: "User",
            dataIndex: "create_by",
            key: "create_by",
            render: (value) => value || "—",
          },
          {
            title: "Order Date",
            dataIndex: "create_at",
            key: "create_at",
            render: formatDate,
          },
          {
            title: "Action",
            key: "action",
            align: "center",
            width: 90,
            render: (_, order) => (
              <Button
                type="primary"
                size="small"
                className="order-history-primary-button"
                icon={<EyeOutlined />}
                aria-label={`View order ${order.order_no}`}
                onClick={() => openOrderDetails(order)}
              />
            ),
          },
        ]}
      />
      <Modal
        title={
          <div className="order-details-modal-title">
            <span>Order Details</span>
            <span className="order-details-item-count">
              Total Items: {selectedOrderItemCount}
            </span>
          </div>
        }
        className="order-details-modal"
        open={Boolean(selectedOrder)}
        onCancel={() => setSelectedOrder(null)}
        footer={null}
        width={900}
        destroyOnHidden
      >
        <div className="order-discount-summary">
          {selectedOrderCustomerDiscountType === "percentage" &&
            selectedOrderCustomerDiscountValue > 0 && (
              <div>
                <strong>Customer Discount:</strong>{" "}
                {selectedOrderCustomerDiscountValue.toFixed(2)}%
              </div>
            )}
          {(selectedOrder?.current_customer_discount_type ??
            selectedOrder?.customer_discount_type) === "fixed" &&
            Number(selectedOrder?.customer_discount_amount) > 0 && (
              <div>
                <strong>Customer Fixed Discount:</strong>{" "}
                {formatAmount(selectedOrder.customer_discount_amount)}
              </div>
            )}
          <div>
            <strong>Total Discount:</strong>{" "}
            {formatAmount(selectedOrder?.discount_amount)}
          </div>
          {Number(selectedOrder?.manual_discount_amount) > 0 && (
            <div>
              <strong>Additional Discount:</strong>{" "}
              {formatAmount(selectedOrder.manual_discount_amount)}
            </div>
          )}
          <div>
            <strong>Total:</strong> {formatAmount(selectedOrder?.total_amount)}
          </div>
          <div>
            <strong>Paid:</strong> {formatAmount(selectedOrder?.paid_amount)}
          </div>
          <div>
            <strong>Due:</strong>{" "}
            {formatAmount(
              Math.max(
                0,
                (Number(selectedOrder?.total_amount) || 0) -
                  (Number(selectedOrder?.paid_amount) || 0)
              )
            )}
          </div>
          <div>
            <strong>Cashier:</strong> {selectedOrder?.create_by || "—"}
          </div>
        </div>
        {canChangeSavedOrderDiscount() && (
          <div className="order-discount-controls">
            <Space.Compact>
              <InputNumber
                min={0.01}
                max={100}
                precision={2}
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
        <Table
          className="order-details-table"
          dataSource={(selectedOrder?.items || []).map((item, index) => ({
            ...item,
            detail_key: `${item.product_id ?? "item"}-${index}`,
          }))}
          rowKey="detail_key"
          scroll={{ x: 700 }}
          pagination={{ pageSize: 5, showSizeChanger: false }}
          locale={{ emptyText: "No order items" }}
          columns={[
            {
              title: "Product",
              dataIndex: "name",
              key: "name",
              render: (value) => value || "Item",
            },
            {
              title: "Image",
              dataIndex: "image",
              key: "image",
              align: "center",
              width: 140,
              render: (image, item) =>
                image ? (
                  <div className="order-detail-image-cell">
                    <Image
                      src={getImageUrl(image)}
                      alt={item.name || "Product"}
                      width={80}
                      height={56}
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
              width: 80,
            },
            {
              title: "Price",
              dataIndex: "price",
              key: "price",
              align: "right",
              width: 120,
              render: formatAmount,
            },
            {
              title: "Discount",
              dataIndex: "discount",
              key: "discount",
              align: "center",
              width: 120,
              render: (value) =>
                Number.isFinite(Number(value))
                  ? `${Number(value).toFixed(2)}%`
                  : "—",
            },
            {
              title: "Total",
              dataIndex: "total",
              key: "total",
              align: "right",
              width: 120,
              render: formatAmount,
            },
          ]}
        />
      </Modal>
    </MainPage>
  );
}

export default OrderPage;
