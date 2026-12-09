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

const fetchCustomerTypes = async () => {
  const res = await request("customer_type", "get");
  if (res === false || res?.error) {
    message.error(res?.error || "Could not load customer types.");
    return null;
  }
  if (!Array.isArray(res?.list)) {
    message.error("The customer type response is invalid.");
    return null;
  }
  return res.list;
};

const customerTypeNameOptions = ["VIP", "RICE", "NORMAL"].map((type) => ({
  label: type,
  value: type,
}));

const customerTypeFilterOptions = customerTypeNameOptions;
const getActiveCustomerTypesForCategory = (category, customerTypes) => {
  const normalizedCategory = String(category ?? "").trim().toUpperCase();
  return customerTypes.filter(
    (type) =>
      String(type.type ?? "").trim().toUpperCase() === normalizedCategory &&
      Number(type.status) === 1
  );
};

const getCustomerCategory = (customer) => {
  const category = String(
    customer.customer_type || customer.type || ""
  ).trim().toUpperCase();
  return customerTypeNameOptions.some((option) => option.value === category)
    ? category
    : null;
};

const getTypeCategoryForName = (name, customerTypes, customers) => {
  const normalizedName = String(name ?? "").trim().toLowerCase();
  if (!normalizedName) return undefined;

  const existingType = customerTypes.find(
    (type) => String(type.name ?? "").trim().toLowerCase() === normalizedName
  );
  if (existingType) {
    const category = String(existingType.type ?? "").trim().toUpperCase();
    return customerTypeNameOptions.some((option) => option.value === category)
      ? category
      : "NORMAL";
  }

  const categories = [
    ...new Set(
      customers
        .filter(
          (customer) =>
            String(customer.name ?? "").trim().toLowerCase() === normalizedName
        )
        .map(getCustomerCategory)
        .filter(Boolean)
    ),
  ];
  return categories.length === 1 ? categories[0] : "NORMAL";
};

