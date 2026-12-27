import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Button,
  Col,
  Descriptions,
  Empty,
  Form,
  Input,
  InputNumber,
  Modal,
  Pagination,
  Row,
  Select,
  Spin,
  Typography,
  message,
} from "antd";
import {
  BellOutlined,
  CalendarOutlined,
  CheckOutlined,
  ClockCircleOutlined,
  CopyOutlined,
  DownOutlined,
  DownloadOutlined,
  FileTextOutlined,
  PhoneOutlined,
  PlusOutlined,
  ReloadOutlined,
  SafetyCertificateOutlined,
  SearchOutlined,
  SendOutlined,
  ToolOutlined,
} from "@ant-design/icons";
import MainPage from "../../component/layout/MainPage";
import { configStore } from "../../store/configStore";
import { request } from "../../util/helper";
import {
  MdAccessTime,
  MdAdd,
  MdBatteryChargingFull,
  MdBuild,
  MdCalendarToday,
  MdCancel,
  MdCheck,
  MdCheckCircle,
  MdCheckCircleOutline,
  MdClose,
  MdDownload,
  MdFormatListBulleted,
  MdLabelOutline,
  MdLaptopMac,
  MdPersonOutline,
  MdPictureAsPdf,
  MdPrint,
  MdQrCodeScanner,
  MdReceiptLong,
  MdSecurity,
  MdTableView,
  MdVerifiedUser,
  MdViewInAr,
  MdWorkspacePremium,
} from "react-icons/md";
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

function WarrantySparkline({ values }) {
  const series = values.length > 1 ? values : [1, 2.2, 1.7, 3.1, 2.4, 3.8];
  const min = Math.min(...series, 0);
  const max = Math.max(...series, 1);
  const range = max - min || 1;
  const pts = series.map((value, index) => ({
    x: 4 + (index / (series.length - 1)) * 70,
    y: 28 - ((value - min) / range) * 20,
  }));
  const d = pts.reduce((acc, p, i, arr) => {
    if (i === 0) return `M ${p.x} ${p.y}`;
    const prev = arr[i - 1];
    const cx = (prev.x + p.x) / 2;
    return `${acc} C ${cx} ${prev.y}, ${cx} ${p.y}, ${p.x} ${p.y}`;
  }, "");
  const areaD = `${d} L ${pts[pts.length - 1].x} 32 L ${pts[0].x} 32 Z`;
  const last = pts[pts.length - 1];

  return (
    <svg className="warranty-sparkline" viewBox="0 0 80 34" aria-hidden="true">
      <path d={areaD} fill="rgba(255, 255, 255, 0.14)" />
      <path
        d={d}
        fill="none"
        stroke="rgba(255, 255, 255, 0.92)"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      <circle cx={last.x} cy={last.y} r="3" fill="#ffffff" />
    </svg>
  );
}

