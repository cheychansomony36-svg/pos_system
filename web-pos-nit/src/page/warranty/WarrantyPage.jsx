import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Button,
  Col,
  Descriptions,
  Dropdown,
  Form,
  Input,
  InputNumber,
  Modal,
  Row,
  Select,
  Space,
  Table,
  Tag,
  Typography,
  message,
} from "antd";
import {
  BellOutlined,
  CalendarOutlined,
  ClockCircleOutlined,
  DownOutlined,
  FileTextOutlined,
  InfoCircleOutlined,
  PlusOutlined,
  ReloadOutlined,
  SafetyCertificateOutlined,
  ToolOutlined,
} from "@ant-design/icons";
import MainPage from "../../component/layout/MainPage";
import { configStore } from "../../store/configStore";
import { request } from "../../util/helper";
import { MdDownload } from "react-icons/md";
import { jsPDF } from "jspdf";
import { autoTable } from "jspdf-autotable";
import "./WarrantyPage.css";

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
const PAGE_SIZE = 7;
const productImageUrl = (image, baseUrl) => {
  if (!image) return "";
  if (/^(https?:|data:|blob:)/i.test(image)) return image;
  const origin = String(baseUrl || "").replace(/\/api\/?$/, "");
  return `${origin}${image.startsWith("/") ? "" : "/"}${image}`;
};
const isClaimInProgress = (record) =>
  record.status === "Claimed" ||
  (record.status === "Expired" && record.claim_stage && record.claim_stage !== "Received");

