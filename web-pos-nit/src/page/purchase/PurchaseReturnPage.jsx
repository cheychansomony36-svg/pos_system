import { useEffect, useMemo, useRef, useState } from "react";
import { DownloadOutlined, DownOutlined } from "@ant-design/icons";
import {
  Alert,
  Button,
  Form,
  Input,
  InputNumber,
  message,
  Modal,
  Pagination,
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
  MdAccountBalance,
  MdAccountBalanceWallet,
  MdAdd,
  MdCalendarToday,
  MdCheckCircle,
  MdCheckCircleOutline,
  MdClose,
  MdDelete,
  MdDescription,
  MdDownload,
  MdEdit,
  MdHistory,
  MdInfoOutline,
  MdInventory2,
  MdPerson,
  MdPictureAsPdf,
  MdReceiptLong,
  MdSearch,
  MdTableChart,
  MdTableView,
  MdUndo,
  MdVisibility,
} from "react-icons/md";
import MainPage from "../../component/layout/MainPage";
import { request } from "../../util/helper";
import "./PurchasePage.css";
import "./PurchaseReturnPage.css";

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
  value && dayjs(value).isValid() ? dayjs(value).format("YYYY-MM-DD HH:mm") : "—";

const formatReturnNumber = (id) => `PR-${String(id).padStart(6, "0")}`;

function ReturnSparkline({ color = "#7c3aed", gradientId }) {
  return (
    <svg className="pr-kpi-spark" viewBox="0 0 180 42" preserveAspectRatio="none" aria-hidden="true">
      <defs>
        <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.2" />
          <stop offset="100%" stopColor={color} stopOpacity="0.01" />
        </linearGradient>
      </defs>
      <path
        d="M 0 36 C 24 33, 38 18, 62 24 C 86 30, 108 10, 134 20 C 154 27, 166 14, 180 6 L 180 42 L 0 42 Z"
        fill={`url(#${gradientId})`}
      />
      <path
        d="M 0 36 C 24 33, 38 18, 62 24 C 86 30, 108 10, 134 20 C 154 27, 166 14, 180 6"
        fill="none"
        stroke={color}
        strokeWidth="2.2"
        strokeLinecap="round"
      />
    </svg>
  );
}

