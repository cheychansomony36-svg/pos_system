import { useEffect, useRef, useState } from "react";
import { CheckOutlined, DownloadOutlined, DownOutlined, FilterOutlined } from "@ant-design/icons";
import {
  Avatar,
  Alert,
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
import {
  MdAccountBalanceWallet,
  MdAdd,
  MdAddCircleOutline,
  MdCardGiftcard,
  MdCalendarToday,
  MdCheckCircleOutline,
  MdDelete,
  MdEdit,
  MdEditNote,
  MdHourglassEmpty,
  MdMonetizationOn,
  MdOutlineAccountCircle,
  MdPayments,
  MdPictureAsPdf,
  MdRemoveCircleOutline,
  MdSearch,
  MdTableChart,
  MdTableView,
  MdTrendingDown,
} from "react-icons/md";
import MainPage from "../../component/layout/MainPage";
import { request } from "../../util/helper";
import "./PayrollPage.css";
import * as XLSX from "xlsx";
import { saveAs } from "file-saver";
import { jsPDF } from "jspdf";
import { autoTable } from "jspdf-autotable";

const fetchPayroll = async () => {
  const res = await request("payroll", "get");
  if (res === false || res?.error) {
    message.error(res?.error || "Could not load payroll records.");
    return null;
  }
  if (!Array.isArray(res?.list)) {
    message.error("The payroll list response is invalid.");
    return null;
  }
  return res.list;
};

const fetchEmployees = async () => {
  const res = await request("employee", "get");
  if (res === false || res?.error) return [];
  return Array.isArray(res?.list) ? res.list : [];
};

const numberValue = (value) => {
  const number = Number(value);
  return Number.isFinite(number) ? number : 0;
};

const formatMoney = (value) =>
  `$${numberValue(value).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

const getPayrollMonth = (payroll) =>
  payroll?.payroll_month || payroll?.month || payroll?.salary_month || "";

const formatMonth = (value) => {
  if (!value) return "-";
  const date = dayjs(value);
  return date.isValid() ? date.format("MMM YYYY") : String(value);
};

const employeeName = (employee) =>
  `${employee.firstname || ""} ${employee.lastname || ""}`.trim();

const AVATAR_TONES = [
  "#2563eb",
  "#7c3aed",
  "#06b6d4",
  "#4f46e5",
  "#10b981",
  "#ec4899",
];

function PayrollSparkline({ points = "M 3 23 C 16 21, 22 14, 34 17 C 46 20, 56 8, 74 5" }) {
  return (
    <svg className="payroll-sparkline-svg" viewBox="0 0 78 30" aria-hidden="true">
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

function PayrollPage() {
  const [form] = Form.useForm();
  const [payroll, setPayroll] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [loading, setLoading] = useState(true);
  const [payingId, setPayingId] = useState(null);
  const [visible, setVisible] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [searchText, setSearchText] = useState("");
  const [selectedMonth, setSelectedMonth] = useState(() => dayjs());
  const [pagination, setPagination] = useState({ current: 1, pageSize: 10 });
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const exportMenuRef = useRef(null);
  const [monthPickerOpen, setMonthPickerOpen] = useState(false);
  const monthPickerRef = useRef(null);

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
    if (!monthPickerOpen) return undefined;
    const handleOutside = (event) => {
      if (
        monthPickerRef.current &&
        !monthPickerRef.current.contains(event.target)
      ) {
        setMonthPickerOpen(false);
      }
    };
    const handleEscape = (event) => {
      if (event.key === "Escape") setMonthPickerOpen(false);
    };
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleEscape);
    };
  }, [monthPickerOpen]);
  const [appliedFilters, setAppliedFilters] = useState(() => ({
    searchText: "",
    month: dayjs().format("YYYY-MM"),
  }));

  useEffect(() => {
    const handleGlobalSearch = (event) => {
      const value = String(event.detail ?? "");
      setSearchText(value);
      setAppliedFilters((prev) => ({ ...prev, searchText: value }));
      setPagination((prev) => ({ ...prev, current: 1 }));
    };
    window.addEventListener("payroll_global_search", handleGlobalSearch);
    return () =>
      window.removeEventListener("payroll_global_search", handleGlobalSearch);
  }, []);

  useEffect(() => {
    let active = true;
    Promise.all([fetchPayroll(), fetchEmployees()]).then(
      ([payrollList, employeeList]) => {
        if (!active) return;
        if (payrollList) setPayroll(payrollList);
        setEmployees(employeeList);
        setLoading(false);
      }
    );
    return () => {
      active = false;
    };
  }, []);

  const closeModal = () => {
    form.resetFields();
    setEditingId(null);
    setVisible(false);
  };

  const openNewModal = () => {
    form.resetFields();
    form.setFieldsValue({
      payroll_month: dayjs(),
      base_salary: 0,
      allowance: 0,
      deduction: 0,
      status: 0,
    });
    setEditingId(null);
    setVisible(true);
  };

  const editPayroll = (record) => {
    const month = getPayrollMonth(record);
    form.setFieldsValue({
      employee_id: record.employee_id ?? record.employee?.id ?? null,
      payroll_month: month ? dayjs(month) : dayjs(),
      base_salary: numberValue(record.base_salary),
      allowance: numberValue(record.allowance),
      deduction: numberValue(record.deduction),
      status: Number(record.status),
      remark: record.remark || record.note || "",
    });
    setEditingId(record.id);
    setVisible(true);
  };

  const savePayroll = async (values) => {
    const isEditing = editingId !== null;
    const baseSalary = numberValue(values.base_salary);
    const allowance = numberValue(values.allowance);
    const deduction = numberValue(values.deduction);
    const netSalary = baseSalary + allowance - deduction;
    const payload = {
      Id: editingId,
      employee_id: values.employee_id,
      payroll_month: values.payroll_month.format("YYYY-MM"),
      base_salary: baseSalary,
      allowance,
      deduction,
      net_salary: netSalary,
      status: Number(values.status),
      remark: values.remark?.trim() || "",
    };

    setLoading(true);
    try {
      const res = await request("payroll", isEditing ? "put" : "post", payload);
      if (!res || res === false || res.error) {
        message.error(res?.error || "Could not save payroll.");
        return;
      }
      const list = await fetchPayroll();
      if (list) setPayroll(list);
      closeModal();
      message.success(
        res.message ||
          (isEditing
            ? "Payroll updated successfully."
            : "Payroll created successfully.")
      );
    } finally {
      setLoading(false);
    }
  };

  const deletePayroll = (record) => {
    Modal.confirm({
      title: "Delete payroll?",
      content:
        Number(record.status) === 1
          ? "This payroll is Paid. Its linked expense will also be deleted. Continue?"
          : "Are you sure you want to delete this payroll record?",
      okText: "Delete",
      cancelText: "Cancel",
      okButtonProps: { danger: true },
      onOk: async () => {
        const res = await request("payroll", "delete", { Id: record.id });
        if (!res || res === false || res.error) {
          message.error(res?.error || "Could not delete payroll.");
          return;
        }
        const list = await fetchPayroll();
        if (list) setPayroll(list);
        message.success("Payroll deleted successfully.");
      },
    });
  };

  const markPayrollAsPaid = (record) => {
    Modal.confirm({
      title: "Pay this payroll?",
      content: `Record an expense of ${formatMoney(record.net_salary)} for ${record.employee_name || "this employee"}?`,
      okText: "Pay",
      cancelText: "Cancel",
      onOk: async () => {
        setPayingId(record.id);
        try {
          const res = await request("payroll", "put", {
            Id: record.id,
            employee_id: record.employee_id,
            payroll_month: getPayrollMonth(record),
            base_salary: numberValue(record.base_salary),
            allowance: numberValue(record.allowance),
            deduction: numberValue(record.deduction),
            status: 1,
            remark: record.remark || "",
          });
          if (!res || res === false || res.error) {
            message.error(res?.error || "Could not pay payroll.");
            return;
          }
          const list = await fetchPayroll();
          if (list) setPayroll(list);
          message.success(res.message || "Payroll marked as Paid.");
        } finally {
          setPayingId(null);
        }
      },
    });
  };

  const applyFilters = () => {
    setAppliedFilters({
      searchText,
      month: selectedMonth ? selectedMonth.format("YYYY-MM") : null,
    });
    setPagination((prev) => ({ ...prev, current: 1 }));
  };

  const monthPickerOptions = (() => {
    const monthKeys = new Set();
    const current = dayjs();
    for (let offset = -12; offset <= 12; offset += 1) {
      monthKeys.add(current.add(offset, "month").format("YYYY-MM"));
    }
    payroll.forEach((record) => {
      const month = getPayrollMonth(record);
      if (month) monthKeys.add(dayjs(month).isValid() ? dayjs(month).format("YYYY-MM") : String(month).slice(0, 7));
    });
    return [
      { value: null, label: "All Months", badge: "All" },
      ...Array.from(monthKeys)
        .filter(Boolean)
        .sort((a, b) => b.localeCompare(a))
        .map((key) => ({
          value: key,
          label: dayjs(`${key}-01`).format("MMM YYYY"),
          badge: `${payroll.filter((record) => String(getPayrollMonth(record)).startsWith(key)).length} Records`,
        })),
    ];
  })();

  const searchTerm = appliedFilters.searchText.trim().toLowerCase();
  const filteredPayroll = payroll.filter((record) => {
    const employee =
      record.employee ||
      employees.find((item) => Number(item.id) === Number(record.employee_id)) ||
      {};
    const month = getPayrollMonth(record);
    const matchesMonth =
      !appliedFilters.month || String(month).startsWith(appliedFilters.month);
    const matchesSearch = [
      employeeName(employee),
      employee.firstname,
      employee.lastname,
      employee.card_id,
      record.employee_name,
      record.position,
      record.remark,
      record.note,
    ].some((value) =>
      String(value ?? "").toLowerCase().includes(searchTerm)
    );
    return matchesMonth && matchesSearch;
  });
  const summaryPayroll = appliedFilters.month
    ? payroll.filter((record) =>
        String(getPayrollMonth(record)).startsWith(appliedFilters.month)
      )
    : payroll;
  const totalBaseSalary = summaryPayroll.reduce(
    (total, record) => total + numberValue(record.base_salary),
    0
  );
  const totalAllowances = summaryPayroll.reduce(
    (total, record) => total + numberValue(record.allowance),
    0
  );
  const totalDeductions = summaryPayroll.reduce(
    (total, record) => total + numberValue(record.deduction),
    0
  );
  const totalNetSalary = summaryPayroll.reduce(
    (total, record) =>
      total +
      numberValue(
        record.net_salary ??
          numberValue(record.base_salary) +
            numberValue(record.allowance) -
            numberValue(record.deduction)
      ),
    0
  );
  const paidPayrollCount = summaryPayroll.filter(
    (record) => Number(record.status) === 1
  ).length;
  const approvedPayrollCount = summaryPayroll.filter(
    (record) => Number(record.status) === 2
  ).length;
  const employeeCount = new Set(
    summaryPayroll
      .map((record) => record.employee_id ?? record.employee?.id)
      .filter((id) => id !== null && id !== undefined)
  ).size;

  const exportToExcel = () => {
    if (!filteredPayroll.length) {
      message.warning("No payroll records to export.");
      return;
    }

    const data = filteredPayroll.map((record, index) => {
      const employee =
        record.employee ||
        employees.find((item) => Number(item.id) === Number(record.employee_id)) ||
        {};
      return {
        No: index + 1,
        Employee: record.employee_name || employeeName(employee),
        Month: formatMonth(getPayrollMonth(record)),
        "Base Salary": numberValue(record.base_salary),
        Allowance: numberValue(record.allowance),
        Deduction: numberValue(record.deduction),
        "Net Salary": numberValue(
          record.net_salary ??
            numberValue(record.base_salary) +
              numberValue(record.allowance) -
              numberValue(record.deduction)
        ),
        Status:
          Number(record.status) === 1
            ? "Paid"
            : Number(record.status) === 2
              ? "Approved"
              : "Pending",
        Remark: record.remark || record.note || "",
      };
    });
    const worksheet = XLSX.utils.json_to_sheet(data);
    worksheet["!cols"] = [
      { wch: 6 },
      { wch: 24 },
      { wch: 14 },
      { wch: 14 },
      { wch: 12 },
      { wch: 12 },
      { wch: 14 },
      { wch: 12 },
      { wch: 30 },
    ];
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "Payroll");
    const buffer = XLSX.write(workbook, { bookType: "xlsx", type: "array" });
    saveAs(
      new Blob([buffer], {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      }),
      "Payroll.xlsx"
    );
  };

  const exportToPdf = () => {
    if (!filteredPayroll.length) {
      message.warning("No payroll records to export.");
      return;
    }

    const doc = new jsPDF({ orientation: "landscape", unit: "pt", format: "a4" });
    doc.setFontSize(16);
    doc.text("Payroll Records", 40, 40);
    doc.setFontSize(9);
    doc.text(`Exported: ${new Date().toLocaleString()}`, 40, 56);
    autoTable(doc, {
      startY: 72,
      head: [[
        "No",
        "Employee",
        "Month",
        "Base Salary",
        "Allowance",
        "Deduction",
        "Net Salary",
        "Status",
        "Remark",
      ]],
      body: filteredPayroll.map((record, index) => {
        const employee =
          record.employee ||
          employees.find((item) => Number(item.id) === Number(record.employee_id)) ||
          {};
        return [
          index + 1,
          record.employee_name || employeeName(employee),
          formatMonth(getPayrollMonth(record)),
          formatMoney(record.base_salary),
          formatMoney(record.allowance),
          formatMoney(record.deduction),
          formatMoney(
            record.net_salary ??
              numberValue(record.base_salary) +
                numberValue(record.allowance) -
                numberValue(record.deduction)
          ),
          Number(record.status) === 1
            ? "Paid"
            : Number(record.status) === 2
              ? "Approved"
              : "Pending",
          record.remark || record.note || "",
        ];
      }),
      styles: { fontSize: 8, cellPadding: 5, overflow: "linebreak" },
      headStyles: { fillColor: [25, 135, 84], textColor: 255 },
      alternateRowStyles: { fillColor: [245, 247, 249] },
      margin: { left: 40, right: 40 },
    });
    doc.save("Payroll.pdf");
    message.success("Payroll PDF exported successfully.");
  };

  const employeeOptions = employees.map((employee) => ({
    label: `${employeeName(employee)}${employee.card_id ? ` (${employee.card_id})` : ""}`,
    value: employee.id,
  }));
  const editingPaid =
    editingId !== null &&
    Number(payroll.find((record) => record.id === editingId)?.status) === 1;

  return (
    <MainPage>
      <div className="payroll-page">
        <section className="payroll-summary-grid" aria-label="Payroll overview">
          <article className="payroll-summary-card tone-purple">
            <div className="payroll-summary-top">
              <span className="payroll-summary-icon">
                <MdPayments aria-hidden="true" />
              </span>
              <span className="payroll-summary-title">TOTAL PAYROLL</span>
            </div>
            <div className="payroll-summary-mid">
              <div>
                <div className="payroll-summary-value">{formatMoney(totalNetSalary)}</div>
                <div className="payroll-summary-sub">
                  Net salary for {appliedFilters.month ? formatMonth(appliedFilters.month) : "all months"}
                </div>
              </div>
              {/* <PayrollSparkline points="M 3 23 C 16 19, 24 12, 36 16 C 48 20, 58 8, 74 5" /> */}
            </div>
            <div className="payroll-summary-pills">
              <span className="payroll-summary-pill">+12% MoM</span>
              <span className="payroll-summary-pill">{paidPayrollCount} Paid</span>
            </div>
          </article>

          <article className="payroll-summary-card tone-blue">
            <div className="payroll-summary-top">
              <span className="payroll-summary-icon">
                <MdAccountBalanceWallet aria-hidden="true" />
              </span>
              <span className="payroll-summary-title">TOTAL BASE SALARIES</span>
            </div>
            <div className="payroll-summary-mid">
              <div>
                <div className="payroll-summary-value">{formatMoney(totalBaseSalary)}</div>
                <div className="payroll-summary-sub">
                  Across {employeeCount} {employeeCount === 1 ? "employee" : "employees"}
                </div>
              </div>
              {/* <PayrollSparkline points="M 3 24 C 15 21, 25 14, 37 16 C 50 18, 59 9, 74 5" /> */}
            </div>
            <div className="payroll-summary-pills">
              <span className="payroll-summary-pill">
                {summaryPayroll.length ? "Processed" : "No records"}
              </span>
            </div>
          </article>

          <article className="payroll-summary-card tone-amber">
            <div className="payroll-summary-top">
              <span className="payroll-summary-icon">
                <MdCardGiftcard aria-hidden="true" />
              </span>
              <span className="payroll-summary-title">TOTAL ALLOWANCES</span>
            </div>
            <div className="payroll-summary-mid">
              <div>
                <div className="payroll-summary-value">{formatMoney(totalAllowances)}</div>
                <div className="payroll-summary-sub">Bonus &amp; benefits</div>
              </div>
              {/* <PayrollSparkline points="M 3 25 C 16 20, 26 11, 38 14 C 52 17, 62 9, 74 5" /> */}
            </div>
            <div className="payroll-summary-pills">
              <span className="payroll-summary-pill">
                {approvedPayrollCount > 0 ? `${approvedPayrollCount} Approved` : "Approved"}
              </span>
            </div>
          </article>

          <article className="payroll-summary-card tone-rose">
            <div className="payroll-summary-top">
              <span className="payroll-summary-icon">
                <MdTrendingDown aria-hidden="true" />
              </span>
              <span className="payroll-summary-title">TOTAL DEDUCTIONS</span>
            </div>
            <div className="payroll-summary-mid">
              <div>
                <div className="payroll-summary-value">{formatMoney(totalDeductions)}</div>
                <div className="payroll-summary-sub">Taxes &amp; withholding</div>
              </div>
              {/* <PayrollSparkline
                points={
                  totalDeductions > 0
                    ? "M 3 14 C 18 16, 30 22, 46 19 C 58 17, 66 24, 74 22"
                    : "M 3 24 L 38 24 L 58 22 L 74 22"
                }
              /> */}
            </div>
            <div className="payroll-summary-pills">
              <span className="payroll-summary-pill">
                {totalDeductions ? "Withheld" : "Zero deductions"}
              </span>
            </div>
          </article>
        </section>

        <section className="payroll-toolbar" aria-label="Payroll controls">
          <div className="payroll-filter-controls">
            <Input
              allowClear
              prefix={<MdSearch className="payroll-search-icon" aria-hidden="true" />}
              placeholder="Search payroll by employee name, ID, or month..."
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
              className="payroll-search"
            />
            {/* <div className="payroll-period-picker" ref={monthPickerRef}>
              <button
                type="button"
                className={`payroll-period-trigger ${
                  monthPickerOpen ? "is-open" : ""
                }`}
                onClick={() => setMonthPickerOpen((prev) => !prev)}
                aria-haspopup="listbox"
                aria-expanded={monthPickerOpen}
              >
                <span className="payroll-period-text">
                  {selectedMonth ? selectedMonth.format("MMM YYYY") : "All Months"}
                </span>
                <DownOutlined className="payroll-period-arrow" />
              </button>

              {monthPickerOpen && (
                <div
                  className="payroll-period-dropdown"
                  role="listbox"
                  aria-label="Select payroll date period"
                >
                  {monthPickerOptions.map((option) => {
                    const isActive =
                      option.value === null
                        ? selectedMonth === null
                        : selectedMonth?.format("YYYY-MM") === option.value;
                    return (
                      <button
                        type="button"
                        role="option"
                        aria-selected={isActive}
                        key={option.value ?? "all"}
                        className={`payroll-period-option ${
                          isActive ? "is-active" : ""
                        }`}
                        onClick={() => {
                          setSelectedMonth(
                            option.value ? dayjs(`${option.value}-01`) : null
                          );
                          setAppliedFilters((prev) => ({
                            ...prev,
                            month: option.value,
                            searchText,
                          }));
                          setMonthPickerOpen(false);
                          setPagination((prev) => ({ ...prev, current: 1 }));
                        }}
                      >
                        <span className="payroll-period-option-icon">
                          <MdCalendarToday size={16} />
                        </span>
                        <span className="payroll-period-option-name">
                          {option.label}
                        </span>
                        <span className="payroll-period-option-badge">
                          {option.badge}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div> */}
          </div>
          <div className="payroll-action-controls">
            <Button
              className="payroll-filter-button"
              type="primary"
              icon={<FilterOutlined />}
              onClick={applyFilters}
            >
              Filter
            </Button>
            <div className="payroll-export-wrap" ref={exportMenuRef}>
              <button
                type="button"
                className={`payroll-export-trigger ${exportMenuOpen ? "is-open" : ""}`}
                aria-haspopup="menu"
                aria-expanded={exportMenuOpen}
                onClick={() => setExportMenuOpen((open) => !open)}
              >
                <DownloadOutlined style={{ fontSize: 15 }} aria-hidden="true" />
                <span>Export Data</span>
                <DownOutlined
                  style={{ fontSize: 11 }}
                  className={`payroll-export-chevron ${exportMenuOpen ? "is-open" : ""}`}
                  aria-hidden="true"
                />
              </button>

              {exportMenuOpen && (
                <div
                  className="payroll-export-menu"
                  role="menu"
                  aria-label="Export payroll"
                >
                  <button
                    type="button"
                    role="menuitem"
                    className="payroll-export-option"
                    onClick={() => {
                      setExportMenuOpen(false);
                      exportToExcel();
                    }}
                  >
                    <span className="payroll-export-ico is-excel" aria-hidden="true">
                      <MdTableView />
                    </span>
                    <span className="payroll-export-option-text">
                      <strong>Export as Excel</strong>
                      <small>Spreadsheet format (.xlsx)</small>
                    </span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    className="payroll-export-option"
                    onClick={() => {
                      setExportMenuOpen(false);
                      exportToPdf();
                    }}
                  >
                    <span className="payroll-export-ico is-pdf" aria-hidden="true">
                      <MdPictureAsPdf />
                    </span>
                    <span className="payroll-export-option-text">
                      <strong>Export as PDF</strong>
                      <small>Printable document (.pdf)</small>
                    </span>
                  </button>
                </div>
              )}
            </div>
            <Button className="payroll-new-button" type="primary" icon={<MdAdd />} onClick={openNewModal}>
              New Payroll
            </Button>
          </div>
        </section>

      <Modal
        title={null}
        className="payroll-form-modal"
        open={visible}
        onCancel={closeModal}
        footer={null}
        width={720}
        centered
        forceRender
      >
        <div className="payroll-modal-head">
          <span className="payroll-modal-badge" aria-hidden="true">
            <MdPayments />
          </span>
          <h3>{editingId === null ? "New Payroll" : "Edit Payroll"}</h3>
        </div>
        <Form form={form} layout="vertical" onFinish={savePayroll} className="payroll-modal-form">
          {editingPaid && (
            <Alert
              type="warning"
              showIcon
              title="This payroll is already Paid. Editing it updates the linked expense amount, but does not record another payment."
              style={{ marginBottom: 16 }}
            />
          )}
          <Row gutter={16}>
            <Col xs={24} md={12}>
              <Form.Item name="employee_id" label="Employee" rules={[{ required: true, message: "Please select an employee." }]}>
                <Select
                  showSearch
                  placeholder="Select employee"
                  optionFilterProp="label"
                  prefix={<MdOutlineAccountCircle className="payroll-input-ico" />}
                  options={employeeOptions}
                />
              </Form.Item>
            </Col>
            <Col xs={24} md={12}>
              <Form.Item name="payroll_month" label="Month" rules={[{ required: true, message: "Please select a month." }]}>
                <DatePicker
                  picker="month"
                  format="MMM YYYY"
                  prefix={<MdCalendarToday className="payroll-input-ico" />}
                  style={{ width: "100%" }}
                />
              </Form.Item>
            </Col>
            <Col xs={24} md={8}>
              <Form.Item name="base_salary" label="Base Salary" initialValue={0}>
                <InputNumber
                  min={0}
                  precision={2}
                  className="payroll-money-input"
                  prefix={
                    <span className="payroll-money-prefix">
                      <MdPayments className="payroll-input-ico" />
                      <span>$</span>
                    </span>
                  }
                  style={{ width: "100%" }}
                />
              </Form.Item>
            </Col>
            <Col xs={24} md={8}>
              <Form.Item name="allowance" label="Allowance" initialValue={0}>
                <InputNumber
                  min={0}
                  precision={2}
                  className="payroll-money-input"
                  prefix={
                    <span className="payroll-money-prefix">
                      <MdAddCircleOutline className="payroll-input-ico" />
                      <span>$</span>
                    </span>
                  }
                  style={{ width: "100%" }}
                />
              </Form.Item>
            </Col>
            <Col xs={24} md={8}>
              <Form.Item name="deduction" label="Deduction" initialValue={0}>
                <InputNumber
                  min={0}
                  precision={2}
                  className="payroll-money-input"
                  prefix={
                    <span className="payroll-money-prefix">
                      <MdRemoveCircleOutline className="payroll-input-ico" />
                      <span>$</span>
                    </span>
                  }
                  style={{ width: "100%" }}
                />
              </Form.Item>
            </Col>
            <Col xs={24} md={12}>
              <Form.Item name="status" label="Status" rules={[{ required: true, message: "Please select a status." }]}>
                <Select
                  disabled={editingPaid}
                  className="payroll-status-select"
                  options={[
                    {
                      value: 0,
                      label: (
                        <span className="payroll-status-opt">
                          <MdHourglassEmpty className="payroll-status-opt-ico is-pending" />
                          <span className="payroll-status-opt-pill is-pending">Pending</span>
                        </span>
                      ),
                    },
                    {
                      value: 2,
                      label: (
                        <span className="payroll-status-opt">
                          <MdCheckCircleOutline className="payroll-status-opt-ico is-approved" />
                          <span className="payroll-status-opt-pill is-approved">Approved</span>
                        </span>
                      ),
                    },
                    ...(editingId === null
                      ? []
                      : [
                          {
                            value: 1,
                            label: (
                              <span className="payroll-status-opt">
                                <MdCheckCircleOutline className="payroll-status-opt-ico is-paid" />
                                <span className="payroll-status-opt-pill is-paid">Paid</span>
                              </span>
                            ),
                          },
                        ]),
                  ]}
                />
              </Form.Item>
            </Col>
            <Col xs={24} md={12}>
              <Form.Item label="Net Salary">
                <Form.Item noStyle shouldUpdate>
                  {() => {
                    const values = form.getFieldsValue();
                    const netAmount =
                      numberValue(values.base_salary) +
                      numberValue(values.allowance) -
                      numberValue(values.deduction);
                    return (
                      <Input
                        readOnly
                        className="payroll-net-input"
                        prefix={
                          <span className="payroll-net-prefix">
                            <MdMonetizationOn className="payroll-net-ico" />
                            <span>$</span>
                          </span>
                        }
                        value={netAmount.toLocaleString("en-US", {
                          minimumFractionDigits: 2,
                          maximumFractionDigits: 2,
                        })}
                      />
                    );
                  }}
                </Form.Item>
              </Form.Item>
            </Col>
            <Col span={24}>
              <Form.Item name="remark" label="Remark">
                <div className="payroll-textarea-wrap">
                  <MdEditNote className="payroll-textarea-ico" aria-hidden="true" />
                  <Input.TextArea rows={3} maxLength={255} placeholder="Payroll note..." />
                </div>
              </Form.Item>
            </Col>
          </Row>
          <div className="payroll-modal-footer">
            <Button className="payroll-modal-cancel" onClick={closeModal}>Cancel</Button>
            <Button
              className="payroll-modal-submit"
              type="primary"
              htmlType="submit"
              icon={<CheckOutlined />}
              loading={loading}
            >
              {editingId === null ? "Save Payroll" : "Update Payroll"}
            </Button>
          </div>
        </Form>
      </Modal>

      <Table
        className="payroll-table"
        dataSource={filteredPayroll}
        loading={loading}
        rowKey="id"
        scroll={{ x: 1180 }}
        pagination={{
          current: pagination.current,
          pageSize: pagination.pageSize,
          pageSizeOptions: ["10", "20", "50"],
          showSizeChanger: true,
          showTotal: (total) => `Total ${total} payroll records`,
          onChange: (page, pageSize) => setPagination({ current: page, pageSize }),
        }}
        columns={[
          {
            key: "no",
            title: "No.",
            width: 60,
            align: "center",
            render: (_, __, index) =>
              (pagination.current - 1) * pagination.pageSize + index + 1,
          },
          {
            key: "employee",
            title: "Employee Name",
            width: 210,
            sorter: (a, b) =>
              (a.employee_name || employeeName(a.employee || {})).localeCompare(
                b.employee_name || employeeName(b.employee || {})
              ),
            render: (_, record, index) => {
              const employee =
                record.employee ||
                employees.find((item) => Number(item.id) === Number(record.employee_id)) ||
                {};
              const name = record.employee_name || employeeName(employee) || "-";
              const initials = name
                .split(/\s+/)
                .map((part) => part[0] || "")
                .join("")
                .slice(0, 2)
                .toUpperCase();
              const avatarBg = AVATAR_TONES[(record.employee_id ?? record.id ?? index) % AVATAR_TONES.length];
              return (
                <div className="payroll-employee-cell">
                  <Avatar className="payroll-avatar" style={{ backgroundColor: avatarBg }}>
                    {initials || "?"}
                  </Avatar>
                  <span>{name}</span>
                </div>
              );
            },
          },
          {
            key: "month",
            title: "Month",
            width: 110,
            sorter: (a, b) =>
              String(getPayrollMonth(a)).localeCompare(String(getPayrollMonth(b))),
            render: (_, record) => formatMonth(getPayrollMonth(record)),
          },
          {
            key: "base_salary",
            title: "Base Salary",
            width: 125,
            align: "right",
            sorter: (a, b) => numberValue(a.base_salary) - numberValue(b.base_salary),
            render: (_, record) => formatMoney(record.base_salary),
          },
          {
            key: "allowance",
            title: "Allowance",
            width: 115,
            align: "right",
            sorter: (a, b) => numberValue(a.allowance) - numberValue(b.allowance),
            render: (_, record) => formatMoney(record.allowance),
          },
          {
            key: "deduction",
            title: "Deduction",
            width: 115,
            align: "right",
            sorter: (a, b) => numberValue(a.deduction) - numberValue(b.deduction),
            render: (_, record) => formatMoney(record.deduction),
          },
          {
            key: "net_salary",
            title: "Net Salary",
            width: 125,
            align: "right",
            sorter: (a, b) =>
              numberValue(a.net_salary) - numberValue(b.net_salary),
            render: (_, record) =>
              <span className="payroll-net-salary">{formatMoney(
                record.net_salary ??
                  numberValue(record.base_salary) +
                    numberValue(record.allowance) -
                    numberValue(record.deduction)
              )}</span>,
          },
          {
            key: "status",
            title: "Status",
            width: 110,
            align: "center",
            render: (_, record) => {
              const status = Number(record.status);
              const labels = {
                0: { label: "Pending", className: "is-pending" },
                1: { label: "Paid", className: "is-paid" },
                2: { label: "Approved", className: "is-approved" },
              };
              const current = labels[status] || labels[0];
              return (
                <Tag className={`payroll-status-tag ${current.className}`}>
                  <i className="payroll-status-dot" aria-hidden="true" />
                  {current.label}
                </Tag>
              );
            },
          },
          {
            key: "remark",
            title: "Remark",
            width: 140,
            ellipsis: true,
            render: (_, record) => record.remark || record.note || "—",
          },
          {
            key: "action",
            title: "Action",
            align: "center",
            fixed: "right",
            width: 145,
            render: (_, record) => (
              <Space size={6}>
                {Number(record.status) !== 1 && (
                  <Button
                    className="payroll-pay-button"
                    type="primary"
                    size="small"
                    loading={payingId === record.id}
                    disabled={payingId !== null && payingId !== record.id}
                    onClick={() => markPayrollAsPaid(record)}
                  >
                    Pay
                  </Button>
                )}
                <Button
                  className="payroll-edit-button"
                  type="primary"
                  size="small"
                  icon={<MdEdit />}
                  aria-label="Edit payroll"
                  onClick={() => editPayroll(record)}
                />
                <Button
                  className="payroll-delete-button"
                  type="primary"
                  danger
                  size="small"
                  icon={<MdDelete />}
                  aria-label="Delete payroll"
                  onClick={() => deletePayroll(record)}
                />
              </Space>
            ),
          },
        ]}
      />
      </div>
    </MainPage>
  );
}

export default PayrollPage;
