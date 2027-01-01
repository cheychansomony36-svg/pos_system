import { useEffect, useRef, useState } from "react";
import { CheckOutlined, DownloadOutlined, DownOutlined, FilterOutlined } from "@ant-design/icons";
import {
  Avatar,
  Button,
  Col,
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
import {
  MdAdd,
  MdBadge,
  MdCalendarToday,
  MdCheckCircleOutline,
  MdDelete,
  MdEdit,
  MdEmail,
  MdErrorOutline,
  MdFormatListBulleted,
  MdGroup,
  MdLocationOn,
  MdPayments,
  MdPersonOutline,
  MdPhone,
  MdPictureAsPdf,
  MdSearch,
  MdTableChart,
  MdTableView,
  MdWorkOutline,
} from "react-icons/md";
import MainPage from "../../component/layout/MainPage";
import StatusSelectField from "../../component/common/StatusSelectField";
import { isGmailAddress, request } from "../../util/helper";
import "./EmployeePage.css";
import * as XLSX from "xlsx";
import { saveAs } from "file-saver";
import { jsPDF } from "jspdf";
import { autoTable } from "jspdf-autotable";

const fetchEmployees = async () => {
  const res = await request("employee", "get");
  if (res === false || res?.error) {
    message.error(res?.error || "Could not load employees.");
    return null;
  }
  if (!Array.isArray(res?.list)) {
    message.error("The employee list response is invalid.");
    return null;
  }
  return res.list;
};

const formatDateForInput = (value) => {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toISOString().slice(0, 10);
};

const formatDate = (value) =>
  value ? new Date(value).toLocaleDateString() : "-";

const AVATAR_TONES = [
  "#2563eb",
  "#7c3aed",
  "#3b82f6",
  "#4f46e5",
  "#a855f7",
  "#06b6d4",
  "#ec4899",
];

function EmployeeSparkline({ points = "M 3 23 C 16 21, 22 14, 34 17 C 46 20, 56 8, 74 5" }) {
  return (
    <svg className="employee-sparkline-svg" viewBox="0 0 78 30" aria-hidden="true">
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

const normalizeHeader = (value) =>
  String(value ?? "").toLowerCase().replace(/[^a-z0-9]/g, "");

const dateToIsoString = (year, month, day) => {
  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    Number.isNaN(date.getTime()) ||
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return "";
  }
  return date.toISOString().slice(0, 10);
};

const parseImportDate = (value) => {
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return dateToIsoString(
      value.getUTCFullYear(),
      value.getUTCMonth() + 1,
      value.getUTCDate()
    );
  }

  if (typeof value === "number") {
    const parsedDate = XLSX.SSF.parse_date_code(value);
    return parsedDate
      ? dateToIsoString(parsedDate.y, parsedDate.m, parsedDate.d)
      : "";
  }

  const text = String(value ?? "").trim();
  let match = text.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/);
  if (match) {
    return dateToIsoString(Number(match[1]), Number(match[2]), Number(match[3]));
  }

  match = text.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  if (!match) return "";
  const first = Number(match[1]);
  const second = Number(match[2]);
  const year = Number(match[3]);
  const month = first > 12 ? second : first;
  const day = first > 12 ? first : second;
  return dateToIsoString(year, month, day);
};

