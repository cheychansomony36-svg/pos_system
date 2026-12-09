import { useEffect, useState } from "react";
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
  Row,
  Select,
  Space,
  Table,
  Tag,
} from "antd";
import dayjs from "dayjs";
import { MdAdd, MdDelete, MdEdit } from "react-icons/md";
import MainPage from "../../component/layout/MainPage";
import PageListHeading from "../../component/layout/PageListHeading";
import { request } from "../../util/helper";
import "./PayrollPage.css";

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

function PayrollPage() {
  const [form] = Form.useForm();
  const [payroll, setPayroll] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [loading, setLoading] = useState(true);
  const [payingId, setPayingId] = useState(null);
  const [visible, setVisible] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [searchText, setSearchText] = useState("");
  const [selectedMonth, setSelectedMonth] = useState(null);
  const [appliedFilters, setAppliedFilters] = useState({
    searchText: "",
    month: null,
  });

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
  };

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

  const employeeOptions = employees.map((employee) => ({
    label: `${employeeName(employee)}${employee.card_id ? ` (${employee.card_id})` : ""}`,
    value: employee.id,
  }));
  const editingPaid =
    editingId !== null &&
    Number(payroll.find((record) => record.id === editingId)?.status) === 1;

  return (
    <MainPage>
      <div className="page-sticky-toolbar page-list-toolbar">
        <PageListHeading title="Payroll" count={payroll.length} singular="Payroll" plural="Payroll records" />
        <div className="page-list-toolbar-controls">
          <Space size={12} wrap>
            <Input.Search
              allowClear
              placeholder="Search payroll"
              value={searchText}
              onChange={(event) => setSearchText(event.target.value)}
              onSearch={applyFilters}
              style={{ width: 260 }}
            />
            <DatePicker
              picker="month"
              allowClear
              format="MMM YYYY"
              placeholder="Month"
              value={selectedMonth}
              onChange={(value) => setSelectedMonth(value)}
              style={{ width: 180 }}
            />
            <Button className="payroll-primary-button" type="primary" onClick={applyFilters}>
              Filter
            </Button>
          </Space>
          <Button className="payroll-primary-button" type="primary" icon={<MdAdd />} onClick={openNewModal}>
            New
          </Button>
        </div>
      </div>

      <Modal
        title={editingId === null ? "New Payroll" : "Edit Payroll"}
        open={visible}
        onCancel={closeModal}
        footer={null}
        width={760}
        forceRender
      >
        <Form form={form} layout="vertical" onFinish={savePayroll}>
          {editingPaid && (
            <Alert
              type="warning"
              showIcon
              message="This payroll is already Paid. Editing it updates the linked expense amount, but does not record another payment."
              style={{ marginBottom: 16 }}
            />
          )}
          <Row gutter={16}>
            <Col xs={24} md={12}>
              <Form.Item name="employee_id" label="Employee" rules={[{ required: true, message: "Please select an employee." }]}>
                <Select showSearch placeholder="Select employee" optionFilterProp="label" options={employeeOptions} />
              </Form.Item>
            </Col>
            <Col xs={24} md={12}>
              <Form.Item name="payroll_month" label="Month" rules={[{ required: true, message: "Please select a month." }]}>
                <DatePicker picker="month" format="MMM YYYY" style={{ width: "100%" }} />
              </Form.Item>
            </Col>
            <Col xs={24} md={8}>
              <Form.Item name="base_salary" label="Base Salary" initialValue={0}>
                <InputNumber min={0} precision={2} prefix="$" style={{ width: "100%" }} />
              </Form.Item>
            </Col>
            <Col xs={24} md={8}>
              <Form.Item name="allowance" label="Allowance" initialValue={0}>
                <InputNumber min={0} precision={2} prefix="$" style={{ width: "100%" }} />
              </Form.Item>
            </Col>
            <Col xs={24} md={8}>
              <Form.Item name="deduction" label="Deduction" initialValue={0}>
                <InputNumber min={0} precision={2} prefix="$" style={{ width: "100%" }} />
              </Form.Item>
            </Col>
            <Col xs={24} md={12}>
              <Form.Item name="status" label="Status" rules={[{ required: true, message: "Please select a status." }]}>
                <Select
                  disabled={editingPaid}
                  options={[
                    { value: 0, label: "Pending" },
                    { value: 2, label: "Approved" },
                    ...(editingId === null ? [] : [{ value: 1, label: "Paid" }]),
                  ]}
                />
              </Form.Item>
            </Col>
            <Col xs={24} md={12}>
              <Form.Item label="Net Salary">
                <Form.Item noStyle shouldUpdate>
                  {() => {
                    const values = form.getFieldsValue();
                    return (
                      <Input
                        readOnly
                        value={formatMoney(
                          numberValue(values.base_salary) +
                            numberValue(values.allowance) -
                            numberValue(values.deduction)
                        )}
                      />
                    );
                  }}
                </Form.Item>
              </Form.Item>
            </Col>
            <Col span={24}>
              <Form.Item name="remark" label="Remark">
                <Input.TextArea rows={3} maxLength={255} placeholder="Payroll note" />
              </Form.Item>
            </Col>
          </Row>
          <Form.Item>
            <Space>
              <Button onClick={closeModal}>Cancel</Button>
              <Button className="payroll-primary-button" type="primary" htmlType="submit" loading={loading}>
                {editingId === null ? "Save" : "Update"}
              </Button>
            </Space>
          </Form.Item>
        </Form>
      </Modal>

      <Table
        className="payroll-table"
        dataSource={filteredPayroll}
        loading={loading}
        rowKey="id"
        scroll={{ x: 1200 }}
        bordered
        pagination={{ pageSize: 10, showSizeChanger: false, showTotal: (total) => `Total ${total} payroll records` }}
        columns={[
          { key: "no", title: "No", width: 70, align: "center", render: (_, __, index) => index + 1 },
          {
            key: "employee",
            title: "Employee",
            width: 220,
            render: (_, record) => {
              const employee =
                record.employee ||
                employees.find((item) => Number(item.id) === Number(record.employee_id)) ||
                {};
              return record.employee_name || employeeName(employee) || "-";
            },
          },
          { key: "month", title: "Month", width: 120, render: (_, record) => formatMonth(getPayrollMonth(record)) },
          { key: "base_salary", title: "Base Salary", width: 130, align: "right", render: (_, record) => formatMoney(record.base_salary) },
          { key: "allowance", title: "Allowance", width: 130, align: "right", render: (_, record) => formatMoney(record.allowance) },
          { key: "deduction", title: "Deduction", width: 130, align: "right", render: (_, record) => formatMoney(record.deduction) },
          {
            key: "net_salary",
            title: "Net Salary",
            width: 130,
            align: "right",
            render: (_, record) =>
              formatMoney(
                record.net_salary ??
                  numberValue(record.base_salary) +
                    numberValue(record.allowance) -
                    numberValue(record.deduction)
              ),
          },
          {
            key: "status",
            title: "Status",
            width: 100,
            align: "center",
            render: (_, record) => {
              const status = Number(record.status);
              const labels = {
                0: { label: "Pending", color: "gold" },
                1: { label: "Paid", color: "green" },
                2: { label: "Approved", color: "blue" },
              };
              const current = labels[status] || labels[0];
              return <Tag color={current.color}>{current.label}</Tag>;
            },
          },
          { key: "remark", title: "Remark", width: 180, render: (_, record) => record.remark || record.note || "-" },
          {
            key: "action",
            title: "Action",
            align: "center",
            fixed: "right",
            width: 190,
            render: (_, record) => (
              <Space>
                {Number(record.status) !== 1 && (
                  <Button
                    className="payroll-pay-button"
                    type="primary"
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
                  icon={<MdEdit />}
                  aria-label="Edit payroll"
                  onClick={() => editPayroll(record)}
                />
                <Button
                  type="primary"
                  danger
                  icon={<MdDelete />}
                  aria-label="Delete payroll"
                  onClick={() => deletePayroll(record)}
                />
              </Space>
            ),
          },
        ]}
      />
    </MainPage>
  );
}

export default PayrollPage;
