import { useEffect, useMemo, useRef, useState } from "react";
import {
  CheckOutlined,
  DownloadOutlined,
  DownOutlined,
  SortAscendingOutlined,
} from "@ant-design/icons";
import {
  Button,
  Col,
  Form,
  Input,
  message,
  Modal,
  Pagination,
  Row,
  Select,
  Space,
  Spin,
} from "antd";
import dayjs from "dayjs";
import * as XLSX from "xlsx";
import { saveAs } from "file-saver";
import { jsPDF } from "jspdf";
import { autoTable } from "jspdf-autotable";
import {
  MdAccessTime,
  MdAdd,
  MdApps,
  MdBusiness,
  MdCalendarToday,
  MdClose,
  MdDelete,
  MdDescription,
  MdEdit,
  MdHourglassEmpty,
  MdLabelOutline,
  MdLanguage,
  MdLink,
  MdLocalShipping,
  MdLocationOn,
  MdMailOutline,
  MdPhone,
  MdPictureAsPdf,
  MdSearch,
  MdShoppingCart,
  MdTableChart,
  MdTableView,
  MdTrendingUp,
} from "react-icons/md";
import { isGmailAddress, request } from "../../util/helper";
import MainPage from "../../component/layout/MainPage";
import "./SupplierPage.css";

const supplierNameByCode = {
  "VN-105": "Vietnam Tech Supply",
  "VN-101": "ABC Computer Supplier",
};

const avatarToneClasses = [
  "supplier-avatar-blue",
  "supplier-avatar-purple",
  "supplier-avatar-teal",
  "supplier-avatar-emerald",
];

const getDisplayName = (supplier) =>
  supplierNameByCode[supplier?.code] ||
  (supplier?.name === supplier?.code && supplier?.code
    ? `Supplier ${supplier.code}`
    : supplier?.name || "Unnamed Supplier");