const parseEmployeeSheet = (sheet) => {
  const rows = XLSX.utils.sheet_to_json(sheet, {
    header: 1,
    defval: "",
    raw: true,
  });
  if (rows.length < 2) {
    throw new Error("The Excel sheet has no employee rows.");
  }

  const headerIndexes = new Map(
    rows[0].map((header, index) => [normalizeHeader(header), index])
  );
  const columns = {
    firstname: ["firstname", "first"],
    lastname: ["lastname", "last"],
    card_id: ["cardid"],
    dob: ["dateofbirth", "dob"],
    gender: ["gender"],
    tel: ["telephone", "tel"],
    email: ["email"],
    base_salary: ["basesalary"],
    status: ["status"],
    position: ["position"],
    address: ["address"],
  };
  const requiredColumns = [
    "firstname",
    "lastname",
    "card_id",
    "dob",
    "gender",
    "tel",
    "base_salary",
    "status",
    "position",
  ];
  const columnIndexes = Object.fromEntries(
    Object.entries(columns).map(([field, aliases]) => [
      field,
      aliases.map((alias) => headerIndexes.get(alias)).find((index) => index !== undefined),
    ])
  );
  const missingColumns = requiredColumns.filter(
    (field) => columnIndexes[field] === undefined
  );
  if (missingColumns.length) {
    const labels = {
      firstname: "First Name",
      lastname: "Last Name",
      card_id: "Card ID",
      dob: "Date of Birth",
      gender: "Gender",
      tel: "Telephone",
      base_salary: "Base Salary",
      status: "Status",
      position: "Position",
    };
    throw new Error(
      `Missing required columns: ${missingColumns.map((field) => labels[field]).join(", ")}.`
    );
  }

  const importedEmployees = [];
  const cardIds = new Set();
  const rowErrors = [];
  for (let index = 1; index < rows.length; index += 1) {
    const row = rows[index];
    if (row.every((value) => String(value ?? "").trim() === "")) continue;

    const rowNumber = index + 1;
    const valueFor = (field) => {
      const columnIndex = columnIndexes[field];
      return columnIndex === undefined ? "" : row[columnIndex];
    };
    const textFor = (field) => String(valueFor(field) ?? "").trim();
    const firstname = textFor("firstname");
    const lastname = textFor("lastname");
    const card_id = textFor("card_id");
    const dob = parseImportDate(valueFor("dob"));
    const genderValue = textFor("gender").toLowerCase();
    const gender =
      genderValue === "male" || genderValue === "1"
        ? 1
        : genderValue === "female" || genderValue === "0"
          ? 0
          : null;
    const tel = textFor("tel");
    const email = textFor("email");
    const salaryValue = textFor("base_salary").replace(/[$,\s]/g, "");
    const base_salary = salaryValue === "" ? Number.NaN : Number(salaryValue);
    const statusValue = textFor("status").toLowerCase();
    const status =
      statusValue === "active" || statusValue === "1"
        ? 1
        : statusValue === "inactive" || statusValue === "0"
          ? 0
          : null;
    const position = textFor("position");
    const address = textFor("address");
    const errors = [];

    if (!firstname) errors.push("First Name is required");
    if (!lastname) errors.push("Last Name is required");
    if (!card_id) errors.push("Card ID is required");
    if (!dob) errors.push("Date of Birth must be a valid Excel date or YYYY-MM-DD");
    if (gender === null) errors.push("Gender must be Male or Female");
    if (!tel) errors.push("Telephone is required");
    if (email && !isGmailAddress(email)) errors.push("Email must be a valid @gmail.com address");
    if (!Number.isFinite(base_salary) || base_salary < 0 || base_salary > 9999.99) {
      errors.push("Base Salary must be between 0 and 9999.99");
    }
    if (status === null) errors.push("Status must be Active or Inactive");
    if (!position) errors.push("Position is required");
    if (firstname.length > 255 || lastname.length > 255) {
      errors.push("Names must be 255 characters or fewer");
    }
    if (card_id.length > 120) errors.push("Card ID must be 120 characters or fewer");
    if (tel.length > 18) errors.push("Telephone must be 18 characters or fewer");
    if (email.length > 120) errors.push("Email must be 120 characters or fewer");
    if (position.length > 120) errors.push("Position must be 120 characters or fewer");

    const normalizedCardId = card_id.toLowerCase();
    if (card_id && cardIds.has(normalizedCardId)) {
      errors.push("Card ID is duplicated in this file");
    }
    if (card_id) cardIds.add(normalizedCardId);

    if (errors.length) {
      rowErrors.push(`Row ${rowNumber}: ${errors.join(", ")}`);
      continue;
    }

    importedEmployees.push({
      rowNumber,
      employee: {
        firstname,
        lastname,
        card_id,
        dob,
        gender,
        tel,
        email,
        base_salary,
        position,
        address,
        status,
      },
    });
  }

  if (!importedEmployees.length && !rowErrors.length) {
    throw new Error("The Excel sheet has no employee rows to import.");
  }

  return { importedEmployees, rowErrors };
};