function WarrantyMetric({ title, value, pillText, icon: Icon, tone, values }) {
  return (
    <article className={`warranty-metric warranty-metric-${tone}`}>
      <div className="warranty-metric-top">
        <span className="warranty-metric-icon">
          <Icon />
        </span>
      </div>
      <div className="warranty-metric-mid">
        <strong>{value}</strong>
        <span className="warranty-metric-pill">{pillText}</span>
      </div>
      <div className="warranty-metric-bottom">
        <span className="warranty-metric-label">{title}</span>
        <WarrantySparkline values={values} />
      </div>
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
  const [statusMenuOpen, setStatusMenuOpen] = useState(false);
  const statusMenuRef = useRef(null);
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const exportMenuRef = useRef(null);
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
      const matchesSearch =
        !query ||
        [
          record.serial_number,
          record.order_reference,
          record.product_name,
          record.product_barcode,
          record.customer_name,
          record.customer_tel,
          record.claim_stage,
          formatCertificateId(record.id),
        ].some((value) => String(value ?? "").toLowerCase().includes(query));
      return matchesStatus && matchesSearch;
    });
  }, [records, search, statusFilter]);

  const productsById = useMemo(
    () => new Map(products.map((product) => [String(product.id), product])),
    [products]
  );

  const pagedRecords = useMemo(() => {
    const start = (currentPage - 1) * PAGE_SIZE;
    return visibleRecords.slice(start, start + PAGE_SIZE);
  }, [visibleRecords, currentPage]);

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

  const buildCertificateDoc = (cert) => {
    const doc = new jsPDF({ orientation: "portrait", unit: "pt", format: "a4" });
    const certId = formatCertificateId(cert.id);
    doc.setFontSize(17);
    doc.text("Warranty Certificate", 40, 44);
    doc.setFontSize(10);
    doc.text("Official device coverage, active serial status, and coverage duration.", 40, 62);

    autoTable(doc, {
      startY: 84,
      head: [["Field", "Details"]],
      body: [
        ["Certificate ID", certId],
        ["Status", cert.display_status || cert.status || "Active"],
        ["Serial Number", cert.serial_number || "—"],
        ["Product", `${cert.product_name || "—"} (${cert.product_barcode || "—"})`],
        [
          "Customer",
          `${cert.customer_name || "—"}${cert.customer_tel ? ` (Tel: ${cert.customer_tel})` : ""}`,
        ],
        ["Order Reference", cert.order_reference || "—"],
        [
          "Coverage Period",
          `${formatDate(cert.purchase_date)} — ${formatDate(cert.expiry_date)}`,
        ],
        ["Hardware Coverage", `${cert.hardware_months} months`],
        ["Battery Coverage", `${cert.battery_months} months`],
      ],
      styles: { fontSize: 10, cellPadding: 7 },
      headStyles: { fillColor: [37, 99, 235], textColor: 255 },
      columnStyles: { 0: { fontStyle: "bold", cellWidth: 160 } },
      margin: { left: 40, right: 40 },
    });
    return doc;
  };

  const downloadCertificatePdf = () => {
    if (!certificate) return;
    const certId = formatCertificateId(certificate.id);
    const doc = buildCertificateDoc(certificate);
    doc.save(`Warranty-Certificate-${certId}.pdf`);
    message.success(`Certificate ${certId} downloaded.`);
  };

  const printCertificate = () => {
    if (!certificate) return;
    const doc = buildCertificateDoc(certificate);
    doc.autoPrint();
    const blobUrl = doc.output("bloburl");
    window.open(blobUrl, "_blank", "noopener,noreferrer");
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

  useEffect(() => {
    if (!exportMenuOpen && !statusMenuOpen) return undefined;
    const handleOutside = (event) => {
      if (exportMenuRef.current && !exportMenuRef.current.contains(event.target)) {
        setExportMenuOpen(false);
      }
      if (statusMenuRef.current && !statusMenuRef.current.contains(event.target)) {
        setStatusMenuOpen(false);
      }
    };
    const handleEscape = (event) => {
      if (event.key === "Escape") {
        setExportMenuOpen(false);
        setStatusMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleEscape);
    };
  }, [exportMenuOpen, statusMenuOpen]);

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

  const activeExactCount = records.filter(
    (record) => (record.display_status || record.status) === "Active"
  ).length;
  const activeCount = records.filter((record) =>
    ["Active", "Expiring Soon"].includes(record.display_status || record.status)
  ).length;
  const expiringCount = records.filter(
    (record) => (record.display_status || record.status) === "Expiring Soon"
  ).length;
  const claimedStatusCount = records.filter(
    (record) => (record.display_status || record.status) === "Claimed"
  ).length;
  const expiredStatusCount = records.filter(
    (record) => (record.display_status || record.status) === "Expired"
  ).length;
  const claimCount = records.filter(isClaimInProgress).length;

  const statusFilterOptions = [
    {
      value: "all",
      label: "All Statuses",
      triggerLabel: "Status: All Statuses",
      badge: `${records.length} ${records.length === 1 ? "Record" : "Records"}`,
      tone: "all",
      icon: <MdFormatListBulleted size={15} />,
    },
    {
      value: "Active",
      label: "Active",
      triggerLabel: "Status: Active",
      badge: `${activeExactCount} Active`,
      tone: "active",
      icon: <MdCheckCircleOutline size={15} />,
    },
    {
      value: "Expiring Soon",
      label: "Expiring Soon",
      triggerLabel: "Status: Expiring Soon",
      badge: `${expiringCount} Expiring`,
      tone: "expiring",
      icon: <MdAccessTime size={15} />,
    },
    {
      value: "Claimed",
      label: "Claimed",
      triggerLabel: "Status: Claimed",
      badge: `${claimedStatusCount} Claimed`,
      tone: "claimed",
      icon: <MdBuild size={14} />,
    },
    {
      value: "Expired",
      label: "Expired",
      triggerLabel: "Status: Expired",
      badge: `${expiredStatusCount} Expired`,
      tone: "expired",
      icon: <MdCancel size={15} />,
    },
  ];

  const selectedStatusOption =
    statusFilterOptions.find((option) => option.value === statusFilter) ||
    statusFilterOptions[0];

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

  const rangeStart = visibleRecords.length ? (currentPage - 1) * PAGE_SIZE + 1 : 0;
  const rangeEnd = Math.min(currentPage * PAGE_SIZE, visibleRecords.length);

  return (
    <MainPage>
      <div className="warranty-page">
        <section className="warranty-intro">
          <div className="warranty-intro-left">
            <span className="warranty-intro-badge" aria-hidden="true">
              <SafetyCertificateOutlined />
            </span>
            <div className="warranty-intro-copy">
              <Typography.Title level={3}>Warranty &amp; Serial Tracking</Typography.Title>
              <Typography.Paragraph>
                Manage product warranties, service claims, and customer certificates.
              </Typography.Paragraph>
            </div>
          </div>
          <div className="warranty-toolbar">
            <Input
              allowClear
              prefix={<SearchOutlined />}
              placeholder="Search serial, product, customer, claim, certificate..."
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
            <Button type="primary" icon={<PlusOutlined />} onClick={openRegister} className="warranty-register-btn">
              Register Warranty
            </Button>
          </div>
        </section>

        <section className="warranty-metrics" aria-label="Warranty summary">
          <WarrantyMetric
            title="Active Warranties"
            value={activeCount}
            pillText={`${records.length} Registered ${records.length === 1 ? "Unit" : "Units"}`}
            icon={SafetyCertificateOutlined}
            tone="green"
            values={activeTrend.some((v) => v > 0) ? activeTrend : [1, 2, 1.5, 2.8, 2.4, 3.2]}
          />
          <WarrantyMetric
            title="Expiring in 30 Days"
            value={expiringCount}
            pillText={expiringCount ? `${expiringCount} warranties need attention` : "No imminent expirations"}
            icon={ClockCircleOutlined}
            tone="amber"
            values={expiringTrend.some((v) => v > 0) ? expiringTrend : [1, 1.8, 2.6, 1.9, 2.9, 2.2]}
          />
          <WarrantyMetric
            title="Claims / Active Repairs"
            value={claimCount}
            pillText={claimCount ? `${claimCount} Open ${claimCount === 1 ? "claim" : "claims"} in progress` : "No open claims in progress"}
            icon={ToolOutlined}
            tone="purple"
            values={claimTrend.some((v) => v > 0) ? claimTrend : [1, 2.1, 1.6, 2.7, 2.3, 3.4]}
          />
        </section>

        {noticeVisible && (
          <section className="warranty-notice" role="note">
            <span className="warranty-notice-icon" aria-hidden="true">
              <SendOutlined />
            </span>
            <div className="warranty-notice-copy">
              <strong>Telegram Pickup Notifications Active</strong>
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
              <Button className="warranty-dismiss-btn" onClick={() => setNoticeVisible(false)}>
                Dismiss
              </Button>
            </div>
          </section>
        )}

        <section className="warranty-registry">
          <div className="warranty-registry-heading">
            <div className="warranty-registry-title-wrap">
              <Typography.Title level={4}>Serial Registry</Typography.Title>
              <div className="warranty-registry-subrow">
                <Typography.Text type="secondary">Manage warranties and repair certificates</Typography.Text>
                <span className="warranty-record-pill">
                  {visibleRecords.length} {visibleRecords.length === 1 ? "Record" : "Records"}
                </span>
              </div>
            </div>
            <div className="warranty-registry-tools">
              <div className="warranty-status-filter-wrap" ref={statusMenuRef}>
                <button
                  type="button"
                  className={`warranty-status-trigger ${statusMenuOpen ? "is-open" : ""}`}
                  aria-haspopup="listbox"
                  aria-expanded={statusMenuOpen}
                  aria-label="Filter warranties by status"
                  onClick={() => {
                    setExportMenuOpen(false);
                    setStatusMenuOpen((open) => !open);
                  }}
                >
                  <span className="warranty-status-trigger-text">
                    {selectedStatusOption.triggerLabel}
                  </span>
                  <DownOutlined
                    className={`warranty-status-chevron ${statusMenuOpen ? "is-open" : ""}`}
                  />
                </button>

                {statusMenuOpen && (
                  <div
                    className="warranty-status-dropdown"
                    role="listbox"
                    aria-label="Filter by warranty status"
                  >
                    <div className="warranty-status-kicker">FILTER BY WARRANTY STATUS</div>
                    <div className="warranty-status-list">
                      {statusFilterOptions.map((option) => {
                        const isActive = option.value === statusFilter;
                        return (
                          <button
                            key={option.value}
                            type="button"
                            role="option"
                            aria-selected={isActive}
                            className={`warranty-status-option ${isActive ? "is-active" : ""}`}
                            onClick={() => {
                              setStatusFilter(option.value);
                              setCurrentPage(1);
                              setStatusMenuOpen(false);
                            }}
                          >
                            <span className={`warranty-status-ico tone-${option.tone}`}>
                              {option.icon}
                            </span>
                            <span className="warranty-status-name">{option.label}</span>
                            <span className={`warranty-status-pill tone-${option.tone}`}>
                              {option.badge}
                            </span>
                            {isActive && (
                              <CheckOutlined className="warranty-status-check" />
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
              <div className="warranty-export-wrap" ref={exportMenuRef}>
                <Button
                  type="primary"
                  className="warranty-export-btn"
                  icon={<DownloadOutlined />}
                  aria-haspopup="menu"
                  aria-expanded={exportMenuOpen}
                  onClick={() => {
                    setStatusMenuOpen(false);
                    setExportMenuOpen((open) => !open);
                  }}
                >
                  <span>Export Data</span>
                  <DownOutlined
                    className={`warranty-export-chevron ${exportMenuOpen ? "is-open" : ""}`}
                  />
                </Button>
                {exportMenuOpen && (
                  <div className="warranty-export-menu" role="menu" aria-label="Export options">
                    <button
                      type="button"
                      role="menuitem"
                      className="warranty-export-option"
                      onClick={() => {
                        setExportMenuOpen(false);
                        exportCsv();
                      }}
                    >
                      <span className="warranty-export-ico is-csv" aria-hidden="true">
                        <MdTableView />
                      </span>
                      <span className="warranty-export-option-text">
                        <strong>Export as CSV</strong>
                        <small>Spreadsheet format (.csv)</small>
                      </span>
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      className="warranty-export-option"
                      onClick={() => {
                        setExportMenuOpen(false);
                        exportPdf();
                      }}
                    >
                      <span className="warranty-export-ico is-pdf" aria-hidden="true">
                        <MdPictureAsPdf />
                      </span>
                      <span className="warranty-export-option-text">
                        <strong>Export as PDF</strong>
                        <small>Printable document (.pdf)</small>
                      </span>
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>

          <div className="warranty-record-list">
            {loading ? (
              <div className="warranty-loading-state">
                <Spin size="large" />
                <span>Loading warranty records...</span>
              </div>
            ) : pagedRecords.length ? (
              pagedRecords.map((record) => {
                const product = productsById.get(String(record.product_id));
                const image = product?.image || product?.images?.[0];
                const displayStatus = record.display_status || record.status || "Active";
                const statusTone =
                  displayStatus === "Active"
                    ? "green"
                    : displayStatus === "Expiring Soon"
                      ? "amber"
                      : displayStatus === "Claimed"
                        ? "blue"
                        : "slate";
                const canNotify =
                  record.claim_stage === "Ready for Pickup" && Boolean(record.telegram_chat_id);

                return (
                  <article className="warranty-record-card" key={record.id}>
                    <div className="warranty-record-main">
                      <div className="warranty-record-top">
                        <div className="warranty-serial-col">
                          <span className="warranty-serial-pill">
                            <MdQrCodeScanner aria-hidden="true" />
                            <span>Serial: {record.serial_number}</span>
                          </span>
                        </div>

                        <div className="warranty-entity">
                          <span className="warranty-product-thumb">
                            <SafetyCertificateOutlined />
                            {image && (
                              <img
                                src={productImageUrl(image, baseUrl)}
                                alt={record.product_name || ""}
                                loading="lazy"
                                onError={(event) => {
                                  event.currentTarget.style.display = "none";
                                }}
                              />
                            )}
                          </span>
                          <div className="warranty-entity-copy">
                            <strong>{record.product_name}</strong>
                            <small>
                              SKU: <span className="warranty-sku-badge">{record.product_barcode || "—"}</span>
                            </small>
                          </div>
                        </div>

                        <div className="warranty-entity">
                          <span className="warranty-customer-avatar">
                            {(record.customer_name || "?").trim().charAt(0).toUpperCase()}
                          </span>
                          <div className="warranty-entity-copy">
                            <strong>{record.customer_name || "Unknown customer"}</strong>
                            <small>
                              <PhoneOutlined /> Tel: {record.customer_tel || "No phone"}
                            </small>
                          </div>
                        </div>
                      </div>

                      <div className="warranty-record-bottom">
                        <div className="warranty-detail-group">
                          <span className="warranty-detail-title">Coverage Details</span>
                          <div className="warranty-detail-line">
                            <CheckOutlined className="is-check" />
                            <span>Hardware: {record.hardware_months} months</span>
                          </div>
                          <div className="warranty-detail-line">
                            <CheckOutlined className="is-check" />
                            <span>Battery: {record.battery_months} months</span>
                          </div>
                        </div>

                        <div className="warranty-detail-group">
                          <span className="warranty-detail-title">Purchase &amp; Expiry</span>
                          <div className="warranty-detail-line">
                            <CalendarOutlined />
                            <span>Purchase: {formatDate(record.purchase_date)}</span>
                          </div>
                          <div className="warranty-detail-line">
                            <ClockCircleOutlined />
                            <span>Expires: {formatDate(record.expiry_date)}</span>
                          </div>
                        </div>

                        <div className="warranty-detail-group">
                          <span className="warranty-detail-title">Claim Status</span>
                          <div className="warranty-status-pills">
                            <span className={`warranty-status-pill tone-${statusTone}`}>
                              {displayStatus}
                            </span>
                            {isClaimInProgress(record) && (
                              <span className="warranty-stage-pill">
                                {record.claim_stage || "Received"}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="warranty-record-actions">
                      <Button
                        className="warranty-certificate-action"
                        icon={<FileTextOutlined />}
                        onClick={() => setCertificate(record)}
                      >
                        Certificate
                      </Button>
                      <Button
                        className="warranty-claim-action"
                        icon={<ToolOutlined />}
                        onClick={() => openClaim(record)}
                      >
                        Manage Claim
                      </Button>
                      <Button
                        className={`warranty-pickup-action ${canNotify ? "is-ready" : ""}`}
                        icon={<BellOutlined />}
                        disabled={!canNotify}
                        loading={notifyingId === record.id}
                        onClick={() => notifyPickup(record)}
                      >
                        Notify Pickup
                      </Button>
                    </div>
                  </article>
                );
              })
            ) : (
              <div className="warranty-empty-state">
                <Empty
                  image={Empty.PRESENTED_IMAGE_SIMPLE}
                  description="No warranty records match your search or filters."
                />
              </div>
            )}
          </div>

          <div className="warranty-registry-footer">
            <span className="warranty-footer-summary">
              Showing {rangeStart === rangeEnd ? rangeStart : `${rangeStart}–${rangeEnd}`} of {visibleRecords.length} entries • Record Card View
            </span>
            <Pagination
              current={currentPage}
              pageSize={PAGE_SIZE}
              total={visibleRecords.length}
              showSizeChanger={false}
              onChange={setCurrentPage}
              size="small"
            />
          </div>
        </section>
      </div>

      <Modal
        className="warranty-form-modal"
        title={null}
        open={registerOpen}
        onCancel={() => setRegisterOpen(false)}
        footer={null}
        width={620}
        centered
        closeIcon={<MdClose />}
        destroyOnHidden
      >
        <div className="warranty-modal-head">
          <div className="warranty-modal-badge">
            <MdVerifiedUser />
          </div>
          <div className="warranty-modal-title-wrap">
            <h3>Register Product Warranty</h3>
            <p>
              Activate device coverage, track serial numbers, and assign hardware and battery warranty terms.
            </p>
          </div>
        </div>

        <Form
          form={registerForm}
          layout="vertical"
          onFinish={registerWarranty}
          preserve={false}
          className="warranty-modal-form"
        >
          <Form.Item
            name="serial_number"
            label="Serial Number"
            rules={[{ required: true, whitespace: true, message: "Enter the product serial number." }]}
          >
            <Input
              prefix={<MdQrCodeScanner className="warranty-input-ico" />}
              placeholder="Enter unique serial number (e.g., C02X9184HTD5)"
              maxLength={100}
              suffix={
                <button
                  type="button"
                  className="warranty-scan-verify-btn"
                  onClick={() => {
                    const serial = String(registerForm.getFieldValue("serial_number") || "").trim();
                    if (!serial) {
                      message.info("Enter or scan a serial number first.");
                      return;
                    }
                    const exists = records.some(
                      (r) => String(r.serial_number || "").trim().toLowerCase() === serial.toLowerCase()
                    );
                    if (exists) {
                      message.warning(`Serial "${serial}" is already registered.`);
                    } else {
                      message.success(`Serial "${serial}" verified and available.`);
                    }
                  }}
                >
                  Scan / Verify
                </button>
              }
            />
          </Form.Item>

          <Row gutter={[16, 4]}>
            <Col xs={24} sm={12}>
              <Form.Item name="product_id" label="Product" rules={[{ required: true }]}>
                <Select
                  showSearch
                  optionFilterProp="label"
                  prefix={<MdViewInAr className="warranty-input-ico" />}
                  placeholder="Select product (e.g., MacBook Pro)"
                  options={products.map((product) => ({
                    value: product.id,
                    label: `${product.name}${product.barcode ? ` (${product.barcode})` : ""}`,
                  }))}
                />
              </Form.Item>
            </Col>
            <Col xs={24} sm={12}>
              <Form.Item name="customer_id" label="Customer" rules={[{ required: true }]}>
                <Select
                  showSearch
                  optionFilterProp="label"
                  prefix={<MdPersonOutline className="warranty-input-ico" />}
                  placeholder="Select customer (e.g., Keo Monika)"
                  options={customers.map((customer) => ({
                    value: customer.id,
                    label: `${customer.name}${customer.tel ? ` (${customer.tel})` : ""}`,
                  }))}
                />
              </Form.Item>
            </Col>
            <Col xs={24} sm={12}>
              <Form.Item name="order_reference" label="Order Reference">
                <Input
                  prefix={<MdReceiptLong className="warranty-input-ico" />}
                  maxLength={80}
                  placeholder="Optional (e.g., PO-2026-0045)"
                />
              </Form.Item>
            </Col>
            <Col xs={24} sm={12}>
              <Form.Item
                name="purchase_date"
                label="Purchase Date"
                rules={[{ required: true, message: "Select the purchase date." }]}
              >
                <Input
                  type="date"
                  prefix={<MdCalendarToday className="warranty-input-ico" />}
                />
              </Form.Item>
            </Col>
          </Row>

          <div className="warranty-coverage-section">
            <div className="warranty-coverage-head">
              <strong>Warranty Coverage Periods</strong>
              <span>Months</span>
            </div>
            <Row gutter={[16, 4]}>
              <Col xs={24} sm={12}>
                <Form.Item
                  name="hardware_months"
                  label="Hardware Coverage (months)"
                  rules={[{ required: true, type: "number", min: 1, max: 120 }]}
                >
                  <InputNumber
                    min={1}
                    max={120}
                    precision={0}
                    prefix={<MdSecurity className="warranty-input-ico" />}
                    placeholder="e.g., 12 months"
                    className="warranty-modal-number"
                  />
                </Form.Item>
              </Col>
              <Col xs={24} sm={12}>
                <Form.Item
                  name="battery_months"
                  label="Battery Coverage (months)"
                  rules={[{ required: true, type: "number", min: 0, max: 120 }]}
                >
                  <InputNumber
                    min={0}
                    max={120}
                    precision={0}
                    prefix={<MdBatteryChargingFull className="warranty-input-ico" />}
                    placeholder="e.g., 6 months"
                    className="warranty-modal-number"
                  />
                </Form.Item>
              </Col>
            </Row>
          </div>

          <div className="warranty-modal-footer">
            <Button className="warranty-modal-cancel" onClick={() => setRegisterOpen(false)}>
              Cancel
            </Button>
            <Button
              className="warranty-modal-submit"
              type="primary"
              htmlType="submit"
              icon={<MdAdd />}
              loading={saving}
            >
              Register Warranty
            </Button>
          </div>
        </Form>
      </Modal>

      <Modal
        className="warranty-form-modal warranty-claim-modal"
        title={null}
        open={Boolean(claimRecord)}
        onCancel={() => setClaimRecord(null)}
        footer={null}
        width={620}
        centered
        closeIcon={<MdClose />}
        destroyOnHidden
      >
        <div className="warranty-modal-head">
          <div className="warranty-modal-badge">
            <MdBuild />
          </div>
          <div className="warranty-modal-title-wrap">
            <h3>Manage Claim — {claimRecord?.serial_number || ""}</h3>
            <p>
              Update claim stage, log service notes, and track repair status for{" "}
              {claimRecord?.product_name || "this device"}.
            </p>
          </div>
        </div>

        {claimRecord && (
          <div className="warranty-claim-summary-bar">
            <div className="warranty-claim-summary-item">
              <span className="warranty-claim-summary-ico">
                <MdLaptopMac />
              </span>
              <div>
                <strong>Device: {claimRecord.product_name || "—"}</strong>
                <small>SKU: {claimRecord.product_barcode || "—"}</small>
              </div>
            </div>
            <div className="warranty-claim-summary-item">
              <span className="warranty-claim-summary-ico">
                <MdPersonOutline />
              </span>
              <div>
                <strong>Customer: {claimRecord.customer_name || "—"}</strong>
                <small>Tel: {claimRecord.customer_tel || "No phone"}</small>
              </div>
            </div>
            <div className="warranty-claim-summary-item">
              <span className="warranty-claim-summary-ico">
                <MdLabelOutline />
              </span>
              <div>
                <strong>Serial:</strong>
                <small>{claimRecord.serial_number || "—"}</small>
              </div>
            </div>
          </div>
        )}

        <Form form={claimForm} layout="vertical" onFinish={saveClaim} className="warranty-modal-form">
          <Form.Item name="claim_stage" label="Claim Stage" rules={[{ required: true }]}>
            <Select
              options={claimStages.map((stage) => {
                const tone =
                  stage === "Received"
                    ? "green"
                    : stage === "Diagnostic"
                      ? "blue"
                      : stage === "Repair / Part Replace"
                        ? "amber"
                        : "purple";
                return {
                  value: stage,
                  label: (
                    <span className={`warranty-stage-opt tone-${tone}`}>
                      <i aria-hidden="true" /> {stage}
                    </span>
                  ),
                };
              })}
            />
          </Form.Item>

          <Form.Item noStyle shouldUpdate={(prev, cur) => prev.claim_stage !== cur.claim_stage}>
            {({ getFieldValue }) => {
              const stage = getFieldValue("claim_stage") || "Received";
              const desc =
                stage === "Received"
                  ? "Claim item received at service center."
                  : stage === "Diagnostic"
                    ? "Technician inspecting hardware & running diagnostics."
                    : stage === "Repair / Part Replace"
                      ? "Repair and part replacement currently underway."
                      : "Repair completed and ready for customer pickup.";
              return (
                <div className="warranty-stage-helper">
                  Current Status: <span>{desc}</span>
                </div>
              );
            }}
          </Form.Item>

          <Form.Item name="claim_note" label="Issue / Service Notes">
            <div className="warranty-textarea-wrap">
              <MdBuild className="warranty-textarea-ico" />
              <Input.TextArea
                rows={4}
                maxLength={2000}
                showCount
                placeholder="Enter detailed issue description, service notes, repair progress, or technician diagnosis..."
              />
            </div>
          </Form.Item>

          <div className="warranty-service-tags-section">
            <div className="warranty-service-tags-label">Service Action &amp; Priority Tags</div>
            <div className="warranty-service-tags-row">
              {[
                { label: "Medium", tone: "amber", append: "[Priority: Medium]" },
                { label: "High", tone: "red", append: "[Priority: High]" },
              ].map((tag) => (
                <button
                  key={tag.label}
                  type="button"
                  className={`warranty-service-chip tone-${tag.tone}`}
                  onClick={() => {
                    const current = String(claimForm.getFieldValue("claim_note") || "").trim();
                    if (!current.includes(tag.append)) {
                      claimForm.setFieldValue(
                        "claim_note",
                        current ? `${tag.append} ${current}` : `${tag.append} `
                      );
                    }
                  }}
                >
                  {tag.label}
                </button>
              ))}
              <span className="warranty-tags-divider" aria-hidden="true" />
              {[
                { label: "Inspection Required", stage: "Diagnostic" },
                { label: "Part Replacement", stage: "Repair / Part Replace" },
                { label: "Testing", stage: "Diagnostic" },
                { label: "Ready for Pickup", stage: "Ready for Pickup" },
              ].map((action) => (
                <button
                  key={action.label}
                  type="button"
                  className="warranty-service-chip"
                  onClick={() => {
                    claimForm.setFieldValue("claim_stage", action.stage);
                    const current = String(claimForm.getFieldValue("claim_note") || "").trim();
                    if (!current.toLowerCase().includes(action.label.toLowerCase())) {
                      claimForm.setFieldValue(
                        "claim_note",
                        current ? `${current}\n• ${action.label}` : `• ${action.label}`
                      );
                    }
                  }}
                >
                  {action.label}
                </button>
              ))}
            </div>
          </div>

          <div className="warranty-modal-footer">
            <Button className="warranty-modal-cancel" onClick={() => setClaimRecord(null)}>
              Cancel
            </Button>
            <Button
              className="warranty-modal-submit"
              type="primary"
              htmlType="submit"
              icon={<MdCheck />}
              loading={saving}
            >
              Save Claim
            </Button>
          </div>
        </Form>
      </Modal>

      <Modal
        className="warranty-form-modal warranty-cert-modal"
        title={null}
        open={Boolean(certificate)}
        onCancel={() => setCertificate(null)}
        footer={null}
        width={560}
        centered
        closeIcon={<MdClose />}
        destroyOnHidden
      >
        {certificate && (() => {
          const certId = formatCertificateId(certificate.id);
          const certStatus = certificate.display_status || certificate.status || "Active";
          const isCertValid = certStatus === "Active" || certStatus === "Expiring Soon";
          const certTone =
            certStatus === "Active"
              ? "green"
              : certStatus === "Expiring Soon"
                ? "amber"
                : certStatus === "Claimed"
                  ? "blue"
                  : "slate";
          return (
            <>
              <div className="warranty-modal-head">
                <div className="warranty-modal-badge warranty-cert-badge">
                  <MdWorkspacePremium />
                </div>
                <div className="warranty-modal-title-wrap">
                  <h3>Warranty Certificate</h3>
                  <p>Official device coverage, active serial status, and coverage duration.</p>
                </div>
              </div>

              <div className="warranty-cert-id-bar">
                <div className="warranty-cert-id-label">
                  <MdWorkspacePremium aria-hidden="true" />
                  <span>Certificate ID</span>
                </div>
                <strong className="warranty-cert-id-value">{certId}</strong>
                <span className={`warranty-cert-status-pill tone-${certTone}`}>
                  <i aria-hidden="true" />{" "}
                  {isCertValid && certStatus === "Active" ? "Valid & Active" : certStatus}
                </span>
              </div>

              <div className="warranty-cert-table">
                <div className="warranty-cert-row">
                  <span className="warranty-cert-key">
                    <MdQrCodeScanner aria-hidden="true" /> Serial Number
                  </span>
                  <span className="warranty-cert-val">
                    <button
                      type="button"
                      className="warranty-cert-serial-chip"
                      title="Copy serial number"
                      onClick={() => {
                        if (!certificate.serial_number) return;
                        navigator.clipboard?.writeText(certificate.serial_number);
                        message.success("Serial number copied.");
                      }}
                    >
                      <span>{certificate.serial_number}</span>
                      <CopyOutlined className="warranty-cert-copy-ico" aria-hidden="true" />
                    </button>
                  </span>
                </div>

                <div className="warranty-cert-row">
                  <span className="warranty-cert-key">
                    <MdLaptopMac aria-hidden="true" /> Product
                  </span>
                  <span className="warranty-cert-val warranty-cert-product-val">
                    <strong>{certificate.product_name}</strong>
                    {certificate.product_barcode && (
                      <span className="warranty-cert-sku">
                        (SKU: {certificate.product_barcode})
                      </span>
                    )}
                  </span>
                </div>

                <div className="warranty-cert-row">
                  <span className="warranty-cert-key">
                    <MdPersonOutline aria-hidden="true" /> Customer
                  </span>
                  <span className="warranty-cert-val warranty-cert-customer-val">
                    <strong>{certificate.customer_name || "—"}</strong>
                    {certificate.customer_tel && (
                      <span className="warranty-cert-tel">
                        <PhoneOutlined aria-hidden="true" /> Tel: {certificate.customer_tel}
                      </span>
                    )}
                  </span>
                </div>

                <div className="warranty-cert-row">
                  <span className="warranty-cert-key">
                    <MdReceiptLong aria-hidden="true" /> Order Reference
                  </span>
                  <span className="warranty-cert-val">
                    <span className="warranty-cert-ref-chip">
                      {certificate.order_reference || "—"}
                    </span>
                  </span>
                </div>

                <div className="warranty-cert-row">
                  <span className="warranty-cert-key">
                    <MdCalendarToday aria-hidden="true" /> Coverage Period
                  </span>
                  <span className="warranty-cert-val warranty-cert-period">
                    <strong>
                      {formatDate(certificate.purchase_date)} — {formatDate(certificate.expiry_date)}
                    </strong>
                    <span className="warranty-cert-term-chip">
                      {certificate.hardware_months}M Coverage
                    </span>
                  </span>
                </div>

                <div className="warranty-cert-row">
                  <span className="warranty-cert-key">
                    <MdSecurity aria-hidden="true" /> Hardware Coverage
                  </span>
                  <span className="warranty-cert-val">
                    <span className="warranty-cert-coverage">
                      <MdCheckCircle aria-hidden="true" />
                      <strong>{certificate.hardware_months} months</strong>
                    </span>
                  </span>
                </div>

                <div className="warranty-cert-row">
                  <span className="warranty-cert-key">
                    <MdBatteryChargingFull aria-hidden="true" /> Battery Coverage
                  </span>
                  <span className="warranty-cert-val">
                    <span className="warranty-cert-coverage">
                      <MdCheckCircle aria-hidden="true" />
                      <strong>{certificate.battery_months} months</strong>
                    </span>
                  </span>
                </div>
              </div>

              <div className="warranty-cert-footer">
                <div className="warranty-cert-actions-left">
                  <Button
                    className="warranty-modal-submit"
                    type="primary"
                    icon={<DownloadOutlined />}
                    onClick={downloadCertificatePdf}
                  >
                    Download PDF
                  </Button>
                  <Button
                    className="warranty-cert-action-btn"
                    icon={<MdPrint />}
                    onClick={printCertificate}
                  >
                    Print Certificate
                  </Button>
                </div>
                <Button
                  className="warranty-modal-cancel"
                  onClick={() => setCertificate(null)}
                >
                  Close
                </Button>
              </div>
            </>
          );
        })()}
      </Modal>
    </MainPage>
  );
}

export default WarrantyPage;
