import { useEffect, useState } from "react";
import {
  Button,
  Form,
  Input,
  message,
  Modal,
  Space,
  Table,
  Tag,
} from "antd";
import { MdAdd, MdDelete, MdEdit } from "react-icons/md";
import { request } from "../../util/helper";
import PageListHeading from "../../component/layout/PageListHeading";
import "./RolePage.css";

const fetchRoles = async () => {
  const res = await request("role", "get");
  if (res === false || res?.error) {
    message.error(res?.error || "Could not load roles.");
    return null;
  }
  if (!Array.isArray(res?.list)) {
    message.error("The role list response is invalid.");
    return null;
  }
  return res.list;
};

function RolePage() {
  const [form] = Form.useForm();
  const [state, setState] = useState({
    list: [],
    loading: true,
    visible: false,
  });
  const [editingRoleId, setEditingRoleId] = useState(null);
  const [searchText, setSearchText] = useState("");

  useEffect(() => {
    let active = true;

    const loadRoles = async () => {
      const list = await fetchRoles();
      if (!active) {
        return;
      }
      setState((current) => ({
        ...current,
        list: list ?? current.list,
        loading: false,
      }));
    };

    loadRoles();
    return () => {
      active = false;
    };
  }, []);

  const onFinish = async (values) => {
    const name = values.name?.trim();
    const code = values.code?.trim();
    if (!name || !code) {
      message.error("Role name and code are required.");
      return;
    }

    const isEditing = editingRoleId !== null;
    const res = await request("role", isEditing ? "put" : "post", {
      Id: editingRoleId,
      name,
      code,
    });
    if (!res || res === false || res.error) {
      message.error(res?.error || "Could not save role.");
      return;
    }

    const list = await fetchRoles();
    if (list) {
      setState((current) => ({ ...current, list }));
    }
    form.resetFields();
    setState((current) => ({ ...current, visible: false }));
    setEditingRoleId(null);
    message.success(
      isEditing ? "Role updated successfully." : "Role added successfully."
    );
  };

  const clickBtnEdit = (role) => {
    setEditingRoleId(role.id);
    form.setFieldsValue({ name: role.name, code: role.code });
    setState((current) => ({ ...current, visible: true }));
  };

  const clickBtnDelete = (role) => {
    Modal.confirm({
      title: "Delete role?",
      content: `Are you sure you want to delete "${role.name}"?`,
      okText: "Delete",
      cancelText: "Cancel",
      okButtonProps: { danger: true },
      onOk: async () => {
        const res = await request("role", "delete", { Id: role.id });
        if (!res || res === false || res.error) {
          message.error(res?.error || "Could not delete role.");
          return;
        }

        const list = await fetchRoles();
        if (list) {
          setState((current) => ({ ...current, list }));
        }
        message.success("Role deleted successfully.");
      },
    });
  };

  const searchTerm = searchText.trim().toLowerCase();
  const filteredRoles = state.list.filter((role) =>
    [role.name, role.code].some((value) =>
      String(value ?? "").toLowerCase().includes(searchTerm)
    )
  );
  const handleOpenModal = () => {
    form.resetFields();
    setEditingRoleId(null);
    setState((pre) => ({
      ...pre,
      visible:true,
    }))
  }
  const handleCloseModal = () => {
    form.resetFields();
    setEditingRoleId(null);
    setState((pre) => ({
      ...pre,
      visible:false,
    }))
  }
  return (
    <div>
      <div className="page-sticky-toolbar page-list-toolbar">
        <PageListHeading title="Role" count={state.list.length} singular="Role" plural="Roles" />
        <div className="page-list-toolbar-controls">
          <Input.Search
            style={{ width: 220 }}
            placeholder="Search"
            allowClear
            onChange={(event) => setSearchText(event.target.value)}
          />
          <Button className="role-primary-button" type="primary" icon={<MdAdd />} onClick={handleOpenModal}>New</Button>
        </div>
      </div>
      <Modal
        title={editingRoleId === null ? "New Role" : "Edit Role"}
        open={state.visible}
        onCancel={handleCloseModal}
        footer={null}
        forceRender
      >
        <Form form={form} layout="vertical" onFinish={onFinish}>
        <Form.Item
          name="name"
          label="Role Name"
          rules={[{ required: true, message: "Please enter a role name." }]}
        >
          <Input placeholder="Role Name" />
        </Form.Item>

        <Form.Item
          name="code"
          label="Role Code"
          rules={[{ required: true, message: "Please enter a role code." }]}
        >
          <Input placeholder="Role Code" />
        </Form.Item>

        <Form.Item>
          <Space>
            <Button onClick={handleCloseModal}>Cancel</Button>

            <Button className="role-primary-button" type="primary" htmlType="submit">
              {editingRoleId === null ? "Save" : "Update"}
            </Button>
          </Space>
        </Form.Item>
      </Form>
      </Modal>
      <Table
        className="role-table"
        dataSource={filteredRoles}
        loading={state.loading}
        rowKey="id"
        bordered
        pagination={{
          pageSize: 10,
          showSizeChanger: false,
          showTotal: (total) => `Total ${total} roles`,
        }}
        columns={[
          {
            key: "no",
            title: "No",
            render: (...args) => args[2] + 1,
          },
          {
            key: "name",
            title: "Name",
            dataIndex: "name",
            render: (value) =>
              value ? <Tag className="role-name-badge">{value}</Tag> : "-",
          },
          {
            key: "code",
            title: "Code",
            dataIndex: "code",
          },
          {
            key: "status",
            title: "Status",
            render: (_, role) => {
              const status = role.status;
              if (status === undefined || status === null) {
                return <Tag className="role-status-active">Active</Tag>;
              }

              return Number(status) === 1 ? (
                <Tag className="role-status-active">Active</Tag>
              ) : (
                <Tag className="role-status-inactive">Inactive</Tag>
              );
            },
          },
          {
            key: "action",
            title: "Action",
            align: "center",
            render: (...args) => {
              const role = args[1];
              return (
                <Space>
                  <Button
                    className="role-edit-button"
                    onClick={() => clickBtnEdit(role)}
                    type="primary"
                    icon={<MdEdit />}
                    aria-label={`Edit ${role.name}`}
                  />
                  <Button
                    onClick={() => clickBtnDelete(role)}
                    type="primary"
                    danger
                    icon={<MdDelete />}
                    aria-label={`Delete ${role.name}`}
                  />
                </Space>
              );
            },
          },
        ]}
      />
    </div>
  );
}

export default RolePage;
