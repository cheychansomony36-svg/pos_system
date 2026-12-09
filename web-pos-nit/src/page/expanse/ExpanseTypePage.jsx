import { useEffect, useState } from "react";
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
import { MdAdd, MdDelete, MdEdit } from "react-icons/md";
import MainPage from "../../component/layout/MainPage";
import PageListHeading from "../../component/layout/PageListHeading";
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

function ExpanseTypePage() {
  const [form] = Form.useForm();
  const setConfig = configStore((state) => state.setConfig);
  const [expenseTypes, setExpenseTypes] = useState([]);
  const [loading, setLoading] = useState(false);
  const [visible, setVisible] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [searchText, setSearchText] = useState("");
  const [selectedStatus, setSelectedStatus] = useState(null);
  const [appliedFilters, setAppliedFilters] = useState({
    searchText: "",
    status: null,
  });

  useEffect(() => {
    let active = true;

    const loadPage = async () => {
      setLoading(true);
      const [types, configResponse] = await Promise.all([
        fetchExpenseTypes(),
        request("config", "get"),
      ]);
      if (!active) return;
      if (types) setExpenseTypes(types);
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
  };

  const searchTerm = appliedFilters.searchText.trim().toLowerCase();
  const filteredExpenseTypes = expenseTypes.filter((expenseType) => {
    const matchesSearch =
      !searchTerm ||
      [expenseType.name, expenseType.description, expenseType.status]
        .some((value) =>
          String(value ?? "").toLowerCase().includes(searchTerm)
        );
    const matchesStatus =
      appliedFilters.status === null ||
      String(expenseType.status) === String(appliedFilters.status);

    return matchesSearch && matchesStatus;
  });

  return (
    <MainPage>
      <div className="page-sticky-toolbar page-list-toolbar">
        <PageListHeading title="Expense Type" count={expenseTypes.length} singular="Expense Type" plural="Expense Types" />
        <div className="page-list-toolbar-controls">
          <Space size={10} wrap>
          <Input.Search
            allowClear
            placeholder="Search expense types"
            value={searchText}
            onChange={(event) => setSearchText(event.target.value)}
            onSearch={applyFilters}
            style={{ width: 260 }}
          />
          <Select
            allowClear
            placeholder="Status"
            value={selectedStatus}
            onChange={(value) => setSelectedStatus(value ?? null)}
            style={{ width: 150 }}
            options={[
              { label: "Active", value: 1 },
              { label: "Inactive", value: 0 },
            ]}
          />
          <Button className="expense-type-primary-button" type="primary" onClick={applyFilters}>
            Filter
          </Button>
          </Space>
          <Button className="expense-type-primary-button" type="primary" icon={<MdAdd />} onClick={openNewModal}>
            New
          </Button>
        </div>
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
              <Button className="expense-type-primary-button" type="primary" htmlType="submit" loading={loading}>
                {editingId === null ? "Save" : "Update"}
              </Button>
            </Space>
          </Form.Item>
        </Form>
      </Modal>

      <Table
        className="expense-type-table"
        dataSource={filteredExpenseTypes}
        loading={loading}
        rowKey="id"
        bordered
        pagination={{ pageSize: 10, showSizeChanger: false }}
        columns={[
          {
            key: "no",
            title: "No",
            width: 70,
            align: "center",
            render: (_, __, index) => index + 1,
          },
          {
            key: "name",
            title: "Name",
            dataIndex: "name",
          },
          {
            key: "description",
            title: "Description",
            dataIndex: "description",
            render: (value, expenseType) =>
              value ||
              standardDescriptions[expenseType.name] ||
              "-",
          },
          {
            key: "status",
            title: "Status",
            dataIndex: "status",
            align: "center",
            render: (status) =>
              Number(status) === 1 ? (
                <Tag className="expense-type-status-active">Active</Tag>
              ) : (
                <Tag className="expense-type-status-inactive">Inactive</Tag>
              ),
          },
          {
            key: "action",
            title: "Action",
            align: "center",
            width: 120,
            render: (_, expenseType) => (
              <Space>
                <Button
                  className="expense-type-edit-button"
                  type="primary"
                  icon={<MdEdit />}
                  aria-label={`Edit ${expenseType.name}`}
                  onClick={() => editExpenseType(expenseType)}
                />
                <Button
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
    </MainPage>
  );
}

export default ExpanseTypePage;
