import { useEffect, useMemo, useState } from "react";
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
  MdCancel,
  MdCategory,
  MdCheckCircleOutline,
  MdDelete,
  MdDirectionsCar,
  MdEdit,
  MdFilterAlt,
  MdInventory2,
  MdPayments,
  MdPictureAsPdf,
  MdReceiptLong,
  MdRestaurant,
  MdSearch,
  MdTableChart,
  MdTrendingUp,
  MdVerifiedUser,
  MdWifi,
} from "react-icons/md";
import MainPage from "../../component/layout/MainPage";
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

const getCategoryIcon = (name) => {
  const label = String(name ?? "");
  const match = categoryIconRules.find(([pattern]) => pattern.test(label));
  const Icon = match ? match[1] : MdCategory;
  return <Icon aria-hidden="true" />;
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
  const [searchText, setSearchText] = useState("");
  const [selectedStatus, setSelectedStatus] = useState(null);
  const [appliedFilters, setAppliedFilters] = useState({
    searchText: "",
    status: null,
  });
  const [pagination, setPagination] = useState({ current: 1, pageSize: 8 });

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
          <article className="expense-type-summary-card">
            <div className="expense-type-summary-heading">
              <span>Total Expense Types</span>
              <span className="expense-type-summary-badge expense-type-summary-badge-blue">
                <MdTrendingUp aria-hidden="true" /> Directory
              </span>
            </div>
            <div className="expense-type-summary-value">{summary.totalTypes}</div>
            <div className="expense-type-summary-foot">
              <span>Categories tracked</span>
              <svg viewBox="0 0 96 34" aria-hidden="true">
                <path d="M2 28 C14 24 18 13 29 18 S43 30 55 15 S72 24 94 4" />
              </svg>
            </div>
          </article>

          <article className="expense-type-summary-card">
            <div className="expense-type-summary-heading">
              <span>Active Categories</span>
              <span className="expense-type-summary-badge expense-type-summary-badge-green">
                {summary.inactiveCount === 0 ? "All Active" : `${summary.activePercentage}% Active`}
              </span>
            </div>
            <div className="expense-type-summary-value">{summary.activeCount}</div>
            <div className="expense-type-summary-foot">
              <span>{summary.activePercentage}% operational</span>
              <svg className="expense-type-sparkline-green" viewBox="0 0 96 34" aria-hidden="true">
                <path d="M2 25 C14 22 17 13 29 17 S44 24 55 14 S73 25 94 6" />
              </svg>
            </div>
          </article>

          <article className="expense-type-summary-card">
            <div className="expense-type-summary-heading">
              <span>Monthly Expense Volume</span>
              <span className="expense-type-summary-badge expense-type-summary-badge-purple">
                {summary.monthLabel}
              </span>
            </div>
            <div className="expense-type-summary-value">
              ${summary.monthlyVolume.toLocaleString("en-US", {
                minimumFractionDigits: 2,
                maximumFractionDigits: 2,
              })}
            </div>
            <div className="expense-type-summary-foot">
              <span>Across all types</span>
              <svg className="expense-type-sparkline-purple" viewBox="0 0 96 34" aria-hidden="true">
                <path d="M2 26 C13 19 18 15 28 20 S43 29 52 15 S68 24 77 13 S87 13 94 3" />
              </svg>
            </div>
          </article>

          <article className="expense-type-summary-card">
            <div className="expense-type-summary-heading">
              <span>Top Expense Type</span>
              <span className="expense-type-summary-badge expense-type-summary-badge-amber">
                Highest outlay
              </span>
            </div>
            <div className="expense-type-summary-value" title={summary.topTypeName}>
              {summary.topTypeName}
            </div>
            <div className="expense-type-summary-foot">
              <span>
                {summary.topTypeAmount > 0
                  ? `$${summary.topTypeAmount.toLocaleString("en-US", {
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 2,
                    })} outlay`
                  : "Largest monthly outlay"}
              </span>
              <svg className="expense-type-sparkline-amber" viewBox="0 0 96 34" aria-hidden="true">
                <path d="M2 26 C16 24 26 20 38 14 S58 19 72 10 S84 12 94 4" />
              </svg>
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
            <Select
              allowClear
              placeholder="Status: All Statuses"
              value={selectedStatus}
              onChange={(value) => setSelectedStatus(value ?? null)}
              className="expense-type-filter-select"
              aria-label="Filter by status"
              options={[
                { label: "Active", value: 1 },
                { label: "Inactive", value: 0 },
              ]}
            />
            <Button
              className="expense-type-primary-button"
              type="primary"
              icon={<MdFilterAlt />}
              onClick={applyFilters}
            >
              Filter
            </Button>
          </div>
          <div className="expense-type-action-controls">
            <Button
              className="expense-type-secondary-button"
              icon={<MdTableChart className="expense-type-excel-icon" />}
              onClick={exportToExcel}
            >
              Export Excel
            </Button>
            <Button
              className="expense-type-secondary-button"
              icon={<MdPictureAsPdf className="expense-type-pdf-icon" />}
              onClick={exportToPdf}
            >
              Export PDF
            </Button>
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
            showSizeChanger: false,
            showTotal: (total, range) =>
              total ? `Showing ${range[0]}–${range[1]} of ${total} expense types` : "0 expense types",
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
                    <MdCheckCircleOutline aria-hidden="true" /> Active
                  </Tag>
                ) : (
                  <Tag className="expense-type-status-tag is-inactive">
                    <MdCancel aria-hidden="true" /> Inactive
                  </Tag>
                ),
            },
            {
              key: "action",
              title: "Action",
              align: "center",
              width: 130,
              render: (_, expenseType) => (
                <Space size={8}>
                  <Button
                    className="expense-type-edit-button"
                    type="primary"
                    icon={<MdEdit />}
                    aria-label={`Edit ${expenseType.name}`}
                    onClick={() => editExpenseType(expenseType)}
                  />
                  <Button
                    className="expense-type-delete-button"
                    type="primary"
                    danger
                    icon={<MdDelete />}
                    aria-label={`Delete ${expenseType.name}`}
                    onClick={() => deleteExpenseType(expenseType)}
                  />
                </Space>
              ),
            },
          ]}
        />
      </div>

      <Modal
        title={editingId === null ? "New Expense Type" : "Edit Expense Type"}
        open={visible}
        onCancel={closeModal}
        footer={null}
        forceRender
      >
        <Form
          form={form}
          layout="vertical"
          preserve={false}
          onFinish={saveExpenseType}
        >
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
            <Input placeholder="Expense type name" maxLength={100} />
          </Form.Item>
          <Form.Item name="description" label="Description">
            <Input.TextArea
              placeholder="Expense type description"
              rows={3}
              maxLength={255}
            />
          </Form.Item>
          <Form.Item name="status" label="Status">
            <Select
              options={[
                { label: "Active", value: 1 },
                { label: "Inactive", value: 0 },
              ]}
            />
          </Form.Item>
          <Form.Item>
            <Space>
              <Button onClick={closeModal}>Cancel</Button>
              <Button
                className="expense-type-primary-button"
                type="primary"
                htmlType="submit"
                loading={loading}
              >
                {editingId === null ? "Save" : "Update"}
              </Button>
            </Space>
          </Form.Item>
        </Form>
      </Modal>
    </MainPage>
  );
}

export default ExpanseTypePage;
