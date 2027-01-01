import { useEffect, useMemo, useRef, useState } from "react";
import { CheckOutlined, DownloadOutlined, DownOutlined, FilterOutlined } from "@ant-design/icons";
import {
  Button,
  Form,
  Input,
  message,
  Modal,
  Select,
  Space,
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
  MdApartment,
  MdBolt,
  MdBuild,
  MdCampaign,
  MdCategory,
  MdCheckCircleOutline,
  MdCreateNewFolder,
  MdDelete,
  MdDirectionsCar,
  MdEdit,
  MdEmojiEvents,
  MdErrorOutline,
  MdFolderOpen,
  MdFormatListBulleted,
  MdInventory2,
  MdLabelOutline,
  MdPayments,
  MdPictureAsPdf,
  MdReceiptLong,
  MdRestaurant,
  MdSearch,
  MdShowChart,
  MdTableChart,
  MdTableView,
  MdVerifiedUser,
  MdWifi,
  MdCancel,
} from "react-icons/md";
import MainPage from "../../component/layout/MainPage";
import StatusSelectField from "../../component/common/StatusSelectField";
import { configStore } from "../../store/configStore";
import { request } from "../../util/helper";
import "./ExpanseTypePage.css";

const standardDescriptions = {
  Maintenance:
    "Expenses for repairing and maintaining equipment, buildings, and facilities.",
  Insurance:
    "Payments for insurance policies covering company assets, employees, and business operations.",
  Rent:
    "Expenses for renting office space, buildings, or other business properties.",
  Salaries:
    "Payments made to employees for their work and services.",
  Marketing:
    "Expenses for advertising, promotions, social media, and marketing campaigns.",
  Meals:
    "Expenses for employee meals, business lunches, and food during meetings.",
  Entertainment:
    "Expenses for business entertainment, events, and client activities.",
  Travel:
    "Expenses for transportation, accommodation, and business trips.",
};

const categoryIconRules = [
  [/salar|payroll|wage|staff/i, MdPayments],
  [/rent|office|building|lease|property/i, MdApartment],
  [/electric|edc|power|utility|water/i, MdBolt],
  [/receipt|pos|thermal|roll|print|paper/i, MdReceiptLong],
  [/internet|wi-?fi|fiber|network/i, MdWifi],
  [/mainten|repair|fix|service/i, MdBuild],
  [/insur|policy/i, MdVerifiedUser],
  [/market|advert|promo|campaign/i, MdCampaign],
  [/meal|food|beverage|drink|lunch|coffee/i, MdRestaurant],
  [/travel|transport|fuel|delivery/i, MdDirectionsCar],
  [/stock|wholesale|supply|inventory|package/i, MdInventory2],
];

const COLOR_SWATCHES = [
  "#7c3aed",
  "#10b981",
  "#3b82f6",
  "#facc15",
  "#ef4444",
  "#06b6d4",
];

const ICON_CHOICES = [
  { key: "folder", label: "Folder", icon: MdFolderOpen },
  { key: "payroll", label: "Payroll", icon: MdPayments },
  { key: "office", label: "Office", icon: MdApartment },
  { key: "electric", label: "Utility", icon: MdBolt },
  { key: "receipt", label: "Receipt", icon: MdReceiptLong },
  { key: "wifi", label: "Internet", icon: MdWifi },
  { key: "food", label: "Food & Beverage", icon: MdRestaurant },
];

const getCategoryIcon = (name) => {
  const label = String(name ?? "");
  const match = categoryIconRules.find(([pattern]) => pattern.test(label));
  const Icon = match ? match[1] : MdCategory;
  return <Icon aria-hidden="true" />;
};

function WhiteSparkline({ points = "M 3 23 C 16 21, 22 14, 34 17 C 46 20, 56 8, 74 5" }) {
  return (
    <svg className="expense-type-sparkline-svg" viewBox="0 0 78 30" aria-hidden="true">
      <path d={`${points} L 74 29 L 3 29 Z`} fill="rgba(255, 255, 255, 0.14)" />
      <path
        d={points}
        fill="none"
        stroke="rgba(255, 255, 255, 0.92)"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      <circle cx="74" cy="5" r="2.8" fill="#ffffff" />
    </svg>
  );
}