function CustomerPage() {
  const [form] = Form.useForm();
  const [typeForm] = Form.useForm();
  const selectedCustomerCategory = Form.useWatch("customer_type", form);
  const setConfig = configStore((state) => state.setConfig);
  const [customers, setCustomers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [visible, setVisible] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [searchText, setSearchText] = useState("");
  const [appliedSearchText, setAppliedSearchText] = useState("");
  const [selectedType, setSelectedType] = useState(null);
  const [appliedType, setAppliedType] = useState(null);
  const [customerTypes, setCustomerTypes] = useState([]);
  const [typesVisible, setTypesVisible] = useState(false);
  const [typeVisible, setTypeVisible] = useState(false);
  const [editingTypeId, setEditingTypeId] = useState(null);
  const [typeSaving, setTypeSaving] = useState(false);

  useEffect(() => {
    let active = true;
    Promise.all([
      fetchCustomers(),
      request("config", "get"),
      fetchCustomerTypes(),
    ]).then(
      ([list, configResponse, typeResponse]) => {
        if (!active) return;
        if (list) setCustomers(list);
        if (typeResponse) setCustomerTypes(typeResponse);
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
    setEditingId(null);
    setVisible(true);
  };

  const editCustomer = (customer) => {
    const assignedType = customerTypes.find(
      (type) => Number(type.id) === Number(customer.customer_type_id)
    );
    const category =
      assignedType?.type ?? customer.customer_type ?? getCustomerCategory(customer);
    const matchingTypes = getActiveCustomerTypesForCategory(
      category,
      customerTypes
    );
    form.setFieldsValue({
      name: customer.name,
      tel: customer.tel,
      email: customer.email,
      address: customer.address,
      gender: customer.gender ?? undefined,
      customer_type: category ?? undefined,
      customer_type_id:
        assignedType?.id ??
        (matchingTypes.length === 1 ? Number(matchingTypes[0].id) : undefined),
      category_id: customer.category_id ?? null,
    });
    setEditingId(customer.id);
    setVisible(true);
  };

  const openNewType = () => {
    typeForm.resetFields();
    typeForm.setFieldsValue({ type: undefined, status: 1, discount: 0 });
    setEditingTypeId(null);
    setTypeVisible(true);
  };

  const editType = (type) => {
    const normalizedType = String(type.type ?? "").trim().toUpperCase();
    typeForm.setFieldsValue({
      type: ["VIP", "RICE", "NORMAL"].includes(normalizedType) ? normalizedType : undefined,
      name: type.name ?? undefined,
      discount: Number(type.discount) || 0,
      status: Number(type.status),
    });
    setEditingTypeId(type.id);
    setTypeVisible(true);
  };

  const saveType = async (values) => {
    const isEditing = editingTypeId !== null;
    setTypeSaving(true);
    try {
      const res = await request(
        "customer_type",
        isEditing ? "put" : "post",
        {
          Id: editingTypeId,
          type: values.type,
          name: values.name.trim(),
          discount: values.discount ?? 0,
          status: values.status ?? 1,
        }
      );
      if (!res || res === false || res.error) {
        message.error(res?.error || "Could not save customer type.");
        return;
      }

      const [types, list] = await Promise.all([
        fetchCustomerTypes(),
        fetchCustomers(),
      ]);
      const savedType = types?.find((type) =>
        isEditing
          ? Number(type.id) === Number(editingTypeId)
          : type.name === values.name.trim()
      );
      if (
        !savedType ||
        String(savedType.type ?? "").trim().toUpperCase() !==
          String(values.type ?? "").trim().toUpperCase()
      ) {
        message.error(
          "The Type was not saved. Restart the API server and try again."
        );
        return;
      }
      if (types) setCustomerTypes(types);
      if (list) setCustomers(list);
      setTypeVisible(false);
      typeForm.resetFields();
      setEditingTypeId(null);
      message.success(
        isEditing
          ? "Customer type updated successfully."
          : "Customer type created successfully."
      );
    } finally {
      setTypeSaving(false);
    }
  };

  const deleteType = (type) => {
    const assignedCount = customers.filter(
      (customer) => Number(customer.customer_type_id) === Number(type.id)
    ).length;
    Modal.confirm({
      title: "Delete customer type?",
      content: assignedCount
        ? `"${type.name}" is assigned to ${assignedCount} customer${assignedCount === 1 ? "" : "s"}. Deleting it will remove the type and its discount from those customers.`
        : `Are you sure you want to delete "${type.name}"?`,
      okText: "Delete",
      cancelText: "Cancel",
      okButtonProps: { danger: true },
      onOk: async () => {
        const res = await request("customer_type", "delete", { Id: type.id });
        if (!res || res === false || res.error) {
          message.error(res?.error || "Could not delete customer type.");
          return;
        }
        const [types, list] = await Promise.all([
          fetchCustomerTypes(),
          fetchCustomers(),
        ]);
        if (types) setCustomerTypes(types);
        if (list) setCustomers(list);
        message.success("Customer type deleted successfully.");
      },
    });
  };

  const saveCustomer = async (values) => {
    const isEditing = editingId !== null;
    const selectedType = customerTypes.find(
      (type) => Number(type.id) === Number(values.customer_type_id)
    );
    const category = String(
      values.customer_type ??
      selectedType?.type ??
      ""
    ).trim().toUpperCase();
    const payload = {
      Id: editingId,
      name: values.name?.trim(),
      tel: values.tel?.trim() || "",
      email: values.email?.trim() || "",
      address: values.address?.trim() || "",
      gender: values.gender,
      customer_type_id: selectedType?.id ?? null,
      type: customerTypeNameOptions.some((option) => option.value === category)
        ? category
        : "",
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
    setAppliedType(selectedType);
  };
  const searchTerm = appliedSearchText.trim().toLowerCase();
  const filteredCustomers = customers.filter((customer) =>
    (!appliedType || getCustomerCategory(customer) === appliedType) &&
    [
      customer.name,
      customer.tel,
      customer.email,
      customer.address,
      customer.type_name,
      customer.type,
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
          <Select
            allowClear
            placeholder="Type"
            value={selectedType}
            onChange={(value) => setSelectedType(value ?? null)}
            style={{ width: 150 }}
            options={customerTypeFilterOptions}
          />
          <Button className="customer-primary-button" type="primary" onClick={applyFilter}>
            Filter
          </Button>
          </Space>
          <Space>
            <Button onClick={() => setTypesVisible(true)}>
              Type Discounts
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
                name="customer_type"
                label="Type"
              >
                <Select
                  allowClear
                  placeholder="Select type"
                  options={customerTypeNameOptions}
                  onChange={(value) => {
                    const matchingTypes = getActiveCustomerTypesForCategory(
                      value,
                      customerTypes
                    );
                    form.setFieldValue(
                      "customer_type_id",
                      matchingTypes.length === 1
                        ? Number(matchingTypes[0].id)
                        : undefined
                    );
                  }}
                />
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
              <Form.Item
                name="customer_type_id"
                label="Type Name"
              >
                <Select
                  allowClear
                  disabled={!selectedCustomerCategory}
                  placeholder={
                    selectedCustomerCategory
                      ? "Select Type Name"
                      : "Select Type first"
                  }
                  options={getActiveCustomerTypesForCategory(
                    selectedCustomerCategory,
                    customerTypes
                  ).map((type) => ({
                    value: Number(type.id),
                    label: `${type.name} (${Number(type.discount || 0).toFixed(2)}% discount)`,
                  }))}
                />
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

      <Modal
        title="Manage Customer Types"
        open={typesVisible}
        onCancel={() => setTypesVisible(false)}
        footer={null}
        width={640}
      >
        <div className="customer-types-toolbar">
          <span>
            Set discounts by Type Name. The discount is applied automatically at checkout.
          </span>
          <Button className="customer-primary-button" type="primary" icon={<MdAdd />} onClick={openNewType}>
            New Type
          </Button>
        </div>
        <Table
          className="customer-table"
          dataSource={customerTypes}
          rowKey="id"
          pagination={false}
          columns={[
             { title: "Type Name", dataIndex: "name", key: "name" },
             {
              title: "Type",
              dataIndex: "type",
              key: "type",
              render: (value) => {
                const normalized = String(value ?? "").trim().toUpperCase();
                return ["VIP", "RICE", "NORMAL"].includes(normalized) ? normalized : "-";
              },
            },
            {
              title: "Discount (%)",
              dataIndex: "discount",
              key: "discount",
              align: "center",
              render: (value) => `${Number(value || 0).toFixed(2)}%`,
            },
            {
              title: "Status",
              dataIndex: "status",
              key: "status",
              align: "center",
              render: (value) => (
                <Tag color={Number(value) === 1 ? "success" : "default"}>
                  {Number(value) === 1 ? "Active" : "Inactive"}
                </Tag>
              ),
            },
            {
              title: "Action",
              key: "action",
              align: "center",
              render: (_, type) => (
                <Space>
                  <Button
                    className="customer-edit-button"
                    type="primary"
                    icon={<MdEdit />}
                    aria-label={`Edit ${type.name}`}
                    onClick={() => editType(type)}
                  />
                  <Button
                    type="primary"
                    danger
                    icon={<MdDelete />}
                    aria-label={`Delete ${type.name}`}
                    onClick={() => deleteType(type)}
                  />
                </Space>
              ),
            },
          ]}
        />
      </Modal>

      <Modal
        title={editingTypeId === null ? "New Customer Type" : "Edit Customer Type"}
        open={typeVisible}
        onCancel={() => {
          setTypeVisible(false);
          typeForm.resetFields();
          setEditingTypeId(null);
        }}
        footer={null}
        width={480}
        forceRender
      >
        <Form form={typeForm} layout="vertical" onFinish={saveType}>
          <Form.Item
            name="name"
            label="Type Name"
            rules={[
              { required: true, whitespace: true, message: "Please enter a type name." },
              { max: 120, message: "Type name must be 120 characters or fewer." },
            ]}
          >
            <Select
              showSearch
              placeholder="Select a name"
              onChange={(name) =>
                typeForm.setFieldValue(
                  "type",
                  getTypeCategoryForName(name, customerTypes, customers)
                )
              }
              options={[...new Map(
                [
                  ...customers.map((customer) => String(customer.name ?? "").trim()),
                  ...customerTypes.map((type) => String(type.name ?? "").trim()),
                ]
                  .filter(Boolean)
                  .map((name) => [name, { label: name, value: name }])
              ).values()]}
              style={{ width: "100%" }}
            />
          </Form.Item>
          <Form.Item
            name="type"
            label="Type"
            rules={[{ required: true, message: "Select a Type Name to set the Type automatically." }]}
          >
            <Select
              disabled
              placeholder="Automatically selected from Type Name"
              options={customerTypeNameOptions}
              style={{ width: "100%" }}
            />
          </Form.Item>
          <Form.Item
            label="Discount (%)"
            extra="Discount is applied to customers assigned to this Type Name (maximum 100%)."
          >
            <Space.Compact style={{ width: "100%" }}>
              <Form.Item
                name="discount"
                noStyle
                rules={[{ required: true, message: "Please enter a discount." }]}
              >
                <InputNumber
                  min={0}
                  max={100}
                  precision={2}
                  style={{ width: "calc(100% - 44px)" }}
                />
              </Form.Item>
              <Input
                value="%"
                readOnly
                style={{ width: 44, textAlign: "center" }}
              />
            </Space.Compact>
          </Form.Item>
          <Form.Item
            name="status"
            label="Status"
            rules={[{ required: true, message: "Please select a status." }]}
          >
            <Select options={[{ value: 1, label: "Active" }, { value: 0, label: "Inactive" }]} />
          </Form.Item>
          <Form.Item>
            <Space>
              <Button onClick={() => {
                setTypeVisible(false);
                typeForm.resetFields();
                setEditingTypeId(null);
              }}>
                Cancel
              </Button>
              <Button className="customer-primary-button" type="primary" htmlType="submit" loading={typeSaving}>
                {editingTypeId === null ? "Save" : "Update"}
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
            dataIndex: "customer_type",
            render: (_, customer) => {
              const category = getCustomerCategory(customer);
              if (!category) return "-";
              const normalized = category.toLowerCase();
              const color =
                category === "VIP"
                  ? "success"
                  : category === "NORMAL"
                    ? "default"
                    : "warning";
              return (
                <Tag className={`customer-type-badge customer-type-${normalized}`} color={color}>
                  {category}
                </Tag>
              );
            },
          },
          {
            key: "discount",
            title: "Discount",
            dataIndex: "customer_discount",
            align: "center",
            width: 110,
            render: (value) => {
              const discount = Number(value);
              if (!Number.isFinite(discount) || discount < 0) return "-";
              return (
                <Tag color={discount > 0 ? "success" : "default"}>
                  {discount.toFixed(2)}%
                </Tag>
              );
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
