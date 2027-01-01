import { useEffect, useMemo, useRef, useState } from "react";
import { DownloadOutlined, DownOutlined, FilterOutlined } from "@ant-design/icons";
import {
  Button,
  Col,
  DatePicker,
  Form,
  Input,
  InputNumber,
  message,
  Modal,
  Row,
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
  MdAcUnit,
  MdAccountBalance,
  MdAccountBalanceWallet,
  MdAdd,
  MdApartment,
  MdBolt,
  MdBuild,
  MdCheckCircleOutline,
  MdClose,
  MdDelete,
  MdDescription,
  MdDirectionsCar,
  MdEdit,
  MdLabelOutline,
  MdLaptopMac,
  MdLocalAtm,
  MdPendingActions,
  MdPictureAsPdf,
  MdReceiptLong,
  MdRestaurant,
  MdSearch,
  MdTableChart,
  MdTableView,
  MdWifi,
} from "react-icons/md";
import MainPage from "../../component/layout/MainPage";
import { configStore } from "../../store/configStore";
import { request } from "../../util/helper";
import "./ExpansePage.css";

const formatExpenseDate = (value) =>
  value ? dayjs(value).format("YYYY-MM-DD") : "—";

const formatAmount = (value) => {
  const amount = Number(value);
  return Number.isFinite(amount)
    ? `$${amount.toLocaleString("en-US", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      })}`
    : "—";
};

const expenseIconRules = [
  [/salar|payroll|wage|staff/i, MdAccountBalanceWallet],
  [/petty\s*cash|cash|register/i, MdLocalAtm],
  [/software|cloud|license|accounting|saas|subscription/i, MdLaptopMac],
  [/ac\b|air|servicing|cool|hvac/i, MdAcUnit],
  [/meal|food|lunch|dinner|beverage|coffee|overtime/i, MdRestaurant],
  [/rent|office|building|lease/i, MdApartment],
  [/electric|edc|power|water|utility/i, MdBolt],
  [/internet|wi-?fi|fiber|network/i, MdWifi],
  [/mainten|repair|fix/i, MdBuild],
  [/travel|transport|fuel|delivery/i, MdDirectionsCar],
];

const getExpenseIcon = (name, typeName) => {
  const combined = `${name || ""} ${typeName || ""}`;
  const match = expenseIconRules.find(([pattern]) => pattern.test(combined));
  const Icon = match ? match[1] : MdReceiptLong;
  return <Icon aria-hidden="true" />;
};

const getTypeToneClass = (typeName) => {
  const label = String(typeName ?? "").trim().toLowerCase();
  if (!label) return "tone-blue";
  if (/salar|payroll|wage/.test(label)) return "tone-blue";
  if (/petty|cash|tax|audit/.test(label)) return "tone-amber";
  if (/software|accounting|license|cloud|marketing/.test(label)) return "tone-purple";
  if (/servicing|ac\b|mainten|repair|electric|utility|internet/.test(label)) return "tone-cyan";
  if (/meal|food|beverage|travel|overtime/.test(label)) return "tone-orange";
  if (/rent|office|insurance/.test(label)) return "tone-green";

  const tones = ["tone-blue", "tone-amber", "tone-purple", "tone-cyan", "tone-orange", "tone-green"];
  let hash = 0;
  for (let i = 0; i < label.length; i += 1) {
    hash = (hash * 31 + label.charCodeAt(i)) >>> 0;
  }
  return tones[hash % tones.length];
};

