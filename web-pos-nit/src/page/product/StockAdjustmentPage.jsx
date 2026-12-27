import { useEffect, useMemo, useRef, useState } from "react";
import {
  Button,
  Form,
  Input,
  InputNumber,
  Modal,
  Pagination,
  Select,
  Spin,
  message,
} from "antd";
import {
  SearchOutlined,
  PlusOutlined,
  MinusOutlined,
  CheckOutlined,
  DownloadOutlined,
  DownOutlined,
} from "@ant-design/icons";
import {
  MdAdjust,
  MdBolt,
  MdCheck,
  MdFormatListBulleted,
  MdInventory2,
  MdLogin,
  MdLogout,
  MdPictureAsPdf,
  MdReplay,
  MdSwapHoriz,
  MdTableView,
  MdVisibility,
} from "react-icons/md";
import * as XLSX from "xlsx";
import { saveAs } from "file-saver";
import { jsPDF } from "jspdf";
import { autoTable } from "jspdf-autotable";
import MainPage from "../../component/layout/MainPage";
import { configStore } from "../../store/configStore";
import { request } from "../../util/helper";
import "./StockAdjustmentPage.css";

const formatDate = (value) => {
  if (!value) return "-";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "-";
  const month = date.toLocaleString("en-US", { month: "short" });
  const day = String(date.getDate()).padStart(2, "0");
  const year = date.getFullYear();
  const hours = String(date.getHours()).padStart(2, "0");
  const minutes = String(date.getMinutes()).padStart(2, "0");
  return `${month} ${day}, ${year} • ${hours}:${minutes}`;
};

const formatAdjCode = (id) => `ADJ-${String(id ?? 0).padStart(3, "0")}`;