function PurchaseReturnPage() {
  const [form] = Form.useForm();
  const [returns, setReturns] = useState([]);
  const [eligibleItems, setEligibleItems] = useState([]);
  const [returnQuantities, setReturnQuantities] = useState({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [returnModalOpen, setReturnModalOpen] = useState(false);
  const [editingReturnId, setEditingReturnId] = useState(null);
  const [editEligibleItems, setEditEligibleItems] = useState([]);
  const [selectedPurchaseId, setSelectedPurchaseId] = useState(null);
  const [searchText, setSearchText] = useState("");
  const [dateFilter, setDateFilter] = useState("all");
  const [supplierFilter, setSupplierFilter] = useState(null);
  const [datePickerOpen, setDatePickerOpen] = useState(false);
  const [supplierPickerOpen, setSupplierPickerOpen] = useState(false);
  const datePickerRef = useRef(null);
  const supplierPickerRef = useRef(null);
  const [pagination, setPagination] = useState({ current: 1, pageSize: 10 });
  const [detailReturn, setDetailReturn] = useState(null);
  const [detailItems, setDetailItems] = useState([]);
  const [detailLoading, setDetailLoading] = useState(false);
  const [downloadingId, setDownloadingId] = useState(null);
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const exportMenuRef = useRef(null);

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
        datePickerRef.current &&
        !datePickerRef.current.contains(event.target)
      ) {
        setDatePickerOpen(false);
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
        setDatePickerOpen(false);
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

  const refreshData = async () => {
    const [returnResponse, eligibleResponse] = await Promise.all([
      request("purchase-return", "GET"),
      request("purchase-return/eligible", "GET"),
    ]);

    let successful = true;
    if (!returnResponse || returnResponse.error) {
      message.error(returnResponse?.error || "Could not load purchase returns.");
      successful = false;
    } else if (!Array.isArray(returnResponse.list)) {
      message.error("The purchase return response is invalid.");
      successful = false;
    } else {
      setReturns(returnResponse.list);
    }

    if (!eligibleResponse || eligibleResponse.error) {
      message.error(eligibleResponse?.error || "Could not load returnable products.");
      successful = false;
    } else if (!Array.isArray(eligibleResponse.list)) {
      message.error("The returnable products response is invalid.");
      successful = false;
    } else {
      setEligibleItems(eligibleResponse.list);
    }

    return successful;
  };

  useEffect(() => {
    let active = true;
    const loadData = async () => {
      const [returnResponse, eligibleResponse] = await Promise.all([
        request("purchase-return", "GET"),
        request("purchase-return/eligible", "GET"),
      ]);
      if (!active) return;

      if (!returnResponse || returnResponse.error) {
        message.error(returnResponse?.error || "Could not load purchase returns.");
      } else if (Array.isArray(returnResponse.list)) {
        setReturns(returnResponse.list);
      } else {
        message.error("The purchase return response is invalid.");
      }

      if (!eligibleResponse || eligibleResponse.error) {
        message.error(eligibleResponse?.error || "Could not load returnable products.");
      } else if (Array.isArray(eligibleResponse.list)) {
        setEligibleItems(eligibleResponse.list);
      } else {
        message.error("The returnable products response is invalid.");
      }
      setLoading(false);
    };

    loadData();
    const onGlobalSearch = (event) => {
      setSearchText(String(event.detail ?? ""));
      setPagination((prev) => ({ ...prev, current: 1 }));
    };
    window.addEventListener("purchase_return_global_search", onGlobalSearch);
    return () => {
      active = false;
      window.removeEventListener("purchase_return_global_search", onGlobalSearch);
    };
  }, []);

  const modalEligibleItems = editingReturnId ? editEligibleItems : eligibleItems;

  const purchaseOptions = useMemo(() => {
    const purchases = new Map();
    modalEligibleItems.forEach((item) => {
      if (!purchases.has(Number(item.purchase_id))) {
        purchases.set(Number(item.purchase_id), {
          value: Number(item.purchase_id),
          label: `${item.purchase_ref} — ${item.supplier_name || "Supplier"} — ${item.purchase_status}`,
        });
      }
    });
    return Array.from(purchases.values());
  }, [modalEligibleItems]);

  const selectedPurchaseItems = useMemo(
    () =>
      modalEligibleItems.filter(
        (item) => Number(item.purchase_id) === Number(selectedPurchaseId)
      ),
    [modalEligibleItems, selectedPurchaseId]
  );

  const expectedSettlement = selectedPurchaseItems.reduce((total, item) => {
    const qty = Number(returnQuantities[item.purchase_product_id]) || 0;
    const amount =
      qty *
      (Number(item.cost) || 0) *
      (1 - (Number(item.discount) || 0) / 100);
    return total + Math.round(amount * 100) / 100;
  }, 0);

  const supplierOptions = useMemo(() => {
    const seen = new Set();
    const list = [
      {
        value: null,
        code: null,
        name: "All Suppliers",
        triggerLabel: "Supplier: All Suppliers",
        badge: `${returns.length} Returns`,
        tone: "all",
      },
    ];
    for (const item of returns) {
      const name = String(item.supplier_name ?? "").trim();
      if (name && !seen.has(name)) {
        seen.add(name);
        const count = returns.filter(
          (returnItem) => returnItem.supplier_name === name
        ).length;
        list.push({
          value: name,
          code: String(
            item.supplier_code ||
              item.supplier_ref ||
              `VN-${String(list.length).padStart(3, "0")}`
          ),
          name,
          triggerLabel: `Supplier: ${name}`,
          badge: `${count} Returns`,
          tone: "supplier",
        });
      }
    }
    return list;
  }, [returns]);

  const selectedSupplierOption =
    supplierOptions.find((option) => option.value === supplierFilter) ||
    supplierOptions[0];

  const dateOptions = [
    {
      value: "all",
      label: "Date Range: All",
      badge: "Default",
      tone: "all",
      icon: <MdCalendarToday size={16} />,
    },
    {
      value: "month",
      label: "Date Range: This Month",
      badge: "Current",
      tone: "month",
      icon: <MdCalendarToday size={16} />,
    },
    {
      value: "30d",
      label: "Date Range: Last 30 Days",
      badge: "Past",
      tone: "past",
      icon: <MdHistory size={16} />,
    },
  ];

  const selectedDateOption =
    dateOptions.find((option) => option.value === dateFilter) || dateOptions[0];

  const search = searchText.trim().toLowerCase();
  const filteredReturns = useMemo(() => {
    const now = dayjs();
    return returns.filter((item) => {
      const matchesSearch =
        !search ||
        [
          formatReturnNumber(item.id),
          item.purchase_ref,
          item.supplier_name,
          item.settlement_type,
          item.reason,
        ].some((value) => String(value ?? "").toLowerCase().includes(search));

      const matchesSupplier =
        !supplierFilter || item.supplier_name === supplierFilter;

      let matchesDate = true;
      if (dateFilter === "month" && item.returned_at) {
        matchesDate =
          dayjs(item.returned_at).format("YYYY-MM") === now.format("YYYY-MM");
      } else if (dateFilter === "30d" && item.returned_at) {
        matchesDate = dayjs(item.returned_at).isAfter(now.subtract(30, "day"));
      }

      return matchesSearch && matchesSupplier && matchesDate;
    });
  }, [returns, search, supplierFilter, dateFilter]);

  const summary = useMemo(() => {
    let totalAmount = 0;
    let totalLines = 0;
    let totalQty = 0;
    let refundCount = 0;
    let creditCount = 0;

    for (const item of returns) {
      totalAmount += Number(item.settlement_amount) || 0;
      totalLines += Number(item.line_count) || 0;
      totalQty += Number(item.total_qty) || 0;
      if (item.settlement_type === "credit") {
        creditCount += 1;
      } else {
        refundCount += 1;
      }
    }

    const primarySettlement =
      !returns.length
        ? "—"
        : refundCount > 0 && creditCount > 0
        ? "Refund & Credit"
        : creditCount > 0
        ? "Supplier Credit"
        : "Refunded";

    return {
      totalCount: returns.length,
      totalAmount,
      totalLines,
      totalQty,
      refundCount,
      creditCount,
      primarySettlement,
      latestPurchaseRef: returns[0]?.purchase_ref || "—",
      topSupplier: returns[0]?.supplier_name || "—",
    };
  }, [returns]);

  const totalPages = Math.max(
    1,
    Math.ceil(filteredReturns.length / pagination.pageSize)
  );
  const currentPage = Math.min(pagination.current, totalPages);
  const pagedReturns = useMemo(() => {
    const start = (currentPage - 1) * pagination.pageSize;
    return filteredReturns.slice(start, start + pagination.pageSize);
  }, [filteredReturns, currentPage, pagination.pageSize]);

  const closeReturnModal = () => {
    setReturnModalOpen(false);
    setEditingReturnId(null);
    setEditEligibleItems([]);
    setSelectedPurchaseId(null);
    setReturnQuantities({});
    form.resetFields();
  };

  const openReturnModal = () => {
    if (eligibleItems.length === 0) {
      message.info(
        "There are no received purchases with unreturned products in stock. Mark a purchase as Received after the goods arrive, then try again."
      );
      return;
    }
    form.resetFields();
    form.setFieldsValue({ settlement_type: "refund" });
    setEditingReturnId(null);
    setEditEligibleItems([]);
    setSelectedPurchaseId(null);
    setReturnQuantities({});
    setReturnModalOpen(true);
  };

  const openEditReturn = async (record) => {
    const [detailResponse, eligibleResponse] = await Promise.all([
      request("purchase-return/detail", "GET", { id: record.id }),
      request("purchase-return/eligible", "GET", { return_id: record.id }),
    ]);
    if (!detailResponse || detailResponse.error) {
      message.error(detailResponse?.error || "Could not load return details.");
      return;
    }
    if (!eligibleResponse || eligibleResponse.error) {
      message.error(
        eligibleResponse?.error || "Could not load editable return products."
      );
      return;
    }

    const purchaseReturn = detailResponse.purchase_return;
    const availableItems = Array.isArray(eligibleResponse.list)
      ? eligibleResponse.list
      : [];
    if (!purchaseReturn || !availableItems.length) {
      message.error("This purchase return has no editable products.");
      return;
    }

    setEditingReturnId(Number(record.id));
    setEditEligibleItems(availableItems);
    setSelectedPurchaseId(Number(purchaseReturn.purchase_id));
    setReturnQuantities(
      availableItems.reduce((quantities, item) => {
        quantities[item.purchase_product_id] =
          Number(item.current_return_qty) || 0;
        return quantities;
      }, {})
    );
    form.setFieldsValue({
      purchase_id: Number(purchaseReturn.purchase_id),
      settlement_type: purchaseReturn.settlement_type,
      reason: purchaseReturn.reason || "",
    });
    setReturnModalOpen(true);
  };

  const submitReturn = async (values) => {
    const items = selectedPurchaseItems
      .map((item) => ({
        purchase_product_id: Number(item.purchase_product_id),
        qty: Number(returnQuantities[item.purchase_product_id]) || 0,
      }))
      .filter((item) => item.qty > 0);

    if (!selectedPurchaseId) {
      message.warning("Please select a purchase.");
      return;
    }
    if (!items.length) {
      message.warning("Enter a return quantity for at least one product.");
      return;
    }

    setSaving(true);
    try {
      const response = await request(
        "purchase-return",
        editingReturnId ? "PUT" : "POST",
        {
          ...(editingReturnId
            ? { Id: editingReturnId }
            : { purchase_id: Number(selectedPurchaseId) }),
          settlement_type: values.settlement_type,
          reason: values.reason?.trim() || "",
          items,
        }
      );
      if (!response || response.error) {
        message.error(response?.error || "Could not save the purchase return.");
        return;
      }

      message.success(
        response.message ||
          (editingReturnId
            ? "Purchase return updated successfully."
            : "Purchase return recorded successfully.")
      );
      closeReturnModal();
      await refreshData();
    } finally {
      setSaving(false);
    }
  };

  const showDetail = async (record) => {
    setDetailReturn(record);
    setDetailItems([]);
    setDetailLoading(true);
    try {
      const response = await request("purchase-return/detail", "GET", {
        id: record.id,
      });
      if (!response || response.error) {
        message.error(response?.error || "Could not load return details.");
        return;
      }
      setDetailReturn(response.purchase_return || record);
      setDetailItems(Array.isArray(response.list) ? response.list : []);
    } finally {
      setDetailLoading(false);
    }
  };

  const downloadReceipt = async (record) => {
    setDownloadingId(record.id);
    try {
      const response = await request("purchase-return/detail", "GET", {
        id: record.id,
      });
      const ret = response?.purchase_return || record;
      const items = Array.isArray(response?.list) ? response.list : [];
      const doc = new jsPDF({ orientation: "portrait", unit: "pt", format: "a4" });
      const returnNo = formatReturnNumber(ret.id);

      doc.setFontSize(16);
      doc.text(`Purchase Return Receipt — ${returnNo}`, 40, 42);
      doc.setFontSize(10);
      doc.text(`Purchase Ref: ${ret.purchase_ref || "-"}`, 40, 64);
      doc.text(`Supplier: ${ret.supplier_name || "-"}`, 40, 80);
      doc.text(`Returned At: ${formatDate(ret.returned_at)}`, 40, 96);
      doc.text(
        `Settlement: ${
          ret.settlement_type === "credit" ? "Supplier Credit" : "Refund"
        } (${formatAmount(ret.settlement_amount)})`,
        40,
        112
      );

      autoTable(doc, {
        startY: 132,
        head: [["Product", "Qty", "Cost", "Discount", "Amount"]],
        body: items.map((item) => [
          item.product_name || "Item",
          item.qty,
          formatAmount(item.cost),
          `${Number(item.discount || 0).toFixed(2)}%`,
          formatAmount(item.amount),
        ]),
        styles: { fontSize: 9, cellPadding: 5 },
        headStyles: { fillColor: [20, 150, 111], textColor: 255 },
        margin: { left: 40, right: 40 },
      });

      doc.save(`${returnNo}.pdf`);
      message.success(`Receipt ${returnNo}.pdf downloaded.`);
    } finally {
      setDownloadingId(null);
    }
  };

  const deleteReturn = (record) => {
    Modal.confirm({
      title: "Delete purchase return?",
      content:
        "This permanently removes the return record and restores the returned quantities to product stock.",
      okText: "Delete",
      okButtonProps: { danger: true },
      onOk: async () => {
        const response = await request("purchase-return", "DELETE", {
          Id: record.id,
        });
        if (!response || response.error) {
          message.error(
            response?.error || "Could not delete the purchase return."
          );
          return;
        }
        message.success(
          response.message || "Purchase return deleted successfully."
        );
        await refreshData();
      },
    });
  };

  const exportToExcel = () => {
    if (!filteredReturns.length) {
      message.warning("No purchase returns to export.");
      return;
    }

    const headers = [
      "Return No.",
      "Purchase Ref",
      "Supplier",
      "Returned At",
      "Lines",
      "Qty",
      "Settlement",
      "Amount",
      "Reason",
    ];
    const data = filteredReturns.map((item) => ({
      "Return No.": formatReturnNumber(item.id),
      "Purchase Ref": item.purchase_ref || "",
      Supplier: item.supplier_name || "",
      "Returned At": formatDate(item.returned_at),
      Lines: Number(item.line_count) || 0,
      Qty: Number(item.total_qty) || 0,
      Settlement: item.settlement_type === "credit" ? "Supplier Credit" : "Refund",
      Amount: Number(item.settlement_amount) || 0,
      Reason: item.reason || "-",
    }));

    const ws = XLSX.utils.json_to_sheet(data, { header: headers });
    ws["!cols"] = [
      { wch: 14 },
      { wch: 16 },
      { wch: 24 },
      { wch: 20 },
      { wch: 8 },
      { wch: 8 },
      { wch: 16 },
      { wch: 14 },
      { wch: 28 },
    ];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Purchase Returns");

    const excelBuffer = XLSX.write(wb, { bookType: "xlsx", type: "array" });
    saveAs(
      new Blob([excelBuffer], {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      }),
      "PurchaseReturns.xlsx"
    );
    message.success("Purchase returns Excel exported successfully.");
  };

  const exportToPdf = () => {
    if (!filteredReturns.length) {
      message.warning("No purchase returns to export.");
      return;
    }

    const doc = new jsPDF({ orientation: "landscape", unit: "pt", format: "a4" });
    doc.setFontSize(16);
    doc.text("Purchase Returns", 40, 40);
    doc.setFontSize(9);
    doc.text(`Exported: ${new Date().toLocaleString()}`, 40, 56);

    autoTable(doc, {
      startY: 72,
      head: [[
        "Return No.",
        "Purchase Ref",
        "Supplier",
        "Returned At",
        "Lines",
        "Qty",
        "Settlement",
        "Amount",
      ]],
      body: filteredReturns.map((item) => [
        formatReturnNumber(item.id),
        item.purchase_ref || "-",
        item.supplier_name || "-",
        formatDate(item.returned_at),
        item.line_count || 0,
        item.total_qty || 0,
        item.settlement_type === "credit" ? "Supplier Credit" : "Refund",
        formatAmount(item.settlement_amount),
      ]),
      styles: { fontSize: 9, cellPadding: 5 },
      headStyles: { fillColor: [20, 150, 111], textColor: 255 },
      alternateRowStyles: { fillColor: [245, 247, 249] },
      margin: { left: 40, right: 40 },
    });

    doc.save("PurchaseReturns.pdf");
    message.success("Purchase returns PDF exported successfully.");
  };

  const eligibleColumns = [
    { title: "Product", dataIndex: "product_name", key: "product_name" },
    {
      title: "Purchased",
      dataIndex: "purchased_qty",
      key: "purchased_qty",
      align: "center",
    },
    {
      title: "Returned",
      dataIndex: "returned_qty",
      key: "returned_qty",
      align: "center",
    },
    {
      title: "Available",
      dataIndex: "remaining_qty",
      key: "remaining_qty",
      align: "center",
    },
    {
      title: "In Stock",
      dataIndex: "stock_qty",
      key: "stock_qty",
      align: "center",
    },
    {
      title: "Cost",
      dataIndex: "cost",
      key: "cost",
      align: "right",
      render: formatAmount,
    },
    {
      title: "Return Qty",
      key: "return_qty",
      align: "center",
      width: 130,
      render: (_, item) => (
        <InputNumber
          aria-label={`Return quantity for ${item.product_name}`}
          min={0}
          max={Math.min(Number(item.remaining_qty), Number(item.stock_qty))}
          precision={0}
          value={returnQuantities[item.purchase_product_id] ?? 0}
          onChange={(value) =>
            setReturnQuantities((current) => ({
              ...current,
              [item.purchase_product_id]: value ?? 0,
            }))
          }
        />
      ),
    },
  ];

  const detailColumns = [
    { title: "Product", dataIndex: "product_name", key: "product_name" },
    { title: "Qty", dataIndex: "qty", key: "qty", align: "center" },
    {
      title: "Cost",
      dataIndex: "cost",
      key: "cost",
      align: "right",
      render: formatAmount,
    },
    {
      title: "Discount",
      dataIndex: "discount",
      key: "discount",
      align: "center",
      render: (value) => `${Number(value || 0).toFixed(2)}%`,
    },
    {
      title: "Amount",
      dataIndex: "amount",
      key: "amount",
      align: "right",
      render: formatAmount,
    },
  ];

  const rangeStart = filteredReturns.length
    ? (currentPage - 1) * pagination.pageSize + 1
    : 0;
  const rangeEnd = Math.min(
    currentPage * pagination.pageSize,
    filteredReturns.length
  );

  return (
    <MainPage>
      <div className="purchase-return-page">
        <section className="purchase-return-kpi-grid" aria-label="Purchase return overview">
          <article className="purchase-return-kpi-card is-purple">
            <div className="purchase-return-kpi-head">
              <span className="purchase-return-kpi-icon is-purple" aria-hidden="true">
                <MdHistory />
              </span>
              <span className="purchase-return-kpi-title">TOTAL RETURNS AMOUNT</span>
            </div>
            <div className="purchase-return-kpi-main">
              <div className="purchase-return-kpi-value">{formatAmount(summary.totalAmount)}</div>
              <span className="purchase-return-kpi-badge is-purple">
                +{summary.totalCount} {summary.totalCount === 1 ? "Return" : "Returns"} logged
              </span>
            </div>
            <div className="purchase-return-kpi-sub">Refunded &amp; credit amount</div>
            {/* <ReturnSparkline color="#8b5cf6" gradientId="prSparkPurple" /> */}
          </article>

          <article className="purchase-return-kpi-card is-green">
            <div className="purchase-return-kpi-head">
              <span className="purchase-return-kpi-icon is-green" aria-hidden="true">
                <MdCheckCircle />
              </span>
              <span className="purchase-return-kpi-title">SETTLEMENT STATUS</span>
            </div>
            <div className="purchase-return-kpi-main">
              <div className="purchase-return-kpi-value">{summary.primarySettlement}</div>
              <span className="purchase-return-kpi-badge is-green">
                {summary.refundCount} Refund • {summary.creditCount} Credit
              </span>
            </div>
            <div className="purchase-return-kpi-sub">Reconciled settlement summary</div>
            {/* <ReturnSparkline color="#10b981" gradientId="prSparkGreen" /> */}
          </article>

          <article className="purchase-return-kpi-card is-blue">
            <div className="purchase-return-kpi-head">
              <span className="purchase-return-kpi-icon is-blue" aria-hidden="true">
                <MdInventory2 />
              </span>
              <span className="purchase-return-kpi-title">ITEMS RETURNED</span>
            </div>
            <div className="purchase-return-kpi-main">
              <div className="purchase-return-kpi-value">
                {summary.totalLines} {summary.totalLines === 1 ? "Line" : "Lines"} •{" "}
                {summary.totalQty} Qty
              </div>
              <span className="purchase-return-kpi-badge is-blue">
                Latest Ref: {summary.latestPurchaseRef}
              </span>
            </div>
            <div className="purchase-return-kpi-sub">Returned inventory count</div>
            {/* <ReturnSparkline color="#3b82f6" gradientId="prSparkBlue" /> */}
          </article>

          <article className="purchase-return-kpi-card is-amber">
            <div className="purchase-return-kpi-head">
              <span className="purchase-return-kpi-icon is-amber" aria-hidden="true">
                <MdPerson />
              </span>
              <span className="purchase-return-kpi-title">VENDOR PARTNER</span>
            </div>
            <div className="purchase-return-kpi-main">
              <div className="purchase-return-kpi-value" title={summary.topSupplier}>
                {summary.topSupplier}
              </div>
              <span className="purchase-return-kpi-badge is-amber">Completed</span>
            </div>
            <div className="purchase-return-kpi-sub">Processed via Supplier</div>
            {/* <ReturnSparkline color="#eab308" gradientId="prSparkAmber" /> */}
          </article>
        </section>

        <section className="purchase-return-toolbar" aria-label="Purchase return controls">
          <div className="purchase-return-filter-controls">
            <Input
              allowClear
              prefix={<MdSearch aria-hidden="true" />}
              placeholder="Search return reference, PO, supplier..."
              value={searchText}
              onChange={(event) => {
                setSearchText(event.target.value);
                setPagination((prev) => ({ ...prev, current: 1 }));
              }}
              className="purchase-return-search"
            />
            <div className="purchase-return-picker-wrap" ref={datePickerRef}>
              <button
                type="button"
                className={`purchase-return-picker-trigger ${
                  datePickerOpen ? "is-open" : ""
                }`}
                onClick={() => {
                  setDatePickerOpen((prev) => !prev);
                  setSupplierPickerOpen(false);
                }}
                aria-haspopup="listbox"
                aria-expanded={datePickerOpen}
              >
                <span className="purchase-return-picker-icon">
                  <MdCalendarToday size={17} />
                </span>
                <span className="purchase-return-picker-text">
                  {selectedDateOption.label}
                </span>
                <DownOutlined className="purchase-return-picker-arrow" />
              </button>

              {datePickerOpen && (
                <div
                  className="purchase-return-picker-dropdown"
                  role="listbox"
                  aria-label="Filter by date range"
                >
                  <div className="purchase-return-picker-kicker">SELECT DATE RANGE</div>
                  {dateOptions.map((option) => {
                    const isActive = option.value === dateFilter;
                    return (
                      <button
                        type="button"
                        role="option"
                        aria-selected={isActive}
                        key={option.value}
                        className={`purchase-return-picker-option ${
                          isActive ? "is-active" : ""
                        }`}
                        onClick={() => {
                          setDateFilter(option.value);
                          setDatePickerOpen(false);
                          setPagination((prev) => ({ ...prev, current: 1 }));
                        }}
                      >
                        <span className={`purchase-return-picker-option-icon tone-${option.tone}`}>
                          {option.icon}
                        </span>
                        <span className="purchase-return-picker-option-name">
                          {option.label}
                        </span>
                        <span className={`purchase-return-picker-option-badge tone-${option.tone}`}>
                          {option.badge}
                        </span>
                        {isActive && (
                          <MdCheckCircleOutline className="purchase-return-picker-check" />
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="purchase-return-picker-wrap" ref={supplierPickerRef}>
              <button
                type="button"
                className={`purchase-return-picker-trigger purchase-return-supplier-trigger ${
                  supplierPickerOpen ? "is-open" : ""
                }`}
                onClick={() => {
                  setSupplierPickerOpen((prev) => !prev);
                  setDatePickerOpen(false);
                }}
                aria-haspopup="listbox"
                aria-expanded={supplierPickerOpen}
              >
                <span className="purchase-return-picker-icon">
                  <MdInventory2 size={17} />
                </span>
                <span className="purchase-return-picker-text">
                  {selectedSupplierOption.triggerLabel}
                </span>
                <DownOutlined className="purchase-return-picker-arrow" />
              </button>

              {supplierPickerOpen && (
                <div
                  className="purchase-return-picker-dropdown purchase-return-supplier-dropdown"
                  role="listbox"
                  aria-label="Filter by supplier"
                >
                  <div className="purchase-return-picker-kicker">SELECT SUPPLIER</div>
                  {supplierOptions.map((option) => {
                    const isActive = option.value === supplierFilter;
                    return (
                      <button
                        type="button"
                        role="option"
                        aria-selected={isActive}
                        key={option.value ?? "all"}
                        className={`purchase-return-picker-option purchase-return-supplier-option ${
                          isActive ? "is-active" : ""
                        }`}
                        onClick={() => {
                          setSupplierFilter(option.value);
                          setSupplierPickerOpen(false);
                          setPagination((prev) => ({ ...prev, current: 1 }));
                        }}
                      >
                        {option.value === null ? (
                          <span className="purchase-return-picker-option-icon tone-all">
                            <MdInventory2 size={16} />
                          </span>
                        ) : (
                          <span className="purchase-return-supplier-avatar">
                            {String(option.code).slice(0, 2).toUpperCase()}
                          </span>
                        )}
                        <span className="purchase-return-supplier-copy">
                          {option.value === null ? (
                            <strong>All Suppliers</strong>
                          ) : (
                            <>
                              <strong>{option.code}</strong>
                              <small>{option.name}</small>
                            </>
                          )}
                        </span>
                        <span className="purchase-return-supplier-badge">
                          {option.badge}
                        </span>
                        {isActive && (
                          <MdCheckCircleOutline className="purchase-return-picker-check" />
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          <div className="purchase-return-action-controls">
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
                <div className="purchase-export-menu" role="menu" aria-label="Export purchase returns">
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
              className="purchase-return-primary-button"
              type="primary"
              icon={<MdAdd />}
              onClick={openReturnModal}
            >
              New Return
            </Button>
          </div>
        </section>

        {loading ? (
          <div className="purchase-return-empty-card">
            <Spin size="large" />
            <span>Loading purchase returns...</span>
          </div>
        ) : pagedReturns.length ? (
          <section className="purchase-return-list" aria-label="Purchase return records">
            {pagedReturns.map((record) => {
              const returnNo = formatReturnNumber(record.id);
              const isCredit = record.settlement_type === "credit";

              return (
                <article className="purchase-return-record-card" key={record.id}>
                  <div className="purchase-return-record-head">
                    <div className="purchase-return-record-id-wrap">
                      <span className="purchase-return-record-icon" aria-hidden="true">
                        <MdUndo />
                      </span>
                      <h2 className="purchase-return-record-title">
                        Return ID: {returnNo}
                      </h2>
                    </div>

                    <div className="purchase-return-head-badges">
                      <span
                        className={`purchase-return-pill ${
                          isCredit ? "is-credit" : "is-refund"
                        }`}
                      >
                        {isCredit ? "Supplier Credit" : "Refunded"}
                      </span>
                      <span className="purchase-return-pill is-settled">Settled</span>
                    </div>
                  </div>

                  <div className="purchase-return-meta-grid">
                    <div className="purchase-return-meta-box is-amber">
                      <span className="purchase-return-meta-ico is-amber" aria-hidden="true">
                        <MdPerson />
                      </span>
                      <div className="purchase-return-meta-copy">
                        <strong className="purchase-return-meta-value">
                          {record.supplier_name || "Supplier"}
                        </strong>
                        <span className="purchase-return-meta-sub">Vendor partner</span>
                      </div>
                    </div>

                    <div className="purchase-return-meta-box is-blue">
                      <span className="purchase-return-meta-ico is-blue" aria-hidden="true">
                        <MdDescription />
                      </span>
                      <div className="purchase-return-meta-copy">
                        <strong className="purchase-return-meta-value">
                          Purchase Ref: {record.purchase_ref || "—"}
                        </strong>
                        <span className="purchase-return-meta-sub">
                          Original invoice reference
                        </span>
                      </div>
                    </div>

                    <div className="purchase-return-meta-box is-rose">
                      <span className="purchase-return-meta-ico is-rose" aria-hidden="true">
                        <MdCalendarToday />
                      </span>
                      <div className="purchase-return-meta-copy">
                        <strong className="purchase-return-meta-value">
                          Returned At: {formatDate(record.returned_at)}
                        </strong>
                        <span className="purchase-return-meta-sub">
                          Date &amp; timestamp
                        </span>
                      </div>
                    </div>

                    <div className="purchase-return-meta-box is-green">
                      <span className="purchase-return-meta-ico is-green" aria-hidden="true">
                        <MdAccountBalance />
                      </span>
                      <div className="purchase-return-meta-copy">
                        <strong className="purchase-return-meta-value">
                          {isCredit ? "Supplier Credit" : "Refund / Cash Back"}
                        </strong>
                        <span className="purchase-return-meta-sub">
                          {isCredit
                            ? "Applied to vendor balance"
                            : "Paid via refund method"}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="purchase-return-summary-strip">
                    <div className="purchase-return-strip-head">
                      <span>Return Reference / Reason</span>
                      <span>Returned Qty</span>
                      <span>Lines</span>
                      <span>Settlement</span>
                      <span>Return Amount</span>
                      <span>Actions</span>
                    </div>
                    <div className="purchase-return-strip-body">
                      <div className="purchase-return-strip-col">
                        <span
                          className="purchase-return-reason-text"
                          title={record.reason || ""}
                        >
                          <span className="purchase-return-reason-icon" aria-hidden="true">
                            <MdInventory2 />
                          </span>
                          {record.reason ||
                            `Return for ${record.purchase_ref || returnNo}`}
                        </span>
                      </div>

                      <div className="purchase-return-strip-col">
                        <span className="purchase-return-qty-box">
                          {record.total_qty ?? 0}
                        </span>
                      </div>

                      <div className="purchase-return-strip-col">
                        <strong>
                          {record.line_count ?? 0}{" "}
                          {Number(record.line_count) === 1 ? "Line" : "Lines"}
                        </strong>
                      </div>

                      <div className="purchase-return-strip-col">
                        <Tag
                          className={`purchase-return-settle-chip ${
                            isCredit ? "is-credit" : "is-refund"
                          }`}
                        >
                          {isCredit ? "Credit" : "Refund"}
                        </Tag>
                      </div>

                      <div className="purchase-return-strip-col">
                        <strong className="purchase-return-amount-value">
                          {formatAmount(record.settlement_amount)}
                        </strong>
                      </div>

                      <div className="purchase-return-strip-col">
                        <div className="purchase-return-row-actions">
                          <Button
                            className="purchase-return-icon-btn is-view"
                            aria-label={`View ${returnNo}`}
                            icon={<MdVisibility />}
                            onClick={() => showDetail(record)}
                          />
                          <Button
                            className="purchase-return-icon-btn is-edit"
                            aria-label={`Edit ${returnNo}`}
                            icon={<MdEdit />}
                            onClick={() => openEditReturn(record)}
                          />
                          <Button
                            className="purchase-return-icon-btn is-delete"
                            aria-label={`Delete ${returnNo}`}
                            icon={<MdDelete />}
                            onClick={() => deleteReturn(record)}
                          />
                          <Button
                            className="purchase-return-download-btn"
                            icon={<MdDownload />}
                            loading={downloadingId === record.id}
                            onClick={() => downloadReceipt(record)}
                          >
                            Download Receipt
                          </Button>
                        </div>
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}
          </section>
        ) : (
          <div className="purchase-return-empty-card">
            <strong>No purchase returns found</strong>
            <span>Try clearing filters or record a new purchase return.</span>
          </div>
        )}

        <div className="purchase-return-pagination-bar">
          <span>
            {filteredReturns.length
              ? `Showing ${rangeStart}–${rangeEnd} of ${filteredReturns.length} return ${
                  filteredReturns.length === 1 ? "record" : "records"
                }`
              : "0 return records"}
          </span>
          <Pagination
            current={currentPage}
            pageSize={pagination.pageSize}
            total={filteredReturns.length}
            showSizeChanger
            pageSizeOptions={["5", "10", "20"]}
            onChange={(page, pageSize) => setPagination({ current: page, pageSize })}
          />
        </div>
      </div>

      <Modal
        className="purchase-return-form-modal"
        title={null}
        open={returnModalOpen}
        onCancel={closeReturnModal}
        footer={null}
        width={820}
        centered
        closeIcon={<MdClose />}
        destroyOnHidden
      >
        <div className="pr-modal-head">
          <div className="pr-modal-badge">
            <MdUndo />
          </div>
          <div className="pr-modal-title-wrap">
            <h3>{editingReturnId ? "Edit Purchase Return" : "Record Purchase Return"}</h3>
            <p>
              Record vendor returns, select purchased items, specify return quantities, and manage refund settlements.
            </p>
          </div>
        </div>

        <Form
          form={form}
          layout="vertical"
          onFinish={submitReturn}
          initialValues={{ settlement_type: "refund" }}
          className="pr-modal-form"
        >
          <div className="purchase-return-form-fields">
            <Form.Item
              name="purchase_id"
              label="Purchase Order"
              rules={[{ required: true, message: "Please select a purchase." }]}
            >
              <Select
                showSearch
                optionFilterProp="label"
                prefix={<MdReceiptLong className="pr-input-ico" />}
                placeholder="Select purchase (e.g., PO-2026-0045)"
                options={purchaseOptions}
                disabled={Boolean(editingReturnId)}
                onChange={(value) => {
                  setSelectedPurchaseId(value);
                  setReturnQuantities({});
                }}
              />
            </Form.Item>
            <Form.Item
              name="settlement_type"
              label="Supplier Settlement"
              rules={[{ required: true, message: "Please choose a settlement type." }]}
            >
              <Select
                prefix={<MdAccountBalance className="pr-input-ico" />}
                options={[
                  { value: "refund", label: "Refund received" },
                  { value: "credit", label: "Supplier credit" },
                ]}
              />
            </Form.Item>
          </div>

          <Form.Item name="reason" label="Reason for Return">
            <div className="pr-textarea-wrap">
              <MdDescription className="pr-textarea-ico" />
              <Input.TextArea
                maxLength={500}
                rows={2}
                showCount
                placeholder="Provide detailed reason for return (e.g., Defective items, wrong specifications, overstocked item)..."
              />
            </div>
          </Form.Item>

          <div className="pr-items-label">Returnable Items</div>
          <div className="pr-items-table-wrap">
            <Table
              className="pr-items-table"
              rowKey="purchase_product_id"
              dataSource={selectedPurchaseItems}
              columns={eligibleColumns}
              pagination={false}
              scroll={{ x: 720 }}
              locale={{
                emptyText: (
                  <div className="pr-items-empty">
                    <MdInventory2 aria-hidden="true" />
                    <span>Select a purchase order above to view and return items.</span>
                  </div>
                ),
              }}
            />
          </div>

          <div className="purchase-return-settlement" aria-live="polite">
            <div className="pr-settlement-label">
              <MdAccountBalanceWallet aria-hidden="true" />
              <span>Recorded Settlement Amount</span>
            </div>
            <strong>{formatAmount(expectedSettlement)}</strong>
          </div>

          <div className="purchase-return-info-note">
            <MdInfoOutline aria-hidden="true" />
            <span>
              The return amount is calculated from the purchase cost after discount. Shipping is excluded.
            </span>
          </div>

          <div className="purchase-return-modal-footer">
            <Button className="pr-modal-cancel" onClick={closeReturnModal}>
              Cancel
            </Button>
            <Button
              className="pr-modal-submit"
              type="primary"
              htmlType="submit"
              icon={<MdCheckCircleOutline />}
              loading={saving}
            >
              {editingReturnId ? "Update Return" : "Save Return"}
            </Button>
          </div>
        </Form>
      </Modal>

      <Modal
        title={`Purchase Return - ${detailReturn ? formatReturnNumber(detailReturn.id) : ""}`}
        open={Boolean(detailReturn)}
        onCancel={() => setDetailReturn(null)}
        footer={null}
        width={900}
        destroyOnHidden
      >
        {detailReturn && (
          <>
            <div className="purchase-return-detail-summary">
              <div>
                Purchase<strong>{detailReturn.purchase_ref || "-"}</strong>
              </div>
              <div>
                Supplier<strong>{detailReturn.supplier_name || "-"}</strong>
              </div>
              <div>
                Returned At<strong>{formatDate(detailReturn.returned_at)}</strong>
              </div>
              <div>
                Settlement
                <strong>
                  {detailReturn.settlement_type === "credit"
                    ? "Supplier Credit"
                    : "Refund"}
                </strong>
              </div>
              <div>
                Amount<strong>{formatAmount(detailReturn.settlement_amount)}</strong>
              </div>
              <div>
                Reason<strong>{detailReturn.reason || "-"}</strong>
              </div>
            </div>
            <Table
              rowKey="id"
              loading={detailLoading}
              dataSource={detailItems}
              columns={detailColumns}
              pagination={false}
              scroll={{ x: 650 }}
              locale={{ emptyText: detailLoading ? " " : "No returned items" }}
            />
          </>
        )}
      </Modal>
    </MainPage>
  );
}

export default PurchaseReturnPage;