const getInitials = (name) => {
  const words = String(name || "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (!words.length) return "SP";
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return `${words[0][0]}${words[1][0]}`.toUpperCase();
};

const getWebsiteHref = (website) => {
  const raw = String(website ?? "").trim();
  if (!raw) return null;
  if (/^https?:\/\//i.test(raw)) return raw;
  if (/^[a-z0-9.-]+\.[a-z]{2,}/i.test(raw)) return `https://${raw}`;
  return null;
};

const formatDateTime = (value) => {
  if (!value) return "—";
  const parsed = dayjs(value);
  return parsed.isValid() ? parsed.format("M/D/YYYY, h:mm:ss A") : "—";
};

const formatCurrency = (amount) =>
  `$${(Number(amount) || 0).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

const fetchSuppliers = async () => {
  const res = await request("supplier", "get");
  if (res === false || res?.error) {
    message.error(res?.error || "Could not load suppliers.");
    return null;
  }
  if (!Array.isArray(res?.list)) {
    message.error("The supplier list response is invalid.");
    return null;
  }
  return res.list;
};

const fetchPurchases = async () => {
  const res = await request("purchase", "get");
  if (!res || res === false || res.error || !Array.isArray(res.list)) {
    return [];
  }
  return res.list;
};

function SupplierPage() {
  const [form] = Form.useForm();
  const [state, setState] = useState({
    list: [],
    loading: true,
    visible: false,
  });
  const [purchases, setPurchases] = useState([]);
  const [editingSupplierId, setEditingSupplierId] = useState(null);
  const [profileSupplier, setProfileSupplier] = useState(null);
  const [searchText, setSearchText] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [sortBy, setSortBy] = useState("latest");
  const [pagination, setPagination] = useState({ current: 1, pageSize: 6 });
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const [statusPickerOpen, setStatusPickerOpen] = useState(false);
  const [sortPickerOpen, setSortPickerOpen] = useState(false);
  const exportMenuRef = useRef(null);
  const statusPickerRef = useRef(null);
  const sortPickerRef = useRef(null);

  useEffect(() => {
    if (!exportMenuOpen && !statusPickerOpen && !sortPickerOpen) return undefined;
    const handleOutside = (event) => {
      if (exportMenuRef.current && !exportMenuRef.current.contains(event.target)) {
        setExportMenuOpen(false);
      }
      if (statusPickerRef.current && !statusPickerRef.current.contains(event.target)) {
        setStatusPickerOpen(false);
      }
      if (sortPickerRef.current && !sortPickerRef.current.contains(event.target)) {
        setSortPickerOpen(false);
      }
    };
    const handleEscape = (event) => {
      if (event.key === "Escape") {
        setExportMenuOpen(false);
        setStatusPickerOpen(false);
        setSortPickerOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleEscape);
    };
  }, [exportMenuOpen, statusPickerOpen, sortPickerOpen]);

  useEffect(() => {
    let active = true;

    const loadData = async () => {
      const [list, purchaseList] = await Promise.all([
        fetchSuppliers(),
        fetchPurchases(),
      ]);
      if (!active) return;
      setState((current) => ({
        ...current,
        list: list ?? current.list,
        loading: false,
      }));
      setPurchases(purchaseList);
    };

    loadData();
    return () => {
      active = false;
    };
  }, []);

  const closeModal = () => {
    form.resetFields();
    setEditingSupplierId(null);
    setState((current) => ({ ...current, visible: false }));
  };

  const openNewModal = () => {
    form.resetFields();
    setEditingSupplierId(null);
    setState((current) => ({ ...current, visible: true }));
  };

  const editSupplier = (supplier) => {
    form.resetFields();
    setEditingSupplierId(supplier.id);
    form.setFieldsValue({
      name: supplier.name,
      tel: supplier.tel,
      code: supplier.code,
      email: supplier.email,
      address: supplier.address,
      website: supplier.website,
      note: supplier.note,
    });
    setState((current) => ({ ...current, visible: true }));
  };

  const saveSupplier = async (values) => {
    const isEditing = editingSupplierId !== null;
    const payload = {
      Id: editingSupplierId,
      name: values.name?.trim(),
      tel: values.tel?.trim() || "",
      code: values.code?.trim() || "",
      email: values.email?.trim() || "",
      address: values.address?.trim() || "",
      website: values.website?.trim() || "",
      note: values.note?.trim() || "",
    };

    setState((current) => ({ ...current, loading: true }));
    try {
      const res = await request(
        "supplier",
        isEditing ? "put" : "post",
        payload
      );
      if (!res || res === false || res.error) {
        message.error(res?.error || "Could not save supplier.");
        return;
      }

      const list = await fetchSuppliers();
      if (list) {
        setState((current) => ({ ...current, list }));
      }
      closeModal();
      message.success(
        isEditing
          ? "Supplier updated successfully."
          : "Supplier created successfully."
      );
    } finally {
      setState((current) => ({ ...current, loading: false }));
    }
  };

  const deleteSupplier = (supplier) => {
    const displayName = getDisplayName(supplier);
    Modal.confirm({
      title: "Delete supplier?",
      content: `Are you sure you want to delete "${displayName}"?`,
      okText: "Delete",
      cancelText: "Cancel",
      okButtonProps: { danger: true },
      onOk: async () => {
        const res = await request("supplier", "delete", { Id: supplier.id });
        if (!res || res === false || res.error) {
          message.error(res?.error || "Could not delete supplier.");
          return;
        }

        const list = await fetchSuppliers();
        if (list) {
          setState((current) => ({ ...current, list }));
        }
        message.success("Supplier deleted successfully.");
      },
    });
  };

  const orderStatsBySupplier = useMemo(() => {
    const stats = new Map();
    for (const purchase of purchases) {
      const supplierId = Number(purchase.supplier_id);
      if (!supplierId) continue;
      const entry = stats.get(supplierId) || {
        count: 0,
        receivedCount: 0,
        totalAmount: 0,
        recentOrders: [],
      };
      entry.count += 1;
      if (String(purchase.status || "").toLowerCase() === "received") {
        entry.receivedCount += 1;
      }
      entry.totalAmount += Number(purchase.total_amount) || 0;
      if (entry.recentOrders.length < 5) {
        entry.recentOrders.push(purchase);
      }
      stats.set(supplierId, entry);
    }
    return stats;
  }, [purchases]);

  const summary = useMemo(() => {
    const now = dayjs();
    const currentMonthKey = now.format("YYYY-MM");
    const monthLabel = now.format("MMM YYYY");

    const addedThisMonth = state.list.filter(
      (supplier) =>
        supplier.create_at && dayjs(supplier.create_at).format("YYYY-MM") === currentMonthKey
    ).length;

    const monthlyPurchases = purchases.filter(
      (purchase) =>
        purchase.create_at && dayjs(purchase.create_at).format("YYYY-MM") === currentMonthKey
    );
    const sourcePurchases = monthlyPurchases.length ? monthlyPurchases : purchases;
    const totalPurchasesAmount = sourcePurchases.reduce(
      (sum, purchase) => sum + (Number(purchase.total_amount) || 0),
      0
    );

    const totalOrders = purchases.length;
    const receivedOrders = purchases.filter(
      (purchase) => String(purchase.status || "").toLowerCase() === "received"
    ).length;
    const deliveryRate = totalOrders
      ? Number(((receivedOrders / totalOrders) * 100).toFixed(1))
      : state.list.length
      ? 100
      : 0;

    const ratingLabel =
      deliveryRate >= 90
        ? "A+ Excellent"
        : deliveryRate >= 75
        ? "A Good"
        : "B+ Fair";

    return {
      totalSuppliers: state.list.length,
      addedThisMonth,
      totalPurchasesAmount,
      procurementLabel: monthlyPurchases.length
        ? `${monthLabel} Procurement`
        : "Total Procurement",
      totalOrders,
      deliveryRate,
      ratingLabel,
    };
  }, [state.list, purchases]);

  const filteredSuppliers = useMemo(() => {
    const query = searchText.trim().toLowerCase();
    const result = state.list.filter((supplier) => {
      const displayName = getDisplayName(supplier);
      const matchesSearch =
        !query ||
        [
          displayName,
          supplier.name,
          supplier.code,
          supplier.tel,
          supplier.email,
          supplier.address,
          supplier.website,
        ].some((value) => String(value ?? "").toLowerCase().includes(query));

      const orderCount = orderStatsBySupplier.get(Number(supplier.id))?.count ?? 0;
      const matchesFilter =
        statusFilter === "all" ||
        (statusFilter === "with_orders" && orderCount > 0) ||
        (statusFilter === "no_orders" && orderCount === 0);

      return matchesSearch && matchesFilter;
    });

    if (sortBy === "name") {
      return [...result].sort((a, b) =>
        getDisplayName(a).localeCompare(getDisplayName(b))
      );
    }
    if (sortBy === "orders") {
      return [...result].sort(
        (a, b) =>
          (orderStatsBySupplier.get(Number(b.id))?.count ?? 0) -
          (orderStatsBySupplier.get(Number(a.id))?.count ?? 0)
      );
    }
    if (sortBy === "newest") {
      return [...result].sort((a, b) => {
        const timeDiff = dayjs(b.create_at).valueOf() - dayjs(a.create_at).valueOf();
        if (!Number.isNaN(timeDiff) && timeDiff !== 0) return timeDiff;
        return Number(b.id || 0) - Number(a.id || 0);
      });
    }
    return result;
  }, [state.list, searchText, statusFilter, sortBy, orderStatsBySupplier]);

  const { withOrdersCount, noOrdersCount } = useMemo(() => {
    let withOrders = 0;
    let noOrders = 0;
    for (const supplier of state.list) {
      const count = orderStatsBySupplier.get(Number(supplier.id))?.count ?? 0;
      if (count > 0) withOrders += 1;
      else noOrders += 1;
    }
    return { withOrdersCount: withOrders, noOrdersCount: noOrders };
  }, [state.list, orderStatsBySupplier]);

  const statusFilterOptions = [
    {
      value: "all",
      label: "Filter: All",
      badge: `${state.list.length}`,
      tone: "all",
      icon: <MdApps aria-hidden="true" />,
    },
    {
      value: "with_orders",
      label: "Filter: With Orders",
      badge: `${withOrdersCount}`,
      tone: "with-orders",
      icon: <MdShoppingCart aria-hidden="true" />,
    },
    {
      value: "no_orders",
      label: "Filter: No Orders",
      badge: `${noOrdersCount}`,
      tone: "no-orders",
      icon: <MdHourglassEmpty aria-hidden="true" />,
    },
  ];

  const sortOptions = [
    {
      value: "latest",
      label: "Group by: Latest",
      badge: null,
      tone: "latest",
      triggerTone: "newest",
      icon: <MdAccessTime aria-hidden="true" />,
    },
    {
      value: "name",
      label: "Group by: Name A-Z",
      badge: "A → Z",
      tone: "name",
      icon: <SortAscendingOutlined aria-hidden="true" />,
    },
    {
      value: "orders",
      label: "Group by: Most Orders",
      badge: "Popular",
      tone: "orders",
      icon: <MdShoppingCart aria-hidden="true" />,
    },
    {
      value: "newest",
      label: "Group by: Newest",
      badge: "Recent",
      tone: "newest",
      icon: <MdCalendarToday aria-hidden="true" />,
    },
  ];

  const selectedStatusOption =
    statusFilterOptions.find((option) => option.value === statusFilter) ||
    statusFilterOptions[0];
  const selectedSortOption =
    sortOptions.find((option) => option.value === sortBy) || sortOptions[0];

  const totalPages = Math.max(
    1,
    Math.ceil(filteredSuppliers.length / pagination.pageSize)
  );
  const currentPage = Math.min(pagination.current, totalPages);
  const pagedSuppliers = useMemo(() => {
    const start = (currentPage - 1) * pagination.pageSize;
    return filteredSuppliers.slice(start, start + pagination.pageSize);
  }, [filteredSuppliers, currentPage, pagination.pageSize]);

  const exportToExcel = () => {
    if (!filteredSuppliers.length) {
      message.warning("No suppliers to export.");
      return;
    }

    const headers = [
      "No.",
      "Supplier Name",
      "Code",
      "Tel / Phone",
      "Email",
      "Address",
      "Website",
      "Total Orders",
      "Created At",
    ];
    const data = filteredSuppliers.map((supplier, index) => ({
      "No.": index + 1,
      "Supplier Name": getDisplayName(supplier),
      Code: supplier.code || "",
      "Tel / Phone": supplier.tel || "",
      Email: supplier.email || "",
      Address: supplier.address || "",
      Website: supplier.website || "",
      "Total Orders": orderStatsBySupplier.get(Number(supplier.id))?.count ?? 0,
      "Created At": formatDateTime(supplier.create_at),
    }));

    const ws = XLSX.utils.json_to_sheet(data, { header: headers });
    ws["!cols"] = [
      { wch: 7 },
      { wch: 26 },
      { wch: 12 },
      { wch: 16 },
      { wch: 24 },
      { wch: 24 },
      { wch: 22 },
      { wch: 14 },
      { wch: 24 },
    ];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Suppliers");

    const excelBuffer = XLSX.write(wb, { bookType: "xlsx", type: "array" });
    saveAs(
      new Blob([excelBuffer], {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      }),
      "Suppliers.xlsx"
    );
    message.success("Suppliers Excel exported successfully.");
  };

  const exportToPdf = () => {
    if (!filteredSuppliers.length) {
      message.warning("No suppliers to export.");
      return;
    }

    const doc = new jsPDF({ orientation: "landscape", unit: "pt", format: "a4" });
    doc.setFontSize(16);
    doc.text("Suppliers Directory", 40, 40);
    doc.setFontSize(9);
    doc.text(`Exported: ${new Date().toLocaleString()}`, 40, 56);

    autoTable(doc, {
      startY: 72,
      head: [[
        "No.",
        "Supplier Name",
        "Code",
        "Tel / Phone",
        "Email",
        "Address",
        "Website",
        "Orders",
        "Created At",
      ]],
      body: filteredSuppliers.map((supplier, index) => [
        index + 1,
        getDisplayName(supplier),
        supplier.code || "—",
        supplier.tel || "—",
        supplier.email || "—",
        supplier.address || "—",
        supplier.website || "—",
        orderStatsBySupplier.get(Number(supplier.id))?.count ?? 0,
        formatDateTime(supplier.create_at),
      ]),
      styles: { fontSize: 8.5, cellPadding: 5, overflow: "linebreak" },
      headStyles: { fillColor: [25, 135, 84], textColor: 255 },
      alternateRowStyles: { fillColor: [245, 247, 249] },
      margin: { left: 40, right: 40 },
    });

    doc.save("Suppliers.pdf");
    message.success("Suppliers PDF exported successfully.");
  };

  const rangeStart = filteredSuppliers.length
    ? (currentPage - 1) * pagination.pageSize + 1
    : 0;
  const rangeEnd = Math.min(
    currentPage * pagination.pageSize,
    filteredSuppliers.length
  );

  const ringRadius = 19;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringDashOffset =
    ringCircumference * (1 - Math.min(100, Math.max(0, summary.deliveryRate)) / 100);

  const selectedProfileStats = profileSupplier
    ? orderStatsBySupplier.get(Number(profileSupplier.id)) || {
        count: 0,
        receivedCount: 0,
        totalAmount: 0,
        recentOrders: [],
      }
    : null;

  return (
    <MainPage>
      <div className="supplier-page">
        <section className="supplier-hero-band" aria-label="Suppliers header">
          <div className="supplier-hero-top">
            <div className="supplier-hero-title-group">
              <div className="supplier-hero-title-row">
                <h1 className="supplier-hero-title">Suppliers</h1>
                <span className="supplier-hero-pill">
                  <span className="supplier-hero-dot" />
                  {summary.totalSuppliers} Active Suppliers
                </span>
              </div>
              <span className="supplier-hero-sync">
                <span className="supplier-hero-dot" /> Live • Synced
              </span>
            </div>

            <div className="supplier-hero-controls">
              <Input
                allowClear
                prefix={<MdSearch aria-hidden="true" />}
                placeholder="Search suppliers, code, email..."
                value={searchText}
                onChange={(event) => {
                  setSearchText(event.target.value);
                  setPagination((prev) => ({ ...prev, current: 1 }));
                }}
                className="supplier-hero-search"
              />
              <Select
                value={statusFilter}
                onChange={(value) => {
                  setStatusFilter(value);
                  setPagination((prev) => ({ ...prev, current: 1 }));
                }}
                className="supplier-hero-select"
                aria-label="Filter suppliers"
                options={[
                  { label: "Filter by: All Suppliers", value: "all" },
                  { label: "Filter by: With Orders", value: "with_orders" },
                  { label: "Filter by: No Orders", value: "no_orders" },
                ]}
              />
            </div>
          </div>
        </section>

        <section className="supplier-kpi-grid" aria-label="Supplier overview">
          <article className="supplier-kpi-card supplier-kpi-blue">
            <div className="supplier-kpi-top">
              <span className="supplier-kpi-label">Active Suppliers</span>
              <div className="supplier-kpi-avatars" aria-hidden="true">
                {(state.list.length ? state.list.slice(0, 3) : [{ name: "VT" }, { name: "AB" }]).map(
                  (supplier, idx) => (
                    <span key={supplier.id ?? idx} className="supplier-kpi-mini-avatar">
                      {getInitials(getDisplayName(supplier))}
                    </span>
                  )
                )}
              </div>
            </div>
            <div className="supplier-kpi-body">
              <div>
                <div className="supplier-kpi-value">{summary.totalSuppliers}</div>
                <div className="supplier-kpi-sub">
                  {summary.addedThisMonth > 0
                    ? `+${summary.addedThisMonth} added this month`
                    : "Verified directory"}
                </div>
              </div>
              {/* <svg className="supplier-kpi-sparkline" viewBox="0 0 96 34" aria-hidden="true">
                <path d="M2 28 C16 24 22 14 36 18 S54 27 68 15 S82 20 94 6" />
              </svg> */}
            </div>
          </article>

          <article className="supplier-kpi-card supplier-kpi-green">
            <div className="supplier-kpi-top">
              <span className="supplier-kpi-label">Total Purchases</span>
              <span className="supplier-kpi-pill">
                <MdTrendingUp aria-hidden="true" /> {summary.totalOrders} POs
              </span>
            </div>
            <div className="supplier-kpi-body">
              <div>
                <div className="supplier-kpi-value">
                  {formatCurrency(summary.totalPurchasesAmount)}
                </div>
                <div className="supplier-kpi-sub">{summary.procurementLabel}</div>
              </div>
              {/* <svg className="supplier-kpi-sparkline" viewBox="0 0 96 34" aria-hidden="true">
                <path d="M2 27 C16 25 26 13 40 19 S58 26 72 13 S84 18 94 5" />
              </svg> */}
            </div>
          </article>

          <article className="supplier-kpi-card supplier-kpi-teal">
            <div className="supplier-kpi-top">
              <span className="supplier-kpi-label">Order Status</span>
            </div>
            <div className="supplier-kpi-body">
              <div>
                <div className="supplier-kpi-value">{summary.totalOrders} Orders</div>
                <div className="supplier-kpi-sub">
                  {summary.deliveryRate}% Received Delivery
                </div>
              </div>
              <div className="supplier-kpi-ring" aria-hidden="true">
                <svg viewBox="0 0 48 48">
                  <circle className="supplier-kpi-ring-track" cx="24" cy="24" r={ringRadius} />
                  <circle
                    className="supplier-kpi-ring-fill"
                    cx="24"
                    cy="24"
                    r={ringRadius}
                    strokeDasharray={ringCircumference}
                    strokeDashoffset={ringDashOffset}
                  />
                </svg>
                <span className="supplier-kpi-ring-text">{summary.deliveryRate}%</span>
              </div>
            </div>
          </article>

          <article className="supplier-kpi-card supplier-kpi-amber">
            <div className="supplier-kpi-top">
              <span className="supplier-kpi-label">Performance Rating</span>
            </div>
            <div className="supplier-kpi-body">
              <div>
                <div className="supplier-kpi-value">{summary.ratingLabel}</div>
                <div className="supplier-kpi-sub">
                  {summary.totalSuppliers} Top Rated Vendors
                </div>
              </div>
              <span className="supplier-kpi-medal" aria-hidden="true">
                {summary.ratingLabel.split(" ")[0]}
              </span>
            </div>
          </article>
        </section>

        <section className="supplier-toolbar" aria-label="Supplier controls">
          <div className="supplier-filter-controls">
            <Input
              allowClear
              prefix={<MdSearch aria-hidden="true" />}
              placeholder="Search suppliers..."
              value={searchText}
              onChange={(event) => {
                setSearchText(event.target.value);
                setPagination((prev) => ({ ...prev, current: 1 }));
              }}
              className="supplier-search"
            />
            <div className="supplier-rich-filter-wrap" ref={statusPickerRef}>
              <button
                type="button"
                className={`supplier-rich-trigger ${statusPickerOpen ? "is-open" : ""}`}
                aria-haspopup="listbox"
                aria-expanded={statusPickerOpen}
                aria-label="Filter status"
                onClick={() => {
                  setSortPickerOpen(false);
                  setExportMenuOpen(false);
                  setStatusPickerOpen((open) => !open);
                }}
              >
                <span className={`supplier-rich-trigger-ico tone-${selectedStatusOption.tone}`}>
                  {selectedStatusOption.icon}
                </span>
                <span className="supplier-rich-trigger-text">
                  {selectedStatusOption.label}
                </span>
                <DownOutlined
                  className={`supplier-rich-arrow ${statusPickerOpen ? "is-open" : ""}`}
                />
              </button>

              {statusPickerOpen && (
                <div
                  className="supplier-rich-dropdown"
                  role="listbox"
                  aria-label="Filter suppliers"
                >
                  <div className="supplier-rich-kicker">FILTER BY ORDERS</div>
                  <div className="supplier-rich-list">
                    {statusFilterOptions.map((option) => {
                      const isActive = option.value === statusFilter;
                      return (
                        <button
                          key={option.value}
                          type="button"
                          role="option"
                          aria-selected={isActive}
                          className={`supplier-rich-option ${isActive ? "is-active" : ""}`}
                          onClick={() => {
                            setStatusFilter(option.value);
                            setPagination((prev) => ({ ...prev, current: 1 }));
                            setStatusPickerOpen(false);
                          }}
                        >
                          <span className={`supplier-rich-ico tone-${option.tone}`}>
                            {option.icon}
                          </span>
                          <span className="supplier-rich-name">{option.label}</span>
                          {option.badge !== null && !isActive && (
                            <span className={`supplier-rich-pill tone-${option.tone}`}>
                              {option.badge}
                            </span>
                          )}
                          {isActive && (
                            <CheckOutlined className="supplier-rich-check" />
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            <div className="supplier-rich-filter-wrap" ref={sortPickerRef}>
              <button
                type="button"
                className={`supplier-rich-trigger ${sortPickerOpen ? "is-open" : ""}`}
                aria-haspopup="listbox"
                aria-expanded={sortPickerOpen}
                aria-label="Sort suppliers"
                onClick={() => {
                  setStatusPickerOpen(false);
                  setExportMenuOpen(false);
                  setSortPickerOpen((open) => !open);
                }}
              >
                <span
                  className={`supplier-rich-trigger-ico tone-${
                    selectedSortOption.triggerTone || selectedSortOption.tone
                  }`}
                >
                  {selectedSortOption.icon}
                </span>
                <span className="supplier-rich-trigger-text">
                  {selectedSortOption.label}
                </span>
                <DownOutlined
                  className={`supplier-rich-arrow ${sortPickerOpen ? "is-open" : ""}`}
                />
              </button>

              {sortPickerOpen && (
                <div
                  className="supplier-rich-dropdown"
                  role="listbox"
                  aria-label="Group suppliers by"
                >
                  <div className="supplier-rich-kicker">GROUP BY</div>
                  <div className="supplier-rich-list">
                    {sortOptions.map((option) => {
                      const isActive = option.value === sortBy;
                      return (
                        <button
                          key={option.value}
                          type="button"
                          role="option"
                          aria-selected={isActive}
                          className={`supplier-rich-option ${isActive ? "is-active" : ""}`}
                          onClick={() => {
                            setSortBy(option.value);
                            setPagination((prev) => ({ ...prev, current: 1 }));
                            setSortPickerOpen(false);
                          }}
                        >
                          <span className={`supplier-rich-ico tone-${option.tone}`}>
                            {option.icon}
                          </span>
                          <span className="supplier-rich-name">{option.label}</span>
                          {option.badge && (
                            <span className={`supplier-rich-pill tone-${option.tone}`}>
                              {option.badge}
                            </span>
                          )}
                          {isActive && (
                            <CheckOutlined className="supplier-rich-check" />
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </div>

          <div className="supplier-action-controls">
            <div className="supplier-export-wrap" ref={exportMenuRef}>
              <button
                type="button"
                className={`supplier-export-trigger ${exportMenuOpen ? "is-open" : ""}`}
                aria-haspopup="menu"
                aria-expanded={exportMenuOpen}
                onClick={() => setExportMenuOpen((open) => !open)}
              >
                <DownloadOutlined style={{ fontSize: 15 }} aria-hidden="true" />
                <span>Export Data</span>
                <DownOutlined
                  style={{ fontSize: 11 }}
                  className={`supplier-export-chevron ${exportMenuOpen ? "is-open" : ""}`}
                  aria-hidden="true"
                />
              </button>

              {exportMenuOpen && (
                <div className="supplier-export-menu" role="menu" aria-label="Export suppliers">
                  <button
                    type="button"
                    role="menuitem"
                    className="supplier-export-option"
                    onClick={() => {
                      setExportMenuOpen(false);
                      exportToExcel();
                    }}
                  >
                    <span className="supplier-export-ico is-excel" aria-hidden="true">
                      <MdTableView />
                    </span>
                    <span className="supplier-export-option-text">
                      <strong>Export as Excel</strong>
                      <small>Spreadsheet format (.xlsx)</small>
                    </span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    className="supplier-export-option"
                    onClick={() => {
                      setExportMenuOpen(false);
                      exportToPdf();
                    }}
                  >
                    <span className="supplier-export-ico is-pdf" aria-hidden="true">
                      <MdPictureAsPdf />
                    </span>
                    <span className="supplier-export-option-text">
                      <strong>Export as PDF</strong>
                      <small>Printable document (.pdf)</small>
                    </span>
                  </button>
                </div>
              )}
            </div>
            <Button
              className="supplier-add-button"
              type="primary"
              icon={<MdAdd />}
              onClick={openNewModal}
            >
              Add Supplier
            </Button>
          </div>
        </section>

        {state.loading ? (
          <div className="supplier-empty-card">
            <Spin size="large" />
            <span>Loading suppliers...</span>
          </div>
        ) : pagedSuppliers.length ? (
          <section className="supplier-cards-grid" aria-label="Suppliers directory">
            {pagedSuppliers.map((supplier, index) => {
              const displayName = getDisplayName(supplier);
              const initials = getInitials(displayName);
              const avatarTone = avatarToneClasses[index % avatarToneClasses.length];
              const stats = orderStatsBySupplier.get(Number(supplier.id));
              const websiteHref = getWebsiteHref(supplier.website);

              return (
                <article className="supplier-card" key={supplier.id}>
                  <div className="supplier-card-header">
                    <div className="supplier-card-identity">
                      <span className={`supplier-avatar ${avatarTone}`} aria-hidden="true">
                        {initials}
                      </span>
                      <div className="supplier-card-title-wrap">
                        <h2 className="supplier-card-name" title={displayName}>
                          {displayName}
                        </h2>
                        <span className="supplier-code-badge">
                          {supplier.code || `SUP-${supplier.id}`}
                        </span>
                      </div>
                    </div>
                    <span className="supplier-active-badge">
                      <span className="supplier-active-dot" /> Active
                    </span>
                  </div>

                  <div className="supplier-card-details">
                    <div className="supplier-detail-item">
                      <span className="supplier-detail-icon">
                        <MdPhone aria-hidden="true" />
                      </span>
                      <div className="supplier-detail-text">
                        <span className="supplier-detail-label">Tel / Phone</span>
                        <span className="supplier-detail-value">{supplier.tel || "—"}</span>
                      </div>
                    </div>

                    <div className="supplier-detail-item">
                      <span className="supplier-detail-icon">
                        <MdMailOutline aria-hidden="true" />
                      </span>
                      <div className="supplier-detail-text">
                        <span className="supplier-detail-label">Email</span>
                        <span className="supplier-detail-value" title={supplier.email || ""}>
                          {supplier.email || "—"}
                        </span>
                      </div>
                    </div>

                    <div className="supplier-detail-item">
                      <span className="supplier-detail-icon">
                        <MdLocationOn aria-hidden="true" />
                      </span>
                      <div className="supplier-detail-text">
                        <span className="supplier-detail-label">Address</span>
                        <span className="supplier-detail-value" title={supplier.address || ""}>
                          {supplier.address || "—"}
                        </span>
                      </div>
                    </div>

                    <div className="supplier-detail-item">
                      <span className="supplier-detail-icon">
                        <MdLanguage aria-hidden="true" />
                      </span>
                      <div className="supplier-detail-text">
                        <span className="supplier-detail-label">Website</span>
                        {websiteHref ? (
                          <a
                            className="supplier-detail-link"
                            href={websiteHref}
                            target="_blank"
                            rel="noopener noreferrer"
                            title={supplier.website}
                          >
                            {supplier.website}
                          </a>
                        ) : (
                          <span className="supplier-detail-value">
                            {supplier.website || "—"}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="supplier-card-footer">
                    <div className="supplier-card-stats">
                      <div className="supplier-stat-block">
                        <span className="supplier-stat-label">Created At</span>
                        <span className="supplier-stat-value">
                          {formatDateTime(supplier.create_at)}
                        </span>
                      </div>
                      <div className="supplier-stat-block">
                        <span className="supplier-stat-label">Total orders</span>
                        <span className="supplier-stat-value">{stats?.count ?? 0}</span>
                      </div>
                    </div>

                    <div className="supplier-card-actions">
                      <Button
                        className="supplier-edit-button"
                        icon={<MdEdit />}
                        onClick={() => editSupplier(supplier)}
                      >
                        Edit
                      </Button>
                      <Button
                        className="supplier-delete-button"
                        icon={<MdDelete />}
                        onClick={() => deleteSupplier(supplier)}
                      >
                        Delete
                      </Button>
                      <Button
                        className="supplier-profile-button"
                        onClick={() => setProfileSupplier(supplier)}
                      >
                        View Profile
                      </Button>
                    </div>
                  </div>
                </article>
              );
            })}
          </section>
        ) : (
          <div className="supplier-empty-card">
            <strong>No suppliers found</strong>
            <span>Try adjusting your search or add a new supplier.</span>
          </div>
        )}

        <div className="supplier-pagination-bar">
          <span>
            {filteredSuppliers.length
              ? `Showing ${rangeStart}–${rangeEnd} of ${filteredSuppliers.length} suppliers • Page ${currentPage} of ${totalPages}`
              : "0 suppliers"}
          </span>
          <Pagination
            current={currentPage}
            pageSize={pagination.pageSize}
            total={filteredSuppliers.length}
            showSizeChanger={false}
            onChange={(page, pageSize) => setPagination({ current: page, pageSize })}
          />
        </div>
      </div>

      <Modal
        className="supplier-form-modal"
        title={null}
        open={state.visible}
        onCancel={closeModal}
        footer={null}
        width={660}
        centered
        closeIcon={<MdClose />}
        forceRender
      >
        <div className="supplier-modal-head">
          <div className="supplier-modal-badge">
            <MdLocalShipping />
          </div>
          <div className="supplier-modal-title-wrap">
            <h3>{editingSupplierId === null ? "New Supplier" : "Edit Supplier"}</h3>
            <p>Add a new vendor or supplier to manage supply chain, contracts, and contact details.</p>
          </div>
        </div>

        <Form form={form} layout="vertical" onFinish={saveSupplier} className="supplier-modal-form">
          <Row gutter={[16, 4]}>
            <Col xs={24} md={12}>
              <div className="supplier-label-wrap">
                <span className="supplier-required-hint">Required</span>
              </div>
              <Form.Item
                name="name"
                label="Supplier Name"
                rules={[{ required: true, message: "Please enter a supplier name." }]}
              >
                <Input
                  prefix={<MdBusiness className="supplier-input-ico" />}
                  placeholder="Enter supplier name (e.g., Vietnam Tech Supply)"
                  maxLength={120}
                />
              </Form.Item>
            </Col>
            <Col xs={24} md={12}>
              <Form.Item name="code" label="Supplier Code">
                <Input
                  prefix={<MdLabelOutline className="supplier-input-ico" />}
                  placeholder="Enter supplier code (e.g., VN-105)"
                  maxLength={18}
                />
              </Form.Item>
            </Col>
            <Col xs={24} md={12}>
              <Form.Item name="tel" label="Tel / Phone Number">
                <Input
                  prefix={<MdPhone className="supplier-input-ico" />}
                  placeholder="Enter phone number (e.g., +855 96 240 3955)"
                  maxLength={18}
                />
              </Form.Item>
            </Col>
            <Col xs={24} md={12}>
              <Form.Item
                name="email"
                label="Email Address"
                rules={[
                  { type: "email", message: "Please enter a valid Gmail address." },
                  {
                    validator: (_, value) =>
                      !value || isGmailAddress(value)
                        ? Promise.resolve()
                        : Promise.reject(new Error("Email must end with @gmail.com.")),
                  },
                ]}
              >
                <Input
                  prefix={<MdMailOutline className="supplier-input-ico" />}
                  placeholder="supplier@gmail.com"
                  maxLength={120}
                />
              </Form.Item>
            </Col>
            <Col xs={24} md={12}>
              <Form.Item name="website" label="Website URL">
                <Input
                  prefix={<MdLink className="supplier-input-ico" />}
                  placeholder="https://vietnamtechsupply.com"
                  maxLength={120}
                />
              </Form.Item>
            </Col>
            <Col xs={24} md={12}>
              <Form.Item name="address" label="Supplier Address">
                <Input
                  prefix={<MdLocationOn className="supplier-input-ico" />}
                  placeholder="Enter supplier address (e.g., #24 St. 25, Hanoi)"
                />
              </Form.Item>
            </Col>
            <Col span={24}>
              <Form.Item name="note" label="Additional Notes">
                <div className="supplier-textarea-wrap">
                  <MdDescription className="supplier-textarea-ico" />
                  <Input.TextArea
                    placeholder="Enter any additional notes, payment terms, or contract details..."
                    rows={3}
                    maxLength={250}
                    showCount
                  />
                </div>
              </Form.Item>
            </Col>
          </Row>

          <div className="supplier-modal-footer">
            <Button className="supplier-modal-cancel" onClick={closeModal}>
              Cancel
            </Button>
            <Button
              className="supplier-modal-submit"
              type="primary"
              htmlType="submit"
              icon={<MdAdd />}
              loading={state.loading}
            >
              {editingSupplierId === null ? "Save Supplier" : "Update Supplier"}
            </Button>
          </div>
        </Form>
      </Modal>

      <Modal
        className="supplier-profile-modal"
        title="Supplier Profile"
        open={Boolean(profileSupplier)}
        onCancel={() => setProfileSupplier(null)}
        footer={[
          <Button key="close" onClick={() => setProfileSupplier(null)}>
            Close
          </Button>,
          profileSupplier && (
            <Button
              key="edit"
              type="primary"
              className="supplier-primary-button"
              onClick={() => {
                const target = profileSupplier;
                setProfileSupplier(null);
                editSupplier(target);
              }}
            >
              Edit Supplier
            </Button>
          ),
        ]}
        width={620}
      >
        {profileSupplier && (
          <div>
            <div className="supplier-profile-modal-head">
              <span className="supplier-avatar supplier-avatar-blue" aria-hidden="true">
                {getInitials(getDisplayName(profileSupplier))}
              </span>
              <div>
                <h3 className="supplier-card-name">{getDisplayName(profileSupplier)}</h3>
                <span className="supplier-code-badge">
                  {profileSupplier.code || `SUP-${profileSupplier.id}`}
                </span>
              </div>
            </div>

            <div className="supplier-profile-summary">
              <div className="supplier-profile-metric">
                <span>Total Orders</span>
                <strong>{selectedProfileStats?.count ?? 0}</strong>
              </div>
              <div className="supplier-profile-metric">
                <span>Received Orders</span>
                <strong>{selectedProfileStats?.receivedCount ?? 0}</strong>
              </div>
              <div className="supplier-profile-metric">
                <span>Total Purchases</span>
                <strong>{formatCurrency(selectedProfileStats?.totalAmount ?? 0)}</strong>
              </div>
            </div>

            <div className="supplier-profile-details">
              <div>
                <span>Tel / Phone</span>
                <strong>{profileSupplier.tel || "—"}</strong>
              </div>
              <div>
                <span>Email</span>
                <strong>{profileSupplier.email || "—"}</strong>
              </div>
              <div>
                <span>Address</span>
                <strong>{profileSupplier.address || "—"}</strong>
              </div>
              <div>
                <span>Website</span>
                <strong>{profileSupplier.website || "—"}</strong>
              </div>
              <div>
                <span>Created By</span>
                <strong>{profileSupplier.create_by || "—"}</strong>
              </div>
              <div>
                <span>Created At</span>
                <strong>{formatDateTime(profileSupplier.create_at)}</strong>
              </div>
            </div>

            {profileSupplier.note && (
              <div>
                <span className="supplier-detail-label">Note</span>
                <p style={{ margin: "4px 0 0", color: "#334155" }}>
                  {profileSupplier.note}
                </p>
              </div>
            )}
          </div>
        )}
      </Modal>
    </MainPage>
  );
}

export default SupplierPage;