function EmployeePage() {
  const [form] = Form.useForm();
  const importInputRef = useRef(null);
  const exportMenuRef = useRef(null);
  const [exportMenuOpen, setExportMenuOpen] = useState(false);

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
        genderPickerRef.current &&
        !genderPickerRef.current.contains(event.target)
      ) {
        setGenderPickerOpen(false);
      }
      if (
        statusPickerRef.current &&
        !statusPickerRef.current.contains(event.target)
      ) {
        setStatusPickerOpen(false);
      }
    };
    const handleEscape = (event) => {
      if (event.key === "Escape") {
        setGenderPickerOpen(false);
        setStatusPickerOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleEscape);
    };
  }, []);
  const [employees, setEmployees] = useState([]);
  const [loading, setLoading] = useState(true);
  const [importing, setImporting] = useState(false);
  const [visible, setVisible] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [searchText, setSearchText] = useState("");
  const [selectedGender, setSelectedGender] = useState(null);
  const [selectedStatus, setSelectedStatus] = useState(null);
  const [genderPickerOpen, setGenderPickerOpen] = useState(false);
  const [statusPickerOpen, setStatusPickerOpen] = useState(false);
  const genderPickerRef = useRef(null);
  const statusPickerRef = useRef(null);
  const [pagination, setPagination] = useState({ current: 1, pageSize: 10 });
  const [appliedFilters, setAppliedFilters] = useState({
    searchText: "",
    gender: null,
    status: null,
  });

  useEffect(() => {
    const handleGlobalSearch = (event) => {
      const value = String(event.detail ?? "");
      setSearchText(value);
      setAppliedFilters((prev) => ({ ...prev, searchText: value }));
      setPagination((prev) => ({ ...prev, current: 1 }));
    };
    window.addEventListener("employee_global_search", handleGlobalSearch);
    return () =>
      window.removeEventListener("employee_global_search", handleGlobalSearch);
  }, []);

  useEffect(() => {
    let active = true;
    fetchEmployees().then((list) => {
      if (!active) return;
      if (list) setEmployees(list);
      setLoading(false);
    });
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
    setEditingId(null);
    form.setFieldsValue({ gender: 1, base_salary: 0, status: 1 });
    setVisible(true);
  };

  const editEmployee = (employee) => {
    form.setFieldsValue({
      firstname: employee.firstname,
      lastname: employee.lastname,
      card_id: employee.card_id,
      dob: formatDateForInput(employee.dob),
      gender: Number(employee.gender),
      tel: employee.tel,
      email: employee.email,
      base_salary: Number(employee.base_salary) || 0,
      position: employee.position,
      address: employee.address,
      status: Number(employee.status) === 1 ? 1 : 0,
    });
    setEditingId(employee.id);
    setVisible(true);
  };

  const saveEmployee = async (values) => {
    const isEditing = editingId !== null;
    const payload = {
      Id: editingId,
      firstname: values.firstname?.trim(),
      lastname: values.lastname?.trim(),
      card_id: values.card_id?.trim(),
      dob: values.dob,
      gender: Number(values.gender),
      tel: values.tel?.trim(),
      email: values.email?.trim() || "",
      base_salary: Number(values.base_salary) || 0,
      position: values.position?.trim(),
      address: values.address?.trim() || "",
      status: Number(values.status),
    };

    setLoading(true);
    try {
      const res = await request(
        "employee",
        isEditing ? "put" : "post",
        payload
      );
      if (!res || res === false || res.error) {
        message.error(res?.error || "Could not save employee.");
        return;
      }

      const list = await fetchEmployees();
      if (list) setEmployees(list);
      closeModal();
      message.success(
        isEditing
          ? "Employee updated successfully."
          : "Employee created successfully."
      );
    } finally {
      setLoading(false);
    }
  };

  const deleteEmployee = (employee) => {
    Modal.confirm({
      title: "Delete employee?",
      content: `Are you sure you want to delete "${employee.firstname} ${employee.lastname}"?`,
      okText: "Delete",
      cancelText: "Cancel",
      okButtonProps: { danger: true },
      onOk: async () => {
        const res = await request("employee", "delete", { Id: employee.id });
        if (!res || res === false || res.error) {
          message.error(res?.error || "Could not delete employee.");
          return;
        }

        const list = await fetchEmployees();
        if (list) setEmployees(list);
        message.success("Employee deleted successfully.");
      },
    });
  };

  const applyFilters = () => {
    setAppliedFilters({
      searchText,
      gender: selectedGender,
      status: selectedStatus,
    });
    setPagination((prev) => ({ ...prev, current: 1 }));
  };
  const activeEmployees = employees.filter(
    (employee) => Number(employee.status) === 1
  ).length;
  const inactiveEmployees = employees.filter(
    (employee) => Number(employee.status) === 0
  ).length;
  const payrollTotal = employees.reduce(
    (total, employee) => total + (Number(employee.base_salary) || 0),
    0
  );
  const activePercentage = employees.length
    ? ((activeEmployees / employees.length) * 100).toFixed(1)
    : 0;
  const searchTerm = appliedFilters.searchText.trim().toLowerCase();
  const filteredEmployees = employees.filter((employee) => {
    const matchesSearch = [
      employee.firstname,
      employee.lastname,
      employee.card_id,
      employee.tel,
      employee.email,
      employee.position,
      employee.address,
      employee.created_at
    ].some((value) =>
      String(value ?? "").toLowerCase().includes(searchTerm)
    );
    const matchesGender =
      appliedFilters.gender === null ||
      Number(employee.gender) === appliedFilters.gender;
    const matchesStatus =
      appliedFilters.status === null ||
      Number(employee.status) === appliedFilters.status;
    return matchesSearch && matchesGender && matchesStatus;
  });

  const genderFilterOptions = [
    {
      value: null,
      label: "All Genders",
      triggerLabel: "All Genders",
      badge: `${employees.length} All`,
      tone: "all",
      symbol: "all",
    },
    {
      value: 1,
      label: "Male",
      triggerLabel: "Male",
      badge: `${employees.filter((employee) => Number(employee.gender) === 1).length} Male`,
      tone: "male",
      symbol: "male",
    },
    {
      value: 0,
      label: "Female",
      triggerLabel: "Female",
      badge: `${employees.filter((employee) => Number(employee.gender) === 0).length} Female`,
      tone: "female",
      symbol: "female",
    },
  ];

  const selectedGenderOption =
    genderFilterOptions.find((option) => option.value === selectedGender) ||
    genderFilterOptions[0];

  const statusFilterOptions = [
    {
      value: null,
      label: "All Statuses",
      triggerLabel: "All",
      badge: `${employees.length} ${employees.length === 1 ? "Staff" : "Staff"}`,
      tone: "all",
    },
    {
      value: 1,
      label: "Active",
      triggerLabel: "Active",
      badge: `${activeEmployees} Active`,
      tone: "active",
    },
    {
      value: 0,
      label: "Inactive",
      triggerLabel: "Inactive",
      badge: `${inactiveEmployees} Inactive`,
      tone: "inactive",
    },
  ];

  const selectedStatusOption =
    statusFilterOptions.find((option) => option.value === selectedStatus) ||
    statusFilterOptions[0];
  const exportToExcel = () => {
    const headers = [
      "No",
      "First Name",
      "Last Name",
      "Card ID",
      "Date of Birth",
      "Gender",
      "Telephone",
      "Email",
      "Base Salary",
      "Status",
      "Position",
      "Address",
      "Create_by",
      "Create_at",
      "Update_at",
    ];
    const data = employees.map((item, index) => ({
      No: index + 1,
      "First Name": item.firstname || "",
      "Last Name": item.lastname || "",
      "Card ID": item.card_id || "",
      "Date of Birth": item.dob ? formatDateForInput(item.dob) : "",
      Gender: Number(item.gender) === 1 ? "Male" : "Female",
      Telephone: item.tel || "",
      Email: item.email || "",
      "Base Salary": Number(item.base_salary) || 0,
      Status: Number(item.status) === 1 ? "Active" : "Inactive",
      Position: item.position || "",
      Address: item.address || "",
      Create_by: item.create_by || "",
      Create_at: item.create_at || "",
      Update_at: item.update_at || "",
    }));
    const ws = XLSX.utils.json_to_sheet(data, { header: headers });
    ws["!cols"] = [
      { wch: 6 },
      { wch: 12 },
      { wch: 12 },
      { wch: 13 },
      { wch: 15 },
      { wch: 10 },
      { wch: 15 },
      { wch: 24 },
      { wch: 12 },
      { wch: 12 },
      { wch: 18 },
      { wch: 27 },
      { wch: 18 },
      { wch: 22 },
      { wch: 22 },
    ];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Sheet");

    const excelBuffer = XLSX.write(wb, { bookType: "xlsx", type: "array" });
    saveAs(
      new Blob([excelBuffer], {
        type: "application/vnd.openxmlformats-officedocument.spreadml.sheet",
      }),
      "Employee.xlsx"
    );
  };
  // Use For Create File Pdf
  const exportToPdf = () => {
    if (!filteredEmployees.length) {
      message.warning("No employees to export.");
      return;
    }

    const doc = new jsPDF({ orientation: "landscape", unit: "pt", format: "a4" });
    doc.setFontSize(16);
    doc.text("Employee List", 40, 40);
    doc.setFontSize(9);
    doc.text(`Exported: ${new Date().toLocaleString()}`, 40, 56);

    autoTable(doc, {
      startY: 72,
      head: [[
        "No",
        "First Name",
        "Last Name",
        "Card ID",
        "DOB",
        "Gender",
        "Telephone",
        "Email",
        "Base Salary",
        "Status",
        "Position",
        "Address",
      ]],
      body: filteredEmployees.map((item, index) => [
        index + 1,
        item.firstname || "",
        item.lastname || "",
        item.card_id || "",
        item.dob ? formatDate(item.dob) : "",
        Number(item.gender) === 1 ? "Male" : "Female",
        item.tel || "",
        item.email || "",
        `$${(Number(item.base_salary) || 0).toLocaleString("en-US", {
          minimumFractionDigits: 2,
          maximumFractionDigits: 2,
        })}`,
        Number(item.status) === 1 ? "Active" : "Inactive",
        item.position || "",
        item.address || "",
      ]),
      styles: { fontSize: 8, cellPadding: 4, overflow: "linebreak" },
      headStyles: { fillColor: [25, 135, 84], textColor: 255 },
      alternateRowStyles: { fillColor: [245, 247, 249] },
      margin: { left: 40, right: 40 },
      tableWidth: "auto",
    });

    doc.save("Employee.pdf");
    message.success("Employee PDF exported successfully.");
  };

  const importFromExcel = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    setImporting(true);
    try {
      let importedEmployees;
      let validationErrors;
      try {
        const workbook = XLSX.read(await file.arrayBuffer(), {
          type: "array",
          cellDates: true,
        });
        const firstSheet = workbook.Sheets[workbook.SheetNames[0]];
        if (!firstSheet) throw new Error("The Excel file does not contain a worksheet.");
        ({ importedEmployees, rowErrors: validationErrors } =
          parseEmployeeSheet(firstSheet));
      } catch (error) {
        message.error(error instanceof Error ? error.message : "Could not read the Excel file.");
        return;
      }

      if (!importedEmployees.length) {
        const details = validationErrors.slice(0, 5).join("; ");
        const remaining =
          validationErrors.length > 5
            ? `; and ${validationErrors.length - 5} more row(s)`
            : "";
        message.error(`No valid rows to import. ${details}${remaining}`);
        return;
      }

      let createdCount = 0;
      const failures = [];
      let attemptedCount = 0;
      for (let index = 0; index < importedEmployees.length; index += 1) {
        const { rowNumber, employee } = importedEmployees[index];
        attemptedCount += 1;
        const result = await request("employee", "post", employee);
        if (result === false) {
          failures.push({
            row: rowNumber,
            error: "Request failed; remaining rows were not attempted",
          });
          break;
        }
        if (!result || result.error) {
          failures.push({
            row: rowNumber,
            error: result?.error || "Could not create employee",
          });
          continue;
        }
        createdCount += 1;
      }

      if (createdCount > 0) {
        const list = await fetchEmployees();
        if (list) setEmployees(list);
      }

      if (failures.length) {
        const details = failures
          .slice(0, 5)
          .map(({ row, error }) => `Row ${row}: ${error}`)
          .join("; ");
        const remaining =
          failures.length > 5 ? `; and ${failures.length - 5} more failure(s)` : "";
        const validationDetails = validationErrors.slice(0, 5).join("; ");
        const validationRemaining =
          validationErrors.length > 5
            ? `; and ${validationErrors.length - 5} more invalid row(s)`
            : "";
        const notAttemptedCount = importedEmployees.length - attemptedCount;
        const notAttemptedMessage = notAttemptedCount
          ? ` ${notAttemptedCount} valid row(s) were not attempted.`
          : "";
        message.error(
          `Imported ${createdCount} employee(s); ${validationErrors.length} invalid row(s) skipped. ${details}${remaining}${validationDetails ? `; ${validationDetails}${validationRemaining}` : ""}${notAttemptedMessage}`
        );
      } else if (validationErrors.length) {
        const details = validationErrors.slice(0, 5).join("; ");
        const remaining =
          validationErrors.length > 5
            ? `; and ${validationErrors.length - 5} more invalid row(s)`
            : "";
        message.warning(
          `Imported ${createdCount} employee(s); ${validationErrors.length} invalid row(s) skipped. ${details}${remaining}`
        );
      } else {
        message.success(`${createdCount} employees imported successfully.`);
      }
    } finally {
      setImporting(false);
    }
  };

  return (
    <MainPage>
      <div className="employee-page">
        <section className="employee-summary-grid" aria-label="Employee overview">
          <article className="employee-summary-card tone-purple">
            <div className="employee-summary-top">
              <div className="employee-summary-title-group">
                <span className="employee-summary-icon">
                  <MdGroup aria-hidden="true" />
                </span>
                <span className="employee-summary-title">TOTAL EMPLOYEES</span>
              </div>
              <span className="employee-summary-badge">+8% MoM</span>
            </div>
            <div className="employee-summary-value">{employees.length} Staff</div>
            <div className="employee-summary-foot">
              <span>Registered staff</span>
              {/* <EmployeeSparkline points="M 3 23 C 16 19, 24 12, 36 16 C 48 20, 58 8, 74 5" /> */}
            </div>
          </article>

          <article className="employee-summary-card tone-green">
            <div className="employee-summary-top">
              <div className="employee-summary-title-group">
                <span className="employee-summary-icon">
                  <MdCheckCircleOutline aria-hidden="true" />
                </span>
                <span className="employee-summary-title">ACTIVE STAFF</span>
              </div>
              <span className="employee-summary-badge">
                <span className="employee-status-dot" /> {activePercentage}% Online
              </span>
            </div>
            <div className="employee-summary-value">{activeEmployees} Active</div>
            <div className="employee-summary-foot">
              <span>{activePercentage}% of workforce</span>
              {/* <EmployeeSparkline points="M 3 24 C 15 21, 25 14, 37 16 C 50 18, 59 9, 74 5" /> */}
            </div>
          </article>

          <article className="employee-summary-card tone-amber">
            <div className="employee-summary-top">
              <div className="employee-summary-title-group">
                <span className="employee-summary-icon">
                  <MdErrorOutline aria-hidden="true" />
                </span>
                <span className="employee-summary-title">INACTIVE STAFF</span>
              </div>
              <span className="employee-summary-badge">Requires Review</span>
            </div>
            <div className="employee-summary-value">{inactiveEmployees} On Leave</div>
            <div className="employee-summary-foot">
              <span>On leave / suspended</span>
              {/* <EmployeeSparkline points="M 3 24 C 17 22, 28 18, 40 13 C 54 17, 62 9, 74 5" /> */}
            </div>
          </article>

          <article className="employee-summary-card tone-blue">
            <div className="employee-summary-top">
              <div className="employee-summary-title-group">
                <span className="employee-summary-icon">
                  <MdPayments aria-hidden="true" />
                </span>
                <span className="employee-summary-title">MONTHLY PAYROLL</span>
              </div>
              <span className="employee-summary-badge">Base Salaries</span>
            </div>
            <div className="employee-summary-value">
              ${payrollTotal.toLocaleString("en-US", {
                minimumFractionDigits: 2,
                maximumFractionDigits: 2,
              })}
            </div>
            <div className="employee-summary-foot">
              <span>Base salaries total</span>
              {/* <EmployeeSparkline points="M 3 25 C 16 20, 26 16, 38 14 C 52 12, 60 8, 74 5" /> */}
            </div>
          </article>
        </section>

        <section className="employee-toolbar" aria-label="Employee controls">
          <div className="employee-filter-controls">
            <Input
              allowClear
              suffix={<MdSearch className="employee-search-icon" aria-hidden="true" />}
              placeholder="Search by name, ID, email, or phone..."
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
              className="employee-search"
            />
            <div className="employee-picker-wrap" ref={genderPickerRef}>
              <button
                type="button"
                className={`employee-picker-trigger ${
                  genderPickerOpen ? "is-open" : ""
                }`}
                onClick={() => {
                  setGenderPickerOpen((prev) => !prev);
                  setStatusPickerOpen(false);
                }}
                aria-haspopup="listbox"
                aria-expanded={genderPickerOpen}
              >
                <span className="employee-picker-trigger-icon tone-gender">
                  <MdGroup size={17} />
                </span>
                <span className="employee-picker-trigger-text">
                  {selectedGenderOption.triggerLabel}
                </span>
                <DownOutlined className="employee-picker-arrow" />
              </button>

              {genderPickerOpen && (
                <div
                  className="employee-picker-dropdown employee-gender-dropdown"
                  role="listbox"
                  aria-label="Filter by gender"
                >
                  {genderFilterOptions.map((option) => {
                    const isActive = option.value === selectedGender;
                    return (
                      <button
                        type="button"
                        role="option"
                        aria-selected={isActive}
                        key={option.value ?? "all"}
                        className={`employee-picker-option ${
                          isActive ? "is-active" : ""
                        }`}
                        onClick={() => {
                          setSelectedGender(option.value);
                          setGenderPickerOpen(false);
                        }}
                      >
                        <span className={`employee-picker-option-icon tone-${option.tone}`}>
                          {option.symbol === "male"
                            ? "♂"
                            : option.symbol === "female"
                              ? "♀"
                              : <MdGroup size={16} />}
                        </span>
                        <span className="employee-picker-option-name">
                          {option.label}
                        </span>
                        <span className={`employee-picker-option-badge tone-${option.tone}`}>
                          {option.badge}
                        </span>
                        {isActive && (
                          <MdCheckCircleOutline className="employee-picker-check" />
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="employee-picker-wrap" ref={statusPickerRef}>
              <button
                type="button"
                className={`employee-picker-trigger employee-status-picker-trigger ${
                  statusPickerOpen ? "is-open" : ""
                }`}
                onClick={() => {
                  setStatusPickerOpen((prev) => !prev);
                  setGenderPickerOpen(false);
                }}
                aria-haspopup="listbox"
                aria-expanded={statusPickerOpen}
              >
                <span className="employee-picker-trigger-text">
                  Status: {selectedStatusOption.triggerLabel}
                </span>
                <DownOutlined className="employee-picker-arrow" />
              </button>

              {statusPickerOpen && (
                <div
                  className="employee-status-dropdown"
                  role="dialog"
                  aria-label="Filter by status"
                >
                  <div className="employee-status-kicker">FILTER BY STATUS</div>
                  <div className="employee-status-list" role="listbox">
                    {statusFilterOptions.map((option) => {
                      const isActive = option.value === selectedStatus;
                      return (
                        <button
                          type="button"
                          role="option"
                          aria-selected={isActive}
                          key={option.value ?? "all"}
                          className={`employee-status-option ${
                            isActive ? "is-active" : ""
                          }`}
                          onClick={() => {
                            setSelectedStatus(option.value);
                            setStatusPickerOpen(false);
                          }}
                        >
                          <span className={`employee-status-ico tone-${option.tone}`}>
                            {option.tone === "active"
                              ? <MdCheckCircleOutline aria-hidden="true" />
                              : option.tone === "inactive"
                                ? <MdErrorOutline aria-hidden="true" />
                                : <MdFormatListBulleted aria-hidden="true" />}
                          </span>
                          <span className="employee-status-name">
                            {option.label}
                          </span>
                          <span className={`employee-status-pill tone-${option.tone}`}>
                            {option.badge}
                          </span>
                          <span className="employee-status-check" aria-hidden="true">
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
              className="employee-filter-button"
              type="primary"
              icon={<FilterOutlined />}
              onClick={applyFilters}
            >
              Filter
            </Button>
          </div>
          <div className="employee-action-controls">
            <input
              ref={importInputRef}
              type="file"
              accept=".xlsx,.xls"
              hidden
              onChange={importFromExcel}
              disabled={loading || importing}
            />
            <Button
              className="employee-secondary-button"
              icon={<DownloadOutlined className="employee-import-icon" />}
              onClick={() => importInputRef.current?.click()}
              loading={importing}
              disabled={loading}
            >
              Import Excel
            </Button>
            <div className="employee-export-wrap" ref={exportMenuRef}>
              <button
                type="button"
                className={`employee-export-trigger ${exportMenuOpen ? "is-open" : ""}`}
                aria-haspopup="menu"
                aria-expanded={exportMenuOpen}
                onClick={() => setExportMenuOpen((open) => !open)}
              >
                <DownloadOutlined style={{ fontSize: 15 }} aria-hidden="true" />
                <span>Export Data</span>
                <DownOutlined
                  style={{ fontSize: 11 }}
                  className={`employee-export-chevron ${exportMenuOpen ? "is-open" : ""}`}
                  aria-hidden="true"
                />
              </button>

              {exportMenuOpen && (
                <div
                  className="employee-export-menu"
                  role="menu"
                  aria-label="Export employees"
                >
                  <button
                    type="button"
                    role="menuitem"
                    className="employee-export-option"
                    onClick={() => {
                      setExportMenuOpen(false);
                      exportToExcel();
                    }}
                  >
                    <span className="employee-export-ico is-excel" aria-hidden="true">
                      <MdTableView />
                    </span>
                    <span className="employee-export-option-text">
                      <strong>Export as Excel</strong>
                      <small>Spreadsheet format (.xlsx)</small>
                    </span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    className="employee-export-option"
                    onClick={() => {
                      setExportMenuOpen(false);
                      exportToPdf();
                    }}
                  >
                    <span className="employee-export-ico is-pdf" aria-hidden="true">
                      <MdPictureAsPdf />
                    </span>
                    <span className="employee-export-option-text">
                      <strong>Export as PDF</strong>
                      <small>Printable document (.pdf)</small>
                    </span>
                  </button>
                </div>
              )}
            </div>
            <Button className="employee-new-button" type="primary" icon={<MdAdd />} onClick={openNewModal}>
              New Employee
            </Button>
          </div>
        </section>

      <Modal
        title={null}
        className="employee-form-modal"
        open={visible}
        onCancel={closeModal}
        footer={null}
        width={680}
        centered
        forceRender
      >
        <div className="employee-modal-head">
          <span className="employee-modal-badge" aria-hidden="true">
            <MdBadge />
          </span>
          <h3>{editingId === null ? "New Employee" : "Edit Employee"}</h3>
        </div>
        <Form form={form} layout="vertical" onFinish={saveEmployee} className="employee-modal-form">
          <Row gutter={16}>
            <Col xs={24} md={12}>
              <Form.Item name="firstname" label="First Name" rules={[{ required: true, message: "Please enter a first name." }]}>
                <Input
                  prefix={<MdPersonOutline className="employee-input-ico" />}
                  placeholder="First Name"
                  maxLength={255}
                />
              </Form.Item>
            </Col>
            <Col xs={24} md={12}>
              <Form.Item name="lastname" label="Last Name" rules={[{ required: true, message: "Please enter a last name." }]}>
                <Input maxLength={255} />
              </Form.Item>
            </Col>
            <Col xs={24} md={12}>
              <Form.Item name="card_id" label="Card ID" rules={[{ required: true, message: "Please enter a card ID." }]}>
                <Input
                  prefix={<MdBadge className="employee-input-ico" />}
                  maxLength={120}
                />
              </Form.Item>
            </Col>
            <Col xs={24} md={12}>
              <Form.Item name="dob" label="Date of Birth" rules={[{ required: true, message: "Please enter a date of birth." }]}>
                <Input
                  type="date"
                  prefix={<MdCalendarToday className="employee-input-ico is-purple" />}
                />
              </Form.Item>
            </Col>
            <Col xs={24} md={12}>
              <Form.Item name="gender" label="Gender" rules={[{ required: true, message: "Please select a gender." }]}>
                <Select
                  options={[
                    {
                      value: 1,
                      label: (
                        <span className="employee-gender-opt">
                          <MdGroup className="employee-input-ico" /> Male
                        </span>
                      ),
                    },
                    {
                      value: 0,
                      label: (
                        <span className="employee-gender-opt">
                          <MdGroup className="employee-input-ico" /> Female
                        </span>
                      ),
                    },
                  ]}
                />
              </Form.Item>
            </Col>
            <Col xs={24} md={12}>
              <Form.Item name="tel" label="Telephone" rules={[{ required: true, message: "Please enter a telephone number." }]}>
                <Input
                  prefix={<MdPhone className="employee-input-ico" />}
                  maxLength={18}
                />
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
                <Input
                  prefix={<MdEmail className="employee-input-ico" />}
                  placeholder="name@gmail.com"
                  maxLength={120}
                />
              </Form.Item>
            </Col>
            <Col xs={24} md={12}>
              <Form.Item name="base_salary" label="Base Salary" rules={[{ required: true, message: "Please enter a base salary." }]}>
                <InputNumber
                  min={0}
                  max={9999.99}
                  precision={2}
                  className="employee-salary-input"
                  prefix={
                    <span className="employee-salary-prefix">
                      <MdPayments className="employee-salary-ico" />
                      <span>$</span>
                    </span>
                  }
                  style={{ width: "100%" }}
                />
              </Form.Item>
            </Col>
            <Col xs={24} md={12}>
              <Form.Item name="status" label="Status" rules={[{ required: true, message: "Please select a status." }]}>
                <StatusSelectField />
              </Form.Item>
            </Col>
            <Col xs={24} md={12}>
              <Form.Item name="position" label="Position" rules={[{ required: true, message: "Please enter a position." }]}>
                <Input
                  prefix={<MdWorkOutline className="employee-input-ico" />}
                  maxLength={120}
                />
              </Form.Item>
            </Col>
            <Col span={24}>
              <Form.Item name="address" label="Address">
                <div className="employee-textarea-wrap">
                  <MdLocationOn className="employee-textarea-ico" />
                  <Input.TextArea rows={3} />
                </div>
              </Form.Item>
            </Col>
          </Row>
          <div className="employee-modal-footer">
            <Button className="employee-modal-cancel" onClick={closeModal}>Cancel</Button>
            <Button
              className="employee-modal-submit"
              type="primary"
              htmlType="submit"
              icon={<CheckOutlined />}
              loading={loading}
            >
              {editingId === null ? "Save Employee" : "Update Employee"}
            </Button>
          </div>
        </Form>
      </Modal>

      <Table
        className="employee-table"
        dataSource={filteredEmployees}
        loading={loading || importing}
        rowKey="id"
        scroll={{ x: 1200 }}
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
            width: 58,
            align: "center",
            render: (_, __, index) =>
              (pagination.current - 1) * pagination.pageSize + index + 1,
          },
          {
            key: "name",
            title: "Employee Name",
            width: 190,
            sorter: (a, b) =>
              `${a.firstname} ${a.lastname}`.localeCompare(`${b.firstname} ${b.lastname}`),
            render: (_, employee, index) => {
              const fullName = `${employee.firstname || ""} ${employee.lastname || ""}`.trim();
              const initials = fullName
                .split(/\s+/)
                .map((part) => part[0] || "")
                .join("")
                .slice(0, 2)
                .toUpperCase();
              const avatarBg = AVATAR_TONES[(employee.id ?? index) % AVATAR_TONES.length];
              return (
                <div className="employee-name-cell">
                  <Avatar className="employee-avatar" style={{ backgroundColor: avatarBg }}>
                    {initials || "?"}
                  </Avatar>
                  <span>{fullName || "-"}</span>
                </div>
              );
            },
          },
          {
            key: "card_id",
            title: "Card ID",
            dataIndex: "card_id",
            width: 120,
            sorter: (a, b) => String(a.card_id ?? "").localeCompare(String(b.card_id ?? "")),
            render: (value) => <span className="employee-card-id">{value || "-"}</span>,
          },
          {
            key: "dob",
            title: "Date of Birth",
            dataIndex: "dob",
            width: 125,
            render: formatDate,
          },
          {
            key: "gender",
            title: "Gender",
            dataIndex: "gender",
            width: 96,
            render: (value) => (
              <Tag className={`employee-gender-tag ${Number(value) === 1 ? "is-male" : "is-female"}`}>
                {Number(value) === 1 ? "Male" : "Female"}
              </Tag>
            ),
          },
          { key: "tel", title: "Phone", dataIndex: "tel", width: 140, render: (value) => value || "-" },
          {
            key: "email",
            title: "Email",
            dataIndex: "email",
            width: 210,
            ellipsis: true,
            sorter: (a, b) => String(a.email ?? "").localeCompare(String(b.email ?? "")),
            render: (value) =>
              value ? (
                <span className="employee-email" title={value}>{value}</span>
              ) : "-",
          },
          {
            key: "base_salary",
            title: "Base Salary",
            dataIndex: "base_salary",
            width: 120,
            render: (value) =>
              Number.isFinite(Number(value)) ? (
                <span className="employee-salary">
                  ${Number(value).toLocaleString("en-US", {
                    minimumFractionDigits: 2,
                    maximumFractionDigits: 2,
                  })}
                </span>
              ) : "-",
          },
          {
            key: "status",
            title: "Status",
            dataIndex: "status",
            width: 105,
            render: (value) => (
              <Tag className={`employee-status-tag ${Number(value) === 1 ? "is-active" : "is-inactive"}`}>
                {Number(value) === 1 ? "Active" : "Inactive"}
              </Tag>
            ),
          },
          {
            key: "action",
            title: "Actions",
            align: "center",
            fixed: "right",
            width: 104,
            render: (_, employee) => (
              <Space size={6}>
                <Button className="employee-edit-button" type="primary" icon={<MdEdit />} aria-label={`Edit ${employee.firstname} ${employee.lastname}`} onClick={() => editEmployee(employee)} />
                <Button className="employee-delete-button" type="primary" danger icon={<MdDelete />} aria-label={`Delete ${employee.firstname} ${employee.lastname}`} onClick={() => deleteEmployee(employee)} />
              </Space>
            ),
          },
        ]}
      />
      </div>
    </MainPage>
  );
}

export default EmployeePage;
