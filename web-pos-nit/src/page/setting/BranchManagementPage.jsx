import { useEffect, useState } from "react";
import {
  Button,
  Col,
  Form,
  Input,
  message,
  Modal,
  Row,
  Select,
  Space,
  Switch,
  Table,
  Tag,
} from "antd";
import { MdAdd, MdDelete, MdEdit } from "react-icons/md";
import MainPage from "../../component/layout/MainPage";
import PageListHeading from "../../component/layout/PageListHeading";
import { request } from "../../util/helper";
import "./BranchManagementPage.css";

const fetchBranches = async () => {
  const res = await request("branch", "get");
  if (res === false || res?.error) {
    message.error(res?.error || "Could not load branches.");
    return null;
  }
  if (!Array.isArray(res?.list)) {
    message.error("The branch list response is invalid.");
    return null;
  }
  return res.list;
};

function BranchManagementPage() {
  const [form] = Form.useForm();
  const [branches, setBranches] = useState([]);
  const [loading, setLoading] = useState(true);
  const [visible, setVisible] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [searchText, setSearchText] = useState("");

  useEffect(() => {
    let active = true;

    const loadBranches = async () => {
      const list = await fetchBranches();
      if (!active) return;
      if (list) setBranches(list);
      setLoading(false);
    };

    loadBranches();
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
    form.setFieldsValue({ status: 1, is_main: false });
    setEditingId(null);
    setVisible(true);
  };

  const editBranch = (branch) => {
    if (!branch?.id) {
      message.error("Could not edit branch: missing branch ID.");
      return;
    }

    form.setFieldsValue({
      name: branch.name ?? "",
      code: branch.code ?? "",
      tel: branch.tel ?? branch.phone ?? "",
      email: branch.email ?? "",
      address: branch.address ?? "",
      status: Number(branch.status) === 0 ? 0 : 1,
      is_main: Number(branch.is_main) === 1,
    });
    setEditingId(branch.id);
    setVisible(true);
  };

  const saveBranch = async (values) => {
    const isEditing = editingId !== null;
    const name = values.name?.trim();
    if (!name) {
      message.error("Please enter a branch name.");
      return;
    }

    setLoading(true);
    try {
      const payload = {
        Id: editingId,
        name,
        code: values.code?.trim() || "",
        tel: values.tel?.trim() || "",
        email: values.email?.trim() || "",
        address: values.address?.trim() || "",
        status: values.status ?? 1,
        is_main: values.is_main ? 1 : 0,
      };
      const res = await request("branch", isEditing ? "put" : "post", payload);
      if (!res || res === false || res.error) {
        message.error(res?.error || "Could not save branch.");
        return;
      }

      const list = await fetchBranches();
      if (list) setBranches(list);
      closeModal();
      message.success(
        isEditing
          ? "Branch updated successfully."
          : "Branch created successfully."
      );
    } finally {
      setLoading(false);
    }
  };

  const deleteBranch = (branch) => {
    if (!branch?.id) {
      message.error("Could not delete branch: missing branch ID.");
      return;
    }

    Modal.confirm({
      title: "Delete branch?",
      content: `Are you sure you want to delete "${branch.name}"?`,
      okText: "Delete",
      cancelText: "Cancel",
      okButtonProps: { danger: true },
      onOk: async () => {
        const res = await request("branch", "delete", { Id: branch.id });
        if (!res || res === false || res.error) {
          message.error(res?.error || "Could not delete branch.");
          return;
        }

        const list = await fetchBranches();
        if (list) setBranches(list);
        message.success("Branch deleted successfully.");
      },
    });
  };

  const searchTerm = searchText.trim().toLowerCase();
  const filteredBranches = branches.filter((branch) =>
    [
      branch.name,
      branch.code,
      branch.tel,
      branch.phone,
      branch.email,
      branch.address,
    ].some((value) =>
      String(value ?? "").toLowerCase().includes(searchTerm)
    )
  );

  return (
    <MainPage>
      <div className="page-sticky-toolbar page-list-toolbar">
        <PageListHeading
          title="Branch Management"
          count={branches.length}
          singular="Branch"
          plural="Branches"
        />
        <div className="page-list-toolbar-controls">
          <Input.Search
            allowClear
            placeholder="Search branches"
            value={searchText}
            onChange={(event) => setSearchText(event.target.value)}
            style={{ width: 260 }}
          />
          <Button
            className="branch-primary-button"
            type="primary"
            icon={<MdAdd />}
            onClick={openNewModal}
          >
            New
          </Button>
        </div>
      </div>

      <Modal
        title={editingId === null ? "New Branch" : "Edit Branch"}
        open={visible}
        onCancel={closeModal}
        footer={null}
        width={720}
        forceRender
      >
        <Form
          form={form}
          layout="vertical"
          preserve={false}
          onFinish={saveBranch}
        >
          <Row gutter={16}>
            <Col xs={24} md={12}>
              <Form.Item
                name="name"
                label="Branch Name"
                rules={[
                  { required: true, message: "Please enter a branch name." },
                  { max: 120, message: "Branch name must be 120 characters or fewer." },
                ]}
              >
                <Input placeholder="Branch name" maxLength={120} />
              </Form.Item>
            </Col>
            <Col xs={24} md={12}>
              <Form.Item
                name="code"
                label="Branch Code"
                rules={[{ max: 30, message: "Branch code must be 30 characters or fewer." }]}
              >
                <Input placeholder="e.g. HQ" maxLength={30} />
              </Form.Item>
            </Col>
            <Col xs={24} md={12}>
              <Form.Item
                name="tel"
                label="Telephone"
                rules={[{ max: 30, message: "Telephone must be 30 characters or fewer." }]}
              >
                <Input placeholder="Telephone number" maxLength={30} />
              </Form.Item>
            </Col>
            <Col xs={24} md={12}>
              <Form.Item
                name="email"
                label="Email"
                rules={[{ type: "email", message: "Please enter a valid email address." }]}
              >
                <Input placeholder="branch@example.com" maxLength={160} />
              </Form.Item>
            </Col>
            <Col span={24}>
              <Form.Item name="address" label="Address">
                <Input.TextArea
                  placeholder="Branch address"
                  rows={3}
                  maxLength={300}
                  showCount
                />
              </Form.Item>
            </Col>
            <Col xs={24} md={12}>
              <Form.Item name="status" label="Status">
                <Select
                  options={[
                    { label: "Active", value: 1 },
                    { label: "Inactive", value: 0 },
                  ]}
                />
              </Form.Item>
            </Col>
            <Col xs={24} md={12}>
              <Form.Item name="is_main" label="Main Branch" valuePropName="checked">
                <Switch />
              </Form.Item>
            </Col>
          </Row>
          <Form.Item>
            <Space>
              <Button onClick={closeModal}>Cancel</Button>
              <Button
                className="branch-primary-button"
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

      <Table
        className="branch-table"
        dataSource={filteredBranches}
        loading={loading}
        rowKey="id"
        bordered
        scroll={{ x: 1100 }}
        pagination={{
          pageSize: 10,
          showSizeChanger: false,
          showTotal: (total) => `Total ${total} branches`,
        }}
        columns={[
          {
            key: "no",
            title: "No",
            width: 70,
            align: "center",
            render: (_, __, index) => index + 1,
          },
          { key: "name", title: "Branch Name", dataIndex: "name" },
          { key: "code", title: "Code", dataIndex: "code", width: 100 },
          {
            key: "tel",
            title: "Telephone",
            width: 140,
            render: (_, branch) => branch.tel || branch.phone || "-",
          },
          { key: "email", title: "Email", dataIndex: "email", width: 180 },
          { key: "address", title: "Address", dataIndex: "address" },
          {
            key: "is_main",
            title: "Main",
            width: 90,
            align: "center",
            render: (_, branch) =>
              Number(branch.is_main) === 1 ? (
                <Tag className="branch-main-tag">Main</Tag>
              ) : (
                "-"
              ),
          },
          {
            key: "status",
            title: "Status",
            dataIndex: "status",
            width: 110,
            align: "center",
            render: (status) =>
              Number(status) === 1 ? (
                <Tag className="branch-status-active">Active</Tag>
              ) : (
                <Tag className="branch-status-inactive">Inactive</Tag>
              ),
          },
          {
            key: "action",
            title: "Action",
            align: "center",
            width: 120,
            fixed: "right",
            render: (_, branch) => (
              <Space>
                <Button
                  className="branch-edit-button"
                  type="primary"
                  icon={<MdEdit />}
                  aria-label={`Edit ${branch.name}`}
                  onClick={() => editBranch(branch)}
                />
                <Button
                  type="primary"
                  danger
                  icon={<MdDelete />}
                  aria-label={`Delete ${branch.name}`}
                  onClick={() => deleteBranch(branch)}
                />
              </Space>
            ),
          },
        ]}
      />
    </MainPage>
  );
}

export default BranchManagementPage;