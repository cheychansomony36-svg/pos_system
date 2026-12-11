import { useEffect, useState } from "react";
import {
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
import { MdAdd, MdDelete, MdEdit } from "react-icons/md";
import MainPage from "../../component/layout/MainPage";
import PageListHeading from "../../component/layout/PageListHeading";
import { configStore } from "../../store/configStore";
import { isGmailAddress, request } from "../../util/helper";
import "./CustomerPage.css";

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

const customerTypeOptions = ["VIP", "RICE", "NORMAL"].map((type) => ({
  value: type,
  label: type,
}));

function CustomerPage() {
  const [form] = Form.useForm();
  const discountType = Form.useWatch("discount_type", form);
  const setConfig = configStore((state) => state.setConfig);
  const [customers, setCustomers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [visible, setVisible] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [searchText, setSearchText] = useState("");
  const [appliedSearchText, setAppliedSearchText] = useState("");

  useEffect(() => {
    let active = true;
    Promise.all([
      fetchCustomers(),
      request("config", "get"),
    ]).then(
      ([list, configResponse]) => {
        if (!active) return;
        if (list) setCustomers(list);
        if (configResponse && !configResponse.error) {
          setConfig(configResponse);
        }
        setLoading(false);
      }
    );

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
      Id: editingId,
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
      const res = await request(
        "customer",
        isEditing ? "put" : "post",
        payload
      );
      if (!res || res === false || res.error) {
        message.error(res?.error || "Could not save customer.");
        return;
      }

      const list = await fetchCustomers();
      if (list) setCustomers(list);
      closeModal();
      message.success(
        isEditing
          ? "Customer updated successfully."
          : "Customer created successfully."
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
        message.success("Customer deleted successfully.");
      },
    });
  };

  const applyFilter = () => {
    setAppliedSearchText(searchText);
  };
  const searchTerm = appliedSearchText.trim().toLowerCase();
  const filteredCustomers = customers.filter((customer) =>
    [
      customer.name,
      customer.tel,
      customer.email,
      customer.address,
    ]
      .some((value) => String(value ?? "").toLowerCase().includes(searchTerm))
  );

  return (
    <MainPage>
      <div className="page-sticky-toolbar page-list-toolbar">
        <PageListHeading title="Customer" count={customers.length} singular="Customer" plural="Customers" />
        <div className="page-list-toolbar-controls">
          <Space>
          <Input.Search
            allowClear
            placeholder="Search customers"
            value={searchText}
            onChange={(event) => setSearchText(event.target.value)}
            onSearch={applyFilter}
            style={{ width: 260 }}
          />
          <Button className="customer-primary-button" type="primary" onClick={applyFilter}>
            Filter
          </Button>
          </Space>
          <Button className="customer-primary-button" type="primary" icon={<MdAdd />} onClick={openNewModal}>
            New
          </Button>
        </div>
      </div>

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
                <Select
                  allowClear
                  placeholder="Select type"
                  options={customerTypeOptions}
                />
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
              <Button className="customer-primary-button" type="primary" htmlType="submit" loading={loading}>
                {editingId === null ? "Save" : "Update"}
              </Button>
            </Space>
          </Form.Item>
        </Form>
      </Modal>


      <Table
        className="customer-table"
        dataSource={filteredCustomers}
        loading={loading}
        rowKey="id"
        scroll={{ x: 1000 }}
        bordered
        columns={[
          {
            key: "no",
            title: "No",
            width: 70,
            align: "center",
            render: (_, customer) =>
              filteredCustomers.findIndex((item) => item.id === customer.id) + 1,
          },
          { key: "name", title: "Name", dataIndex: "name" },
          {
            key: "gender",
            title: "Gender",
            dataIndex: "gender",
            render: (value) =>
              value === null || value === undefined
                ? "Unknown"
                : Number(value) === 1
                  ? "Male"
                  : "Female",
          },
          { key: "tel", title: "Tel", dataIndex: "tel", render: (value) => value || "-" },
          { key: "email", title: "Email", dataIndex: "email", render: (value) => value || "-" },
          { key: "address", title: "Address", dataIndex: "address", render: (value) => value || "-" },
          {
            key: "type",
            title: "Type",
            dataIndex: "customer_category",
            render: (value) =>
              value ? <Tag color="blue">{String(value).toUpperCase()}</Tag> : "-",
          },
          {
            key: "discount",
            title: "Type Discount",
            align: "center",
            width: 140,
            render: (_, customer) => {
              const type = String(customer.discount_type ?? "none").toLowerCase();
              const value = Number(customer.discount_value) || 0;
              if (type === "percentage" && value > 0) {
                return <Tag color="success">{value.toFixed(2)}%</Tag>;
              }
              if (type === "fixed" && value > 0) {
                return <Tag color="warning">${value.toFixed(2)}</Tag>;
              }
              return <Tag>No Discount</Tag>;
            },
          },
          {
            key: "action",
            title: "Action",
            align: "center",
            render: (_, customer) => (
              <Space>
                <Button
                  className="customer-edit-button"
                  type="primary"
                  icon={<MdEdit />}
                  aria-label={`Edit ${customer.name}`}
                  onClick={() => editCustomer(customer)}
                />
                <Button
                  type="primary"
                  danger
                  icon={<MdDelete />}
                  aria-label={`Delete ${customer.name}`}
                  onClick={() => deleteCustomer(customer)}
                />
              </Space>
            ),
          },
        ]}
      />
    </MainPage>
  );
}

export default CustomerPage;
