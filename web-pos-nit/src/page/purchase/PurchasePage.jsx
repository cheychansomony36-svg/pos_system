import { useEffect, useMemo, useRef, useState } from "react";
import { DownloadOutlined, DownOutlined } from "@ant-design/icons";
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
  MdBusiness,
  MdCalendarToday,
  MdCheckCircleOutline,
  MdClose,
  MdCreditCard,
  MdDelete,
  MdDownload,
  MdEdit,
  MdErrorOutline,
  MdGridView,
  MdInfo,
  MdLabelOutline,
  MdLaptopMac,
  MdLocalOffer,
  MdLocalShipping,
  MdPictureAsPdf,
  MdPrint,
  MdReceiptLong,
  MdSchedule,
  MdSearch,
  MdShoppingCart,
  MdTableChart,
  MdTableView,
  MdTrendingUp,
  MdVerified,
  MdViewInAr,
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
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const exportMenuRef = useRef(null);
  const [purchaseStatusPickerOpen, setPurchaseStatusPickerOpen] = useState(false);
  const [returnStatusPickerOpen, setReturnStatusPickerOpen] = useState(false);
  const [supplierPickerOpen, setSupplierPickerOpen] = useState(false);
  const purchaseStatusPickerRef = useRef(null);
  const returnStatusPickerRef = useRef(null);
  const supplierPickerRef = useRef(null);

  useEffect(() => {
    if (!exportMenuOpen) return undefined;
    const handleOutside = (event) => {
      if (exportMenuRef.current && !exportMenuRef.current.contains(event.target)) {
        setExportMenuOpen(false);
      }
    };
    const handleEscape = (event) => {
      if (event.key === "Escape") setExportMenuOpen(false);
    };
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleEscape);
    };
  }, [exportMenuOpen]);

  useEffect(() => {
    const handleOutside = (event) => {
      if (
        purchaseStatusPickerRef.current &&
        !purchaseStatusPickerRef.current.contains(event.target)
      ) {
        setPurchaseStatusPickerOpen(false);
      }
      if (
        returnStatusPickerRef.current &&
        !returnStatusPickerRef.current.contains(event.target)
      ) {
        setReturnStatusPickerOpen(false);
      }
      if (
        supplierPickerRef.current &&
        !supplierPickerRef.current.contains(event.target)
      ) {
        setSupplierPickerOpen(false);
      }
    };
    const handleEscape = (event) => {
      if (event.key === "Escape") {
        setPurchaseStatusPickerOpen(false);
        setReturnStatusPickerOpen(false);
        setSupplierPickerOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleEscape);
    };
  }, []);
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

  const configuredPurchaseStatuses =
    (config.purchase_status || []).length > 0
      ? config.purchase_status
      : [
          { label: "Peding", value: "Peding" },
          { label: "Approved", value: "Approved" },
          { label: "Shiped", value: "Shiped" },
          { label: "Received", value: "Received" },
        ];

  const purchaseStatusOptions = [
    {
      value: null,
      label: "All Statuses",
      triggerLabel: "Status: All Statuses",
      badge: `${purchases.length} Purchases`,
      tone: "all",
      icon: <MdGridView size={15} />,
    },
    ...configuredPurchaseStatuses.map((status) => {
      const value = String(status.value ?? status.label ?? "");
      const label = String(status.label ?? status.value ?? value);
      const lower = label.toLowerCase();
      const count = purchases.filter(
        (purchase) => String(purchase.status || "") === value
      ).length;
      if (lower.includes("receiv")) {
        return {
          value,
          label,
          triggerLabel: `Status: ${label}`,
          badge: `${count} Received`,
          tone: "received",
          icon: <MdCalendarToday size={15} />,
        };
      }
      if (lower.includes("ship")) {
        return {
          value,
          label,
          triggerLabel: `Status: ${label}`,
          badge: `${count} Shipped`,
          tone: "shipped",
          icon: <MdLocalShipping size={15} />,
        };
      }
      if (lower.includes("approv")) {
        return {
          value,
          label,
          triggerLabel: `Status: ${label}`,
          badge: `${count} Approved`,
          tone: "approved",
          icon: <MdVerified size={15} />,
        };
      }
      return {
        value,
        label,
        triggerLabel: `Status: ${label}`,
        badge: `${count} Pending`,
        tone: "pending",
        icon: <MdSchedule size={15} />,
      };
    }),
  ];

  const selectedPurchaseStatusOption =
    purchaseStatusOptions.find((option) => option.value === selectedStatus) ||
    purchaseStatusOptions[0];

  const supplierOptions = [
    {
      value: null,
      code: null,
      label: "All Suppliers",
      triggerLabel: "Supplier: All Suppliers",
      badge: `${purchases.length} Purchases`,
      avatar: "ALL",
      tone: "all",
      icon: <MdBusiness size={15} />,
    },
    ...(config.supplier || []).map((supplier) => {
      const value = Number(supplier.id);
      const name = String(supplier.name || supplier.code || "Supplier");
      const code = String(supplier.code || `S-${String(value).padStart(3, "0")}`);
      const purchaseCount = purchases.filter(
        (purchase) => Number(purchase.supplier_id) === value
      ).length;
      return {
        value,
        code,
        label: name,
        triggerLabel: `Supplier: ${name}`,
        badge: `${purchaseCount} Purchases`,
        avatar: code,
        tone: "supplier",
        icon: <MdBusiness size={15} />,
      };
    }),
  ];

  const selectedSupplierOption =
    supplierOptions.find((option) => option.value === selectedSupplier) ||
    supplierOptions[0];

  const returnStatusOptions = [
    {
      value: null,
      label: "All",
      triggerLabel: "Return Status: All",
      badge: `${purchases.length} Purchases`,
      tone: "all",
      icon: <MdGridView size={15} />,
    },
    {
      value: "Not Returned",
      label: "Not Returned",
      triggerLabel: "Return Status: Not Returned",
      badge: `${purchases.filter((purchase) => (purchase.return_status || "Not Returned") === "Not Returned").length} Orders`,
      tone: "pending",
      icon: <MdSchedule size={15} />,
    },
    {
      value: "Partially Returned",
      label: "Partially Returned",
      triggerLabel: "Return Status: Partially Returned",
      badge: `${purchases.filter((purchase) => purchase.return_status === "Partially Returned").length} Orders`,
      tone: "approved",
      icon: <MdVerified size={15} />,
    },
    {
      value: "Returned",
      label: "Returned",
      triggerLabel: "Return Status: Returned",
      badge: `${purchases.filter((purchase) => purchase.return_status === "Returned").length} Orders`,
      tone: "returned",
      icon: <MdReceiptLong size={15} />,
    },
  ];

  const selectedReturnStatusOption =
    returnStatusOptions.find((option) => option.value === selectedReturnStatus) ||
    returnStatusOptions[0];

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

  const buildPurchaseInvoiceDoc = (purchase, items) => {
    const doc = new jsPDF({ orientation: "portrait", unit: "pt", format: "a4" });
    doc.setFontSize(16);
    doc.text(`Purchase Invoice — ${purchase.ref || ""}`, 40, 42);
    doc.setFontSize(10);
    doc.text(`Supplier: ${purchase.supplier_name || "-"}`, 40, 64);
    doc.text(`Status: ${purchase.status || "-"}`, 40, 80);
    doc.text(`Purchase Date: ${formatDate(purchase.create_at)}`, 40, 96);
    doc.text(
      `Shipping: ${formatAmount(purchase.shipp_cost)}${
        purchase.shipp_company ? ` (${purchase.shipp_company})` : ""
      }`,
      40,
      112
    );

    autoTable(doc, {
      startY: 132,
      head: [["Product", "Qty", "Cost", "Discount", "Total Amount"]],
      body: items.map((item) => [
        item.product_name || "-",
        item.qty || 0,
        formatAmount(item.cost),
        `${Number(item.discount || 0).toFixed(2)}%`,
        formatAmount(item.amount),
      ]),
      styles: { fontSize: 9.5, cellPadding: 6 },
      headStyles: { fillColor: [15, 23, 42], textColor: 255 },
      margin: { left: 40, right: 40 },
    });

    const finalY = (doc.lastAutoTable?.finalY || 220) + 20;
    doc.setFontSize(10);
    doc.text(`Subtotal: ${formatAmount(purchase.product_amount)}`, 400, finalY);
    doc.text(`Shipping: ${formatAmount(purchase.shipp_cost)}`, 400, finalY + 16);
    doc.setFontSize(11);
    doc.text(`Total: ${formatAmount(purchase.total_amount)}`, 400, finalY + 34);
    return doc;
  };

  const downloadPurchaseInvoice = () => {
    if (!detailPurchase) return;
    const doc = buildPurchaseInvoiceDoc(detailPurchase, detailItems);
    doc.save(`${detailPurchase.ref || `Purchase-${detailPurchase.id}`}.pdf`);
    message.success("Invoice PDF downloaded.");
  };

  const printPurchaseReceipt = () => {
    if (!detailPurchase) return;
    const doc = buildPurchaseInvoiceDoc(detailPurchase, detailItems);
    doc.autoPrint();
    const blobUrl = doc.output("bloburl");
    window.open(blobUrl, "_blank", "noopener,noreferrer");
  };

  const detailColumns = [
    {
      title: "Product",
      dataIndex: "product_name",
      key: "product_name",
      render: (name, item) => (
        <div className="purchase-detail-product-cell">
          <span className="purchase-detail-product-ico" aria-hidden="true">
            <MdLaptopMac />
          </span>
          <div className="purchase-detail-product-copy">
            <strong>{name || "—"}</strong>
            <span>
              SKU: {item.barcode || item.product_code || `PRD-${item.product_id || item.id}`}
            </span>
          </div>
        </div>
      ),
    },
    {
      title: "Qty",
      dataIndex: "qty",
      key: "qty",
      align: "center",
      width: 82,
      render: (qty) => <span className="purchase-detail-qty-box">{qty ?? 0}</span>,
    },
    {
      title: "Cost",
      dataIndex: "cost",
      key: "cost",
      align: "right",
      render: (v) => <strong className="purchase-detail-cost">{formatAmount(v)}</strong>,
    },
    {
      title: "Discount",
      dataIndex: "discount",
      key: "discount",
      align: "center",
      render: (v) => (
        <span className="purchase-detail-discount-pill">{Number(v || 0).toFixed(2)}%</span>
      ),
    },
    {
      title: "Total Amount",
      dataIndex: "amount",
      key: "amount",
      align: "right",
      render: (v) => <strong className="purchase-detail-row-total">{formatAmount(v)}</strong>,
    },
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
              {/* <svg className="purchase-kpi-sparkline" viewBox="0 0 96 34" aria-hidden="true">
                <path d="M2 29 C16 25 22 14 36 18 S54 27 68 14 S82 19 94 5" />
              </svg> */}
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
            <div className="purchase-status-filter-wrap" ref={supplierPickerRef}>
              <button
                type="button"
                className={`purchase-status-trigger purchase-supplier-trigger ${
                  supplierPickerOpen ? "is-open" : ""
                }`}
                onClick={() => {
                  setSupplierPickerOpen((prev) => !prev);
                  setPurchaseStatusPickerOpen(false);
                  setReturnStatusPickerOpen(false);
                }}
                aria-haspopup="listbox"
                aria-expanded={supplierPickerOpen}
              >
                <span className="purchase-status-trigger-text">
                  {selectedSupplierOption.triggerLabel}
                </span>
                <DownOutlined className="purchase-status-arrow" />
              </button>

              {supplierPickerOpen && (
                <div
                  className="purchase-status-dropdown purchase-supplier-dropdown"
                  role="listbox"
                  aria-label="Filter by supplier"
                >
                  <div className="purchase-status-kicker">SELECT SUPPLIER</div>
                  <div className="purchase-status-list">
                    {supplierOptions.map((option) => {
                      const isActive = option.value === selectedSupplier;
                      return (
                        <button
                          key={option.value ?? "all"}
                          type="button"
                          role="option"
                          aria-selected={isActive}
                          className={`purchase-status-option purchase-supplier-option ${
                            isActive ? "is-active" : ""
                          }`}
                          onClick={() => {
                            setSelectedSupplier(option.value);
                            setSupplierPickerOpen(false);
                            setPagination((prev) => ({ ...prev, current: 1 }));
                          }}
                        >
                          {option.value === null ? (
                            <span className="purchase-status-ico tone-all">
                              {option.icon}
                            </span>
                          ) : (
                            <span className="purchase-supplier-avatar">
                              {String(option.avatar).slice(0, 2).toUpperCase()}
                            </span>
                          )}
                          <span className="purchase-supplier-copy">
                            {option.value === null ? (
                              <span className="purchase-status-name">All Suppliers</span>
                            ) : (
                              <>
                                <strong>{option.code}</strong>
                                <small>{option.label}</small>
                              </>
                            )}
                          </span>
                          <span className="purchase-supplier-badge">{option.badge}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
            <div className="purchase-status-filter-wrap" ref={purchaseStatusPickerRef}>
              <button
                type="button"
                className={`purchase-status-trigger ${
                  purchaseStatusPickerOpen ? "is-open" : ""
                }`}
                onClick={() => {
                  setPurchaseStatusPickerOpen((prev) => !prev);
                  setReturnStatusPickerOpen(false);
                }}
                aria-haspopup="listbox"
                aria-expanded={purchaseStatusPickerOpen}
              >
                <span className="purchase-status-trigger-text">
                  {selectedPurchaseStatusOption.triggerLabel}
                </span>
                <DownOutlined className="purchase-status-arrow" />
              </button>

              {purchaseStatusPickerOpen && (
                <div
                  className="purchase-status-dropdown"
                  role="listbox"
                  aria-label="Filter by purchase status"
                >
                  <div className="purchase-status-kicker">FILTER BY PURCHASE STATUS</div>
                  <div className="purchase-status-list">
                    {purchaseStatusOptions.map((option) => {
                      const isActive = option.value === selectedStatus;
                      return (
                        <button
                          key={option.value ?? "all"}
                          type="button"
                          role="option"
                          aria-selected={isActive}
                          className={`purchase-status-option ${
                            isActive ? "is-active" : ""
                          }`}
                          onClick={() => {
                            setSelectedStatus(option.value);
                            setPurchaseStatusPickerOpen(false);
                            setPagination((prev) => ({ ...prev, current: 1 }));
                          }}
                        >
                          <span className={`purchase-status-ico tone-${option.tone}`}>
                            {option.icon}
                          </span>
                          <span className="purchase-status-name">{option.label}</span>
                          <span className={`purchase-status-pill tone-${option.tone}`}>
                            {option.badge}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            <div className="purchase-status-filter-wrap" ref={returnStatusPickerRef}>
              <button
                type="button"
                className={`purchase-status-trigger purchase-return-status-trigger ${
                  returnStatusPickerOpen ? "is-open" : ""
                }`}
                onClick={() => {
                  setReturnStatusPickerOpen((prev) => !prev);
                  setPurchaseStatusPickerOpen(false);
                }}
                aria-haspopup="listbox"
                aria-expanded={returnStatusPickerOpen}
              >
                <span className="purchase-status-trigger-text">
                  {selectedReturnStatusOption.triggerLabel}
                </span>
                <DownOutlined className="purchase-status-arrow" />
              </button>

              {returnStatusPickerOpen && (
                <div
                  className="purchase-status-dropdown purchase-return-status-dropdown"
                  role="listbox"
                  aria-label="Filter by return status"
                >
                  <div className="purchase-status-kicker">FILTER BY RETURN STATUS</div>
                  <div className="purchase-status-list">
                    {returnStatusOptions.map((option) => {
                      const isActive = option.value === selectedReturnStatus;
                      return (
                        <button
                          key={option.value ?? "all"}
                          type="button"
                          role="option"
                          aria-selected={isActive}
                          className={`purchase-status-option ${
                            isActive ? "is-active" : ""
                          }`}
                          onClick={() => {
                            setSelectedReturnStatus(option.value);
                            setReturnStatusPickerOpen(false);
                            setPagination((prev) => ({ ...prev, current: 1 }));
                          }}
                        >
                          <span className={`purchase-status-ico tone-${option.tone}`}>
                            {option.icon}
                          </span>
                          <span className="purchase-status-name">{option.label}</span>
                          <span className={`purchase-status-pill tone-${option.tone}`}>
                            {option.badge}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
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
            <div className="purchase-export-wrap" ref={exportMenuRef}>
              <button
                type="button"
                className={`purchase-export-trigger ${exportMenuOpen ? "is-open" : ""}`}
                aria-haspopup="menu"
                aria-expanded={exportMenuOpen}
                onClick={() => setExportMenuOpen((open) => !open)}
              >
                <DownloadOutlined style={{ fontSize: 15 }} aria-hidden="true" />
                <span>Export Data</span>
                <DownOutlined
                  style={{ fontSize: 11 }}
                  className={`purchase-export-chevron ${exportMenuOpen ? "is-open" : ""}`}
                  aria-hidden="true"
                />
              </button>

              {exportMenuOpen && (
                <div className="purchase-export-menu" role="menu" aria-label="Export purchases">
                  <button
                    type="button"
                    role="menuitem"
                    className="purchase-export-option"
                    onClick={() => {
                      setExportMenuOpen(false);
                      exportToExcel();
                    }}
                  >
                    <span className="purchase-export-ico is-excel" aria-hidden="true">
                      <MdTableView />
                    </span>
                    <span className="purchase-export-option-text">
                      <strong>Export as Excel</strong>
                      <small>Spreadsheet format (.xlsx)</small>
                    </span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    className="purchase-export-option"
                    onClick={() => {
                      setExportMenuOpen(false);
                      exportToPdf();
                    }}
                  >
                    <span className="purchase-export-ico is-pdf" aria-hidden="true">
                      <MdPictureAsPdf />
                    </span>
                    <span className="purchase-export-option-text">
                      <strong>Export as PDF</strong>
                      <small>Printable document (.pdf)</small>
                    </span>
                  </button>
                </div>
              )}
            </div>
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
        className="purchase-form-modal"
        title={null}
        open={visible}
        onCancel={closeModal}
        footer={null}
        width={820}
        centered
        closeIcon={<MdClose />}
        destroyOnHidden
      >
        <div className="purchase-modal-head">
          <div className="purchase-modal-badge">
            <MdShoppingCart />
          </div>
          <div className="purchase-modal-title-wrap">
            <h3>{editingId ? "Edit Purchase" : "New Purchase"}</h3>
            <p>
              Create a new purchase order, add vendor inventory, set shipping costs, and track payment status.
            </p>
          </div>
        </div>

        <Form form={form} layout="vertical" onFinish={savePurchase} className="purchase-modal-form">
          <Row gutter={[16, 4]}>
            <Col xs={24} md={8}>
              <Form.Item
                name="supplier_id"
                label="Supplier"
                rules={[{ required: true, message: "Please select a supplier." }]}
              >
                <Select
                  showSearch
                  optionFilterProp="label"
                  prefix={<MdBusiness className="purchase-input-ico" />}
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
                <Input
                  prefix={<MdLabelOutline className="purchase-input-ico" />}
                  maxLength={255}
                  placeholder="e.g., PO-000001"
                />
              </Form.Item>
            </Col>
            <Col xs={24} md={8}>
              <Form.Item name="status" label="Status" rules={[{ required: true }]}>
                <Select
                  options={(config.purchase_status || []).map((status) => {
                    const lower = String(status.label || status.value || "").toLowerCase();
                    const tone = lower.includes("receiv")
                      ? "received"
                      : lower.includes("approv")
                        ? "approved"
                        : lower.includes("cancel")
                          ? "cancelled"
                          : "pending";
                    return {
                      value: status.value,
                      label: (
                        <span className={`purchase-status-chip tone-${tone}`}>
                          {status.label}
                        </span>
                      ),
                    };
                  })}
                />
              </Form.Item>
            </Col>
          </Row>

          <div className="purchase-info-banner">
            <span className="purchase-info-pill">
              <MdInfo aria-hidden="true" /> Info
            </span>
            <span className="purchase-info-text">
              Inventory is updated only when the purchase status is <strong>Received</strong>.
            </span>
          </div>

          <Row gutter={[16, 4]}>
            <Col xs={24} md={8}>
              <Form.Item name="shipp_company" label="Shipping Company">
                <Input
                  prefix={<MdLocalShipping className="purchase-input-ico" />}
                  maxLength={255}
                  placeholder="Enter shipping carrier"
                />
              </Form.Item>
            </Col>
            <Col xs={24} md={8}>
              <Form.Item name="shipp_cost" label="Shipping Cost" rules={[{ required: true }]}>
                <InputNumber
                  min={0}
                  precision={2}
                  controls={false}
                  prefix={<span className="purchase-currency-prefix">$</span>}
                  placeholder="0.00"
                  className="purchase-modal-number"
                />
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
                  controls={false}
                  prefix={<span className="purchase-currency-prefix">$</span>}
                  placeholder="0.00"
                  className="purchase-modal-number"
                />
              </Form.Item>
            </Col>
            <Col xs={24} md={8}>
              <Form.Item name="paid_date" label="Paid Date">
                <DatePicker
                  showTime
                  format="YYYY-MM-DD HH:mm:ss"
                  prefix={<MdCalendarToday className="purchase-input-ico" />}
                  className="purchase-modal-date"
                />
              </Form.Item>
            </Col>
          </Row>

          <Form.List name="items">
            {(fields, actions) => {
              const handleAddProduct = () =>
                actions.add({
                  product_id: null,
                  qty: 1,
                  cost: 0,
                  discount: 0,
                  retail_price: 0,
                  remark: "",
                  status: form.getFieldValue("status") || "Peding",
                });

              return (
                <div className="purchase-modal-items-section">
                  <div className="purchase-items-header">
                    <strong>Products in Purchase</strong>
                    <Button
                      className="purchase-items-add-top"
                      icon={<MdAdd />}
                      onClick={handleAddProduct}
                    >
                      Add Product
                    </Button>
                  </div>

                  <div className="purchase-modal-items">
                    {fields.map(({ key, name, ...restField }) => (
                      <div key={key} className="purchase-item-grid-row">
                        <Form.Item
                          {...restField}
                          name={[name, "product_id"]}
                          label={name === 0 ? "Product" : null}
                          rules={[{ required: true, message: "Select product" }]}
                        >
                          <Select
                            showSearch
                            optionFilterProp="label"
                            prefix={<MdViewInAr className="purchase-input-ico" />}
                            placeholder="Select product..."
                            options={products.map((product) => ({
                              label: product.name,
                              value: Number(product.id),
                            }))}
                          />
                        </Form.Item>
                        <Form.Item
                          {...restField}
                          name={[name, "qty"]}
                          label={name === 0 ? "Qty" : null}
                          rules={[{ required: true, message: "Qty" }]}
                        >
                          <InputNumber min={1} precision={0} className="purchase-modal-number" />
                        </Form.Item>
                        <Form.Item
                          {...restField}
                          name={[name, "cost"]}
                          label={name === 0 ? "Cost" : null}
                          rules={[{ required: true, message: "Cost" }]}
                        >
                          <InputNumber
                            min={0}
                            precision={2}
                            controls={false}
                            prefix={<span className="purchase-currency-prefix">$</span>}
                            placeholder="0.00"
                            className="purchase-modal-number"
                          />
                        </Form.Item>
                        <Form.Item
                          {...restField}
                          name={[name, "discount"]}
                          label={name === 0 ? "Discount %" : null}
                        >
                          <InputNumber
                            min={0}
                            max={100}
                            precision={2}
                            controls={false}
                            suffix="%"
                            placeholder="0.00"
                            className="purchase-modal-number"
                          />
                        </Form.Item>
                        <Form.Item
                          {...restField}
                          name={[name, "retail_price"]}
                          label={name === 0 ? "Retail" : null}
                        >
                          <InputNumber
                            min={0}
                            precision={2}
                            controls={false}
                            prefix={<span className="purchase-currency-prefix">$</span>}
                            placeholder="0.00"
                            className="purchase-modal-number"
                          />
                        </Form.Item>
                        <Form.Item
                          {...restField}
                          name={[name, "remark"]}
                          label={name === 0 ? "Remark" : null}
                        >
                          <Input placeholder="Enter remarks..." />
                        </Form.Item>
                        <Form.Item label={name === 0 ? "Action" : null} className="purchase-action-col">
                          <Button
                            className="purchase-remove-row-btn"
                            type="primary"
                            danger
                            aria-label="Remove product row"
                            icon={<MdDelete />}
                            onClick={() => actions.remove(name)}
                          />
                        </Form.Item>
                      </div>
                    ))}
                  </div>

                  <Button
                    className="purchase-items-add-dashed"
                    icon={<MdAdd />}
                    onClick={handleAddProduct}
                  >
                    Add Product
                  </Button>
                </div>
              );
            }}
          </Form.List>

          <div className="purchase-modal-totals" aria-live="polite">
            <div className="purchase-total-card is-green">
              <span>Product Amount</span>
              <strong>{formatAmount(productAmount)}</strong>
            </div>
            <div className="purchase-total-card is-green">
              <span>Shipping Cost</span>
              <strong>{formatAmount(shippingAmount)}</strong>
            </div>
            <div className="purchase-total-card is-blue">
              <span>Total Amount</span>
              <strong>{formatAmount(totalAmount)}</strong>
            </div>
          </div>

          <div className="purchase-modal-footer">
            <Button className="purchase-modal-cancel" onClick={closeModal}>
              Cancel
            </Button>
            <Button
              className="purchase-modal-submit"
              type="primary"
              htmlType="submit"
              icon={<MdAdd />}
              loading={loading}
            >
              {editingId ? "Update Purchase" : "Save Purchase"}
            </Button>
          </div>
        </Form>
      </Modal>

      <Modal
        className="purchase-detail-modal"
        title={null}
        open={Boolean(detailPurchase)}
        onCancel={() => setDetailPurchase(null)}
        footer={null}
        width={820}
        centered
        closeIcon={<MdClose />}
        destroyOnHidden
      >
        {detailPurchase && (() => {
          const lowerStatus = String(detailPurchase.status || "").toLowerCase();
          const statusTone = lowerStatus.includes("receiv")
            ? "received"
            : lowerStatus.includes("approv")
              ? "approved"
              : lowerStatus.includes("cancel")
                ? "cancelled"
                : "pending";
          const isPaidFull =
            Number(detailPurchase.paid_amount || 0) >=
            Number(detailPurchase.total_amount || 0);
          const shippingValue = Number(detailPurchase.shipp_cost || 0);
          const subtotalValue =
            detailPurchase.product_amount !== undefined &&
            detailPurchase.product_amount !== null
              ? Number(detailPurchase.product_amount)
              : Math.max(0, Number(detailPurchase.total_amount || 0) - shippingValue);

          return (
            <>
              <div className="purchase-detail-modal-head">
                <div className="purchase-detail-modal-badge">
                  <MdReceiptLong />
                </div>
                <div className="purchase-detail-modal-title-wrap">
                  <h3>Purchase Details — {detailPurchase.ref || ""}</h3>
                  <p>
                    Detailed summary of procurement order, supplier information, and itemized billing.
                  </p>
                </div>
              </div>

              <div className="purchase-detail-summary-cards">
                <div className="purchase-detail-kpi is-blue">
                  <span className="purchase-detail-kpi-ico is-blue" aria-hidden="true">
                    <MdBusiness />
                  </span>
                  <div className="purchase-detail-kpi-copy">
                    <small>SUPPLIER</small>
                    <strong>{detailPurchase.supplier_name || "—"}</strong>
                    <span>Vendor Partner</span>
                  </div>
                </div>

                <div className="purchase-detail-kpi is-green">
                  <span className="purchase-detail-kpi-ico is-green" aria-hidden="true">
                    <MdLocalOffer />
                  </span>
                  <div className="purchase-detail-kpi-copy">
                    <small>TOTAL AMOUNT</small>
                    <strong className="is-amount">{formatAmount(detailPurchase.total_amount)}</strong>
                    <span>
                      {isPaidFull
                        ? "Net Total Paid"
                        : `Paid ${formatAmount(detailPurchase.paid_amount || 0)}`}
                    </span>
                  </div>
                </div>

                <div className="purchase-detail-kpi is-mint">
                  <span className="purchase-detail-kpi-ico is-mint" aria-hidden="true">
                    <MdVerified />
                  </span>
                  <div className="purchase-detail-kpi-copy">
                    <small>ORDER STATUS</small>
                    <span className={`purchase-detail-status-pill tone-${statusTone}`}>
                      <i aria-hidden="true" /> {detailPurchase.status || "—"}
                    </span>
                    <span>
                      {statusTone === "received" ? "Stock Updated" : "Awaiting Receipt"}
                    </span>
                  </div>
                </div>
              </div>

              <div className="purchase-detail-table-wrap">
                <Table
                  className="purchase-detail-table"
                  rowKey="id"
                  dataSource={detailItems}
                  pagination={false}
                  scroll={{ x: 600 }}
                  columns={detailColumns}
                  locale={{ emptyText: "No purchase products" }}
                />
              </div>

              <div className="purchase-detail-breakdown">
                <div className="purchase-detail-meta-col">
                  <div className="purchase-detail-meta-line">
                    <MdCalendarToday aria-hidden="true" />
                    <span>Purchase Date:</span>
                    <strong>{formatDate(detailPurchase.create_at)}</strong>
                  </div>
                  <div className="purchase-detail-meta-line">
                    <MdCreditCard aria-hidden="true" />
                    <span>Payment Method:</span>
                    <strong>
                      {Number(detailPurchase.paid_amount || 0) > 0
                        ? "Bank Transfer / Cash"
                        : "Unpaid / Credit Terms"}
                    </strong>
                  </div>
                </div>

                <div className="purchase-detail-totals-col">
                  <div>
                    <span>Subtotal:</span>
                    <strong>{formatAmount(subtotalValue)}</strong>
                  </div>
                  <div>
                    <span>Shipping:</span>
                    <strong>
                      {formatAmount(shippingValue)}
                      {detailPurchase.shipp_company
                        ? ` (${detailPurchase.shipp_company})`
                        : ""}
                    </strong>
                  </div>
                  <div className="is-grand">
                    <span>Total:</span>
                    <strong>{formatAmount(detailPurchase.total_amount)}</strong>
                  </div>
                </div>
              </div>

              <div className="purchase-detail-modal-footer">
                <Button
                  className="purchase-modal-cancel"
                  onClick={() => setDetailPurchase(null)}
                >
                  Close
                </Button>
                <div className="purchase-detail-footer-actions">
                  <Button
                    className="purchase-detail-download-btn"
                    icon={<MdDownload />}
                    onClick={downloadPurchaseInvoice}
                  >
                    Download Invoice
                  </Button>
                  <Button
                    className="purchase-modal-submit"
                    type="primary"
                    icon={<MdPrint />}
                    onClick={printPurchaseReceipt}
                  >
                    Print Receipt
                  </Button>
                </div>
              </div>
            </>
          );
        })()}
      </Modal>
    </MainPage>
  );
}

export default PurchasePage;
