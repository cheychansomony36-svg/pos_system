import { useCallback, useEffect, useMemo, useState } from "react";
import { Button, Empty, Input, Space, Table, Tag, Typography, message } from "antd";
import { PlusOutlined, ReloadOutlined } from "@ant-design/icons";
import { useNavigate } from "react-router-dom";
import MainPage from "../../component/layout/MainPage";
import { request } from "../../util/helper";

const formatAmount = (value) => {
  const amount = Number(value);
  return `$${Number.isFinite(amount) ? amount.toFixed(2) : "0.00"}`;
};

const formatDate = (value) => {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : date.toLocaleString();
};

function EcommerceOrdersPage() {
  const navigate = useNavigate();
  const [orders, setOrders] = useState([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);

  const fetchOrders = useCallback(() => request("order", "get", {
      sales_channel: "ecommerce",
    }), []);

  const loadOrders = async () => {
    setLoading(true);
    const response = await fetchOrders();
    if (!response || response === false || response.error) {
      message.error(response?.error || "Could not load E-Commerce orders.");
      setLoading(false);
      return;
    }
    if (!Array.isArray(response.list)) {
      message.error("The E-Commerce orders response is invalid.");
      setLoading(false);
      return;
    }
    setOrders(response.list);
    setLoading(false);
  };

  useEffect(() => {
    let active = true;
    fetchOrders().then((response) => {
      if (!active) return;
      if (!response || response === false || response.error) {
        message.error(response?.error || "Could not load E-Commerce orders.");
      } else if (!Array.isArray(response.list)) {
        message.error("The E-Commerce orders response is invalid.");
      } else {
        setOrders(response.list);
      }
      setLoading(false);
    });

    return () => {
      active = false;
    };
  }, [fetchOrders]);

  const visibleOrders = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return orders;
    return orders.filter((order) =>
      [order.order_no, order.customer_name, order.payment_method]
        .some((value) => String(value ?? "").toLowerCase().includes(query))
    );
  }, [orders, search]);

  const columns = [
    { title: "Order #", dataIndex: "order_no", key: "order_no" },
    {
      title: "Customer",
      dataIndex: "customer_name",
      key: "customer_name",
      render: (value) => value || "—",
    },
    {
      title: "Items",
      dataIndex: "items",
      key: "items",
      render: (items = []) => items.reduce(
        (total, item) => total + (Number(item.quantity) || 0),
        0
      ),
    },
    {
      title: "Total",
      dataIndex: "total_amount",
      key: "total_amount",
      render: formatAmount,
    },
    {
      title: "Payment",
      key: "payment",
      render: (_, order) => {
        const total = Number(order.total_amount) || 0;
        const paid = Number(order.paid_amount) || 0;
        const status = paid >= total
          ? { label: "Paid", color: "green" }
          : paid > 0
            ? { label: "Partial", color: "orange" }
            : { label: "Due", color: "red" };
        return (
          <Space orientation="vertical" size={0}>
            <Tag color={status.color}>{status.label}</Tag>
            <Typography.Text type="secondary">
              {order.payment_method || "—"}
            </Typography.Text>
          </Space>
        );
      },
    },
    {
      title: "Created",
      dataIndex: "create_at",
      key: "create_at",
      render: formatDate,
    },
  ];

  return (
    <MainPage>
      <div className="page-heading">
        <div>
          <Typography.Title level={3}>E-Commerce Orders</Typography.Title>
          <Typography.Paragraph type="secondary">
            Manage online-channel orders separately from POS sales. New orders entered here can send Telegram confirmations when enabled.
          </Typography.Paragraph>
        </div>
        <Space wrap>
          <Input.Search
            allowClear
            placeholder="Search order or customer"
            onChange={(event) => setSearch(event.target.value)}
            style={{ width: 240 }}
          />
          <Button
            icon={<ReloadOutlined />}
            onClick={() => {
              setLoading(true);
              loadOrders();
            }}
            loading={loading}
          >
            Refresh
          </Button>
          <Button
            type="primary"
            icon={<PlusOutlined />}
            onClick={() => navigate("/ecommerce/new")}
          >
            New E-Commerce Order
          </Button>
        </Space>
      </div>
      <Table
        rowKey="id"
        loading={loading}
        columns={columns}
        dataSource={visibleOrders}
        locale={{ emptyText: <Empty description="No E-Commerce orders yet" /> }}
        scroll={{ x: 760 }}
      />
      <Typography.Paragraph type="secondary">
        This admin module records online-channel orders. A public storefront and payment-provider checkout are not configured.
      </Typography.Paragraph>
    </MainPage>
  );
}

export default EcommerceOrdersPage;