function WhiteSparkline({ points = "M 3 23 C 16 19, 24 12, 36 16 C 48 20, 58 8, 74 5" }) {
  return (
    <svg className="expense-sparkline-svg" viewBox="0 0 78 30" aria-hidden="true">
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

const fetchExpenses = async () => {
  const res = await request("expanse", "get");
  if (res === false || res?.error) {
    message.error(res?.error || "Could not load expenses.");
    return null;
  }
  if (!Array.isArray(res?.list)) {
    message.error("The expense list response is invalid.");
    return null;
  }
  return res.list;
};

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

function ExpansePage() {
  const [form] = Form.useForm();
  const setConfig = configStore((state) => state.setConfig);
  const [expenses, setExpenses] = useState([]);
  const [expenseTypes, setExpenseTypes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [visible, setVisible] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [searchText, setSearchText] = useState("");
  const [appliedSearchText, setAppliedSearchText] = useState("");
  const [selectedType, setSelectedType] = useState(null);
  const [appliedType, setAppliedType] = useState(null);
  const [selectedStatus, setSelectedStatus] = useState(null);
  const [appliedStatus, setAppliedStatus] = useState(null);
  const [pagination, setPagination] = useState({ current: 1, pageSize: 10 });
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const exportMenuRef = useRef(null);
  const [expenseTypePickerOpen, setExpenseTypePickerOpen] = useState(false);
  const [expenseStatusPickerOpen, setExpenseStatusPickerOpen] = useState(false);
  const expenseTypePickerRef = useRef(null);
  const expenseStatusPickerRef = useRef(null);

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
        expenseTypePickerRef.current &&
        !expenseTypePickerRef.current.contains(event.target)
      ) {
        setExpenseTypePickerOpen(false);
      }
      if (
        expenseStatusPickerRef.current &&
        !expenseStatusPickerRef.current.contains(event.target)
      ) {
        setExpenseStatusPickerOpen(false);
      }
    };
    const handleEscape = (event) => {
      if (event.key === "Escape") {
        setExpenseTypePickerOpen(false);
        setExpenseStatusPickerOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleEscape);
    };
  }, []);

  useEffect(() => {
    const onGlobalSearch = (event) => {
      const next = String(event.detail ?? "");
      setSearchText(next);
      setAppliedSearchText(next);
      setPagination((prev) => ({ ...prev, current: 1 }));
    };
    window.addEventListener("expanse_global_search", onGlobalSearch);
    return () => window.removeEventListener("expanse_global_search", onGlobalSearch);
  }, []);

  useEffect(() => {
    let active = true;
    Promise.all([
      fetchExpenses(),
      fetchExpenseTypes(),
      request("config", "get"),
    ]).then(([expenseList, typeList, configResponse]) => {
      if (!active) return;
      if (expenseList) setExpenses(expenseList);
      if (typeList) setExpenseTypes(typeList);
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
    form.setFieldsValue({ expense_date: dayjs() });
    setEditingId(null);
    setVisible(true);
  };

  const editExpense = (expense) => {
    const dateValue = expense.expense_date || expense.date;
    form.setFieldsValue({
      name: expense.name,
      expense_type_id: expense.expense_type_id ?? expense.expanse_type_id ?? null,
      ref_no: expense.ref_no,
      amount: expense.amount,
      expense_date: dateValue ? dayjs(dateValue) : dayjs(),
      remark: expense.remark ?? expense.note,
    });
    setEditingId(expense.id);
    setVisible(true);
  };

  const saveExpense = async (values) => {
    const isEditing = editingId !== null;
    const payload = {
      Id: editingId,
      ref_no: values.ref_no?.trim(),
      name: values.name?.trim(),
      expense_type_id: values.expense_type_id ?? null,
      amount: values.amount ?? 0,
      expense_date: values.expense_date?.format("YYYY-MM-DD HH:mm:ss"),
      remark: values.remark?.trim() || "",
    };

    setLoading(true);
    try {
      const res = await request("expanse", isEditing ? "put" : "post", payload);
      if (!res || res === false || res.error) {
        message.error(res?.error || "Could not save expense.");
        return;
      }
      const list = await fetchExpenses();
      if (list) setExpenses(list);
      closeModal();
      message.success(
        isEditing
          ? "Expense updated successfully."
          : "Expense created successfully."
      );
    } finally {
      setLoading(false);
    }
  };

  const deleteExpense = (expense) => {
    Modal.confirm({
      title: "Delete expense?",
      content: `Are you sure you want to delete "${expense.name}"?`,
      okText: "Delete",
      cancelText: "Cancel",
      okButtonProps: { danger: true },
      onOk: async () => {
        const res = await request("expanse", "delete", { Id: expense.id });
        if (!res || res === false || res.error) {
          message.error(res?.error || "Could not delete expense.");
          return;
        }
        const list = await fetchExpenses();
        if (list) setExpenses(list);
        message.success("Expense deleted successfully.");
      },
    });
  };

  const applyFilter = () => {
    setAppliedSearchText(searchText);
    setAppliedType(selectedType);
    setAppliedStatus(selectedStatus);
    setPagination((prev) => ({ ...prev, current: 1 }));
  };

  const searchTerm = appliedSearchText.trim().toLowerCase();
  const appliedTypeName = String(appliedType ?? "").trim().toLowerCase();
  const filteredExpenses = useMemo(
    () =>
      expenses
        .filter((expense) => {
          const isPayrollItem = /salar|payroll/i.test(
            `${expense.expense_type_name || ""} ${expense.name || ""} ${expense.ref_no || ""}`
          );
          const matchesStatus =
            !appliedStatus ||
            (appliedStatus === "processed" && isPayrollItem) ||
            (appliedStatus === "approved" && !isPayrollItem);
          return (
            matchesStatus &&
            (!appliedTypeName ||
              String(expense.expense_type_name ?? "").trim().toLowerCase() ===
                appliedTypeName) &&
            [
              expense.name,
              expense.ref_no,
              expense.amount,
              expense.expense_date,
              expense.remark,
              expense.expense_type_name,
            ].some((value) => String(value ?? "").toLowerCase().includes(searchTerm))
          );
        })
        .sort((a, b) => {
          const dateDifference =
            dayjs(b.expense_date || b.date).valueOf() -
            dayjs(a.expense_date || a.date).valueOf();
          return dateDifference || Number(b.id) - Number(a.id);
        }),
    [expenses, appliedStatus, appliedTypeName, searchTerm]
  );

  const summary = useMemo(() => {
    const now = dayjs();
    const currentMonthKey = now.format("YYYY-MM");
    const monthLabel = now.format("MMM YYYY");

    const monthlyExpenses = expenses.filter((item) => {
      const dateVal = item.expense_date || item.date || item.create_at;
      return dateVal && dayjs(dateVal).format("YYYY-MM") === currentMonthKey;
    });

    const sourceExpenses = monthlyExpenses.length ? monthlyExpenses : expenses;
    const isCurrentMonth = monthlyExpenses.length > 0;

    let totalSpent = 0;
    let payrollTotal = 0;
    let operationalTotal = 0;

    for (const item of sourceExpenses) {
      const amount = Number(item.amount) || 0;
      totalSpent += amount;
      const isPayroll = /salar|payroll/i.test(
        `${item.expense_type_name || ""} ${item.name || ""} ${item.ref_no || ""}`
      );
      if (isPayroll) {
        payrollTotal += amount;
      } else {
        operationalTotal += amount;
      }
    }

    return {
      loggedCount: sourceExpenses.length,
      totalSpent,
      payrollTotal,
      operationalTotal,
      monthLabel,
      periodLabel: isCurrentMonth ? `Total spent ${monthLabel}` : "All recorded expenses",
    };
  }, [expenses]);

  const typeOptions = useMemo(() => {
    const typeOptionsByName = new Map();
    [
      ...expenseTypes.map((item) => item.name),
      ...expenses.map((item) => item.expense_type_name),
    ].forEach((name) => {
      const label = String(name ?? "").trim();
      const key = label.toLowerCase();
      if (label && !typeOptionsByName.has(key)) {
        typeOptionsByName.set(key, { label, value: label });
      }
    });
    return [...typeOptionsByName.values()];
  }, [expenseTypes, expenses]);

  const expenseTypeFilterOptions = [
    {
      value: null,
      label: "All Types",
      badge: `${expenses.length} Expenses`,
      tone: "all",
      icon: <MdReceiptLong size={16} />,
    },
    ...typeOptions.map((option) => {
      const count = expenses.filter(
        (expense) =>
          String(expense.expense_type_name ?? "").trim().toLowerCase() ===
          String(option.value).trim().toLowerCase()
      ).length;
      return {
        value: option.value,
        label: option.label,
        badge: `${count} Entries`,
        tone: getTypeToneClass(option.label).replace("tone-", ""),
        icon: getExpenseIcon("", option.label),
      };
    }),
  ];

  const selectedExpenseTypeOption =
    expenseTypeFilterOptions.find((option) => option.value === selectedType) ||
    expenseTypeFilterOptions[0];

  const expenseStatusFilterOptions = [
    {
      value: null,
      label: "All Statuses",
      badge: `${expenses.length} Expenses`,
      tone: "all",
      icon: <MdReceiptLong size={16} />,
    },
    {
      value: "processed",
      label: "Processed",
      badge: `${expenses.filter((expense) =>
        /salar|payroll/i.test(
          `${expense.expense_type_name || ""} ${expense.name || ""} ${expense.ref_no || ""}`
        )
      ).length} Payroll`,
      tone: "processed",
      icon: <MdAccountBalanceWallet size={16} />,
    },
    {
      value: "approved",
      label: "Approved",
      badge: `${expenses.filter((expense) =>
        !/salar|payroll/i.test(
          `${expense.expense_type_name || ""} ${expense.name || ""} ${expense.ref_no || ""}`
        )
      ).length} Operational`,
      tone: "approved",
      icon: <MdCheckCircleOutline size={16} />,
    },
  ];

  const selectedExpenseStatusOption =
    expenseStatusFilterOptions.find((option) => option.value === selectedStatus) ||
    expenseStatusFilterOptions[0];

  const exportToExcel = () => {
    if (!filteredExpenses.length) {
      message.warning("No expenses to export.");
      return;
    }

    const headers = [
      "No.",
      "Expense Name",
      "Reference No.",
      "Type",
      "Amount",
      "Expense Date",
      "Note",
    ];
    const data = filteredExpenses.map((item, index) => ({
      "No.": index + 1,
      "Expense Name": item.name || "",
      "Reference No.": item.ref_no || "",
      Type: item.expense_type_name || "-",
      Amount: Number(item.amount) || 0,
      "Expense Date": formatExpenseDate(item.expense_date || item.date || item.create_at),
      Note: item.remark || "-",
    }));

    const ws = XLSX.utils.json_to_sheet(data, { header: headers });
    ws["!cols"] = [
      { wch: 7 },
      { wch: 30 },
      { wch: 15 },
      { wch: 24 },
      { wch: 12 },
      { wch: 14 },
      { wch: 34 },
    ];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Expenses");

    const excelBuffer = XLSX.write(wb, { bookType: "xlsx", type: "array" });
    saveAs(
      new Blob([excelBuffer], {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      }),
      "Expenses.xlsx"
    );
    message.success("Expenses Excel exported successfully.");
  };

  const exportToPdf = () => {
    if (!filteredExpenses.length) {
      message.warning("No expenses to export.");
      return;
    }

    const doc = new jsPDF({ orientation: "landscape", unit: "pt", format: "a4" });
    doc.setFontSize(16);
    doc.text("Expense Management List", 40, 40);
    doc.setFontSize(9);
    doc.text(`Exported: ${new Date().toLocaleString()}`, 40, 56);

    autoTable(doc, {
      startY: 72,
      head: [[
        "No.",
        "Expense Name",
        "Reference No.",
        "Type",
        "Amount",
        "Expense Date",
        "Note",
      ]],
      body: filteredExpenses.map((item, index) => [
        index + 1,
        item.name || "",
        item.ref_no || "",
        item.expense_type_name || "-",
        formatAmount(item.amount),
        formatExpenseDate(item.expense_date || item.date || item.create_at),
        item.remark || "-",
      ]),
      styles: { fontSize: 9, cellPadding: 5, overflow: "linebreak" },
      headStyles: { fillColor: [25, 135, 84], textColor: 255 },
      alternateRowStyles: { fillColor: [245, 247, 249] },
      margin: { left: 40, right: 40 },
    });

    doc.save("Expenses.pdf");
    message.success("Expenses PDF exported successfully.");
  };

  return (
    <MainPage>
      <div className="expense-page">
        <section className="expense-summary-grid" aria-label="Expense overview">
          <article className="expense-summary-card tone-purple">
            <div className="expense-summary-top">
              <div className="expense-summary-title-wrap">
                <span className="expense-summary-icon">
                  <MdAccountBalanceWallet aria-hidden="true" />
                </span>
                <span className="expense-summary-title">TOTAL EXPENSES</span>
              </div>
              <span className="expense-summary-pill">
                +{summary.loggedCount} Expenses logged
              </span>
            </div>
            <div className="expense-summary-value">{formatAmount(summary.totalSpent)}</div>
            <div className="expense-summary-foot">
              <span>{summary.periodLabel}</span>
              {/* <WhiteSparkline points="M 3 23 C 16 19, 24 12, 36 16 C 48 20, 58 8, 74 5" /> */}
            </div>
          </article>

          <article className="expense-summary-card tone-blue">
            <div className="expense-summary-top">
              <div className="expense-summary-title-wrap">
                <span className="expense-summary-icon">
                  <MdAccountBalance aria-hidden="true" />
                </span>
                <span className="expense-summary-title">PAID VIA PAYROLL</span>
              </div>
              <span className="expense-summary-pill">Processed</span>
            </div>
            <div className="expense-summary-value">{formatAmount(summary.payrollTotal)}</div>
            <div className="expense-summary-foot">
              <span>Salaries &amp; compensations</span>
              {/* <WhiteSparkline points="M 3 24 C 15 21, 25 14, 37 16 C 50 18, 59 9, 74 5" /> */}
            </div>
          </article>

          <article className="expense-summary-card tone-orange">
            <div className="expense-summary-top">
              <div className="expense-summary-title-wrap">
                <span className="expense-summary-icon">
                  <MdApartment aria-hidden="true" />
                </span>
                <span className="expense-summary-title">OPERATIONAL COSTS</span>
              </div>
              <span className="expense-summary-pill">Approved</span>
            </div>
            <div className="expense-summary-value">{formatAmount(summary.operationalTotal)}</div>
            <div className="expense-summary-foot">
              <span>Rent, utilities &amp; software</span>
              {/* <WhiteSparkline points="M 3 25 C 16 20, 26 16, 38 14 C 52 12, 60 8, 74 5" /> */}
            </div>
          </article>

          <article className="expense-summary-card tone-green">
            <div className="expense-summary-top">
              <div className="expense-summary-title-wrap">
                <span className="expense-summary-icon">
                  <MdPendingActions aria-hidden="true" />
                </span>
                <span className="expense-summary-title">PENDING APPROVALS</span>
              </div>
              <span className="expense-summary-pill">Fully Audited</span>
            </div>
            <div className="expense-summary-value">0 Approvals</div>
            <div className="expense-summary-foot">
              <span>All claims reconciled</span>
              {/* <span className="expense-summary-bar" aria-hidden="true" /> */}
            </div>
          </article>
        </section>

        <section className="expense-toolbar" aria-label="Expense controls">
          <div className="expense-filter-controls">
            <Input
              allowClear
              prefix={<MdSearch aria-hidden="true" />}
              placeholder="Search expenses by name, reference no., ..."
              value={searchText}
              onChange={(event) => {
                const value = event.target.value;
                setSearchText(value);
                if (!value) {
                  setAppliedSearchText("");
                  setPagination((prev) => ({ ...prev, current: 1 }));
                }
              }}
              onPressEnter={applyFilter}
              className="expense-search"
            />
            <div className="expense-picker-wrap" ref={expenseTypePickerRef}>
              <button
                type="button"
                className={`expense-picker-trigger expense-type-picker-trigger ${
                  expenseTypePickerOpen ? "is-open" : ""
                }`}
                onClick={() => {
                  setExpenseTypePickerOpen((prev) => !prev);
                  setExpenseStatusPickerOpen(false);
                }}
                aria-haspopup="listbox"
                aria-expanded={expenseTypePickerOpen}
              >
                <span className="expense-picker-trigger-icon">
                  <MdReceiptLong size={16} />
                </span>
                <span className="expense-picker-trigger-text">
                  Expense Type: {selectedExpenseTypeOption.label}
                </span>
                <DownOutlined className="expense-picker-arrow" />
              </button>

              {expenseTypePickerOpen && (
                <div
                  className="expense-picker-dropdown expense-type-picker-dropdown"
                  role="listbox"
                  aria-label="Filter by expense type"
                >
                  {expenseTypeFilterOptions.map((option) => {
                    const isActive = option.value === selectedType;
                    return (
                      <button
                        type="button"
                        role="option"
                        aria-selected={isActive}
                        key={option.value ?? "all"}
                        className={`expense-picker-option ${
                          isActive ? "is-active" : ""
                        }`}
                        onClick={() => {
                          setSelectedType(option.value);
                          setAppliedType(option.value);
                          setExpenseTypePickerOpen(false);
                          setPagination((prev) => ({ ...prev, current: 1 }));
                        }}
                      >
                        <span className={`expense-picker-option-icon tone-${option.tone}`}>
                          {option.icon}
                        </span>
                        <span className="expense-picker-option-copy">
                          <strong>{option.label}</strong>
                        </span>
                        <span className={`expense-picker-option-badge tone-${option.tone}`}>
                          {option.badge}
                        </span>
                        {isActive && (
                          <MdCheckCircleOutline className="expense-picker-check" />
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="expense-picker-wrap" ref={expenseStatusPickerRef}>
              <button
                type="button"
                className={`expense-picker-trigger expense-status-picker-trigger ${
                  expenseStatusPickerOpen ? "is-open" : ""
                }`}
                onClick={() => {
                  setExpenseStatusPickerOpen((prev) => !prev);
                  setExpenseTypePickerOpen(false);
                }}
                aria-haspopup="listbox"
                aria-expanded={expenseStatusPickerOpen}
              >
                <span className="expense-picker-trigger-icon">
                  {selectedExpenseStatusOption.icon}
                </span>
                <span className="expense-picker-trigger-text">
                  {selectedExpenseStatusOption.label}
                </span>
                <DownOutlined className="expense-picker-arrow" />
              </button>

              {expenseStatusPickerOpen && (
                <div
                  className="expense-picker-dropdown expense-status-picker-dropdown"
                  role="listbox"
                  aria-label="Filter by status"
                >
                  {expenseStatusFilterOptions.map((option) => {
                    const isActive = option.value === selectedStatus;
                    return (
                      <button
                        type="button"
                        role="option"
                        aria-selected={isActive}
                        key={option.value ?? "all"}
                        className={`expense-picker-option ${
                          isActive ? "is-active" : ""
                        }`}
                        onClick={() => {
                          setSelectedStatus(option.value);
                          setAppliedStatus(option.value);
                          setExpenseStatusPickerOpen(false);
                          setPagination((prev) => ({ ...prev, current: 1 }));
                        }}
                      >
                        <span className={`expense-picker-option-icon tone-${option.tone}`}>
                          {option.icon}
                        </span>
                        <span className="expense-picker-option-copy">
                          <strong>{option.label}</strong>
                        </span>
                        <span className={`expense-picker-option-badge tone-${option.tone}`}>
                          {option.badge}
                        </span>
                        {isActive && (
                          <MdCheckCircleOutline className="expense-picker-check" />
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
            <Button
              className="expense-primary-button"
              type="primary"
              icon={<FilterOutlined />}
              onClick={applyFilter}
            >
              Filter
            </Button>
          </div>
          <div className="expense-action-controls">
            <div className="expense-export-wrap" ref={exportMenuRef}>
              <button
                type="button"
                className={`expense-export-trigger ${exportMenuOpen ? "is-open" : ""}`}
                aria-haspopup="menu"
                aria-expanded={exportMenuOpen}
                onClick={() => setExportMenuOpen((open) => !open)}
              >
                <DownloadOutlined style={{ fontSize: 15 }} aria-hidden="true" />
                <span>Export Data</span>
                <DownOutlined
                  style={{ fontSize: 11 }}
                  className={`expense-export-chevron ${exportMenuOpen ? "is-open" : ""}`}
                  aria-hidden="true"
                />
              </button>

              {exportMenuOpen && (
                <div className="expense-export-menu" role="menu" aria-label="Export expenses">
                  <button
                    type="button"
                    role="menuitem"
                    className="expense-export-option"
                    onClick={() => {
                      setExportMenuOpen(false);
                      exportToExcel();
                    }}
                  >
                    <span className="expense-export-ico is-excel" aria-hidden="true">
                      <MdTableView />
                    </span>
                    <span className="expense-export-option-text">
                      <strong>Export as Excel</strong>
                      <small>Spreadsheet format (.xlsx)</small>
                    </span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    className="expense-export-option"
                    onClick={() => {
                      setExportMenuOpen(false);
                      exportToPdf();
                    }}
                  >
                    <span className="expense-export-ico is-pdf" aria-hidden="true">
                      <MdPictureAsPdf />
                    </span>
                    <span className="expense-export-option-text">
                      <strong>Export as PDF</strong>
                      <small>Printable document (.pdf)</small>
                    </span>
                  </button>
                </div>
              )}
            </div>
            <Button
              className="expense-new-button"
              type="primary"
              icon={<MdAdd />}
              onClick={openNewModal}
            >
              New Expense
            </Button>
          </div>
        </section>

        <Table
          className="expense-table"
          dataSource={filteredExpenses}
          loading={loading}
          rowKey="id"
          scroll={{ x: 960 }}
          pagination={{
            current: pagination.current,
            pageSize: pagination.pageSize,
            showSizeChanger: true,
            pageSizeOptions: ["8", "10", "20", "50"],
            showTotal: (total, range) =>
              total ? `Showing ${range[0]} to ${range[1]} of ${total} entries` : "0 entries",
            onChange: (page, pageSize) => setPagination({ current: page, pageSize }),
          }}
          columns={[
            {
              key: "no",
              title: "No.",
              width: 68,
              align: "center",
              render: (_, __, index) =>
                (pagination.current - 1) * pagination.pageSize + index + 1,
            },
            {
              key: "name",
              title: "Expense Name",
              dataIndex: "name",
              sorter: (a, b) => String(a.name ?? "").localeCompare(String(b.name ?? "")),
              render: (value, expense) => (
                <div className="expense-name-cell">
                  <span className={`expense-item-icon ${getTypeToneClass(expense.expense_type_name)}`}>
                    {getExpenseIcon(value, expense.expense_type_name)}
                  </span>
                  <span>{value}</span>
                </div>
              ),
            },
            {
              key: "ref_no",
              title: "Reference No.",
              dataIndex: "ref_no",
              sorter: (a, b) => String(a.ref_no ?? "").localeCompare(String(b.ref_no ?? "")),
              render: (value) =>
                value ? <span className="expense-ref-pill">{value}</span> : "—",
            },
            {
              key: "type",
              title: "Type",
              dataIndex: "expense_type_name",
              sorter: (a, b) =>
                String(a.expense_type_name ?? "").localeCompare(
                  String(b.expense_type_name ?? "")
                ),
              render: (_, expense) => {
                const typeName = expense.expense_type_name;
                return typeName ? (
                  <Tag className={`expense-type-pill ${getTypeToneClass(typeName)}`}>
                    {typeName}
                  </Tag>
                ) : (
                  "—"
                );
              },
            },
            {
              key: "amount",
              title: "Amount",
              dataIndex: "amount",
              align: "right",
              sorter: (a, b) => (Number(a.amount) || 0) - (Number(b.amount) || 0),
              render: (value) => (
                <span className="expense-amount">{formatAmount(value)}</span>
              ),
            },
            {
              key: "expense_date",
              title: "Expense Date",
              dataIndex: "expense_date",
              render: (_, expense) => (
                <span className="expense-date">
                  {formatExpenseDate(
                    expense.expense_date || expense.date || expense.create_at
                  )}
                </span>
              ),
            },
            {
              key: "note",
              title: "Note",
              dataIndex: "remark",
              render: (_, expense) => (
                <span className="expense-note">{expense.remark || "—"}</span>
              ),
            },
            {
              key: "action",
              title: "Action",
              align: "center",
              width: 120,
              render: (_, expense) => (
                <Space size={8}>
                  <Button
                    className="expense-edit-button"
                    type="primary"
                    icon={<MdEdit />}
                    aria-label={`Edit ${expense.name}`}
                    onClick={() => editExpense(expense)}
                  />
                  <Button
                    className="expense-delete-button"
                    type="primary"
                    danger
                    icon={<MdDelete />}
                    aria-label={`Delete ${expense.name}`}
                    onClick={() => deleteExpense(expense)}
                  />
                </Space>
              ),
            },
          ]}
        />
      </div>

      <Modal
        className="expense-form-modal"
        title={null}
        open={visible}
        onCancel={closeModal}
        footer={null}
        width={620}
        centered
        closeIcon={<MdClose />}
        forceRender
      >
        <div className="expense-modal-head">
          <div className="expense-modal-badge">
            <MdAccountBalanceWallet />
          </div>
          <div className="expense-modal-title-wrap">
            <h3>{editingId === null ? "New Expense" : "Edit Expense"}</h3>
            <p>Record an operational or payroll expense entry with type, amount, and date.</p>
          </div>
        </div>

        <Form form={form} layout="vertical" onFinish={saveExpense} className="expense-modal-form">
          <Row gutter={[16, 4]}>
            <Col xs={24} md={12}>
              <Form.Item
                name="ref_no"
                label="Reference No."
                rules={[{ required: true, message: "Please enter a reference number." }]}
              >
                <Input
                  prefix={<MdLabelOutline className="expense-input-ico" />}
                  placeholder="e.g., EXP016"
                  maxLength={50}
                />
              </Form.Item>
            </Col>
            <Col xs={24} md={12}>
              <Form.Item
                name="name"
                label="Expense Name"
                rules={[{ required: true, message: "Please enter an expense name." }]}
              >
                <Input
                  prefix={<MdReceiptLong className="expense-input-ico" />}
                  placeholder="Enter expense name"
                  maxLength={120}
                />
              </Form.Item>
            </Col>
            <Col xs={24} md={12}>
              <Form.Item name="expense_type_id" label="Expense Type">
                <Select
                  allowClear
                  placeholder="Select expense type"
                  options={expenseTypes.map((item) => ({
                    label: item.name,
                    value: item.id,
                  }))}
                />
              </Form.Item>
            </Col>
            <Col xs={24} md={12}>
              <Form.Item
                name="amount"
                label="Amount"
                rules={[{ required: true, message: "Please enter an amount." }]}
              >
                <InputNumber
                  min={0}
                  precision={2}
                  controls={false}
                  prefix={<span className="expense-currency-prefix">$</span>}
                  placeholder="0.00"
                  className="expense-modal-number"
                />
              </Form.Item>
            </Col>
            <Col xs={24} md={12}>
              <Form.Item
                name="expense_date"
                label="Expense Date"
                rules={[{ required: true, message: "Please select a date." }]}
              >
                <DatePicker className="expense-modal-date" format="YYYY-MM-DD" />
              </Form.Item>
            </Col>
            <Col span={24}>
              <Form.Item name="remark" label="Note / Remark">
                <div className="expense-textarea-wrap">
                  <MdDescription className="expense-textarea-ico" />
                  <Input.TextArea
                    placeholder="Enter expense note or details..."
                    rows={3}
                    maxLength={255}
                    showCount
                  />
                </div>
              </Form.Item>
            </Col>
          </Row>

          <div className="expense-modal-footer">
            <Button className="expense-modal-cancel" onClick={closeModal}>
              Cancel
            </Button>
            <Button
              className="expense-modal-submit"
              type="primary"
              htmlType="submit"
              icon={<MdAdd />}
              loading={loading}
            >
              {editingId === null ? "Save Expense" : "Update Expense"}
            </Button>
          </div>
        </Form>
      </Modal>
    </MainPage>
  );
}

export default ExpansePage;
