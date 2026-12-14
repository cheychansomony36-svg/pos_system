import { useEffect, useMemo, useState } from "react";
import {
  Alert,
  Button,
  Col,
  DatePicker,
  Form,
  Input,
  InputNumber,
  message,
  Modal,
  Pagination,
  Row,
  Select,
  Space,
  Spin,
  Table,
  Tag,
} from "antd";
import dayjs from "dayjs";
import * as XLSX from "xlsx";
import { saveAs } from "file-saver";
import { jsPDF } from "jspdf";
import { autoTable } from "jspdf-autotable";
import {
  MdAdd,
  MdCalendarToday,
  MdCheckCircleOutline,
  MdDelete,
  MdEdit,
  MdErrorOutline,
  MdGridView,
  MdPictureAsPdf,
  MdSchedule,
  MdSearch,
  MdTableChart,
  MdTrendingUp,
  MdViewList,
  MdVisibility,
} from "react-icons/md";
import MainPage from "../../component/layout/MainPage";
import { configStore } from "../../store/configStore";
import { request } from "../../util/helper";
import "./PurchasePage.css";

const formatAmount = (value) => {
  const amount = Number(value);
  return Number.isFinite(amount)
    ? `$${amount.toLocaleString("en-US", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      })}`
    : "—";
};

const formatDate = (value) =>
  value ? dayjs(value).format("YYYY-MM-DD") : "—";