function WarrantySparkline({ values, color }) {
  const series = values.length ? values : [0, 0];
  const min = Math.min(...series, 0);
  const max = Math.max(...series, 0);
  const range = max - min || 1;
  const path = series.map((value, index) => {
    const x = series.length === 1 ? 2 : 2 + (index / (series.length - 1)) * 70;
    const y = 28 - ((value - min) / range) * 22;
    return `${index ? "L" : "M"}${x},${y}`;
  }).join(" ");
  return (
    <svg className="warranty-sparkline" viewBox="0 0 74 34" aria-hidden="true">
      <path d={path} fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

function WarrantyMetric({ title, value, note, icon: Icon, tone, values }) {
  return (
    <article className={`warranty-metric warranty-metric-${tone}`}>
      <div className="warranty-metric-heading">
        <span>{title}</span>
        <span className="warranty-metric-icon"><Icon /></span>
      </div>
      <div className="warranty-metric-main">
        <strong>{value}</strong>
        <WarrantySparkline values={values} color={`var(--warranty-${tone})`} />
      </div>
      <p>{note}</p>
    </article>
  );
}

function WarrantyPage() {
  const baseUrl = configStore((state) => state.baseUrl);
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
  const [noticeVisible, setNoticeVisible] = useState(true);
  const [noticeExpanded, setNoticeExpanded] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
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
  const productsById = useMemo(
    () => new Map(products.map((product) => [String(product.id), product])),
    [products]
  );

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

  const exportCsv = () => {
    const headers = [
      "Serial number",
      "Product",
      "Product barcode",
      "Customer",
      "Customer phone",
      "Hardware coverage (months)",
      "Battery coverage (months)",
      "Purchase date",
      "Expiry date",
      "Status",
      "Claim stage",
    ];
    const rows = visibleRecords.map((record) => [
      record.serial_number,
      record.product_name,
      record.product_barcode,
      record.customer_name,
      record.customer_tel,
      record.hardware_months,
      record.battery_months,
      formatDate(record.purchase_date),
      formatDate(record.expiry_date),
      record.display_status || record.status,
      record.claim_stage,
    ]);
    const csv = [headers, ...rows]
      .map((row) => row.map((value) => `"${String(value ?? "").replaceAll('"', '""')}"`).join(","))
      .join("\r\n");
    const url = URL.createObjectURL(new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "warranty-registry.csv";
    link.click();
    URL.revokeObjectURL(url);
  };

  const exportPdf = () => {
    const doc = new jsPDF({ orientation: "landscape", unit: "pt", format: "a4" });
    doc.setFontSize(16);
    doc.text("Warranty & Serial Registry", 40, 40);
    autoTable(doc, {
      startY: 56,
      head: [["Serial", "Product", "Customer", "Coverage", "Purchased", "Expires", "Status", "Claim stage"]],
      body: visibleRecords.map((record) => [
        record.serial_number,
        `${record.product_name}\n${record.product_barcode || ""}`,
        `${record.customer_name}\n${record.customer_tel || ""}`,
        `Hardware ${record.hardware_months} mo\nBattery ${record.battery_months} mo`,
        formatDate(record.purchase_date),
        formatDate(record.expiry_date),
        record.display_status || record.status,
        record.claim_stage || "—",
      ]),
      styles: { fontSize: 8, cellPadding: 5 },
      headStyles: { fillColor: [91, 64, 190] },
    });
    doc.save("warranty-registry.pdf");
  };

  const columns = [
    {
      title: "Serial Number",
      dataIndex: "serial_number",
      key: "serial_number",
      width: 125,
      render: (value) => <Typography.Text className="warranty-serial" code>{value}</Typography.Text>,
    },
    {
      title: "Product details",
      key: "product",
      width: 165,
      render: (_, record) => {
        const product = productsById.get(String(record.product_id));
        const image = product?.image || product?.images?.[0];
        return (
          <div className="warranty-entity">
            <span className="warranty-product-thumb">
              <SafetyCertificateOutlined />
              {image && (
                <img
                  src={productImageUrl(image, baseUrl)}
                  alt=""
                  loading="lazy"
                  onError={(event) => {
                    event.currentTarget.style.display = "none";
                  }}
                />
              )}
            </span>
            <span className="warranty-entity-copy">
              <strong>{record.product_name}</strong>
              <small>SKU: {record.product_barcode || "—"}</small>
            </span>
          </div>
        );
      },
    },
    {
      title: "Customer",
      key: "customer",
      width: 140,
      render: (_, record) => (
        <div className="warranty-entity">
          <span className="warranty-customer-avatar">
            {(record.customer_name || "?").trim().charAt(0).toUpperCase()}
          </span>
          <span className="warranty-entity-copy">
            <strong>{record.customer_name || "Unknown customer"}</strong>
            <small>{record.customer_tel || "No phone number"}</small>
          </span>
        </div>
      ),
    },
    {
      title: "Coverage details",
      key: "coverage",
      width: 140,
      render: (_, record) => (
        <div className="warranty-detail-stack">
          <span><SafetyCertificateOutlined /> Hardware: {record.hardware_months} months</span>
          <small><SafetyCertificateOutlined /> Battery: {record.battery_months} months</small>
        </div>
      ),
    },
    {
      title: "Purchase & expiry",
      key: "dates",
      width: 135,
      render: (_, record) => (
        <div className="warranty-detail-stack">
          <span><CalendarOutlined /> {formatDate(record.purchase_date)}</span>
          <small><ClockCircleOutlined /> Expires {formatDate(record.expiry_date)}</small>
        </div>
      ),
    },
    {
      title: "Claim status",
      key: "status",
      width: 95,
      render: (_, record) => (
        <div className="warranty-status-cell">
          <Tag color={statusColor[record.display_status || record.status] || "default"}>
            {record.display_status || record.status}
          </Tag>
          {isClaimInProgress(record) && (
            <small>{record.claim_stage || "Received"}</small>
          )}
        </div>
      ),
    },
    {
      title: "Actions",
      key: "actions",
      width: 310,
      render: (_, record) => (
        <Space className="warranty-actions" wrap size={[6, 6]}>
          <Button size="small" className="warranty-certificate-action" icon={<FileTextOutlined />} onClick={() => setCertificate(record)}>
            Certificate
          </Button>
          <Button size="small" className="warranty-claim-action" icon={<ToolOutlined />} onClick={() => openClaim(record)}>
            Manage claim
          </Button>
          <Button
            size="small"
            className="warranty-pickup-action"
            icon={<BellOutlined />}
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
  const claimCount = records.filter(isClaimInProgress).length;
  const activeTrend = records.slice(0, 7).map((_, index) =>
    records.slice(0, index + 1).filter((record) =>
      ["Active", "Expiring Soon"].includes(record.display_status || record.status)
    ).length
  );
  const expiringTrend = records.slice(0, 7).map((_, index) =>
    records.slice(0, index + 1).filter(
      (record) => (record.display_status || record.status) === "Expiring Soon"
    ).length
  );
  const claimTrend = records.slice(0, 7).map((_, index) =>
    records.slice(0, index + 1).filter(isClaimInProgress).length
  );

  return (
    <MainPage>
      <div className="warranty-page">
        <section className="warranty-intro">
          <div className="warranty-intro-copy">
            <div className="warranty-title-line">
              <Typography.Title level={3}>Warranty &amp; Serial Tracking</Typography.Title>
              <span className="warranty-live-badge"><span /> Active System · Live</span>
            </div>
            <Typography.Paragraph>
              Manage product warranties, service claims, and customer certificates.
            </Typography.Paragraph>
          </div>
          <div className="warranty-toolbar">
            <Input.Search
              allowClear
              placeholder="Search serial, product, customer"
              onChange={(event) => {
                setSearch(event.target.value);
                setCurrentPage(1);
              }}
              value={search}
              className="warranty-search"
            />
            <Button icon={<ReloadOutlined />} onClick={loadRecords} loading={loading}>
              Refresh
            </Button>
            <Button type="primary" icon={<PlusOutlined />} onClick={openRegister}>
              Register warranty
            </Button>
          </div>
        </section>

        <section className="warranty-metrics" aria-label="Warranty summary">
          <WarrantyMetric
            title="Active warranties"
            value={activeCount}
            note={`${records.length} Registered ${records.length === 1 ? "unit" : "units"}`}
            icon={SafetyCertificateOutlined}
            tone="green"
            values={activeTrend}
          />
          <WarrantyMetric
            title="Expiring in 30 days"
            value={expiringCount}
            note={expiringCount ? `${expiringCount} warranties need attention` : "No imminent expirations"}
            icon={ClockCircleOutlined}
            tone="amber"
            values={expiringTrend}
          />
          <WarrantyMetric
            title="Claims / Active Repairs"
            value={claimCount}
            note={claimCount ? `${claimCount} Open ${claimCount === 1 ? "claim" : "claims"} in progress` : "No open claims in progress"}
            icon={ToolOutlined}
            tone="purple"
            values={claimTrend}
          />
        </section>

        {noticeVisible && (
          <section className="warranty-notice" role="note">
            <span className="warranty-notice-icon"><InfoCircleOutlined /></span>
            <div className="warranty-notice-copy">
              <strong>Telegram pickup notifications</strong>
              <span>
                Notices are sent only when staff clicks Notify pickup. The customer must link the shop bot in CRM and the claim must be marked Ready for Pickup.
              </span>
              {noticeExpanded && (
                <span className="warranty-notice-extra">
                  Link a customer’s Telegram account from the customer profile before using pickup notifications.
                </span>
              )}
            </div>
            <div className="warranty-notice-actions">
              <Button type="link" onClick={() => setNoticeExpanded((expanded) => !expanded)}>
                {noticeExpanded ? "Show less" : "Learn more"}
              </Button>
              <Button type="text" onClick={() => setNoticeVisible(false)}>Dismiss</Button>
            </div>
          </section>
        )}

        <section className="warranty-registry">
          <div className="warranty-registry-heading">
            <div>
              <Typography.Title level={4}>Serial Registry</Typography.Title>
              <Typography.Text type="secondary">Manage warranties and repair certificates.</Typography.Text>
            </div>
            <div className="warranty-registry-tools">
              <Select
                value={statusFilter}
                onChange={(value) => {
                  setStatusFilter(value);
                  setCurrentPage(1);
                }}
                className="warranty-status-filter"
                popupMatchSelectWidth={false}
                options={[
                  { value: "all", label: "Status: All Statuses" },
                  { value: "Active", label: "Status: Active" },
                  { value: "Expiring Soon", label: "Status: Expiring Soon" },
                  { value: "Claimed", label: "Status: Claimed" },
                  { value: "Expired", label: "Status: Expired" },
                ]}
                aria-label="Filter warranties by status"
              />
              <Dropdown
                trigger={["click"]}
                menu={{
                  items: [
                    { key: "csv", label: "Export as CSV", icon: <MdDownload />, onClick: exportCsv },
                    { key: "pdf", label: "Export as PDF", icon: <MdDownload />, onClick: exportPdf },
                  ],
                }}
              >
                <Button icon={<MdDownload />}>
                  Export CSV/PDF <DownOutlined className="warranty-export-chevron" />
                </Button>
              </Dropdown>
            </div>
          </div>
          <Table
            rowKey="id"
            loading={loading}
            columns={columns}
            dataSource={visibleRecords}
            scroll={{ x: 1110 }}
            pagination={{
              current: currentPage,
              pageSize: PAGE_SIZE,
              total: visibleRecords.length,
              showSizeChanger: false,
              showTotal: (total, range) => {
                if (total === 1) return "Showing 1 of 1 entries";
                if (total === 0) return "Showing 0 of 0 entries";
                return `Showing ${range[0]}–${range[1]} of ${total} entries`;
              },
              onChange: setCurrentPage,
            }}
            locale={{ emptyText: "No warranty records match your search or filters." }}
          />
        </section>
      </div>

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