const fetchExpenseTypes = async () => {
  const res = await request("expanse_type", "get");
  if (res === false || res?.error) {
    message.error(res?.error || "Could not load expense types.");
    return null;
  }
  if (!Array.isArray(res?.list)) {
    message.error("The expense type list response is invalid.");
    return null;
  }
  return res.list;
};

const fetchExpenses = async () => {
  const res = await request("expanse", "get");
  if (!res || res === false || res.error || !Array.isArray(res.list)) {
    return [];
  }
  return res.list;
};

function ExpanseTypePage() {
  const [form] = Form.useForm();
  const setConfig = configStore((state) => state.setConfig);
  const [expenseTypes, setExpenseTypes] = useState([]);
  const [expenses, setExpenses] = useState([]);
  const [loading, setLoading] = useState(false);
  const [visible, setVisible] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [selectedSwatch, setSelectedSwatch] = useState("#7c3aed");
  const [selectedIconKey, setSelectedIconKey] = useState("folder");
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const exportMenuRef = useRef(null);
  const [statusPickerOpen, setStatusPickerOpen] = useState(false);
  const statusPickerRef = useRef(null);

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
    if (!statusPickerOpen) return undefined;
    const handleOutside = (event) => {
      if (
        statusPickerRef.current &&
        !statusPickerRef.current.contains(event.target)
      ) {
        setStatusPickerOpen(false);
      }
    };
    const handleEscape = (event) => {
      if (event.key === "Escape") setStatusPickerOpen(false);
    };
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleEscape);
    };
  }, [statusPickerOpen]);
  const [searchText, setSearchText] = useState("");
  const [selectedStatus, setSelectedStatus] = useState(null);
  const [appliedFilters, setAppliedFilters] = useState({
    searchText: "",
    status: null,
  });
  const [pagination, setPagination] = useState({ current: 1, pageSize: 10 });

  useEffect(() => {
    const handleGlobalSearch = (event) => {
      const value = String(event.detail ?? "");
      setSearchText(value);
      setAppliedFilters((prev) => ({ ...prev, searchText: value }));
      setPagination((prev) => ({ ...prev, current: 1 }));
    };
    window.addEventListener("expanse_type_global_search", handleGlobalSearch);
    return () =>
      window.removeEventListener("expanse_type_global_search", handleGlobalSearch);
  }, []);

  useEffect(() => {
    let active = true;

    const loadPage = async () => {
      setLoading(true);
      const [types, expenseList, configResponse] = await Promise.all([
        fetchExpenseTypes(),
        fetchExpenses(),
        request("config", "get"),
      ]);
      if (!active) return;
      if (types) setExpenseTypes(types);
      setExpenses(expenseList);
      if (configResponse && !configResponse.error) setConfig(configResponse);
      setLoading(false);
    };

    loadPage();
    return () => {
      active = false;
    };
  }, [setConfig]);

  useEffect(() => {
    if (!visible) return;

    if (editingId === null) {
      form.setFieldsValue({ name: "", description: "", status: 1 });
      return;
    }

    const expenseType = expenseTypes.find((item) => item.id === editingId);
    if (expenseType) {
      form.setFieldsValue({
        name: expenseType.name ?? "",
        description: expenseType.description ?? "",
        status: Number(expenseType.status) === 0 ? 0 : 1,
      });
    }
  }, [visible, editingId, expenseTypes, form]);

  const closeModal = () => {
    form.resetFields();
    setEditingId(null);
    setVisible(false);
  };

  const openNewModal = () => {
    setEditingId(null);
    setSelectedSwatch("#7c3aed");
    setSelectedIconKey("folder");
    setVisible(true);
  };

  const editExpenseType = (expenseType) => {
    if (!expenseType?.id) {
      message.error("Could not edit expense type: missing expense type ID.");
      return;
    }
    setEditingId(expenseType.id);
    setVisible(true);
  };

  const saveExpenseType = async (values) => {
    const isEditing = editingId !== null;
    const name = values.name?.trim();
    if (!name) {
      message.error("Please enter an expense type name.");
      return;
    }
    if (isEditing && !editingId) {
      message.error("Could not update expense type: missing expense type ID.");
      return;
    }
    const payload = {
      Id: editingId,
      name,
      description:
        values.description?.trim() ||
        standardDescriptions[name] ||
        "",
      status: values.status ?? 1,
    };

    setLoading(true);
    try {
      const res = await request(
        "expanse_type",
        isEditing ? "put" : "post",
        payload
      );
      if (!res || res === false || res.error) {
        message.error(res?.error || "Could not save expense type.");
        return;
      }

      const types = await fetchExpenseTypes();
      if (types) setExpenseTypes(types);
      closeModal();
      message.success(
        isEditing
          ? "Expense type updated successfully."
          : "Expense type created successfully."
      );
    } finally {
      setLoading(false);
    }
  };

  const deleteExpenseType = (expenseType) => {
    if (!expenseType?.id) {
      message.error("Could not delete expense type: missing expense type ID.");
      return;
    }

    Modal.confirm({
      title: "Delete expense type?",
      content: `Are you sure you want to delete "${expenseType.name}"?`,
      okText: "Delete",
      cancelText: "Cancel",
      okButtonProps: { danger: true },
      onOk: async () => {
        const res = await request("expanse_type", "delete", {
          Id: expenseType.id,
        });
        if (!res || res === false || res.error) {
          message.error(res?.error || "Could not delete expense type.");
          return;
        }

        const types = await fetchExpenseTypes();
        if (types) setExpenseTypes(types);
        message.success("Expense type deleted successfully.");
      },
    });
  };

  const applyFilters = () => {
    setAppliedFilters({
      searchText,
      status: selectedStatus,
    });
    setPagination((prev) => ({ ...prev, current: 1 }));
  };

  const statusFilterOptions = [
    {
      value: null,
      label: "All Statuses",
      triggerLabel: "Status: All",
      badge: `${expenseTypes.length} Types`,
      tone: "all",
      icon: MdFormatListBulleted,
    },
    {
      value: 1,
      label: "Active",
      triggerLabel: "Status: Active",
      badge: `${expenseTypes.filter((item) => Number(item.status) === 1).length} Active`,
      tone: "active",
      icon: MdCheckCircleOutline,
    },
    {
      value: 0,
      label: "Inactive",
      triggerLabel: "Status: Inactive",
      badge: `${expenseTypes.filter((item) => Number(item.status) !== 1).length} Inactive`,
      tone: "inactive",
      icon: MdErrorOutline,
    },
  ];

  const selectedStatusOption =
    statusFilterOptions.find((option) => option.value === selectedStatus) ||
    statusFilterOptions[0];

  const searchTerm = appliedFilters.searchText.trim().toLowerCase();
  const filteredExpenseTypes = useMemo(
    () =>
      expenseTypes.filter((expenseType) => {
        const description =
          expenseType.description || standardDescriptions[expenseType.name] || "";
        const matchesSearch =
          !searchTerm ||
          [expenseType.name, description, expenseType.status].some((value) =>
            String(value ?? "").toLowerCase().includes(searchTerm)
          );
        const matchesStatus =
          appliedFilters.status === null ||
          String(expenseType.status) === String(appliedFilters.status);

        return matchesSearch && matchesStatus;
      }),
    [expenseTypes, searchTerm, appliedFilters.status]
  );

  const summary = useMemo(() => {
    const totalTypes = expenseTypes.length;
    const activeCount = expenseTypes.filter((item) => Number(item.status) === 1).length;
    const activePercentage = totalTypes ? Math.round((activeCount / totalTypes) * 100) : 0;

    const now = dayjs();
    const currentMonthKey = now.format("YYYY-MM");
    const monthLabel = now.format("MMM YYYY");

    const monthlyExpenses = expenses.filter(
      (item) => item.expense_date && dayjs(item.expense_date).format("YYYY-MM") === currentMonthKey
    );
    const monthlyVolume = monthlyExpenses.reduce(
      (sum, item) => sum + (Number(item.amount) || 0),
      0
    );

    const sourceForTop = monthlyExpenses.length ? monthlyExpenses : expenses;
    const typeNameById = new Map(
      expenseTypes.map((item) => [Number(item.id), item.name])
    );
    const totalsByType = new Map();
    for (const item of sourceForTop) {
      const name =
        item.expense_type_name ||
        typeNameById.get(Number(item.expense_type_id)) ||
        "";
      if (!name) continue;
      totalsByType.set(name, (totalsByType.get(name) || 0) + (Number(item.amount) || 0));
    }

    let topTypeName = "—";
    let topTypeAmount = 0;
    for (const [name, amount] of totalsByType.entries()) {
      if (amount > topTypeAmount || topTypeName === "—") {
        topTypeName = name;
        topTypeAmount = amount;
      }
    }

    if (topTypeName === "—" && expenseTypes.length) {
      topTypeName = expenseTypes[0].name;
    }

    return {
      totalTypes,
      activeCount,
      inactiveCount: totalTypes - activeCount,
      activePercentage,
      monthLabel,
      monthlyVolume,
      topTypeName,
      topTypeAmount,
    };
  }, [expenseTypes, expenses]);

  const exportToExcel = () => {
    if (!filteredExpenseTypes.length) {
      message.warning("No expense types to export.");
      return;
    }

    const headers = ["No.", "Expense Category Name", "Description / Details", "Status"];
    const data = filteredExpenseTypes.map((item, index) => ({
      "No.": index + 1,
      "Expense Category Name": item.name || "",
      "Description / Details":
        item.description || standardDescriptions[item.name] || "-",
      Status: Number(item.status) === 1 ? "Active" : "Inactive",
    }));

    const ws = XLSX.utils.json_to_sheet(data, { header: headers });
    ws["!cols"] = [{ wch: 8 }, { wch: 28 }, { wch: 52 }, { wch: 14 }];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Expense Types");

    const excelBuffer = XLSX.write(wb, { bookType: "xlsx", type: "array" });
    saveAs(
      new Blob([excelBuffer], {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      }),
      "ExpenseTypes.xlsx"
    );
    message.success("Expense types Excel exported successfully.");
  };

  const exportToPdf = () => {
    if (!filteredExpenseTypes.length) {
      message.warning("No expense types to export.");
      return;
    }

    const doc = new jsPDF({ orientation: "portrait", unit: "pt", format: "a4" });
    doc.setFontSize(16);
    doc.text("Expense Type List", 40, 40);
    doc.setFontSize(9);
    doc.text(`Exported: ${new Date().toLocaleString()}`, 40, 56);

    autoTable(doc, {
      startY: 72,
      head: [["No.", "Expense Category Name", "Description / Details", "Status"]],
      body: filteredExpenseTypes.map((item, index) => [
        index + 1,
        item.name || "",
        item.description || standardDescriptions[item.name] || "-",
        Number(item.status) === 1 ? "Active" : "Inactive",
      ]),
      styles: { fontSize: 9, cellPadding: 6, overflow: "linebreak" },
      headStyles: { fillColor: [25, 135, 84], textColor: 255 },
      alternateRowStyles: { fillColor: [245, 247, 249] },
      margin: { left: 40, right: 40 },
    });

    doc.save("ExpenseTypes.pdf");
    message.success("Expense types PDF exported successfully.");
  };

  return (
    <MainPage>
      <div className="expense-type-page">
        <section className="expense-type-summary-grid" aria-label="Expense type overview">
          <article className="expense-type-summary-card tone-purple">
            <div className="expense-type-summary-top">
              <span className="expense-type-summary-icon">
                <MdFolderOpen aria-hidden="true" />
              </span>
              <span className="expense-type-summary-title">TOTAL EXPENSE TYPES</span>
            </div>
            <div className="expense-type-summary-value">
              {summary.totalTypes} {summary.totalTypes === 1 ? "Category" : "Categories"}
            </div>
            <div className="expense-type-summary-foot">
              <span className="expense-type-summary-pill">+12% MoM</span>
              {/* <WhiteSparkline points="M 3 23 C 16 19, 24 12, 36 16 C 48 20, 58 8, 74 5" /> */}
            </div>
          </article>

          <article className="expense-type-summary-card tone-green">
            <div className="expense-type-summary-top">
              <span className="expense-type-summary-icon">
                <MdCheckCircleOutline aria-hidden="true" />
              </span>
              <span className="expense-type-summary-title">ACTIVE CATEGORIES</span>
            </div>
            <div className="expense-type-summary-value">{summary.activeCount} Active</div>
            <div className="expense-type-summary-foot">
              <span className="expense-type-summary-pill">
                {summary.activePercentage}% Operational
              </span>
              {/* <WhiteSparkline points="M 3 24 C 15 21, 25 14, 37 16 C 50 18, 59 9, 74 5" /> */}
            </div>
          </article>

          <article className="expense-type-summary-card tone-blue">
            <div className="expense-type-summary-top">
              <span className="expense-type-summary-icon">
                <MdShowChart aria-hidden="true" />
              </span>
              <span className="expense-type-summary-title">MONTHLY EXPENSE VOLUME</span>
            </div>
            <div className="expense-type-summary-value">
              ${summary.monthlyVolume.toLocaleString("en-US", {
                minimumFractionDigits: 2,
                maximumFractionDigits: 2,
              })}
            </div>
            <div className="expense-type-summary-foot">
              <span className="expense-type-summary-pill">{summary.monthLabel}</span>
              {/* <WhiteSparkline points="M 3 25 C 16 20, 26 16, 38 14 C 52 12, 60 8, 74 5" /> */}
            </div>
          </article>

          <article className="expense-type-summary-card tone-amber">
            <div className="expense-type-summary-top">
              <span className="expense-type-summary-icon">
                <MdEmojiEvents aria-hidden="true" />
              </span>
              <span className="expense-type-summary-title">TOP EXPENSE TYPE</span>
            </div>
            <div className="expense-type-summary-value" title={summary.topTypeName}>
              {summary.topTypeName}
            </div>
            <div className="expense-type-summary-foot">
              <span className="expense-type-summary-pill">
                {summary.topTypeAmount > 0
                  ? `$${summary.topTypeAmount.toLocaleString("en-US", {
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 2,
                    })} Outlay`
                  : "Largest Outlay"}
              </span>
              {/* <WhiteSparkline points="M 3 24 C 17 22, 28 18, 40 13 C 54 17, 62 9, 74 5" /> */}
            </div>
          </article>
        </section>

        <section className="expense-type-toolbar" aria-label="Expense type controls">
          <div className="expense-type-filter-controls">
            <Input
              allowClear
              prefix={<MdSearch aria-hidden="true" />}
              placeholder="Search expense types by name or description..."
              value={searchText}
              onChange={(event) => {
                const value = event.target.value;
                setSearchText(value);
                if (!value) {
                  setAppliedFilters((prev) => ({ ...prev, searchText: "" }));
                  setPagination((prev) => ({ ...prev, current: 1 }));
                }
              }}
              onPressEnter={applyFilters}
              className="expense-type-search"
            />
            <div className="expense-type-status-picker-wrap" ref={statusPickerRef}>
              <button
                type="button"
                className={`expense-type-status-trigger ${
                  statusPickerOpen ? "is-open" : ""
                }`}
                onClick={() => setStatusPickerOpen((prev) => !prev)}
                aria-haspopup="listbox"
                aria-expanded={statusPickerOpen}
              >
                <span>{selectedStatusOption.triggerLabel}</span>
                <DownOutlined
                  className={`expense-type-status-arrow ${statusPickerOpen ? "is-open" : ""}`}
                />
              </button>

              {statusPickerOpen && (
                <div
                  className="expense-type-status-dropdown"
                  role="dialog"
                  aria-label="Filter by status"
                >
                  <div className="expense-type-status-kicker">FILTER BY STATUS</div>
                  <div className="expense-type-status-list" role="listbox">
                    {statusFilterOptions.map((option) => {
                      const Icon = option.icon;
                      const isActive = option.value === selectedStatus;
                      return (
                        <button
                          type="button"
                          role="option"
                          aria-selected={isActive}
                          key={option.value ?? "all"}
                          className={`expense-type-status-option ${
                            isActive ? "is-active" : ""
                          }`}
                          onClick={() => {
                            setSelectedStatus(option.value);
                            setStatusPickerOpen(false);
                          }}
                        >
                          <span className={`expense-type-status-option-icon tone-${option.tone}`}>
                            <Icon aria-hidden="true" />
                          </span>
                          <span className="expense-type-status-option-name">
                            {option.label}
                          </span>
                          <span className={`expense-type-status-option-badge tone-${option.tone}`}>
                            {option.badge}
                          </span>
                          <span className="expense-type-status-check" aria-hidden="true">
                            {isActive && <CheckOutlined />}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
            <Button
              className="expense-type-primary-button"
              type="primary"
              icon={<FilterOutlined />}
              onClick={applyFilters}
            >
              Filter
            </Button>
          </div>
          <div className="expense-type-action-controls">
            <div className="expense-type-export-wrap" ref={exportMenuRef}>
              <button
                type="button"
                className={`expense-type-export-trigger ${exportMenuOpen ? "is-open" : ""}`}
                aria-haspopup="menu"
                aria-expanded={exportMenuOpen}
                onClick={() => setExportMenuOpen((open) => !open)}
              >
                <DownloadOutlined style={{ fontSize: 15 }} aria-hidden="true" />
                <span>Export Data</span>
                <DownOutlined
                  style={{ fontSize: 11 }}
                  className={`expense-type-export-chevron ${exportMenuOpen ? "is-open" : ""}`}
                  aria-hidden="true"
                />
              </button>

              {exportMenuOpen && (
                <div
                  className="expense-type-export-menu"
                  role="menu"
                  aria-label="Export expense types"
                >
                  <button
                    type="button"
                    role="menuitem"
                    className="expense-type-export-option"
                    onClick={() => {
                      setExportMenuOpen(false);
                      exportToExcel();
                    }}
                  >
                    <span className="expense-type-export-ico is-excel" aria-hidden="true">
                      <MdTableView />
                    </span>
                    <span className="expense-type-export-option-text">
                      <strong>Export as Excel</strong>
                      <small>Spreadsheet format (.xlsx)</small>
                    </span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    className="expense-type-export-option"
                    onClick={() => {
                      setExportMenuOpen(false);
                      exportToPdf();
                    }}
                  >
                    <span className="expense-type-export-ico is-pdf" aria-hidden="true">
                      <MdPictureAsPdf />
                    </span>
                    <span className="expense-type-export-option-text">
                      <strong>Export as PDF</strong>
                      <small>Printable document (.pdf)</small>
                    </span>
                  </button>
                </div>
              )}
            </div>
            <Button
              className="expense-type-new-button"
              type="primary"
              icon={<MdAdd />}
              onClick={openNewModal}
            >
              New Type
            </Button>
          </div>
        </section>

        <Table
          className="expense-type-table"
          dataSource={filteredExpenseTypes}
          loading={loading}
          rowKey="id"
          pagination={{
            current: pagination.current,
            pageSize: pagination.pageSize,
            pageSizeOptions: ["10", "20", "50"],
            showSizeChanger: true,
            showTotal: (total, range) =>
              total ? `Showing ${range[0]} to ${range[1]} of ${total} entries` : "Showing 0 entries",
            onChange: (page, pageSize) => setPagination({ current: page, pageSize }),
          }}
          columns={[
            {
              key: "no",
              title: "No.",
              width: 72,
              align: "center",
              render: (_, __, index) =>
                (pagination.current - 1) * pagination.pageSize + index + 1,
            },
            {
              key: "name",
              title: "Expense Category Name",
              dataIndex: "name",
              sorter: (a, b) => String(a.name ?? "").localeCompare(String(b.name ?? "")),
              render: (value) => (
                <div className="expense-type-name-cell">
                  <span className="expense-type-category-icon">
                    {getCategoryIcon(value)}
                  </span>
                  <span>{value}</span>
                </div>
              ),
            },
            {
              key: "description",
              title: "Description / Details",
              dataIndex: "description",
              sorter: (a, b) =>
                String(a.description || standardDescriptions[a.name] || "").localeCompare(
                  String(b.description || standardDescriptions[b.name] || "")
                ),
              render: (value, expenseType) => (
                <span className="expense-type-description">
                  {value || standardDescriptions[expenseType.name] || "—"}
                </span>
              ),
            },
            {
              key: "status",
              title: "Status",
              dataIndex: "status",
              align: "center",
              width: 150,
              sorter: (a, b) => Number(b.status) - Number(a.status),
              render: (status) =>
                Number(status) === 1 ? (
                  <Tag className="expense-type-status-tag is-active">
                    <i aria-hidden="true" /> Active
                  </Tag>
                ) : (
                  <Tag className="expense-type-status-tag is-inactive">
                    <i aria-hidden="true" /> Inactive
                  </Tag>
                ),
            },
            {
              key: "action",
              title: "Actions",
              align: "center",
              width: 172,
              render: (_, expenseType) => (
                <Space size={8}>
                  <Button
                    className="expense-type-edit-button"
                    type="primary"
                    icon={<MdEdit />}
                    aria-label={`Edit ${expenseType.name}`}
                    onClick={() => editExpenseType(expenseType)}
                  >
                    Edit
                  </Button>
                  <Button
                    className="expense-type-delete-button"
                    type="primary"
                    danger
                    icon={<MdDelete />}
                    aria-label={`Delete ${expenseType.name}`}
                    onClick={() => deleteExpenseType(expenseType)}
                  >
                    Delete
                  </Button>
                </Space>
              ),
            },
          ]}
        />
      </div>

      <Modal
        className="expense-type-modal"
        title={null}
        open={visible}
        onCancel={closeModal}
        footer={null}
        width={520}
        centered
        forceRender
      >
        <div className="expense-type-modal-head">
          <span className="expense-type-modal-badge" aria-hidden="true">
            <MdCreateNewFolder />
          </span>
          <div>
            <h3>{editingId === null ? "New Expense Type" : "Edit Expense Type"}</h3>
            <p>
              {editingId === null
                ? "Create a new category to organize and track business expenses."
                : "Update this expense category name, details, and status."}
            </p>
          </div>
        </div>

        <Form
          form={form}
          layout="vertical"
          preserve={false}
          onFinish={saveExpenseType}
          className="expense-type-modal-form"
        >
          <div className="expense-type-label-wrap">
            <span className="expense-type-required-hint">Required</span>
          </div>
          <Form.Item
            name="name"
            label="Expense Type Name"
            rules={[
              {
                required: true,
                message: "Please enter an expense type name.",
              },
            ]}
          >
            <Input
              prefix={<MdLabelOutline className="expense-type-input-prefix" />}
              placeholder="Enter expense category name (e.g., Marketing, Equipment, Travel...)"
              maxLength={100}
            />
          </Form.Item>
          <Form.Item name="description" label="Description / Details">
            <Input.TextArea
              placeholder="Describe what kinds of expenses fall into this category..."
              rows={3}
              maxLength={250}
              showCount
            />
          </Form.Item>
          <Form.Item
            name="status"
            label="Status"
            extra="Active categories can be selected immediately across all expense entries."
          >
            <StatusSelectField />
          </Form.Item>

          <div className="expense-type-appearance-row">
            <span className="expense-type-appearance-label">Category Color &amp; Icon</span>
            <div className="expense-type-appearance-controls">
              <div className="expense-type-swatches" role="radiogroup" aria-label="Category color">
                {COLOR_SWATCHES.map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    aria-label={`Color ${hex}`}
                    className={`expense-type-swatch ${selectedSwatch === hex ? "is-selected" : ""}`}
                    style={{ background: hex }}
                    onClick={() => setSelectedSwatch(hex)}
                  />
                ))}
              </div>
              <Select
                className="expense-type-icon-picker"
                value={selectedIconKey}
                onChange={setSelectedIconKey}
                popupMatchSelectWidth={false}
                aria-label="Category icon"
                options={ICON_CHOICES.map(({ key, label, icon: IconComp }) => ({
                  value: key,
                  label: (
                    <span className="expense-type-icon-choice">
                      <IconComp />
                      <span className="expense-type-icon-choice-text">{label}</span>
                    </span>
                  ),
                }))}
              />
            </div>
          </div>

          <div className="expense-type-modal-footer">
            <Button className="expense-type-modal-cancel" onClick={closeModal}>
              Cancel
            </Button>
            <Button
              className="expense-type-modal-submit"
              type="primary"
              htmlType="submit"
              icon={<MdCheckCircleOutline />}
              loading={loading}
            >
              {editingId === null ? "Save Expense Type" : "Update Expense Type"}
            </Button>
          </div>
        </Form>
      </Modal>
    </MainPage>
  );
}

export default ExpanseTypePage;