const getInitials = (name) => {
  const words = String(name || "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (!words.length) return "SP";
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return `${words[0][0]}${words[1][0]}`.toUpperCase();
};

const calculateProductAmount = (items) =>
  items.reduce((totalCents, item) => {
    const qty = Number(item?.qty) || 0;
    const cost = Number(item?.cost) || 0;
    const discount = Number(item?.discount) || 0;
    const amount = Number((qty * cost * (1 - discount / 100)).toFixed(2));
    return totalCents + Math.round(amount * 100);
  }, 0) / 100;

const fetchPurchases = async () => {
  const res = await request("purchase", "get");
  if (!res || res.error) {
    message.error(res?.error || "Could not load purchases.");
    return null;
  }
  return Array.isArray(res.list) ? res.list : null;
};

const statusColor = (status) =>
  ({
    Peding: "default",
    Approved: "blue",
    Shiped: "orange",
    Received: "green",
  }[status] || "default");

const statusBadgeClass = (status) => {
  const key = String(status || "").toLowerCase();
  if (key === "received") return "is-received";
  if (key === "shiped" || key === "shipped") return "is-shiped";
  if (key === "approved") return "is-approved";
  return "is-peding";
};

const returnStatusColor = (status) =>
  ({
    Returned: "red",
    "Partially Returned": "orange",
    "Not Returned": "default",
  }[status] || "default");

const returnBadgeClass = (status) => {
  if (status === "Returned") return "is-returned";
  if (status === "Partially Returned") return "is-partial";
  return "";
};

const getPaymentState = (paidAmount, totalAmount) => {
  const paidCents = Math.round((Number(paidAmount) || 0) * 100);
  const totalCents = Math.round((Number(totalAmount) || 0) * 100);
  if (paidCents > totalCents) {
    return { label: "Overpaid", className: "is-overpaid", icon: MdErrorOutline };
  }
  if (paidCents <= 0) {
    return { label: "Unpaid", className: "is-unpaid", icon: MdErrorOutline };
  }
  if (paidCents < totalCents) {
    return { label: "Partial payment", className: "is-partial", icon: MdSchedule };
  }
  return { label: "Paid in full", className: "is-paid", icon: MdCheckCircleOutline };
};

function PurchasePage() {
  const [form] = Form.useForm();
  const watchedItems = Form.useWatch("items", form) || [];
  const watchedShipping = Form.useWatch("shipp_cost", form) || 0;
  const config = configStore((state) => state.config);
  const setConfig = configStore((state) => state.setConfig);
  const [purchases, setPurchases] = useState([]);
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [visible, setVisible] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [searchText, setSearchText] = useState("");
  const [selectedSupplier, setSelectedSupplier] = useState(null);
  const [selectedStatus, setSelectedStatus] = useState(null);
  const [selectedReturnStatus, setSelectedReturnStatus] = useState(null);
  const [viewMode, setViewMode] = useState("cards");
  const [pagination, setPagination] = useState({ current: 1, pageSize: 6 });
  const [detailPurchase, setDetailPurchase] = useState(null);
  const [detailItems, setDetailItems] = useState([]);

  const productAmount = calculateProductAmount(watchedItems);
  const shippingAmount = Number(watchedShipping) || 0;
  const totalAmount = Number((productAmount + shippingAmount).toFixed(2));

  useEffect(() => {
    let active = true;
    Promise.all([
      fetchPurchases(),
      request("product", "get"),
      request("config", "get"),
    ]).then(([purchaseList, productResponse, configResponse]) => {
      if (!active) return;
      if (purchaseList) setPurchases(purchaseList);
      if (productResponse?.list) setProducts(productResponse.list);
      if (configResponse && !configResponse.error) setConfig(configResponse);
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [setConfig]);

  const closeModal = () => {
    form.resetFields();
    setEditingId(null);
    setVisible(false);
  };

  const openNewModal = () => {
    form.resetFields();
    form.setFieldsValue({
      shipp_cost: 0,
      paid_amount: 0,
      paid_date: dayjs(),
      status: "Peding",
      items: [
        {
          product_id: null,
          qty: 1,
          cost: 0,
          discount: 0,
          retail_price: 0,
          remark: "",
          status: "Peding",
        },
      ],
    });
    setEditingId(null);
    setVisible(true);
  };

  const openEditModal = async (purchase) => {
    setLoading(true);
    const response = await request("purchase/detail", "get", { id: purchase.id });
    setLoading(false);
    if (!response || response.error) {
      message.error(response?.error || "Could not load purchase details.");
      return;
    }
    const items = (response.list || []).map((item) => ({
      product_id: item.product_id,
      qty: item.qty,
      cost: item.cost,
      discount: item.discount,
      retail_price: item.retail_price,
      remark: item.remark,
      status: item.status,
    }));
    form.setFieldsValue({
      supplier_id: purchase.supplier_id,
      ref: purchase.ref,
      shipp_company: purchase.shipp_company,
      shipp_cost: purchase.shipp_cost,
      paid_amount: purchase.paid_amount,
      paid_date: purchase.paid_date ? dayjs(purchase.paid_date) : null,
      status: purchase.status,
      items,
    });
    setEditingId(purchase.id);
    setVisible(true);
  };

  const savePurchase = async (values) => {
    setLoading(true);
    const payload = {
      Id: editingId,
      supplier_id: values.supplier_id,
      ref: values.ref?.trim(),
      shipp_company: values.shipp_company?.trim() || "",
      shipp_cost: values.shipp_cost ?? 0,
      paid_amount: values.paid_amount ?? 0,
      paid_date: values.paid_date?.format("YYYY-MM-DD HH:mm:ss") || null,
      status: values.status,
      items: values.items,
    };
    try {
      const res = await request("purchase", editingId ? "put" : "post", payload);
      if (!res || res.error) {
        message.error(res?.error || "Could not save purchase.");
        return;
      }
      const list = await fetchPurchases();
      if (list) setPurchases(list);
      closeModal();
      message.success(res.message || "Purchase saved successfully.");
    } finally {
      setLoading(false);
    }
  };

  const deletePurchase = (purchase) => {
    Modal.confirm({
      title: "Delete purchase?",
      content: `Delete purchase "${purchase.ref}"?`,
      okText: "Delete",
      okButtonProps: { danger: true },
      onOk: async () => {
        const res = await request("purchase", "delete", { Id: purchase.id });
        if (!res || res.error) {
          message.error(res?.error || "Could not delete purchase.");
          return;
        }
        const list = await fetchPurchases();
        if (list) setPurchases(list);
        message.success("Purchase deleted successfully.");
      },
    });
  };

  const showDetail = async (purchase) => {
    setDetailPurchase(purchase);
    setDetailItems([]);
    const res = await request("purchase/detail", "get", { id: purchase.id });
    if (res && !res.error) setDetailItems(res.list || []);
    else message.error(res?.error || "Could not load purchase details.");
  };

  const search = searchText.trim().toLowerCase();
  const filteredPurchases = useMemo(
    () =>
      purchases.filter((purchase) => {
        const matchesSearch =
          !search ||
          [
            purchase.ref,
            purchase.supplier_name,
            purchase.supplier_code,
            purchase.shipp_company,
          ].some((value) => String(value ?? "").toLowerCase().includes(search));
        const matchesSupplier =
          !selectedSupplier ||
          Number(purchase.supplier_id) === Number(selectedSupplier);
        const matchesStatus =
          !selectedStatus || purchase.status === selectedStatus;
        const returnStatus = purchase.return_status || "Not Returned";
        const matchesReturn =
          !selectedReturnStatus || returnStatus === selectedReturnStatus;
        return (
          matchesSearch && matchesSupplier && matchesStatus && matchesReturn
        );
      }),
    [purchases, search, selectedSupplier, selectedStatus, selectedReturnStatus]
  );

  const summary = useMemo(() => {
    const monthLabel = dayjs().format("MMM YYYY");
    let totalVolume = 0;
    let totalPaid = 0;
    let receivedCount = 0;
    let partiallyReturnedCount = 0;

    for (const purchase of purchases) {
      totalVolume += Number(purchase.total_amount) || 0;
      totalPaid += Number(purchase.paid_amount) || 0;
      if (String(purchase.status || "").toLowerCase() === "received") {
        receivedCount += 1;
      }
      if (
        purchase.return_status === "Partially Returned" ||
        purchase.return_status === "Returned"
      ) {
        partiallyReturnedCount += 1;
      }
    }

    const totalDue = Math.max(0, totalVolume - totalPaid);
    const paidPercent = totalVolume
      ? Math.min(100, Math.max(0, (totalPaid / totalVolume) * 100))
      : 0;
    const receivedRate = purchases.length
      ? Math.min(100, (receivedCount / purchases.length) * 100)
      : 0;

    return {
      monthLabel,
      totalCount: purchases.length,
      totalVolume,
      totalPaid,
      totalDue,
      paidPercent,
      receivedCount,
      partiallyReturnedCount,
      receivedRate,
    };
  }, [purchases]);

  const totalPages = Math.max(
    1,
    Math.ceil(filteredPurchases.length / pagination.pageSize)
  );
  const currentPage = Math.min(pagination.current, totalPages);
  const pagedPurchases = useMemo(() => {
    const start = (currentPage - 1) * pagination.pageSize;
    return filteredPurchases.slice(start, start + pagination.pageSize);
  }, [filteredPurchases, currentPage, pagination.pageSize]);

  const exportToExcel = () => {
    if (!filteredPurchases.length) {
      message.warning("No purchases to export.");
      return;
    }

    const headers = [
      "Purchase Ref",
      "Supplier",
      "Supplier Code",
      "Shipping",
      "Qty",
      "Product Amount",
      "Shipping Cost",
      "Total",
      "Paid",
      "Status",
      "Return Status",
      "Date",
    ];
    const data = filteredPurchases.map((item) => ({
      "Purchase Ref": item.ref || "",
      Supplier: item.supplier_name || "",
      "Supplier Code": item.supplier_code || "",
      Shipping: item.shipp_company || "-",
      Qty: Number(item.product_qty) || 0,
      "Product Amount": Number(item.product_amount) || 0,
      "Shipping Cost": Number(item.shipp_cost) || 0,
      Total: Number(item.total_amount) || 0,
      Paid: Number(item.paid_amount) || 0,
      Status: item.status || "-",
      "Return Status": item.return_status || "Not Returned",
      Date: formatDate(item.create_at),
    }));

    const ws = XLSX.utils.json_to_sheet(data, { header: headers });
    ws["!cols"] = [
      { wch: 15 },
      { wch: 24 },
      { wch: 14 },
      { wch: 16 },
      { wch: 8 },
      { wch: 14 },
      { wch: 14 },
      { wch: 14 },
      { wch: 14 },
      { wch: 12 },
      { wch: 18 },
      { wch: 14 },
    ];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Purchases");

    const excelBuffer = XLSX.write(wb, { bookType: "xlsx", type: "array" });
    saveAs(
      new Blob([excelBuffer], {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      }),
      "Purchases.xlsx"
    );
    message.success("Purchases Excel exported successfully.");
  };

  const exportToPdf = () => {
    if (!filteredPurchases.length) {
      message.warning("No purchases to export.");
      return;
    }

    const doc = new jsPDF({ orientation: "landscape", unit: "pt", format: "a4" });
    doc.setFontSize(16);
    doc.text("Purchase Orders", 40, 40);
    doc.setFontSize(9);
    doc.text(`Exported: ${new Date().toLocaleString()}`, 40, 56);

    autoTable(doc, {
      startY: 72,
      head: [[
        "Ref",
        "Supplier",
        "Qty",
        "Product Cost",
        "Shipping",
        "Total",
        "Paid",
        "Status",
        "Return Status",
        "Date",
      ]],
      body: filteredPurchases.map((item) => [
        item.ref || "",
        item.supplier_name || item.supplier_code || "-",
        item.product_qty || 0,
        formatAmount(item.product_amount),
        formatAmount(item.shipp_cost),
        formatAmount(item.total_amount),
        formatAmount(item.paid_amount),
        item.status || "-",
        item.return_status || "Not Returned",
        formatDate(item.create_at),
      ]),
      styles: { fontSize: 8.5, cellPadding: 5, overflow: "linebreak" },
      headStyles: { fillColor: [25, 135, 84], textColor: 255 },
      alternateRowStyles: { fillColor: [245, 247, 249] },
      margin: { left: 40, right: 40 },
    });

    doc.save("Purchases.pdf");
    message.success("Purchases PDF exported successfully.");
  };

  const detailColumns = [
    { title: "Product", dataIndex: "product_name", key: "product_name" },
    { title: "Qty", dataIndex: "qty", key: "qty", align: "center", width: 80 },
    { title: "Cost", dataIndex: "cost", key: "cost", align: "right", render: formatAmount },
    {
      title: "Discount",
      dataIndex: "discount",
      key: "discount",
      align: "center",
      render: (v) => `${Number(v || 0).toFixed(2)}%`,
    },
    { title: "Amount", dataIndex: "amount", key: "amount", align: "right", render: formatAmount },
  ];

  const ringRadius = 19;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringDashOffset =
    ringCircumference * (1 - summary.receivedRate / 100);

  const rangeStart = filteredPurchases.length
    ? (currentPage - 1) * pagination.pageSize + 1
    : 0;
  const rangeEnd = Math.min(
    currentPage * pagination.pageSize,
    filteredPurchases.length
  );

  return (
    <MainPage>
      <div className="purchase-page">
        <div className="purchase-header-row">
          <div className="purchase-title-group">
            <h1 className="purchase-title">Purchase Orders</h1>
            <span className="purchase-count-pill">
              {filteredPurchases.length} Active Orders • {summary.monthLabel}
            </span>
          </div>
          <Input
            allowClear
            prefix={<MdSearch aria-hidden="true" />}
            placeholder="Search purchase orders, suppliers, shipping, ref..."
            value={searchText}
            onChange={(event) => {
              setSearchText(event.target.value);
              setPagination((prev) => ({ ...prev, current: 1 }));
            }}
            className="purchase-top-search"
          />
        </div>

        <section className="purchase-kpi-grid" aria-label="Purchase overview">
          <article className="purchase-kpi-card purchase-kpi-blue">
            <div className="purchase-kpi-top">
              <span className="purchase-kpi-label">Total Purchase Volume</span>
              <div className="purchase-kpi-avatars" aria-hidden="true">
                {(config.supplier || []).slice(0, 3).map((supplier) => (
                  <span key={supplier.id} className="purchase-kpi-mini-avatar">
                    {getInitials(supplier.name)}
                  </span>
                ))}
              </div>
            </div>
            <div className="purchase-kpi-body">
              <div>
                <div className="purchase-kpi-value">{formatAmount(summary.totalVolume)}</div>
                <div className="purchase-kpi-sub">
                  <MdTrendingUp style={{ verticalAlign: "-2px" }} aria-hidden="true" />{" "}
                  {summary.totalCount} Orders • {summary.monthLabel}
                </div>
              </div>
              <svg className="purchase-kpi-sparkline" viewBox="0 0 96 34" aria-hidden="true">
                <path d="M2 29 C16 25 22 14 36 18 S54 27 68 14 S82 19 94 5" />
              </svg>
            </div>
          </article>

          <article className="purchase-kpi-card purchase-kpi-finance">
            <div className="purchase-kpi-top">
              <span className="purchase-kpi-label">Financial Summary</span>
            </div>
            <div className="purchase-finance-row">
              <div className="purchase-finance-metric">
                <span>Paid:</span>
                <span className="purchase-finance-paid">{formatAmount(summary.totalPaid)}</span>
              </div>
              <div className="purchase-finance-metric">
                <span>Due:</span>
                <span className="purchase-finance-due">{formatAmount(summary.totalDue)}</span>
              </div>
            </div>
            <div className="purchase-finance-bar" aria-hidden="true">
              <div
                className="purchase-finance-bar-fill"
                style={{ width: `${summary.paidPercent}%` }}
              />
            </div>
          </article>

          <article className="purchase-kpi-card purchase-kpi-teal">
            <div className="purchase-kpi-top">
              <span className="purchase-kpi-label">Order Status Overview</span>
            </div>
            <div className="purchase-kpi-body">
              <div className="purchase-status-metrics">
                <div className="purchase-status-stat">
                  <strong>{summary.receivedCount}</strong>
                  <span>Orders Received</span>
                </div>
                <div className="purchase-status-stat">
                  <strong>{summary.partiallyReturnedCount}</strong>
                  <span>Returned / Partial</span>
                </div>
              </div>
              <div className="purchase-kpi-ring" aria-hidden="true">
                <svg viewBox="0 0 48 48">
                  <circle className="purchase-kpi-ring-track" cx="24" cy="24" r={ringRadius} />
                  <circle
                    className="purchase-kpi-ring-fill"
                    cx="24"
                    cy="24"
                    r={ringRadius}
                    strokeDasharray={ringCircumference}
                    strokeDashoffset={ringDashOffset}
                  />
                </svg>
              </div>
            </div>
          </article>
        </section>

        <section className="purchase-toolbar" aria-label="Purchase controls">
          <div className="purchase-filter-controls">
            <Select
              allowClear
              className="purchase-filter-select"
              placeholder="Supplier: All Suppliers"
              value={selectedSupplier ?? undefined}
              onChange={(value) => {
                setSelectedSupplier(value ?? null);
                setPagination((prev) => ({ ...prev, current: 1 }));
              }}
              options={(config.supplier || []).map((supplier) => ({
                label: supplier.name,
                value: Number(supplier.id),
              }))}
            />
            <Select
              allowClear
              className="purchase-filter-select"
              placeholder="Status: All Statuses"
              value={selectedStatus ?? undefined}
              onChange={(value) => {
                setSelectedStatus(value ?? null);
                setPagination((prev) => ({ ...prev, current: 1 }));
              }}
              options={(config.purchase_status || []).map((status) => ({
                label: status.label,
                value: status.value,
              }))}
            />
            <Select
              allowClear
              className="purchase-filter-select"
              placeholder="Return Status: All"
              value={selectedReturnStatus ?? undefined}
              onChange={(value) => {
                setSelectedReturnStatus(value ?? null);
                setPagination((prev) => ({ ...prev, current: 1 }));
              }}
              options={[
                { label: "Not Returned", value: "Not Returned" },
                { label: "Partially Returned", value: "Partially Returned" },
                { label: "Returned", value: "Returned" },
              ]}
            />
          </div>

          <div className="purchase-action-controls">
            <Button
              className="purchase-secondary-button"
              icon={viewMode === "cards" ? <MdGridView /> : <MdViewList />}
              onClick={() => {
                const nextMode = viewMode === "cards" ? "table" : "cards";
                setViewMode(nextMode);
                setPagination({ current: 1, pageSize: nextMode === "cards" ? 6 : 10 });
              }}
            >
              View: {viewMode === "cards" ? "Cards Matrix" : "Table View"}
            </Button>
            <Button
              className="purchase-secondary-button"
              icon={<MdTableChart className="purchase-excel-icon" />}
              onClick={exportToExcel}
            >
              Export Excel
            </Button>
            <Button
              className="purchase-secondary-button"
              icon={<MdPictureAsPdf className="purchase-pdf-icon" />}
              onClick={exportToPdf}
            >
              Export PDF
            </Button>
            <Button
              className="purchase-new-button"
              type="primary"
              icon={<MdAdd />}
              onClick={openNewModal}
            >
              New Purchase
            </Button>
          </div>
        </section>

        {viewMode === "cards" ? (
          <>
            {loading ? (
              <div className="purchase-empty-card">
                <Spin size="large" />
                <span>Loading purchase orders...</span>
              </div>
            ) : pagedPurchases.length ? (
              <section className="purchase-cards-grid" aria-label="Purchase orders list">
                {pagedPurchases.map((purchase) => {
                  const paymentState = getPaymentState(
                    purchase.paid_amount,
                    purchase.total_amount
                  );
                  const PayIcon = paymentState.icon;
                  const returnStatus = purchase.return_status || "Not Returned";

                  return (
                    <article className="purchase-card" key={purchase.id}>
                      <div className="purchase-card-head">
                        <div className="purchase-card-ref-wrap">
                          <span className="purchase-card-ref">{purchase.ref || "—"}</span>
                          <span
                            className="purchase-supplier-badge"
                            title={purchase.supplier_name || ""}
                          >
                            {purchase.supplier_code || purchase.supplier_name || "Supplier"}
                          </span>
                        </div>
                        <div className="purchase-card-badges">
                          <span
                            className={`purchase-status-pill ${statusBadgeClass(purchase.status)}`}
                          >
                            {purchase.status || "—"}
                          </span>
                          <span
                            className={`purchase-return-pill ${returnBadgeClass(returnStatus)}`}
                          >
                            {returnStatus}
                          </span>
                        </div>
                      </div>

                      <div className="purchase-card-amount-row">
                        <div className="purchase-card-total">
                          {formatAmount(purchase.total_amount)}
                        </div>
                        <div className="purchase-card-paid-wrap">
                          <span className="purchase-card-paid-text">
                            {formatAmount(purchase.paid_amount)} Paid
                          </span>
                          <span className={`purchase-pay-pill ${paymentState.className}`}>
                            <PayIcon aria-hidden="true" /> {paymentState.label}
                          </span>
                        </div>
                      </div>

                      <div className="purchase-card-meta-grid">
                        <div className="purchase-meta-item">
                          <span>Product Cost</span>
                          <strong>{formatAmount(purchase.product_amount)}</strong>
                        </div>
                        <div className="purchase-meta-item">
                          <span>Shipping</span>
                          <strong title={purchase.shipp_company || ""}>
                            {formatAmount(purchase.shipp_cost)}
                            {purchase.shipp_company ? ` (${purchase.shipp_company})` : ""}
                          </strong>
                        </div>
                        <div className="purchase-meta-item">
                          <span>Qty</span>
                          <strong>{purchase.product_qty || 0} units</strong>
                        </div>
                        <div className="purchase-meta-date">
                          <MdCalendarToday aria-hidden="true" />
                          <span>{formatDate(purchase.create_at)}</span>
                        </div>
                      </div>

                      <div className="purchase-card-actions">
                        <Button
                          className="purchase-icon-edit"
                          icon={<MdEdit />}
                          aria-label={`Edit ${purchase.ref}`}
                          onClick={() => openEditModal(purchase)}
                        />
                        <Button
                          className="purchase-icon-delete"
                          icon={<MdDelete />}
                          aria-label={`Delete ${purchase.ref}`}
                          onClick={() => deletePurchase(purchase)}
                        />
                        <Button
                          className="purchase-detail-button"
                          icon={<MdVisibility />}
                          onClick={() => showDetail(purchase)}
                        >
                          View Details
                        </Button>
                      </div>
                    </article>
                  );
                })}
              </section>
            ) : (
              <div className="purchase-empty-card">
                <strong>No purchases found</strong>
                <span>Try clearing filters or create a new purchase order.</span>
              </div>
            )}

            <div className="purchase-pagination-bar">
              <span>
                {filteredPurchases.length
                  ? `Showing ${rangeStart}–${rangeEnd} of ${filteredPurchases.length} purchases • Grid View`
                  : "0 purchases"}
              </span>
              <Pagination
                current={currentPage}
                pageSize={pagination.pageSize}
                total={filteredPurchases.length}
                showSizeChanger={false}
                onChange={(page, pageSize) => setPagination({ current: page, pageSize })}
              />
            </div>
          </>
        ) : (
          <Table
            className="purchase-table"
            rowKey="id"
            loading={loading}
            dataSource={filteredPurchases}
            scroll={{ x: 1100 }}
            pagination={{
              pageSize: 10,
              showSizeChanger: false,
              showTotal: (total, range) =>
                total ? `Showing ${range[0]}–${range[1]} of ${total} purchases` : "0 purchases",
            }}
            locale={{ emptyText: loading ? " " : "No purchases found" }}
            columns={[
              { title: "Purchase Ref", dataIndex: "ref", key: "ref" },
              { title: "Supplier", dataIndex: "supplier_name", key: "supplier_name" },
              {
                title: "Shipping",
                dataIndex: "shipp_company",
                key: "shipp_company",
                render: (v) => v || "-",
              },
              { title: "Qty", dataIndex: "product_qty", key: "product_qty", align: "center" },
              {
                title: "Product Amount",
                dataIndex: "product_amount",
                key: "product_amount",
                align: "right",
                render: formatAmount,
              },
              {
                title: "Shipping Cost",
                dataIndex: "shipp_cost",
                key: "shipp_cost",
                align: "right",
                render: formatAmount,
              },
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
                render: (value, purchase) => {
                  const overpaidCents = Math.round(
                    (Number(value) - Number(purchase.total_amount)) * 100
                  );
                  return (
                    <div>
                      {formatAmount(value)}
                      {overpaidCents > 0 && (
                        <div>
                          <Tag color="orange">
                            Overpaid {formatAmount(overpaidCents / 100)}
                          </Tag>
                        </div>
                      )}
                    </div>
                  );
                },
              },
              {
                title: "Status",
                dataIndex: "status",
                key: "status",
                align: "center",
                render: (v) => <Tag color={statusColor(v)}>{v || "-"}</Tag>,
              },
              {
                title: "Return Status",
                dataIndex: "return_status",
                key: "return_status",
                align: "center",
                render: (value) => (
                  <Tag color={returnStatusColor(value)}>
                    {value || "Not Returned"}
                  </Tag>
                ),
              },
              { title: "Date", dataIndex: "create_at", key: "create_at", render: formatDate },
              {
                title: "Action",
                key: "action",
                align: "center",
                width: 150,
                render: (_, purchase) => (
                  <Space>
                    <Button icon={<MdVisibility />} onClick={() => showDetail(purchase)} />
                    <Button
                      className="purchase-edit-button"
                      icon={<MdEdit />}
                      onClick={() => openEditModal(purchase)}
                    />
                    <Button danger icon={<MdDelete />} onClick={() => deletePurchase(purchase)} />
                  </Space>
                ),
              },
            ]}
          />
        )}
      </div>

      <Modal
        title={editingId ? "Edit Purchase" : "New Purchase"}
        open={visible}
        onCancel={closeModal}
        footer={null}
        width={980}
        destroyOnHidden
      >
        <Form form={form} layout="vertical" onFinish={savePurchase}>
          <Row gutter={16}>
            <Col xs={24} md={8}>
              <Form.Item
                name="supplier_id"
                label="Supplier"
                rules={[{ required: true, message: "Please select a supplier." }]}
              >
                <Select
                  placeholder="Select supplier"
                  options={(config.supplier || []).map((supplier) => ({
                    label: supplier.name,
                    value: Number(supplier.id),
                  }))}
                />
              </Form.Item>
            </Col>
            <Col xs={24} md={8}>
              <Form.Item
                name="ref"
                label="Purchase Reference"
                rules={[{ required: true, message: "Please enter a purchase reference." }]}
              >
                <Input maxLength={255} placeholder="e.g. PO-000001" />
              </Form.Item>
            </Col>
            <Col xs={24} md={8}>
              <Form.Item name="status" label="Status" rules={[{ required: true }]}>
                <Select
                  options={(config.purchase_status || []).map((status) => ({
                    label: status.label,
                    value: status.value,
                  }))}
                />
              </Form.Item>
            </Col>
          </Row>
          <Alert
            type="info"
            showIcon
            title="Inventory is updated only when the purchase status is Received."
            style={{ marginBottom: 16 }}
          />
          <Row gutter={16}>
            <Col xs={24} md={8}>
              <Form.Item name="shipp_company" label="Shipping Company">
                <Input maxLength={255} />
              </Form.Item>
            </Col>
            <Col xs={24} md={8}>
              <Form.Item name="shipp_cost" label="Shipping Cost" rules={[{ required: true }]}>
                <InputNumber min={0} precision={2} style={{ width: "100%" }} />
              </Form.Item>
            </Col>
            <Col xs={24} md={8}>
              <Form.Item
                name="paid_amount"
                label="Paid Amount"
                dependencies={["items", "shipp_cost"]}
                rules={[
                  {
                    validator: (_, value) =>
                      Math.round((Number(value) || 0) * 100) <=
                      Math.round(totalAmount * 100)
                        ? Promise.resolve()
                        : Promise.reject(
                            new Error("Paid amount cannot exceed the purchase total.")
                          ),
                  },
                ]}
              >
                <InputNumber
                  min={0}
                  max={totalAmount}
                  precision={2}
                  style={{ width: "100%" }}
                />
              </Form.Item>
            </Col>
          </Row>
          <Row gutter={16}>
            <Col xs={24} md={8}>
              <Form.Item name="paid_date" label="Paid Date">
                <DatePicker showTime style={{ width: "100%" }} />
              </Form.Item>
            </Col>
          </Row>

          <Form.List name="items">
            {(fields, actions) => (
              <div className="purchase-modal-items">
                {fields.map(({ key, name, ...restField }) => (
                  <Row key={key} gutter={8} align="middle">
                    <Col xs={24} md={6}>
                      <Form.Item
                        {...restField}
                        name={[name, "product_id"]}
                        label={name === 0 ? "Product" : ""}
                        rules={[{ required: true, message: "Select product" }]}
                      >
                        <Select
                          showSearch
                          optionFilterProp="label"
                          placeholder="Product"
                          options={products.map((product) => ({
                            label: product.name,
                            value: Number(product.id),
                          }))}
                        />
                      </Form.Item>
                    </Col>
                    <Col xs={12} md={3}>
                      <Form.Item
                        {...restField}
                        name={[name, "qty"]}
                        label={name === 0 ? "Qty" : ""}
                        rules={[{ required: true }]}
                      >
                        <InputNumber min={1} precision={0} style={{ width: "100%" }} />
                      </Form.Item>
                    </Col>
                    <Col xs={12} md={3}>
                      <Form.Item
                        {...restField}
                        name={[name, "cost"]}
                        label={name === 0 ? "Cost" : ""}
                        rules={[{ required: true }]}
                      >
                        <InputNumber min={0} precision={2} style={{ width: "100%" }} />
                      </Form.Item>
                    </Col>
                    <Col xs={12} md={3}>
                      <Form.Item
                        {...restField}
                        name={[name, "discount"]}
                        label={name === 0 ? "Discount %" : ""}
                      >
                        <InputNumber min={0} max={100} precision={2} style={{ width: "100%" }} />
                      </Form.Item>
                    </Col>
                    <Col xs={12} md={4}>
                      <Form.Item
                        {...restField}
                        name={[name, "retail_price"]}
                        label={name === 0 ? "Retail" : ""}
                      >
                        <InputNumber min={0} precision={2} style={{ width: "100%" }} />
                      </Form.Item>
                    </Col>
                    <Col xs={24} md={5}>
                      <Form.Item
                        {...restField}
                        name={[name, "remark"]}
                        label={name === 0 ? "Remark" : ""}
                      >
                        <Space.Compact style={{ width: "100%" }}>
                          <Input />
                          <Button danger icon={<MdDelete />} onClick={() => actions.remove(name)} />
                        </Space.Compact>
                      </Form.Item>
                    </Col>
                  </Row>
                ))}
                <Button
                  type="dashed"
                  block
                  onClick={() =>
                    actions.add({
                      product_id: null,
                      qty: 1,
                      cost: 0,
                      discount: 0,
                      retail_price: 0,
                      remark: "",
                      status: form.getFieldValue("status") || "Peding",
                    })
                  }
                >
                  + Add Product
                </Button>
              </div>
            )}
          </Form.List>

          <div className="purchase-modal-totals" aria-live="polite">
            <div>
              <span>Product Amount</span>
              <strong>{formatAmount(productAmount)}</strong>
            </div>
            <div>
              <span>Shipping</span>
              <strong>{formatAmount(shippingAmount)}</strong>
            </div>
            <div>
              <span>Total</span>
              <strong>{formatAmount(totalAmount)}</strong>
            </div>
          </div>

          <div style={{ textAlign: "right", marginTop: 16 }}>
            <Space>
              <Button onClick={closeModal}>Cancel</Button>
              <Button
                className="purchase-primary-button"
                type="primary"
                htmlType="submit"
                loading={loading}
              >
                {editingId ? "Update" : "Save"}
              </Button>
            </Space>
          </div>
        </Form>
      </Modal>

      <Modal
        title={`Purchase Details - ${detailPurchase?.ref || ""}`}
        open={Boolean(detailPurchase)}
        onCancel={() => setDetailPurchase(null)}
        footer={null}
        width={900}
        destroyOnHidden
      >
        {detailPurchase && (
          <div className="purchase-detail-summary">
            <div>
              Supplier<strong>{detailPurchase.supplier_name || "-"}</strong>
            </div>
            <div>
              Total<strong>{formatAmount(detailPurchase.total_amount)}</strong>
            </div>
            <div>
              Status<strong>{detailPurchase.status || "-"}</strong>
            </div>
          </div>
        )}
        <Table
          rowKey="id"
          dataSource={detailItems}
          pagination={false}
          scroll={{ x: 700 }}
          columns={detailColumns}
          locale={{ emptyText: "No purchase products" }}
        />
      </Modal>
    </MainPage>
  );
}

export default PurchasePage;
