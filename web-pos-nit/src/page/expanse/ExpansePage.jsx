import { useEffect, useState } from "react";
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
} from "antd";
import dayjs from "dayjs";
import { MdAdd, MdDelete, MdEdit } from "react-icons/md";
import MainPage from "../../component/layout/MainPage";
import PageListHeading from "../../component/layout/PageListHeading";
import { configStore } from "../../store/configStore";
import { request } from "../../util/helper";
import "./ExpansePage.css";

const formatExpenseDate = (value) =>
  value ? dayjs(value).format("YYYY-MM-DD") : "-";

const formatAmount = (value) => {
  const amount = Number(value);
  return Number.isFinite(amount)
    ? `$${amount.toLocaleString("en-US", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      })}`
    : "-";
};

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
  };

  const searchTerm = appliedSearchText.trim().toLowerCase();
  const appliedTypeName = String(appliedType ?? "").trim().toLowerCase();
  const filteredExpenses = expenses.filter((expense) => {
    return (
      (!appliedTypeName ||
        String(expense.expense_type_name ?? "").trim().toLowerCase() ===
          appliedTypeName) &&
      [expense.name, expense.ref_no, expense.amount, expense.expense_date,
        expense.remark, expense.expense_type_name]
        .some((value) => String(value ?? "").toLowerCase().includes(searchTerm))
    );
  }).sort((a, b) => {
    const dateDifference =
      dayjs(b.expense_date || b.date).valueOf() -
      dayjs(a.expense_date || a.date).valueOf();
    return dateDifference || Number(b.id) - Number(a.id);
  });

  const typeOptionsByName = new Map();
  [...expenseTypes.map((item) => item.name), ...expenses.map((item) => item.expense_type_name)]
    .forEach((name) => {
      const label = String(name ?? "").trim();
      const key = label.toLowerCase();
      if (label && !typeOptionsByName.has(key)) {
        typeOptionsByName.set(key, { label, value: label });
      }
    });
  const typeOptions = [...typeOptionsByName.values()];

  return (
    <MainPage>
      <div className="page-sticky-toolbar page-list-toolbar">
        <PageListHeading title="Expense" count={expenses.length} singular="Expense" plural="Expenses" />
        <div className="page-list-toolbar-controls">
          <Space>
          <Input.Search
            allowClear
            placeholder="Search expenses"
            value={searchText}
            onChange={(event) => setSearchText(event.target.value)}
            onSearch={applyFilter}
            style={{ width: 260 }}
          />
          <Select
            allowClear
            placeholder="Expense Type"
            value={selectedType}
            onChange={(value) => setSelectedType(value ?? null)}
            style={{ width: 180 }}
            options={typeOptions}
          />
          <Button className="expense-primary-button" type="primary" onClick={applyFilter}>Filter</Button>
          </Space>
          <Button className="expense-primary-button" type="primary" icon={<MdAdd />} onClick={openNewModal}>
            New
          </Button>
        </div>
      </div>

      <Modal
        title={editingId === null ? "New Expense" : "Edit Expense"}
        open={visible}
        onCancel={closeModal}
        footer={null}
        width={720}
        forceRender
      >
        <Form form={form} layout="vertical" onFinish={saveExpense}>
          <Row gutter={16}>
            <Col xs={24} md={12}>
              <Form.Item
                name="ref_no"
                label="Reference No."
                rules={[{ required: true, message: "Please enter a reference number." }]}
              >
                <Input placeholder="Expense reference number" maxLength={50} />
              </Form.Item>
            </Col>
            <Col xs={24} md={12}>
              <Form.Item
                name="name"
                label="Name"
                rules={[{ required: true, message: "Please enter an expense name." }]}
              >
                <Input placeholder="Expense name" maxLength={120} />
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
                prefix="$"
                style={{ width: "100%" }}
              />
              </Form.Item>
            </Col>
            <Col xs={24} md={12}>
              <Form.Item
                name="expense_date"
                label="Expense Date"
                rules={[{ required: true, message: "Please select a date." }]}
              >
                <DatePicker style={{ width: "100%" }} format="YYYY-MM-DD" />
              </Form.Item>
            </Col>
            <Col span={24}>
              <Form.Item name="remark" label="Remark">
                <Input.TextArea placeholder="Expense note" rows={3} maxLength={255} />
              </Form.Item>
            </Col>
          </Row>
          <Form.Item>
            <Space>
              <Button onClick={closeModal}>Cancel</Button>
              <Button className="expense-primary-button" type="primary" htmlType="submit" loading={loading}>
                {editingId === null ? "Save" : "Update"}
              </Button>
            </Space>
          </Form.Item>
        </Form>
      </Modal>

      <Table
        className="expense-table"
        dataSource={filteredExpenses}
        loading={loading}
        rowKey="id"
        scroll={{ x: 900 }}
        bordered
        pagination={{
          pageSize: 10,
          showSizeChanger: false,
          showTotal: (total) => `Total ${total} expenses`,
        }}
        columns={[
          {
            key: "no",
            title: "No",
            width: 70,
            align: "center",
            render: (_, expense) =>
              filteredExpenses.findIndex((item) => item.id === expense.id) + 1,
          },
          { key: "name", title: "Name", dataIndex: "name" },
          { key: "ref_no", title: "Reference No.", dataIndex: "ref_no" },
          {
            key: "type",
            title: "Type",
            render: (_, expense) =>
              expense.expense_type_name ||
              "-",
          },
          {
            key: "amount",
            title: "Amount",
            dataIndex: "amount",
            align: "right",
            render: (value) => (
              <span className="expense-amount">{formatAmount(value)}</span>
            ),
          },
          {
            key: "expense_date",
            title: "Expense Date",
            render: (_, expense) =>
              formatExpenseDate(
                expense.expense_date || expense.date || expense.create_at
              ),
          },
          {
            key: "note",
            title: "Note",
            render: (_, expense) => expense.remark || "-",
          },
          {
            key: "action",
            title: "Action",
            align: "center",
            width: 120,
            render: (_, expense) => (
              <Space>
                <Button
                  className="expense-edit-button"
                  type="primary"
                  icon={<MdEdit />}
                  aria-label={`Edit ${expense.name}`}
                  onClick={() => editExpense(expense)}
                />
                <Button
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
    </MainPage>
  );
}

export default ExpansePage;
