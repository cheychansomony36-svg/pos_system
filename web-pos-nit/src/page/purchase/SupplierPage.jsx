import { useEffect, useState } from "react";
import {
  Button,
  Form,
  Input,
  message,
  Modal,
  Col,
  Row,
  Space,
  Table,
} from "antd";
import { MdAdd, MdDelete, MdEdit } from "react-icons/md";
import { isGmailAddress, request } from "../../util/helper";
import MainPage from "../../component/layout/MainPage";
import PageListHeading from "../../component/layout/PageListHeading";
import "./SupplierPage.css";

const supplierNameByCode = {
  "VN-105": "Vietnam Tech Supply",
  "VN-101": "ABC Computer Supplier",
};

const fetchSuppliers = async () => {
  const res = await request("supplier", "get");
  if (res === false || res?.error) {
    message.error(res?.error || "Could not load suppliers.");
    return null;
  }
  if (!Array.isArray(res?.list)) {
    message.error("The supplier list response is invalid.");
    return null;
  }
  return res.list;
};

function SupplierPage() {
  const [form] = Form.useForm();
  const [state, setState] = useState({
    list: [],
    loading: true,
    visible: false,
  });
  const [editingSupplierId, setEditingSupplierId] = useState(null);
  const [searchText, setSearchText] = useState("");

  useEffect(() => {
    let active = true;

    const loadSuppliers = async () => {
      const list = await fetchSuppliers();
      if (!active) {
        return;
      }
      setState((current) => ({
        ...current,
        list: list ?? current.list,
        loading: false,
      }));
    };

    loadSuppliers();
    return () => {
      active = false;
    };
  }, []);

  const closeModal = () => {
    form.resetFields();
    setEditingSupplierId(null);
    setState((current) => ({ ...current, visible: false }));
  };

  const openNewModal = () => {
    form.resetFields();
    setEditingSupplierId(null);
    setState((current) => ({ ...current, visible: true }));
  };

  const editSupplier = (supplier) => {
    form.resetFields();
    setEditingSupplierId(supplier.id);
    form.setFieldsValue({
      name: supplier.name,
      tel: supplier.tel,
      code: supplier.code,
      email: supplier.email,
      address: supplier.address,
      website: supplier.website,
      note: supplier.note,
    });
    setState((current) => ({ ...current, visible: true }));
  };

  const saveSupplier = async (values) => {
    const isEditing = editingSupplierId !== null;
    const payload = {
      Id: editingSupplierId,
      name: values.name?.trim(),
      tel: values.tel?.trim() || "",
      code: values.code?.trim() || "",
      email: values.email?.trim() || "",
      address: values.address?.trim() || "",
      website: values.website?.trim() || "",
      note: values.note?.trim() || "",
    };

    setState((current) => ({ ...current, loading: true }));
    try {
      const res = await request(
        "supplier",
        isEditing ? "put" : "post",
        payload
      );
      if (!res || res === false || res.error) {
        message.error(res?.error || "Could not save supplier.");
        return;
      }

      const list = await fetchSuppliers();
      if (list) {
        setState((current) => ({ ...current, list }));
      }
      closeModal();
      message.success(
        isEditing
          ? "Supplier updated successfully."
          : "Supplier created successfully."
      );
    } finally {
      setState((current) => ({ ...current, loading: false }));
    }
  };

  const deleteSupplier = (supplier) => {
    Modal.confirm({
      title: "Delete supplier?",
      content: `Are you sure you want to delete "${supplier.name}"?`,
      okText: "Delete",
      cancelText: "Cancel",
      okButtonProps: { danger: true },
      onOk: async () => {
        const res = await request("supplier", "delete", { Id: supplier.id });
        if (!res || res === false || res.error) {
          message.error(res?.error || "Could not delete supplier.");
          return;
        }

        const list = await fetchSuppliers();
        if (list) {
          setState((current) => ({ ...current, list }));
        }
        message.success("Supplier deleted successfully.");
      },
    });
  };

  const filteredSuppliers = state.list.filter((supplier) =>
    [
      supplier.name,
      supplier.code,
      supplier.tel,
      supplier.email,
      supplier.address,
      supplier.website,
    ].some((value) =>
      String(value ?? "").toLowerCase().includes(searchText.toLowerCase().trim())
    )
  );

  return (
    <MainPage>
      <div className="page-sticky-toolbar page-list-toolbar">
        <PageListHeading title="Supplier" count={state.list.length} singular="Supplier" plural="Suppliers" />
        <div className="page-list-toolbar-controls">
          <Space size="middle">
          <Input.Search
            allowClear
            placeholder="Search suppliers"
            value={searchText}
            onChange={(event) => setSearchText(event.target.value)}
            style={{ width: 260 }}
          />
          </Space>
          <Button className="supplier-primary-button" type="primary" icon={<MdAdd />} onClick={openNewModal}>
            New
          </Button>
        </div>
      </div>
      <Modal
        title={editingSupplierId === null ? "New Supplier" : "Edit Supplier"}
        open={state.visible}
        onCancel={closeModal}
        footer={null}
        width={720}
        forceRender
      >
        <Form form={form} layout="vertical" onFinish={saveSupplier}>
          <Row gutter={16}>
            <Col xs={24} md={12}>
              <Form.Item
                name="name"
                label="Supplier Name"
                rules={[{ required: true, message: "Please enter a supplier name." }]}
              >
                <Input placeholder="Supplier name" maxLength={120} />
              </Form.Item>
            </Col>
            <Col xs={24} md={12}>
              <Form.Item name="code" label="Code">
                <Input placeholder="Supplier code" maxLength={18} />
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
                <Input placeholder="supplier@gmail.com" maxLength={120} />
              </Form.Item>
            </Col>
            <Col xs={24} md={12}>
              <Form.Item name="website" label="Website">
                <Input placeholder="https://example.com" maxLength={120} />
              </Form.Item>
            </Col>
            <Col xs={24} md={12}>
              <Form.Item name="address" label="Address">
                <Input placeholder="Supplier address" />
              </Form.Item>
            </Col>
            <Col span={24}>
              <Form.Item name="note" label="Note">
                <Input.TextArea placeholder="Additional notes" rows={3} />
              </Form.Item>
            </Col>
          </Row>
          <Form.Item>
            <Space>
              <Button onClick={closeModal}>Cancel</Button>
              <Button className="supplier-primary-button" type="primary" htmlType="submit" loading={state.loading}>
                {editingSupplierId === null ? "Save" : "Update"}
              </Button>
            </Space>
          </Form.Item>
        </Form>
      </Modal>
      <Table
        className="supplier-table"
        dataSource={filteredSuppliers}
        loading={state.loading}
        rowKey="id"
        scroll={{ x: 1100 }}
        pagination={{
          pageSize: 10,
          showSizeChanger: false,
          showTotal: (total) => `Total ${total} suppliers`,
        }}
        bordered
        columns={[
        //   {
        //     key: "no",
        //     title: "No",
        //     width: 70,
        //     align: "center",
        //     render: (_, __, index) => index + 1,
        //   },
          {
            key: "name",
            title: "Name",
            dataIndex: "name",
            render: (value, supplier) =>
              supplierNameByCode[supplier.code] ||
              (value === supplier.code ? "Supplier " + supplier.code : value || "-"),
          },
          {
            key: "code",
            title: "Code",
            dataIndex: "code",
          },
          {
            key: "tel",
            title: "Tel",
            dataIndex: "tel",
          },
          {
            key: "email",
            title: "Email",
            dataIndex: "email",
          },
          {
            key: "address",
            title: "Address",
            dataIndex: "address",
          },
          {
            key: "website",
            title: "Website",
            dataIndex: "website",
          },
          {
            key: "create_at",
            title: "Created At",
            dataIndex: "create_at",
            render: (value) =>
              value ? new Date(value).toLocaleString() : "-",
          },
          {
            key: "action",
            title: "Action",
            align: "center",
            render: (_, supplier) => (
              <Space>
                <Button
                  className="supplier-edit-button"
                  type="primary"
                  icon={<MdEdit />}
                  onClick={() => editSupplier(supplier)}
                />
                <Button
                  type="primary"
                  danger
                  icon={<MdDelete />}
                  onClick={() => deleteSupplier(supplier)}
                />
              </Space>
            ),
          },
        ]}
      />
    </MainPage>
  );
}

export default SupplierPage;