function WhiteSparkline({ values }) {
  const series = values.length > 1 ? values : [0, ...values, 0];
  const min = Math.min(...series, 0);
  const max = Math.max(...series, 1);
  const span = max - min || 1;
  const path = series
    .map((value, index) => {
      const x = 3 + (index / (series.length - 1)) * 66;
      const y = 25 - ((value - min) / span) * 19;
      return `${index ? "L" : "M"}${x},${y}`;
    })
    .join(" ");

  return (
    <svg className="stock-adj-sparkline" viewBox="0 0 72 30" aria-hidden="true">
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

function StockAdjustmentPage() {
  const [form] = Form.useForm();
  const adjustmentType = Form.useWatch("adjustment_type", form) || "IN";
  const formQuantity = Form.useWatch("quantity", form) ?? 1;
  const baseUrl = configStore((state) => state.baseUrl);

  const formCardRef = useRef(null);
  const productSelectRef = useRef(null);
  const typePickerRef = useRef(null);
  const exportMenuRef = useRef(null);

  const [products, setProducts] = useState([]);
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [selectedProductId, setSelectedProductId] = useState(null);
  const [searchText, setSearchText] = useState("");
  const [typeFilter, setTypeFilter] = useState(null);
  const [typePickerOpen, setTypePickerOpen] = useState(false);
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const [viewingRecord, setViewingRecord] = useState(null);

  const pageSize = 5;

  const getImageUrl = (image) => {
    if (!image) return null;
    return /^https?:\/\//i.test(image)
      ? image
      : `${baseUrl.replace(/\/api\/?$/, "")}${image}`;
  };

  const loadData = async () => {
    setLoading(true);
    const [productResponse, historyResponse] = await Promise.all([
      request("product", "get"),
      request("stock_adjustment", "get"),
    ]);
    if (Array.isArray(productResponse?.list)) setProducts(productResponse.list);
    if (Array.isArray(historyResponse?.list)) setHistory(historyResponse.list);
    setLoading(false);
  };

  useEffect(() => {
    let active = true;

    Promise.all([
      request("product", "get"),
      request("stock_adjustment", "get"),
    ]).then(([productResponse, historyResponse]) => {
      if (!active) return;
      if (Array.isArray(productResponse?.list)) setProducts(productResponse.list);
      if (Array.isArray(historyResponse?.list)) setHistory(historyResponse.list);
      setLoading(false);
    });

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!typePickerOpen && !exportMenuOpen) return undefined;
    const handleOutside = (event) => {
      if (typePickerRef.current && !typePickerRef.current.contains(event.target)) {
        setTypePickerOpen(false);
      }
      if (exportMenuRef.current && !exportMenuRef.current.contains(event.target)) {
        setExportMenuOpen(false);
      }
    };
    const handleKey = (event) => {
      if (event.key === "Escape") {
        setTypePickerOpen(false);
        setExportMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleKey);
    };
  }, [typePickerOpen, exportMenuOpen]);

  const productMap = useMemo(() => {
    const map = new Map();
    products.forEach((p) => map.set(Number(p.id), p));
    return map;
  }, [products]);

  const selectedProduct = useMemo(
    () => products.find((product) => Number(product.id) === Number(selectedProductId)),
    [products, selectedProductId]
  );

  const productOptions = useMemo(
    () =>
      products.map((product) => ({
        label: `${product.name}${product.barcode ? ` (${product.barcode})` : ""}`,
        value: Number(product.id),
      })),
    [products]
  );

  const filteredHistory = useMemo(() => {
    const keyword = searchText.trim().toLowerCase();
    return history.filter((item) => {
      const matchesSearch =
        !keyword ||
        [
          item.product_name,
          item.barcode,
          item.reason,
          item.create_by,
          formatAdjCode(item.id),
        ].some((value) => String(value || "").toLowerCase().includes(keyword));
      const matchesType =
        typeFilter === null ||
        String(item.adjustment_type).toUpperCase() === typeFilter;
      return matchesSearch && matchesType;
    });
  }, [history, searchText, typeFilter]);

  const paginatedHistory = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredHistory.slice(start, start + pageSize);
  }, [filteredHistory, currentPage]);

  const adjustmentSummary = useMemo(() => {
    const stockIn = history
      .filter((item) => String(item.adjustment_type).toUpperCase() === "IN")
      .reduce((total, item) => total + (Number(item.quantity) || 0), 0);
    const stockOut = history
      .filter((item) => String(item.adjustment_type).toUpperCase() === "OUT")
      .reduce((total, item) => total + (Number(item.quantity) || 0), 0);
    const setCount = history.filter(
      (item) => String(item.adjustment_type).toUpperCase() === "SET"
    ).length;

    const recent = history.slice(0, 6).reverse();
    const totalCurve = recent.map((_, idx) => idx + 1);
    const inCurve = recent.map((i) =>
      String(i.adjustment_type).toUpperCase() === "IN" ? Number(i.quantity) || 0 : 0
    );
    const outCurve = recent.map((i) =>
      String(i.adjustment_type).toUpperCase() === "OUT" ? Number(i.quantity) || 0 : 0
    );

    const inPct =
      stockIn + stockOut > 0
        ? Math.round((stockIn / (stockIn + stockOut)) * 100)
        : 0;

    return {
      total: history.length,
      stockIn,
      stockOut,
      setCount,
      inPct,
      totalCurve,
      inCurve,
      outCurve,
    };
  }, [history]);

  const typeFilterOptions = useMemo(
    () => [
      {
        value: null,
        label: "All Types",
        triggerLabel: "Type: All",
        badge: `${adjustmentSummary.total} Records`,
        tone: "all",
        icon: <MdFormatListBulleted size={15} />,
      },
      {
        value: "IN",
        label: "Stock In (+)",
        triggerLabel: "Type: Stock In (+)",
        badge: `${adjustmentSummary.stockIn} Units`,
        tone: "in",
        icon: <MdLogin size={15} />,
      },
      {
        value: "OUT",
        label: "Stock Out (-)",
        triggerLabel: "Type: Stock Out (-)",
        badge: `${adjustmentSummary.stockOut} Units`,
        tone: "out",
        icon: <MdLogout size={15} />,
      },
      {
        value: "SET",
        label: "Set Exact (=)",
        triggerLabel: "Type: Set Exact (=)",
        badge: `${adjustmentSummary.setCount} Set`,
        tone: "set",
        icon: <MdAdjust size={15} />,
      },
    ],
    [adjustmentSummary]
  );

  const selectedTypeOption = useMemo(
    () => typeFilterOptions.find((opt) => opt.value === typeFilter) || typeFilterOptions[0],
    [typeFilterOptions, typeFilter]
  );

  const resetForm = () => {
    form.resetFields();
    setSelectedProductId(null);
    form.setFieldsValue({
      adjustment_type: "IN",
      quantity: 1,
    });
  };

  const focusQuickForm = () => {
    resetForm();
    formCardRef.current?.scrollIntoView({
      behavior: "smooth",
      block: "center",
    });
    window.requestAnimationFrame(() => {
      productSelectRef.current?.focus();
    });
  };

  const prefillForProduct = (item) => {
    const prodId = Number(item.product_id);
    if (prodId) {
      form.setFieldsValue({
        product_id: prodId,
        adjustment_type: String(item.adjustment_type || "IN").toUpperCase(),
        quantity: Number(item.quantity) || 1,
        reason: item.reason || "",
      });
      setSelectedProductId(prodId);
      formCardRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  };

  const saveAdjustment = async (values) => {
    setSaving(true);
    const response = await request("stock_adjustment", "post", {
      product_id: values.product_id,
      adjustment_type: values.adjustment_type,
      quantity: values.quantity,
      reason: values.reason?.trim() || "",
    });
    setSaving(false);

    if (!response || response.error) {
      message.error(response?.error || "Could not adjust stock.");
      return;
    }

    message.success(response.message || "Stock adjusted successfully.");
    resetForm();
    setCurrentPage(1);
    await loadData();
  };

  const exportToExcel = () => {
    if (!filteredHistory.length) {
      message.warning("No stock adjustments to export.");
      return;
    }
    const rows = filteredHistory.map((item) => ({
      Code: formatAdjCode(item.id),
      Date: formatDate(item.create_at),
      Product: item.product_name || "-",
      Barcode: item.barcode || "-",
      Type: item.adjustment_type || "-",
      Quantity: Number(item.quantity) || 0,
      Previous: Number(item.previous_qty) || 0,
      "New Balance": Number(item.new_qty) || 0,
      Reason: item.reason || "-",
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Stock Adjustments");
    const buffer = XLSX.write(wb, { bookType: "xlsx", type: "array" });
    saveAs(
      new Blob([buffer], {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      }),
      "Stock_Adjustments.xlsx"
    );
    message.success("Stock adjustments exported to Excel.");
  };

  const exportToPdf = () => {
    if (!filteredHistory.length) {
      message.warning("No stock adjustments to export.");
      return;
    }
    const doc = new jsPDF({ orientation: "landscape", unit: "pt", format: "a4" });
    doc.setFontSize(16);
    doc.text("Stock Adjustment History", 40, 40);
    doc.setFontSize(9);
    doc.text(`Total Records: ${filteredHistory.length}`, 40, 56);
    autoTable(doc, {
      startY: 72,
      head: [["Code", "Date", "Product", "SKU", "Type", "Qty", "Previous", "New", "Reason"]],
      body: filteredHistory.map((item) => [
        formatAdjCode(item.id),
        formatDate(item.create_at),
        item.product_name || "-",
        item.barcode || "-",
        item.adjustment_type || "-",
        Number(item.quantity) || 0,
        Number(item.previous_qty) || 0,
        Number(item.new_qty) || 0,
        item.reason || "-",
      ]),
      styles: { fontSize: 8.5, cellPadding: 5 },
      headStyles: { fillColor: [37, 99, 235], textColor: 255 },
      alternateRowStyles: { fillColor: [248, 250, 252] },
      margin: { left: 40, right: 40 },
    });
    doc.save("Stock_Adjustments.pdf");
    message.success("Stock adjustments exported to PDF.");
  };

  const projectedBalance = useMemo(() => {
    if (!selectedProduct) return null;
    const current = Number(selectedProduct.qty) || 0;
    const delta = Number(formQuantity) || 0;
    if (adjustmentType === "IN") return current + delta;
    if (adjustmentType === "OUT") return Math.max(0, current - delta);
    return delta;
  }, [selectedProduct, adjustmentType, formQuantity]);

  const reasonChips = [
    { label: "Found Stock", tone: "blue" },
    { label: "Damage", tone: "rose" },
    { label: "Return", tone: "amber" },
    { label: "Inventory Audit", tone: "purple" },
  ];

  const rangeStart = filteredHistory.length ? (currentPage - 1) * pageSize + 1 : 0;
  const rangeEnd = Math.min(currentPage * pageSize, filteredHistory.length);

  return (
    <MainPage loading={loading}>
      <div className="stock-adj-shell">
        <header className="stock-adj-header">
          <div className="stock-adj-title-group">
            <h1 className="stock-adj-title">Stock Adjustment & History</h1>
            <span className="stock-adj-hub-pill">
              {history.length} Adjustments Logged • Live Sync
            </span>
          </div>
        </header>

        <section className="stock-adj-kpi-grid" aria-label="Adjustment overview">
          <article className="stock-adj-kpi-card stock-adj-kpi-card--blue">
            <div className="stock-adj-kpi-top">
              <span className="stock-adj-kpi-icon">
                <MdSwapHoriz />
              </span>
              <span>Total Adjustments</span>
            </div>
            <div className="stock-adj-kpi-bottom">
              <div className="stock-adj-kpi-values">
                <strong>{adjustmentSummary.total}</strong>
                <small>Total Records Logged</small>
              </div>
              <WhiteSparkline values={adjustmentSummary.totalCurve} />
            </div>
          </article>

          <article className="stock-adj-kpi-card stock-adj-kpi-card--green">
            <div className="stock-adj-kpi-top">
              <span className="stock-adj-kpi-icon">
                <MdLogin />
              </span>
              <span>Stock In (+)</span>
            </div>
            <div className="stock-adj-kpi-bottom">
              <div className="stock-adj-kpi-values">
                <strong>{adjustmentSummary.stockIn} Units</strong>
                <small>
                  +{adjustmentSummary.stockIn} Items Added
                  {adjustmentSummary.inPct > 0 ? ` (+${adjustmentSummary.inPct}%)` : ""}
                </small>
              </div>
              <WhiteSparkline values={adjustmentSummary.inCurve} />
            </div>
          </article>

          <article className="stock-adj-kpi-card stock-adj-kpi-card--red">
            <div className="stock-adj-kpi-top">
              <span className="stock-adj-kpi-icon">
                <MdLogout />
              </span>
              <span>Stock Out (-)</span>
            </div>
            <div className="stock-adj-kpi-bottom">
              <div className="stock-adj-kpi-values">
                <strong>{adjustmentSummary.stockOut} Units</strong>
                <small>
                  {adjustmentSummary.stockOut > 0
                    ? `-${adjustmentSummary.stockOut} Items Deducted`
                    : "No Deductions Logged"}
                </small>
              </div>
              <WhiteSparkline values={adjustmentSummary.outCurve} />
            </div>
          </article>

          <button
            type="button"
            className="stock-adj-kpi-cta"
            onClick={focusQuickForm}
          >
            <PlusOutlined />
            <span>New Quick Adjustment</span>
          </button>
        </section>

        <div className="stock-adj-workspace">
          <aside ref={formCardRef} className="stock-adj-form-card">
            <div className="stock-adj-form-header">
              <div className="stock-adj-form-title">
                <MdInventory2 size={18} color="#2563eb" />
                <span>New Adjustment</span>
                <span className="stock-adj-form-plus">
                  <PlusOutlined />
                </span>
              </div>
              <button
                type="button"
                className="stock-adj-draft-pill"
                onClick={resetForm}
                title="Reset form to fresh draft"
              >
                Create Draft
              </button>
            </div>

            <div className="stock-adj-form-body">
              <Form
                form={form}
                layout="vertical"
                onFinish={saveAdjustment}
                preserve={false}
                initialValues={{ adjustment_type: "IN", quantity: 1 }}
              >
                <Form.Item
                  name="product_id"
                  label="Product"
                  rules={[{ required: true, message: "Please select a product." }]}
                >
                  <Select
                    ref={productSelectRef}
                    showSearch
                    className="stock-adj-product-select"
                    optionFilterProp="label"
                    placeholder="Select product"
                    loading={loading}
                    options={productOptions}
                    onChange={(id) => setSelectedProductId(id ?? null)}
                  />
                </Form.Item>

                {selectedProduct && (
                  <div className="stock-adj-current-stock">
                    <span>
                      Current stock: <strong>{Number(selectedProduct.qty) || 0} units</strong>
                    </span>
                    <span>
                      After: <strong>{projectedBalance} units</strong>
                    </span>
                  </div>
                )}

                <Form.Item
                  name="adjustment_type"
                  label="Adjustment Type"
                  rules={[{ required: true }]}
                >
                  <div className="stock-adj-type-grid">
                    <button
                      type="button"
                      className={`stock-adj-type-btn stock-adj-type-btn--in ${
                        adjustmentType === "IN" ? "is-active" : ""
                      }`}
                      onClick={() => form.setFieldValue("adjustment_type", "IN")}
                    >
                      <PlusOutlined />
                      <span>Stock In</span>
                    </button>
                    <button
                      type="button"
                      className={`stock-adj-type-btn stock-adj-type-btn--out ${
                        adjustmentType === "OUT" ? "is-active" : ""
                      }`}
                      onClick={() => form.setFieldValue("adjustment_type", "OUT")}
                    >
                      <MinusOutlined />
                      <span>Stock Out</span>
                    </button>
                    <button
                      type="button"
                      className={`stock-adj-type-btn stock-adj-type-btn--set ${
                        adjustmentType === "SET" ? "is-active" : ""
                      }`}
                      onClick={() => form.setFieldValue("adjustment_type", "SET")}
                    >
                      <span>= Set</span>
                    </button>
                  </div>
                </Form.Item>

                <Form.Item
                  name="quantity"
                  label="Quantity"
                  rules={[{ required: true, message: "Please enter a quantity." }]}
                >
                  <div className="stock-adj-qty-stepper">
                    <button
                      type="button"
                      className="stock-adj-stepper-btn"
                      aria-label="Decrease quantity"
                      onClick={() => {
                        const qty = Number(form.getFieldValue("quantity")) || 0;
                        form.setFieldValue("quantity", Math.max(0, qty - 1));
                      }}
                    >
                      <MinusOutlined />
                    </button>
                    <InputNumber
                      className="stock-adj-qty-input"
                      min={0}
                      precision={0}
                      controls={false}
                      value={formQuantity}
                      onChange={(val) => form.setFieldValue("quantity", val ?? 0)}
                    />
                    <button
                      type="button"
                      className="stock-adj-stepper-btn"
                      aria-label="Increase quantity"
                      onClick={() => {
                        const qty = Number(form.getFieldValue("quantity")) || 0;
                        form.setFieldValue("quantity", qty + 1);
                      }}
                    >
                      <PlusOutlined />
                    </button>
                  </div>
                </Form.Item>

                <Form.Item name="reason" label="Reason / Reference">
                  <Input.TextArea
                    rows={3}
                    maxLength={255}
                    placeholder="Damage, correction, found stock..."
                    style={{ borderRadius: 9 }}
                  />
                </Form.Item>

                <div className="stock-adj-reason-chips">
                  {reasonChips.map((chip) => (
                    <button
                      type="button"
                      key={chip.label}
                      className={`stock-adj-chip stock-adj-chip--${chip.tone}`}
                      onClick={() => form.setFieldValue("reason", chip.label)}
                    >
                      {chip.label}
                    </button>
                  ))}
                </div>

                <Button
                  className="stock-adj-submit-btn"
                  type="primary"
                  htmlType="submit"
                  icon={<MdCheck size={17} />}
                  loading={saving}
                  block
                >
                  Save Adjustment
                </Button>
              </Form>
            </div>
          </aside>

          <section className="stock-adj-history-panel">
            <div className="stock-adj-history-header">
              <div className="stock-adj-history-title-wrap">
                <h2 className="stock-adj-history-title">Adjustment History</h2>
                <span className="stock-adj-records-pill">
                  {filteredHistory.length} Records
                </span>
              </div>

              <div className="stock-adj-history-controls">
                <Input
                  allowClear
                  className="stock-adj-search"
                  prefix={<SearchOutlined style={{ color: "#94a3b8" }} />}
                  placeholder="Search adjustments..."
                  value={searchText}
                  onChange={(e) => {
                    setSearchText(e.target.value);
                    setCurrentPage(1);
                  }}
                />
                <div className="stock-adj-type-filter-wrap" ref={typePickerRef}>
                  <button
                    type="button"
                    className={`stock-adj-type-trigger ${typePickerOpen ? "is-open" : ""}`}
                    onClick={() => {
                      setExportMenuOpen(false);
                      setTypePickerOpen((prev) => !prev);
                    }}
                    aria-haspopup="listbox"
                    aria-expanded={typePickerOpen}
                  >
                    <span className="stock-adj-type-trigger-text">
                      {selectedTypeOption.triggerLabel}
                    </span>
                    <DownOutlined className="stock-adj-type-arrow" />
                  </button>

                  {typePickerOpen && (
                    <div
                      className="stock-adj-type-dropdown"
                      role="listbox"
                      aria-label="Filter by adjustment type"
                    >
                      <div className="stock-adj-type-kicker">
                        FILTER BY ADJUSTMENT TYPE
                      </div>
                      <div className="stock-adj-type-list">
                        {typeFilterOptions.map((opt) => {
                          const isActive = opt.value === typeFilter;
                          return (
                            <button
                              key={opt.value ?? "ALL"}
                              type="button"
                              role="option"
                              aria-selected={isActive}
                              className={`stock-adj-type-option ${
                                isActive ? "is-active" : ""
                              }`}
                              onClick={() => {
                                setTypeFilter(opt.value);
                                setCurrentPage(1);
                                setTypePickerOpen(false);
                              }}
                            >
                              <span className={`stock-adj-type-ico tone-${opt.tone}`}>
                                {opt.icon}
                              </span>
                              <span className="stock-adj-type-name">{opt.label}</span>
                              <span className={`stock-adj-type-pill tone-${opt.tone}`}>
                                {opt.badge}
                              </span>
                              {isActive && (
                                <CheckOutlined className="stock-adj-type-check" />
                              )}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
                <div className="stock-adj-export-wrap" ref={exportMenuRef}>
                  <button
                    type="button"
                    className={`stock-adj-export-trigger ${exportMenuOpen ? "is-open" : ""}`}
                    aria-haspopup="menu"
                    aria-expanded={exportMenuOpen}
                    onClick={() => {
                      setTypePickerOpen(false);
                      setExportMenuOpen((open) => !open);
                    }}
                  >
                    <DownloadOutlined style={{ fontSize: 15 }} aria-hidden="true" />
                    <span>Export Data</span>
                    <DownOutlined
                      style={{ fontSize: 11 }}
                      className={`stock-adj-export-chevron ${exportMenuOpen ? "is-open" : ""}`}
                      aria-hidden="true"
                    />
                  </button>

                  {exportMenuOpen && (
                    <div
                      className="stock-adj-export-menu"
                      role="menu"
                      aria-label="Export stock adjustments"
                    >
                      <button
                        type="button"
                        role="menuitem"
                        className="stock-adj-export-option"
                        onClick={() => {
                          setExportMenuOpen(false);
                          exportToExcel();
                        }}
                      >
                        <span className="stock-adj-export-ico is-excel" aria-hidden="true">
                          <MdTableView />
                        </span>
                        <span className="stock-adj-export-option-text">
                          <strong>Export as Excel</strong>
                          <small>Spreadsheet format (.xlsx)</small>
                        </span>
                      </button>
                      <button
                        type="button"
                        role="menuitem"
                        className="stock-adj-export-option"
                        onClick={() => {
                          setExportMenuOpen(false);
                          exportToPdf();
                        }}
                      >
                        <span className="stock-adj-export-ico is-pdf" aria-hidden="true">
                          <MdPictureAsPdf />
                        </span>
                        <span className="stock-adj-export-option-text">
                          <strong>Export as PDF</strong>
                          <small>Printable document (.pdf)</small>
                        </span>
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>

            <Spin spinning={loading}>
              <div className="stock-adj-cards-list">
                {paginatedHistory.length === 0 ? (
                  <div className="stock-adj-empty">
                    No stock adjustments found.
                  </div>
                ) : (
                  paginatedHistory.map((item) => {
                    const type = String(item.adjustment_type || "IN").toUpperCase();
                    const typeKey = type === "OUT" ? "out" : type === "SET" ? "set" : "in";
                    const matchedProduct = productMap.get(Number(item.product_id));
                    const thumbUrl = matchedProduct?.image
                      ? getImageUrl(matchedProduct.image)
                      : null;

                    const deltaLabel =
                      type === "IN"
                        ? `Stock In (+${Number(item.quantity) || 0})`
                        : type === "OUT"
                          ? `Stock Out (-${Number(item.quantity) || 0})`
                          : `Set Exact (${Number(item.quantity) || 0})`;

                    return (
                      <article className="stock-adj-record-card" key={item.id}>
                        <div className="stock-adj-record-top">
                          <span className="stock-adj-record-date">
                            {formatDate(item.create_at)}
                          </span>
                          <span className="stock-adj-code-badge">
                            {formatAdjCode(item.id)}
                          </span>
                        </div>

                        <div className="stock-adj-record-product-row">
                          <div className="stock-adj-product-info">
                            <div className="stock-adj-thumb">
                              {thumbUrl ? (
                                <img src={thumbUrl} alt={item.product_name || "Product"} />
                              ) : (
                                <MdInventory2 size={22} color="#94a3b8" />
                              )}
                            </div>
                            <div>
                              <h3 className="stock-adj-product-name">
                                {item.product_name || "Unknown Product"}
                              </h3>
                              <span className="stock-adj-product-sku">
                                {item.barcode || `ID #${item.product_id}`}
                              </span>
                            </div>
                          </div>

                          <span
                            className={`stock-adj-delta-pill stock-adj-delta-pill--${typeKey}`}
                          >
                            <MdBolt size={14} />
                            <span>{deltaLabel}</span>
                          </span>
                        </div>

                        <div className="stock-adj-record-bottom">
                          <div className="stock-adj-stat-box">
                            <div className="stock-adj-stat-label">Previous:</div>
                            <div className="stock-adj-stat-val">
                              {Number(item.previous_qty) || 0} units
                            </div>
                          </div>
                          <div
                            className={`stock-adj-stat-box stock-adj-stat-box--${typeKey}`}
                          >
                            <div className="stock-adj-stat-label">New Balance:</div>
                            <div className="stock-adj-stat-val">
                              {Number(item.new_qty) || 0} units
                            </div>
                          </div>
                          <div className="stock-adj-stat-box">
                            <div className="stock-adj-stat-label">Reason:</div>
                            <div className="stock-adj-stat-val" title={item.reason || ""}>
                              {item.reason || "—"}
                            </div>
                          </div>

                          <div className="stock-adj-card-actions">
                            <Button
                              className="stock-adj-view-btn"
                              icon={<MdVisibility />}
                              onClick={() => setViewingRecord(item)}
                            >
                              View Details
                            </Button>
                            <Button
                              className="stock-adj-repeat-btn"
                              title="Re-adjust this product"
                              aria-label={`Re-adjust ${item.product_name}`}
                              icon={<MdReplay />}
                              onClick={() => prefillForProduct(item)}
                            />
                          </div>
                        </div>
                      </article>
                    );
                  })
                )}
              </div>
            </Spin>

            <div className="stock-adj-pagination-bar">
              <span>
                Showing {rangeStart}–{rangeEnd} of {filteredHistory.length} entries • Card Grid View
              </span>
              <Pagination
                current={currentPage}
                pageSize={pageSize}
                total={filteredHistory.length}
                showSizeChanger={false}
                onChange={setCurrentPage}
              />
            </div>
          </section>
        </div>

        <Modal
          open={Boolean(viewingRecord)}
          title="Stock Adjustment Details"
          onCancel={() => setViewingRecord(null)}
          footer={[
            <Button key="close" onClick={() => setViewingRecord(null)}>
              Close
            </Button>,
            viewingRecord && (
              <Button
                key="repeat"
                type="primary"
                onClick={() => {
                  const target = viewingRecord;
                  setViewingRecord(null);
                  prefillForProduct(target);
                }}
              >
                Adjust Product Again
              </Button>
            ),
          ]}
          width={540}
        >
          {viewingRecord && (
            <div className="stock-adj-detail-grid">
              <div className="stock-adj-detail-field">
                <div className="stock-adj-detail-label">Adjustment ID</div>
                <div className="stock-adj-detail-val">{formatAdjCode(viewingRecord.id)}</div>
              </div>
              <div className="stock-adj-detail-field">
                <div className="stock-adj-detail-label">Date & Time</div>
                <div className="stock-adj-detail-val">{formatDate(viewingRecord.create_at)}</div>
              </div>
              <div className="stock-adj-detail-field stock-adj-detail-field--full">
                <div className="stock-adj-detail-label">Product</div>
                <div className="stock-adj-detail-val">
                  {viewingRecord.product_name || "—"}{" "}
                  {viewingRecord.barcode ? `(${viewingRecord.barcode})` : ""}
                </div>
              </div>
              <div className="stock-adj-detail-field">
                <div className="stock-adj-detail-label">Adjustment Type</div>
                <div className="stock-adj-detail-val">
                  {viewingRecord.adjustment_type === "IN"
                    ? "Stock In (+)"
                    : viewingRecord.adjustment_type === "OUT"
                      ? "Stock Out (-)"
                      : "Set Exact Quantity"}
                </div>
              </div>
              <div className="stock-adj-detail-field">
                <div className="stock-adj-detail-label">Adjusted Quantity</div>
                <div className="stock-adj-detail-val">{Number(viewingRecord.quantity) || 0} units</div>
              </div>
              <div className="stock-adj-detail-field">
                <div className="stock-adj-detail-label">Previous Stock</div>
                <div className="stock-adj-detail-val">
                  {Number(viewingRecord.previous_qty) || 0} units
                </div>
              </div>
              <div className="stock-adj-detail-field">
                <div className="stock-adj-detail-label">New Stock Balance</div>
                <div className="stock-adj-detail-val" style={{ color: "#059669" }}>
                  {Number(viewingRecord.new_qty) || 0} units
                </div>
              </div>
              <div className="stock-adj-detail-field stock-adj-detail-field--full">
                <div className="stock-adj-detail-label">Reason / Reference</div>
                <div className="stock-adj-detail-val">{viewingRecord.reason || "—"}</div>
              </div>
            </div>
          )}
        </Modal>
      </div>
    </MainPage>
  );
}

export default StockAdjustmentPage;
