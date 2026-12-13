import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Alert,
  Button,
  Card,
  Col,
  Descriptions,
  Form,
  Input,
  InputNumber,
  Modal,
  Row,
  Select,
  Space,
  Statistic,
  Table,
  Tag,
  Typography,
  message,
} from "antd";
import {
  PlusOutlined,
  ReloadOutlined,
  SafetyCertificateOutlined,
} from "@ant-design/icons";
import MainPage from "../../component/layout/MainPage";
import { request } from "../../util/helper";

const claimStages = [
  "Received",
  "Diagnostic",
  "Repair / Part Replace",
  "Ready for Pickup",
];

const today = () => {
  const date = new Date();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
};

const formatDate = (value) => {
  if (!value) return "—";
  const date = new Date(`${String(value).slice(0, 10)}T00:00:00`);
  return Number.isNaN(date.getTime()) ? "—" : date.toLocaleDateString();
};

const statusColor = {
  Active: "green",
  "Expiring Soon": "orange",
  Claimed: "blue",
  Expired: "default",
};

const formatCertificateId = (id) => `W-${String(id).padStart(6, "0")}`;

function WarrantyPage() {
  const [records, setRecords] = useState([]);
  const [products, setProducts] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [notifyingId, setNotifyingId] = useState(null);
  const [registerOpen, setRegisterOpen] = useState(false);
  const [claimRecord, setClaimRecord] = useState(null);
  const [certificate, setCertificate] = useState(null);
  const [registerForm] = Form.useForm();
  const [claimForm] = Form.useForm();

  const loadRecords = useCallback(async () => {
    setLoading(true);
    const response = await request("warranty", "get");
    if (!response || response === false || response.error) {
      message.error(response?.error || "Could not load warranty records.");
    } else if (!Array.isArray(response.list)) {
      message.error("The warranty response is invalid.");
    } else {
      setRecords(response.list);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    let active = true;
    Promise.all([
      request("warranty", "get"),
      request("product", "get", { is_list_all: 1 }),
      request("customer", "get", { is_list_all: 1 }),
    ]).then(([warrantyResponse, productResponse, customerResponse]) => {
      if (!active) return;
      if (!warrantyResponse || warrantyResponse === false || warrantyResponse.error) {
        message.error(warrantyResponse?.error || "Could not load warranty records.");
      } else if (!Array.isArray(warrantyResponse.list)) {
        message.error("The warranty response is invalid.");
      } else {
        setRecords(warrantyResponse.list);
      }
      if (!productResponse || productResponse === false || productResponse.error) {
        message.error(productResponse?.error || "Could not load products for warranty registration.");
      } else if (Array.isArray(productResponse.list)) {
        setProducts(productResponse.list);
      } else {
        message.error("The product response is invalid.");
      }
      if (!customerResponse || customerResponse === false || customerResponse.error) {
        message.error(customerResponse?.error || "Could not load customers for warranty registration.");
      } else if (Array.isArray(customerResponse.list)) {
        setCustomers(customerResponse.list);
      } else {
        message.error("The customer response is invalid.");
      }
      setLoading(false);
    });

    return () => {
      active = false;
    };
  }, []);

  const visibleRecords = useMemo(() => {
    const query = search.trim().toLowerCase();
    return records.filter((record) => {
      const status = record.display_status || record.status;
      const matchesStatus = statusFilter === "all" || status === statusFilter;
      const matchesSearch = !query || [
        record.serial_number,
        record.order_reference,
        record.product_name,
        record.product_barcode,
        record.customer_name,
        record.customer_tel,
      ].some((value) => String(value ?? "").toLowerCase().includes(query));
      return matchesStatus && matchesSearch;
    });
  }, [records, search, statusFilter]);

  const openRegister = () => {
    registerForm.resetFields();
    registerForm.setFieldsValue({
      purchase_date: today(),
      hardware_months: 12,
      battery_months: 3,
    });
    setRegisterOpen(true);
  };

  const registerWarranty = async (values) => {
    setSaving(true);
    const response = await request("warranty", "post", values);
    setSaving(false);
    if (!response || response === false || response.error) {
      message.error(response?.error || "Could not register the warranty.");
      return;
    }
    message.success("Warranty registered.");
    setRegisterOpen(false);
    await loadRecords();
  };

  const openClaim = (record) => {
    setClaimRecord(record);
    claimForm.setFieldsValue({
      claim_stage: record.claim_stage || claimStages[0],
      claim_note: record.claim_note || "",
    });
  };

  const saveClaim = async () => {
    if (!claimRecord) return;
    const values = await claimForm.validateFields();
    setSaving(true);
    const response = await request("warranty/claim", "put", {
      id: claimRecord.id,
      ...values,
    });
    setSaving(false);
    if (!response || response === false || response.error) {
      message.error(response?.error || "Could not update the warranty claim.");
      return;
    }
    message.success("Claim progress saved.");
    setClaimRecord(null);
    await loadRecords();
  };

  const notifyPickup = async (record) => {
    setNotifyingId(record.id);
    const response = await request("warranty/telegram/pickup", "post", {
      id: record.id,
    });
    setNotifyingId(null);
    if (!response || response === false || response.error) {
      message.error(response?.error || "Could not send the pickup notification.");
      return;
    }
    message.success(response.message || "Pickup notification sent.");
  };

  const columns = [
    {
      title: "Serial number",
      dataIndex: "serial_number",
      key: "serial_number",
      render: (value) => <Typography.Text code>{value}</Typography.Text>,
    },
    {
      title: "Product",
      key: "product",
      render: (_, record) => (
        <Space orientation="vertical" size={0}>
          <span>{record.product_name}</span>
          <Typography.Text type="secondary">{record.product_barcode || "—"}</Typography.Text>
        </Space>
      ),
    },
    {
      title: "Customer",
      key: "customer",
      render: (_, record) => (
        <Space orientation="vertical" size={0}>
          <span>{record.customer_name}</span>
          <Typography.Text type="secondary">{record.customer_tel || "—"}</Typography.Text>
        </Space>
      ),
    },
    {
      title: "Coverage",
      key: "coverage",
      render: (_, record) => (
        <Space orientation="vertical" size={0}>
          <span>Hardware: {record.hardware_months} months</span>
          <Typography.Text type="secondary">
            Battery: {record.battery_months} months
          </Typography.Text>
        </Space>
      ),
    },
    {
      title: "Purchase / expiry",
      key: "dates",
      render: (_, record) => (
        <Space orientation="vertical" size={0}>
          <span>{formatDate(record.purchase_date)}</span>
          <Typography.Text type="secondary">
            Expires {formatDate(record.expiry_date)}
          </Typography.Text>
        </Space>
      ),
    },
    {
      title: "Status",
      key: "status",
      render: (_, record) => (
        <Space orientation="vertical" size={0}>
          <Tag color={statusColor[record.display_status || record.status] || "default"}>
            {record.display_status || record.status}
          </Tag>
          {(record.status === "Claimed" || record.display_status === "Claimed") && (
            <Typography.Text type="secondary">{record.claim_stage}</Typography.Text>
          )}
        </Space>
      ),
    },
    {
      title: "Actions",
      key: "actions",
      render: (_, record) => (
        <Space wrap>
          <Button size="small" onClick={() => setCertificate(record)}>
            Certificate
          </Button>
          <Button size="small" onClick={() => openClaim(record)}>
            Manage claim
          </Button>
          <Button
            size="small"
            type="primary"
            disabled={record.claim_stage !== "Ready for Pickup" || !record.telegram_chat_id}
            loading={notifyingId === record.id}
            onClick={() => notifyPickup(record)}
          >
            Notify pickup
          </Button>
        </Space>
      ),
    },
  ];

  const activeCount = records.filter((record) =>
    ["Active", "Expiring Soon"].includes(record.display_status || record.status)
  ).length;
  const expiringCount = records.filter(
    (record) => (record.display_status || record.status) === "Expiring Soon"
  ).length;
  const claimCount = records.filter((record) =>
    ["Claimed", "Expired"].includes(record.display_status || record.status)
  ).length;

  return (
    <MainPage>
      <div className="page-heading">
        <div>
          <Typography.Title level={3}>Warranty & Serial Tracking</Typography.Title>
          <Typography.Paragraph type="secondary">
            Register product serials, manage repair claims, and provide customers with warranty certificates.
          </Typography.Paragraph>
        </div>
        <Space wrap>
          <Input.Search
            allowClear
            placeholder="Search serial, product, customer"
            onChange={(event) => setSearch(event.target.value)}
            style={{ width: 260 }}
          />
          <Button icon={<ReloadOutlined />} onClick={loadRecords} loading={loading}>
            Refresh
          </Button>
          <Button type="primary" icon={<PlusOutlined />} onClick={openRegister}>
            Register warranty
          </Button>
        </Space>
      </div>

      <Row gutter={[16, 16]} className="general-setting-kpis">
        <Col xs={24} sm={8}>
          <Card><Statistic title="Active warranties" value={activeCount} prefix={<SafetyCertificateOutlined />} /></Card>
        </Col>
        <Col xs={24} sm={8}>
          <Card><Statistic title="Expiring in 30 days" value={expiringCount} /></Card>
        </Col>
        <Col xs={24} sm={8}>
          <Card><Statistic title="Claims / expired" value={claimCount} /></Card>
        </Col>
      </Row>

      <Alert
        className="general-setting-alert"
        type="info"
        showIcon
        title="Telegram pickup notices are sent only when staff clicks Notify pickup."
        description="The customer must have linked the shop bot in CRM, and the claim must be marked Ready for Pickup."
      />

      <div className="page-heading">
        <Typography.Title level={5}>Serial registry</Typography.Title>
        <Select
          value={statusFilter}
          onChange={setStatusFilter}
          style={{ width: 180 }}
          options={[
            { value: "all", label: "All statuses" },
            { value: "Active", label: "Active" },
            { value: "Expiring Soon", label: "Expiring Soon" },
            { value: "Claimed", label: "Claimed" },
            { value: "Expired", label: "Expired" },
          ]}
          aria-label="Filter warranties by status"
        />
      </div>
      <Table
        rowKey="id"
        loading={loading}
        columns={columns}
        dataSource={visibleRecords}
        scroll={{ x: 1120 }}
      />

      <Modal
        title="Register product warranty"
        open={registerOpen}
        onCancel={() => setRegisterOpen(false)}
        onOk={() => registerForm.submit()}
        confirmLoading={saving}
        okText="Register"
        destroyOnHidden
      >
        <Form
          form={registerForm}
          layout="vertical"
          onFinish={registerWarranty}
          preserve={false}
        >
          <Form.Item
            name="serial_number"
            label="Serial number"
            rules={[{ required: true, whitespace: true, message: "Enter the product serial number." }]}
          >
            <Input maxLength={100} />
          </Form.Item>
          <Form.Item name="product_id" label="Product" rules={[{ required: true }]}>
            <Select
              showSearch
              optionFilterProp="label"
              placeholder="Select product"
              options={products.map((product) => ({
                value: product.id,
                label: `${product.name}${product.barcode ? ` (${product.barcode})` : ""}`,
              }))}
            />
          </Form.Item>
          <Form.Item name="customer_id" label="Customer" rules={[{ required: true }]}>
            <Select
              showSearch
              optionFilterProp="label"
              placeholder="Select customer"
              options={customers.map((customer) => ({
                value: customer.id,
                label: `${customer.name}${customer.tel ? ` (${customer.tel})` : ""}`,
              }))}
            />
          </Form.Item>
          <Form.Item name="order_reference" label="Order reference">
            <Input maxLength={80} placeholder="Optional" />
          </Form.Item>
          <Form.Item
            name="purchase_date"
            label="Purchase date"
            rules={[{ required: true, message: "Select the purchase date." }]}
          >
            <Input type="date" />
          </Form.Item>
          <Row gutter={16}>
            <Col span={12}>
              <Form.Item
                name="hardware_months"
                label="Hardware coverage (months)"
                rules={[{ required: true, type: "number", min: 1, max: 120 }]}
              >
                <InputNumber min={1} max={120} precision={0} style={{ width: "100%" }} />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item
                name="battery_months"
                label="Battery coverage (months)"
                rules={[{ required: true, type: "number", min: 0, max: 120 }]}
              >
                <InputNumber min={0} max={120} precision={0} style={{ width: "100%" }} />
              </Form.Item>
            </Col>
          </Row>
        </Form>
      </Modal>

      <Modal
        title={`Manage claim — ${claimRecord?.serial_number || ""}`}
        open={Boolean(claimRecord)}
        onCancel={() => setClaimRecord(null)}
        onOk={saveClaim}
        confirmLoading={saving}
        okText="Save claim"
        destroyOnHidden
      >
        <Form form={claimForm} layout="vertical">
          <Form.Item name="claim_stage" label="Claim stage" rules={[{ required: true }]}>
            <Select options={claimStages.map((stage) => ({ value: stage, label: stage }))} />
          </Form.Item>
          <Form.Item name="claim_note" label="Issue / service notes">
            <Input.TextArea rows={4} maxLength={2000} showCount />
          </Form.Item>
        </Form>
      </Modal>

      <Modal
        title="Warranty certificate"
        open={Boolean(certificate)}
        onCancel={() => setCertificate(null)}
        footer={<Button onClick={() => setCertificate(null)}>Close</Button>}
      >
        {certificate && (
          <Descriptions bordered column={1} size="small">
            <Descriptions.Item label="Certificate ID">
              {formatCertificateId(certificate.id)}
            </Descriptions.Item>
            <Descriptions.Item label="Serial number">
              <Typography.Text code>{certificate.serial_number}</Typography.Text>
            </Descriptions.Item>
            <Descriptions.Item label="Product">
              {certificate.product_name} ({certificate.product_barcode || "—"})
            </Descriptions.Item>
            <Descriptions.Item label="Customer">
              {certificate.customer_name} {certificate.customer_tel ? `(${certificate.customer_tel})` : ""}
            </Descriptions.Item>
            <Descriptions.Item label="Order reference">
              {certificate.order_reference || "—"}
            </Descriptions.Item>
            <Descriptions.Item label="Coverage period">
              {formatDate(certificate.purchase_date)} — {formatDate(certificate.expiry_date)}
            </Descriptions.Item>
            <Descriptions.Item label="Hardware coverage">
              {certificate.hardware_months} months
            </Descriptions.Item>
            <Descriptions.Item label="Battery coverage">
              {certificate.battery_months} months
            </Descriptions.Item>
          </Descriptions>
        )}
      </Modal>
    </MainPage>
  );
}

export default WarrantyPage;
