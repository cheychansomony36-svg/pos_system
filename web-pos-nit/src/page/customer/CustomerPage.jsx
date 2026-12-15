import { useEffect, useMemo, useState } from "react";
import {
  Button,
  Col,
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
} from "antd";
import {
  MdAdd,
  MdCheck,
  MdDelete,
  MdDownload,
  MdEdit,
  MdEmail,
  MdFilterAlt,
  MdGroups,
  MdLocationOn,
  MdPersonAdd,
  MdPhone,
  MdPictureAsPdf,
  MdStar,
  MdTrendingUp,
  MdVisibility,
} from "react-icons/md";
import dayjs from "dayjs";
import * as XLSX from "xlsx";
import { saveAs } from "file-saver";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import MainPage from "../../component/layout/MainPage";
import { configStore } from "../../store/configStore";
import { isGmailAddress, request } from "../../util/helper";
import "./CustomerPage.css";

const DEFAULT_PAGE_SIZE = 6;

const AVATAR_PALETTE = [
  "#2563eb",
  "#8b5cf6",
  "#4f46e5",
  "#0891b2",
  "#ec4899",
  "#f59e0b",
  "#10b981",
  "#6366f1",
];

const toDateKey = (date) => [
  date.getFullYear(),
  String(date.getMonth() + 1).padStart(2, "0"),
  String(date.getDate()).padStart(2, "0"),
].join("-");

const parseDateKey = (value) => {
  const [year, month, day] = value.split("-").map(Number);
  return new Date(year, month - 1, day);
};

const shiftDate = (value, days) => {
  const date = parseDateKey(value);
  date.setDate(date.getDate() + days);
  return toDateKey(date);
};

const getDateKey = (value) => {
  const match = String(value ?? "").match(/^(\d{4}-\d{2}-\d{2})/);
  if (match) return match[1];
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "" : toDateKey(date);
};

const getToday = () => toDateKey(new Date());

const getWeekStart = (dateKey) => {
  const date = parseDateKey(dateKey);
  const daysSinceMonday = (date.getDay() + 6) % 7;
  date.setDate(date.getDate() - daysSinceMonday);
  return toDateKey(date);
};

const getPercentChange = (current, previous) =>
  previous > 0 ? ((current - previous) / previous) * 100 : null;

const getInitials = (value) => {
  const parts = String(value || "").trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "?";
  return (parts.length > 1
    ? `${parts[0][0]}${parts[parts.length - 1][0]}`
    : parts[0].slice(0, 2)
  ).toUpperCase();
};

const formatCustomerCode = (id) => `#CUST-${String(id ?? 0).padStart(3, "0")}`;

const formatGenderLabel = (gender) => {
  if (Number(gender) === 1) return "Male";
  if (Number(gender) === 0) return "Female";
  return "N/A";
};

const getCategoryMeta = (rawCategory) => {
  const code = String(rawCategory || "").trim().toUpperCase();
  if (code === "VIP") return { label: "VIP", className: "cust-cat-pill--vip", group: "VIP" };
  if (code === "RICE") return { label: "RICE", className: "cust-cat-pill--rice", group: "RICE" };
  return {
    label: code || "NORMAL",
    className: "cust-cat-pill--normal",
    group: "Retail",
  };
};

const formatDiscountSummary = (customer) => {
  const type = String(customer.discount_type ?? "none").toLowerCase();
  const value = Number(customer.discount_value) || 0;
  if (type === "percentage" && value > 0) {
    return { active: true, text: `[ ${value.toFixed(2)}% DISCOUNT ]` };
  }
  if (type === "fixed" && value > 0) {
    return { active: true, text: `[ $${value.toFixed(2)} DISCOUNT ]` };
  }
  return { active: false, text: "[ No Discount ]" };
};

const fetchCustomers = async () => {
  const res = await request("customer", "get");
  if (res === false || res?.error) {
    message.error(res?.error || "Could not load customers.");
    return null;
  }
  if (!Array.isArray(res?.list)) {
    message.error("The customer list response is invalid.");
    return null;
  }
  return res.list;
};

const fetchBuyerOrders = async () => {
  const today = getToday();
  const response = await request("order", "GET", {
    start_date: shiftDate(today, -59),
    end_date: today,
  });
  if (!response || response.error || !Array.isArray(response.list)) {
    message.error(response?.error || "Could not load active buyer statistics.");
    return null;
  }
  return response.list;
};

const customerTypeOptions = ["VIP", "RICE", "NORMAL"].map((type) => ({
  value: type,
  label: type,
}));

function WhiteSparkline({ values }) {
  const series = values.length ? values : [0, 0];
  const min = Math.min(...series, 0);
  const max = Math.max(...series, 0);
  const span = max - min || 1;
  const path = series
    .map((value, index) => {
      const x = series.length === 1 ? 3 : 3 + (index / (series.length - 1)) * 66;
      const y = 25 - ((value - min) / span) * 19;
      return `${index ? "L" : "M"}${x},${y}`;
    })
    .join(" ");

  return (
    <svg className="cust-kpi-sparkline" viewBox="0 0 72 30" aria-hidden="true">
      <path
        d={path}
        fill="none"
        stroke="rgba(255,255,255,0.92)"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function SegmentationDonut({ total, vipPct, ricePct, retailPct }) {
  const radius = 40;
  const circumference = 2 * Math.PI * radius;
  const segments = [
    { key: "VIP", pct: vipPct, color: "#7c3aed" },
    { key: "RICE", pct: ricePct, color: "#f59e0b" },
    { key: "Retail", pct: retailPct, color: "#2563eb" },
  ];

  let accumulatedOffset = 0;

  return (
    <div className="cust-donut-wrap">
      <svg viewBox="0 0 110 110" width="114" height="114" aria-hidden="true">
        <circle
          cx="55"
          cy="55"
          r={radius}
          fill="none"
          stroke="#f1f5f9"
          strokeWidth="15"
        />
        {total > 0 &&
          segments.map((seg) => {
            if (seg.pct <= 0) return null;
            const dashLen = (seg.pct / 100) * circumference;
            const dashOffset = -accumulatedOffset;
            accumulatedOffset += dashLen;
            return (
              <circle
                key={seg.key}
                cx="55"
                cy="55"
                r={radius}
                fill="none"
                stroke={seg.color}
                strokeWidth="15"
                strokeDasharray={`${dashLen} ${circumference}`}
                strokeDashoffset={dashOffset}
                transform="rotate(-90 55 55)"
              />
            );
          })}
      </svg>
      <div className="cust-donut-center">
        <span className="cust-donut-total">{total}</span>
        <span className="cust-donut-caption">Total</span>
      </div>
    </div>
  );
}

function CustomerPage() {
  const [form] = Form.useForm();
  const discountType = Form.useWatch("discount_type", form);
  const setConfig = configStore((state) => state.setConfig);

  const [customers, setCustomers] = useState([]);
  const [buyerOrders, setBuyerOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [visible, setVisible] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [viewingCustomer, setViewingCustomer] = useState(null);

  const [searchText, setSearchText] = useState("");
  const [appliedSearchText, setAppliedSearchText] = useState("");
  const [customerType, setCustomerType] = useState(null);
  const [appliedCustomerType, setAppliedCustomerType] = useState(null);
  const [discountFilter, setDiscountFilter] = useState(null);
  const [appliedDiscountFilter, setAppliedDiscountFilter] = useState(null);
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);

  useEffect(() => {
    let active = true;
    Promise.all([
      fetchCustomers(),
      request("config", "get"),
      fetchBuyerOrders(),
    ]).then(([list, configResponse, orderList]) => {
      if (!active) return;
      if (list) setCustomers(list);
      if (configResponse && !configResponse.error) {
        setConfig(configResponse);
      }
      if (orderList) {
        setBuyerOrders(orderList);
      }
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
    form.setFieldsValue({ discount_type: "none", discount_value: 0 });
    setEditingId(null);
    setVisible(true);
  };

  const editCustomer = (customer) => {
    form.setFieldsValue({
      name: customer.name,
      tel: customer.tel,
      email: customer.email,
      address: customer.address,
      gender: customer.gender ?? undefined,
      customer_category:
        String(customer.customer_category ?? "").trim().toUpperCase() || undefined,
      discount_type: customer.discount_type ?? "none",
      discount_value: Number(customer.discount_value) || 0,
      category_id: customer.category_id ?? null,
    });
    setEditingId(customer.id);
    setVisible(true);
  };

  const saveCustomer = async (values) => {
    const isEditing = editingId !== null;
    const payload = {
      ...(isEditing ? { Id: editingId } : {}),
      name: values.name?.trim(),
      tel: values.tel?.trim() || "",
      email: values.email?.trim() || "",
      address: values.address?.trim() || "",
      gender: values.gender,
      customer_category: String(values.customer_category ?? "").trim().toUpperCase(),
      discount_type: values.discount_type ?? "none",
      discount_value: values.discount_type === "none" ? 0 : (values.discount_value ?? 0),
      category_id: values.category_id ?? null,
    };

    setLoading(true);
    try {
      const res = await request("customer", isEditing ? "put" : "post", payload);
      if (!res || res === false || res.error) {
        message.error(res?.error || "Could not save customer.");
        return;
      }

      const list = await fetchCustomers();
      if (list) setCustomers(list);
      closeModal();
      message.success(
        isEditing ? "Customer updated successfully." : "Customer created successfully."
      );
    } finally {
      setLoading(false);
    }
  };

  const deleteCustomer = (customer) => {
    Modal.confirm({
      title: "Delete customer?",
      content: `Are you sure you want to delete "${customer.name}"?`,
      okText: "Delete",
      cancelText: "Cancel",
      okButtonProps: { danger: true },
      onOk: async () => {
        const res = await request("customer", "delete", { Id: customer.id });
        if (!res || res === false || res.error) {
          message.error(res?.error || "Could not delete customer.");
          return;
        }

        const list = await fetchCustomers();
        if (list) setCustomers(list);
        if (viewingCustomer?.id === customer.id) {
          setViewingCustomer(null);
        }
        message.success("Customer deleted successfully.");
      },
    });
  };

  const applyFilter = () => {
    setAppliedSearchText(searchText);
    setAppliedCustomerType(customerType);
    setAppliedDiscountFilter(discountFilter);
    setCurrentPage(1);
  };

  const resetFilters = () => {
    setSearchText("");
    setAppliedSearchText("");
    setCustomerType(null);
    setAppliedCustomerType(null);
    setDiscountFilter(null);
    setAppliedDiscountFilter(null);
    setCurrentPage(1);
  };

  const toggleDiscountQuickFilter = () => {
    const nextValue = appliedDiscountFilter === "discounted" ? null : "discounted";
    setDiscountFilter(nextValue);
    setAppliedDiscountFilter(nextValue);
    setCurrentPage(1);
  };

  const filteredCustomers = useMemo(() => {
    const searchTerm = appliedSearchText.trim().toLowerCase();
    return customers.filter((customer) => {
      const hasDiscount =
        ["percentage", "fixed"].includes(String(customer.discount_type || "none").toLowerCase()) &&
        Number(customer.discount_value) > 0;
      const discountLabel = formatDiscountSummary(customer).text.toLowerCase();
      const matchesSearch =
        !searchTerm ||
        [
          customer.name,
          customer.tel,
          customer.email,
          customer.address,
          formatCustomerCode(customer.id),
          discountLabel,
        ].some((value) => String(value ?? "").toLowerCase().includes(searchTerm));

      const matchesType =
        !appliedCustomerType ||
        String(customer.customer_category || "").toUpperCase() === appliedCustomerType;

      const matchesDiscount =
        !appliedDiscountFilter ||
        (appliedDiscountFilter === "discounted" ? hasDiscount : !hasDiscount);

      return matchesSearch && matchesType && matchesDiscount;
    });
  }, [customers, appliedSearchText, appliedCustomerType, appliedDiscountFilter]);

  const paginatedCustomers = useMemo(() => {
    const startIndex = (currentPage - 1) * pageSize;
    return filteredCustomers.slice(startIndex, startIndex + pageSize);
  }, [filteredCustomers, currentPage, pageSize]);

  const customerOrderMap = useMemo(() => {
    const map = new Map();
    buyerOrders.forEach((order) => {
      if (order.customer_id === null || order.customer_id === undefined) return;
      const key = String(order.customer_id);
      const current = map.get(key) || { count: 0, totalSpent: 0 };
      current.count += 1;
      current.totalSpent += Number(order.total_amount) || 0;
      map.set(key, current);
    });
    return map;
  }, [buyerOrders]);

  const customerStats = useMemo(() => {
    const today = getToday();
    const monthStart = `${today.slice(0, 7)}-01`;
    const previousMonthEnd = shiftDate(monthStart, -1);
    const currentBuyerStart = shiftDate(today, -29);
    const previousBuyerEnd = shiftDate(currentBuyerStart, -1);
    const previousBuyerStart = shiftDate(today, -59);
    const customerIds = new Set(filteredCustomers.map((customer) => String(customer.id)));
    const currentBuyerIds = new Set();
    const previousBuyerIds = new Set();

    buyerOrders.forEach((order) => {
      if (order.customer_id === null || order.customer_id === undefined) return;
      const orderDate = getDateKey(order.create_at);
      const customerId = String(order.customer_id);
      if (!customerIds.has(customerId)) return;
      if (orderDate >= currentBuyerStart && orderDate <= today) {
        currentBuyerIds.add(customerId);
      } else if (orderDate >= previousBuyerStart && orderDate <= previousBuyerEnd) {
        previousBuyerIds.add(customerId);
      }
    });

    const registrations = filteredCustomers.map((customer) => ({
      customer,
      date: getDateKey(customer.create_at),
    }));
    const previousTotal = registrations.filter(
      ({ date }) => date && date <= previousMonthEnd
    ).length;
    const newThisWeek = registrations.filter(
      ({ date }) => date && date >= getWeekStart(today) && date <= today
    ).length;
    const vipCustomers = registrations.filter(
      ({ customer }) => String(customer.customer_category || "").toUpperCase() === "VIP"
    );
    const activeCustomerRecords = filteredCustomers.filter((customer) =>
      currentBuyerIds.has(String(customer.id))
    );
    const activeSegments = [
      ...new Set(
        activeCustomerRecords.map((customer) => {
          const type = String(customer.customer_category || "").toUpperCase();
          if (type === "NORMAL" || !type) return "Retail";
          return type;
        })
      ),
    ];

    const weeklyStats = Array.from({ length: 6 }, (_, index) => {
      const weeksAgo = 5 - index;
      const endDate = shiftDate(today, -(weeksAgo * 7));
      const startDate = shiftDate(endDate, -6);
      const buyers = new Set();
      buyerOrders.forEach((order) => {
        const orderDate = getDateKey(order.create_at);
        const customerId = String(order.customer_id ?? "");
        if (customerIds.has(customerId) && orderDate >= startDate && orderDate <= endDate) {
          buyers.add(customerId);
        }
      });
      return {
        newCustomers: registrations.filter(
          ({ date }) => date && date >= startDate && date <= endDate
        ).length,
        totalCustomers: registrations.filter(({ date }) => date && date <= endDate).length,
        activeBuyers: buyers.size,
        vipCustomers: registrations.filter(
          ({ customer, date }) =>
            date &&
            date <= endDate &&
            String(customer.customer_category || "").toUpperCase() === "VIP"
        ).length,
      };
    });

    // Directory-wide segmentation for sidebar chart
    const totalDir = customers.length;
    const vipCount = customers.filter(
      (c) => String(c.customer_category || "").toUpperCase() === "VIP"
    ).length;
    const riceCount = customers.filter(
      (c) => String(c.customer_category || "").toUpperCase() === "RICE"
    ).length;
    const retailCount = Math.max(0, totalDir - vipCount - riceCount);

    const vipPct = totalDir ? Math.round((vipCount / totalDir) * 100) : 0;
    const ricePct = totalDir ? Math.round((riceCount / totalDir) * 100) : 0;
    const retailPct = totalDir ? Math.max(0, 100 - vipPct - ricePct) : 0;

    // Top buyer & retention rate from buyerOrders
    let topBuyer = null;
    let buyersWithOrders = 0;
    let repeatBuyers = 0;

    customerOrderMap.forEach((stats, custId) => {
      buyersWithOrders += 1;
      if (stats.count >= 2) repeatBuyers += 1;
      if (!topBuyer || stats.totalSpent > topBuyer.totalSpent) {
        const matched = customers.find((c) => String(c.id) === custId);
        if (matched) {
          topBuyer = { name: matched.name, totalSpent: stats.totalSpent };
        }
      }
    });

    const retentionRate = buyersWithOrders
      ? (repeatBuyers / buyersWithOrders) * 100
      : 0;

    return {
      totalCustomers: filteredCustomers.length,
      totalChange: getPercentChange(filteredCustomers.length, previousTotal),
      activeBuyers: currentBuyerIds.size,
      activeBuyerDetail: activeSegments.length
        ? `${activeSegments.join(" / ")} Segment`
        : "Last 30 days",
      vipCustomers: vipCustomers.length,
      vipShare: filteredCustomers.length
        ? (vipCustomers.length / filteredCustomers.length) * 100
        : 0,
      newThisWeek,
      totalSpark: weeklyStats.map((item) => item.totalCustomers),
      activeSpark: weeklyStats.map((item) => item.activeBuyers),
      vipSpark: weeklyStats.map((item) => item.vipCustomers),
      newSpark: weeklyStats.map((item) => item.newCustomers),
      segmentation: {
        total: totalDir,
        vipCount,
        riceCount,
        retailCount,
        vipPct,
        ricePct,
        retailPct,
      },
      topBuyer,
      retentionRate,
    };
  }, [customers, filteredCustomers, buyerOrders, customerOrderMap]);

  const handleExportExcel = () => {
    const rows = filteredCustomers.map((c) => ({
      Code: formatCustomerCode(c.id),
      Name: c.name || "",
      Phone: c.tel || "",
      Email: c.email || "",
      Gender: formatGenderLabel(c.gender),
      Category: getCategoryMeta(c.customer_category).label,
      Discount: formatDiscountSummary(c).text,
      Address: c.address || "",
      "Created At": c.create_at ? dayjs(c.create_at).format("YYYY-MM-DD HH:mm") : "",
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Customers");
    const buffer = XLSX.write(wb, { bookType: "xlsx", type: "array" });
    saveAs(
      new Blob([buffer], { type: "application/octet-stream" }),
      `customers_${dayjs().format("YYYYMMDD_HHmm")}.xlsx`
    );
    message.success("Exported customers to Excel.");
  };

  const handleExportPDF = () => {
    const doc = new jsPDF({ orientation: "landscape" });
    doc.setFontSize(14);
    doc.text("Customer Directory Report", 14, 15);
    doc.setFontSize(9);
    doc.text(`Generated: ${dayjs().format("YYYY-MM-DD HH:mm")} • Total: ${filteredCustomers.length}`, 14, 21);

    autoTable(doc, {
      startY: 26,
      head: [["Code", "Name", "Phone", "Email", "Type", "Discount", "Address"]],
      body: filteredCustomers.map((c) => [
        formatCustomerCode(c.id),
        c.name || "",
        c.tel || "-",
        c.email || "-",
        getCategoryMeta(c.customer_category).label,
        formatDiscountSummary(c).text,
        c.address || "-",
      ]),
      styles: { fontSize: 8.5 },
      headStyles: { fillColor: [37, 99, 235] },
    });

    doc.save(`customers_${dayjs().format("YYYYMMDD_HHmm")}.pdf`);
    message.success("Exported customers to PDF.");
  };

  const rangeStart = filteredCustomers.length ? (currentPage - 1) * pageSize + 1 : 0;
  const rangeEnd = Math.min(currentPage * pageSize, filteredCustomers.length);

  return (
    <MainPage loading={loading}>
      <div className="customer-page-shell">
        <header className="cust-header-bar">
          <div className="cust-header-title-group">
            <h1 className="cust-page-title">Customer Management</h1>
            <span className="cust-hub-pill">
              Total: {customers.length} Customers • Active Hub
            </span>
          </div>
        </header>

        <section className="cust-kpi-grid" aria-label="Customer overview">
          <article className="cust-kpi-card cust-kpi-card--green">
            <div className="cust-kpi-top">
              <span className="cust-kpi-label-wrap">
                <MdGroups size={18} />
                <span>Total Customers</span>
              </span>
              <span className="cust-kpi-icon-badge">
                <MdGroups />
              </span>
            </div>
            <div className="cust-kpi-bottom">
              <div className="cust-kpi-value-col">
                <div className="cust-kpi-value-row">
                  <span className="cust-kpi-value">{customerStats.totalCustomers}</span>
                </div>
                <span className="cust-kpi-sub-pill">
                  <MdTrendingUp size={13} />
                  {customerStats.totalChange === null
                    ? "Total Directory"
                    : `${customerStats.totalChange >= 0 ? "+" : ""}${customerStats.totalChange.toFixed(1)}% MoM`}
                </span>
              </div>
              <WhiteSparkline values={customerStats.totalSpark} />
            </div>
          </article>

          <article className="cust-kpi-card cust-kpi-card--blue">
            <div className="cust-kpi-top">
              <span className="cust-kpi-label-wrap">
                <MdTrendingUp size={18} />
                <span>Active Buyers</span>
              </span>
              <span className="cust-kpi-icon-badge">
                <MdTrendingUp />
              </span>
            </div>
            <div className="cust-kpi-bottom">
              <div className="cust-kpi-value-col">
                <div className="cust-kpi-value-row">
                  <span className="cust-kpi-value">{customerStats.activeBuyers}</span>
                </div>
                <span className="cust-kpi-sub-text">{customerStats.activeBuyerDetail}</span>
              </div>
              <WhiteSparkline values={customerStats.activeSpark} />
            </div>
          </article>

          <article className="cust-kpi-card cust-kpi-card--purple">
            <div className="cust-kpi-top">
              <span className="cust-kpi-label-wrap">
                <MdStar size={18} />
                <span>VIP Customers</span>
              </span>
              <span className="cust-kpi-icon-badge">
                <MdStar />
              </span>
            </div>
            <div className="cust-kpi-bottom">
              <div className="cust-kpi-value-col">
                <div className="cust-kpi-value-row">
                  <span className="cust-kpi-value">{customerStats.vipCustomers}</span>
                  <span className="cust-kpi-unit">Members</span>
                </div>
                <span className="cust-kpi-sub-pill">
                  {customerStats.vipShare.toFixed(0)}% of Directory
                </span>
              </div>
              <WhiteSparkline values={customerStats.vipSpark} />
            </div>
          </article>

          <article className="cust-kpi-card cust-kpi-card--teal">
            <div className="cust-kpi-top">
              <span className="cust-kpi-label-wrap">
                <MdPersonAdd size={18} />
                <span>New Registrations</span>
              </span>
              <span className="cust-kpi-icon-badge">
                <MdAdd />
              </span>
            </div>
            <div className="cust-kpi-bottom">
              <div className="cust-kpi-value-col">
                <div className="cust-kpi-value-row">
                  <span className="cust-kpi-value">{customerStats.newThisWeek}</span>
                  <span className="cust-kpi-unit">New</span>
                </div>
                <span className="cust-kpi-sub-text">This Week</span>
              </div>
              <WhiteSparkline values={customerStats.newSpark} />
            </div>
          </article>
        </section>

        <div className="cust-workspace">
          <section className="cust-main-panel">
            <div className="cust-toolbar">
              <Input
                allowClear
                className="cust-search-input"
                aria-label="Search customers"
                placeholder="Search customers by name, phone, email, address, discount..."
                value={searchText}
                onChange={(e) => setSearchText(e.target.value)}
                onPressEnter={applyFilter}
              />
              <Select
                allowClear
                className="cust-filter-select"
                placeholder="Type: All"
                value={customerType}
                onChange={(val) => {
                  const next = val ?? null;
                  setCustomerType(next);
                  setAppliedCustomerType(next);
                  setCurrentPage(1);
                }}
                options={customerTypeOptions}
              />
              <Select
                allowClear
                className="cust-filter-select"
                placeholder="Discount: All"
                value={discountFilter}
                onChange={(val) => {
                  const next = val ?? null;
                  setDiscountFilter(next);
                  setAppliedDiscountFilter(next);
                  setCurrentPage(1);
                }}
                options={[
                  { value: "discounted", label: "Has Discount" },
                  { value: "none", label: "No Discount" },
                ]}
              />
              <Button className="cust-btn-reset" onClick={resetFilters}>
                Reset
              </Button>
              <Button className="cust-btn-filter" icon={<MdFilterAlt />} onClick={applyFilter}>
                Filter
              </Button>
              <Button className="cust-btn-new" icon={<MdAdd />} onClick={openNewModal}>
                New Customer
              </Button>
            </div>

            <Spin spinning={loading}>
              <div className="cust-cards-grid">
                {paginatedCustomers.length === 0 ? (
                  <div className="cust-empty-state">
                    No customers match your current filters.
                  </div>
                ) : (
                  paginatedCustomers.map((customer, index) => {
                    const catMeta = getCategoryMeta(customer.customer_category);
                    const discountMeta = formatDiscountSummary(customer);
                    const avatarColor =
                      AVATAR_PALETTE[(Number(customer.id) || index) % AVATAR_PALETTE.length];
                    const orderInfo = customerOrderMap.get(String(customer.id));

                    return (
                      <article className="cust-card" key={customer.id}>
                        <div className="cust-card-top">
                          <div className="cust-card-identity">
                            <div className="cust-avatar-wrap">
                              <div
                                className="cust-avatar-circle"
                                style={{ backgroundColor: avatarColor }}
                              >
                                {getInitials(customer.name)}
                              </div>
                              <span className="cust-avatar-verified" title="Verified customer">
                                <MdCheck />
                              </span>
                            </div>
                            <div className="cust-name-meta">
                              <h3 className="cust-card-name" title={customer.name}>
                                {customer.name || "Unnamed"}
                              </h3>
                              <span className="cust-card-code">
                                {formatCustomerCode(customer.id)}
                              </span>
                            </div>
                          </div>

                          <div className="cust-card-badges">
                            <span className={`cust-cat-pill ${catMeta.className}`}>
                              {catMeta.label}
                            </span>
                            <span
                              className={
                                discountMeta.active
                                  ? "cust-discount-text"
                                  : "cust-discount-text--none"
                              }
                            >
                              {discountMeta.text}
                            </span>
                          </div>
                        </div>

                        <div className="cust-card-divider" />

                        <div className="cust-card-contact">
                          <div className="cust-contact-row">
                            <MdPhone className="cust-contact-icon" />
                            <span
                              className={`cust-contact-val ${!customer.tel ? "cust-contact-val--muted" : ""}`}
                            >
                              {customer.tel || "No phone"}
                            </span>
                          </div>
                          <div className="cust-contact-row">
                            <MdEmail className="cust-contact-icon" />
                            <span
                              className={`cust-contact-val ${!customer.email ? "cust-contact-val--muted" : ""}`}
                              title={customer.email || ""}
                            >
                              {customer.email || "No email"}
                            </span>
                          </div>
                          <div className="cust-contact-row">
                            <MdLocationOn className="cust-contact-icon" />
                            <span
                              className={`cust-contact-val ${!customer.address ? "cust-contact-val--muted" : ""}`}
                              title={customer.address || ""}
                            >
                              {customer.address || "No address"}
                            </span>
                          </div>
                        </div>

                        <div className="cust-card-footer">
                          <span className="cust-card-gender-meta">
                            {formatGenderLabel(customer.gender)}
                            {orderInfo ? ` • ${orderInfo.count} orders` : ""}
                          </span>
                          <div className="cust-card-actions">
                            <button
                              type="button"
                              className="cust-action-btn cust-action-btn--view"
                              title="View profile"
                              aria-label={`View ${customer.name}`}
                              onClick={() => setViewingCustomer(customer)}
                            >
                              <MdVisibility />
                            </button>
                            <button
                              type="button"
                              className="cust-action-btn cust-action-btn--edit"
                              title="Edit customer"
                              aria-label={`Edit ${customer.name}`}
                              onClick={() => editCustomer(customer)}
                            >
                              <MdEdit />
                            </button>
                            <button
                              type="button"
                              className="cust-action-btn cust-action-btn--delete"
                              title="Delete customer"
                              aria-label={`Delete ${customer.name}`}
                              onClick={() => deleteCustomer(customer)}
                            >
                              <MdDelete />
                            </button>
                          </div>
                        </div>
                      </article>
                    );
                  })
                )}
              </div>
            </Spin>

            <div className="cust-pagination-bar">
              <span className="cust-pagination-summary">
                Showing {rangeStart}–{rangeEnd} of {filteredCustomers.length} customers
              </span>
              <Pagination
                current={currentPage}
                pageSize={pageSize}
                total={filteredCustomers.length}
                showSizeChanger
                pageSizeOptions={["6", "9", "12", "20"]}
                onChange={(page, size) => {
                  setCurrentPage(page);
                  if (size !== pageSize) {
                    setPageSize(size);
                    setCurrentPage(1);
                  }
                }}
              />
            </div>
          </section>

          <aside className="cust-sidebar" aria-label="Customer analytics and actions">
            <div className="cust-side-card">
              <h2 className="cust-side-title">Customer Segmentation</h2>
              <div className="cust-donut-layout">
                <SegmentationDonut
                  total={customerStats.segmentation.total}
                  vipPct={customerStats.segmentation.vipPct}
                  ricePct={customerStats.segmentation.ricePct}
                  retailPct={customerStats.segmentation.retailPct}
                />
                <div className="cust-donut-legend">
                  <div className="cust-legend-item">
                    <span className="cust-legend-dot" style={{ background: "#7c3aed" }} />
                    <span>VIP: {customerStats.segmentation.vipPct}%</span>
                  </div>
                  <div className="cust-legend-item">
                    <span className="cust-legend-dot" style={{ background: "#f59e0b" }} />
                    <span>RICE: {customerStats.segmentation.ricePct}%</span>
                  </div>
                  <div className="cust-legend-item">
                    <span className="cust-legend-dot" style={{ background: "#2563eb" }} />
                    <span>Retail: {customerStats.segmentation.retailPct}%</span>
                  </div>
                </div>
              </div>
            </div>

            <div className="cust-side-card">
              <h2 className="cust-side-title">Activity & Purchases Summary</h2>
              <div className="cust-activity-list">
                <div className="cust-activity-row">
                  <span className="cust-activity-label">Top Buyers:</span>
                  <span className="cust-activity-val">
                    {customerStats.topBuyer
                      ? `${customerStats.topBuyer.name} ($${customerStats.topBuyer.totalSpent.toLocaleString(
                          undefined,
                          { minimumFractionDigits: 2, maximumFractionDigits: 2 }
                        )})`
                      : "No orders yet"}
                  </span>
                </div>
                <div className="cust-activity-row">
                  <span className="cust-activity-label">Retention Rate:</span>
                  <span className="cust-activity-val cust-activity-val--green">
                    <span className="cust-green-dot" />
                    {customerStats.retentionRate.toFixed(1)}%
                  </span>
                </div>
                <div className="cust-activity-row">
                  <span className="cust-activity-label">MoM Growth:</span>
                  <span className="cust-activity-val cust-activity-val--green">
                    {customerStats.totalChange === null
                      ? "0.0%"
                      : `${customerStats.totalChange >= 0 ? "+" : ""}${customerStats.totalChange.toFixed(1)}%`}
                  </span>
                </div>
                <div className="cust-activity-row">
                  <span className="cust-activity-label">Orders (60d):</span>
                  <span className="cust-activity-val">{buyerOrders.length} orders</span>
                </div>
              </div>
            </div>

            <div className="cust-side-card">
              <h2 className="cust-side-title">Quick Actions & Export</h2>
              <div className="cust-quick-actions">
                <button
                  type="button"
                  className="cust-quick-btn cust-quick-btn--blue"
                  onClick={openNewModal}
                >
                  <MdAdd size={18} />
                  <span>Add New Customer</span>
                </button>
                <button
                  type="button"
                  className="cust-quick-btn cust-quick-btn--amber"
                  onClick={toggleDiscountQuickFilter}
                >
                  <MdStar size={17} />
                  <span>
                    {appliedDiscountFilter === "discounted"
                      ? "Show All Customers"
                      : "Filter Discounted"}
                  </span>
                </button>
                <div className="cust-export-row">
                  <button type="button" className="cust-export-btn" onClick={handleExportExcel}>
                    <MdDownload size={15} />
                    <span>Excel</span>
                  </button>
                  <button type="button" className="cust-export-btn" onClick={handleExportPDF}>
                    <MdPictureAsPdf size={15} />
                    <span>PDF</span>
                  </button>
                </div>
              </div>
            </div>
          </aside>
        </div>

        <Modal
          title="Customer Profile"
          open={Boolean(viewingCustomer)}
          onCancel={() => setViewingCustomer(null)}
          footer={[
            <Button key="close" onClick={() => setViewingCustomer(null)}>
              Close
            </Button>,
            viewingCustomer && (
              <Button
                key="edit"
                type="primary"
                onClick={() => {
                  const target = viewingCustomer;
                  setViewingCustomer(null);
                  editCustomer(target);
                }}
              >
                Edit Customer
              </Button>
            ),
          ]}
          width={560}
        >
          {viewingCustomer && (
            <div>
              <div className="cust-profile-header">
                <div
                  className="cust-avatar-circle"
                  style={{
                    backgroundColor:
                      AVATAR_PALETTE[(Number(viewingCustomer.id) || 0) % AVATAR_PALETTE.length],
                    width: 52,
                    height: 52,
                    fontSize: 17,
                  }}
                >
                  {getInitials(viewingCustomer.name)}
                </div>
                <div>
                  <h3 style={{ margin: 0, fontSize: 18, fontWeight: 700 }}>
                    {viewingCustomer.name}
                  </h3>
                  <div style={{ color: "#64748b", fontSize: 13 }}>
                    {formatCustomerCode(viewingCustomer.id)} •{" "}
                    {getCategoryMeta(viewingCustomer.customer_category).label}
                  </div>
                </div>
              </div>
              <div className="cust-profile-grid">
                <div className="cust-profile-field">
                  <div className="cust-profile-field-label">Phone</div>
                  <div className="cust-profile-field-value">{viewingCustomer.tel || "—"}</div>
                </div>
                <div className="cust-profile-field">
                  <div className="cust-profile-field-label">Email</div>
                  <div className="cust-profile-field-value">{viewingCustomer.email || "—"}</div>
                </div>
                <div className="cust-profile-field">
                  <div className="cust-profile-field-label">Gender</div>
                  <div className="cust-profile-field-value">
                    {formatGenderLabel(viewingCustomer.gender)}
                  </div>
                </div>
                <div className="cust-profile-field">
                  <div className="cust-profile-field-label">Discount</div>
                  <div className="cust-profile-field-value">
                    {formatDiscountSummary(viewingCustomer).text}
                  </div>
                </div>
                <div className="cust-profile-field">
                  <div className="cust-profile-field-label">Recent Orders (60d)</div>
                  <div className="cust-profile-field-value">
                    {customerOrderMap.get(String(viewingCustomer.id))?.count || 0} orders ($
                    {(
                      customerOrderMap.get(String(viewingCustomer.id))?.totalSpent || 0
                    ).toFixed(2)}
                    )
                  </div>
                </div>
                <div className="cust-profile-field">
                  <div className="cust-profile-field-label">Created At</div>
                  <div className="cust-profile-field-value">
                    {viewingCustomer.create_at
                      ? dayjs(viewingCustomer.create_at).format("YYYY-MM-DD HH:mm")
                      : "—"}
                  </div>
                </div>
                <div className="cust-profile-field cust-profile-field--full">
                  <div className="cust-profile-field-label">Address</div>
                  <div className="cust-profile-field-value">{viewingCustomer.address || "—"}</div>
                </div>
              </div>
            </div>
          )}
        </Modal>

        <Modal
          title={editingId === null ? "New Customer" : "Edit Customer"}
          open={visible}
          onCancel={closeModal}
          footer={null}
          width={720}
          forceRender
        >
          <Form form={form} layout="vertical" onFinish={saveCustomer}>
            <Row gutter={16}>
              <Col xs={24} md={12}>
                <Form.Item
                  name="name"
                  label="Name"
                  rules={[{ required: true, message: "Please enter a customer name." }]}
                >
                  <Input placeholder="Customer name" maxLength={120} />
                </Form.Item>
              </Col>
              <Col xs={24} md={12}>
                <Form.Item name="tel" label="Tel">
                  <Input placeholder="Telephone number" maxLength={18} />
                </Form.Item>
              </Col>
              <Col xs={24} md={12}>
                <Form.Item
                  name="email"
                  label="Email"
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
                  <Input placeholder="customer@gmail.com" maxLength={120} />
                </Form.Item>
              </Col>
              <Col xs={24} md={12}>
                <Form.Item
                  name="gender"
                  label="Gender"
                  rules={[{ required: true, message: "Please select a gender." }]}
                >
                  <Select options={[{ value: 1, label: "Male" }, { value: 0, label: "Female" }]} />
                </Form.Item>
              </Col>
              <Col xs={24} md={12}>
                <Form.Item name="customer_category" label="Type">
                  <Select allowClear placeholder="Select type" options={customerTypeOptions} />
                </Form.Item>
              </Col>
              <Col xs={24} md={12}>
                <Form.Item
                  name="discount_type"
                  label="Discount Type"
                  initialValue="none"
                  rules={[{ required: true, message: "Please select a discount type." }]}
                >
                  <Select
                    options={[
                      { value: "none", label: "No Discount" },
                      { value: "percentage", label: "Percentage" },
                      { value: "fixed", label: "Fixed Amount" },
                    ]}
                  />
                </Form.Item>
              </Col>
              <Col xs={24} md={12}>
                <Form.Item
                  name="discount_value"
                  label={discountType === "fixed" ? "Fixed Discount Amount" : "Discount (%)"}
                  dependencies={["discount_type"]}
                  rules={[
                    {
                      validator: (_, value) => {
                        if (discountType === "none") return Promise.resolve();
                        if (value === undefined || value === null || Number(value) < 0) {
                          return Promise.reject(new Error("Please enter a valid discount."));
                        }
                        if (discountType === "percentage" && Number(value) > 100) {
                          return Promise.reject(new Error("Percentage must be between 0 and 100."));
                        }
                        return Promise.resolve();
                      },
                    },
                  ]}
                >
                  <Space.Compact style={{ width: "100%" }}>
                    <InputNumber
                      min={0}
                      max={discountType === "percentage" ? 100 : undefined}
                      precision={2}
                      disabled={discountType === "none"}
                      style={{ width: "calc(100% - 44px)" }}
                    />
                    <Input
                      value={
                        discountType === "fixed"
                          ? "$"
                          : discountType === "percentage"
                            ? "%"
                            : ""
                      }
                      readOnly
                      disabled={discountType === "none"}
                      style={{ width: 44, textAlign: "center" }}
                    />
                  </Space.Compact>
                </Form.Item>
              </Col>
              <Col span={24}>
                <Form.Item name="address" label="Address">
                  <Input.TextArea placeholder="Customer address" rows={3} />
                </Form.Item>
              </Col>
            </Row>
            <Form.Item>
              <Space>
                <Button onClick={closeModal}>Cancel</Button>
                <Button type="primary" htmlType="submit" loading={loading}>
                  {editingId === null ? "Save" : "Update"}
                </Button>
              </Space>
            </Form.Item>
          </Form>
        </Modal>
      </div>
    </MainPage>
  );
}

export default CustomerPage;
