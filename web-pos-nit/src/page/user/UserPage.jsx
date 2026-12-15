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
import { request } from "../../util/helper";
import PageListHeading from "../../component/layout/PageListHeading";
import "./UserPage.css";

const fetchUsers = async () => {
  const res = await request("auth/get-list", "get");
  if (res === false || res?.error) {
    message.error(res?.error || "Could not load users.");
    return null;
  }
  if (!Array.isArray(res?.list)) {
    message.error("The user list response is invalid.");
    return null;
  }
  return res.list;
};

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

function UserPage() {
  const [form] = Form.useForm();
  const [state, setState] = useState({
    list: [],
    loading: true,
    visible: false,
  });
  const [roles, setRoles] = useState([]);
  const [branches, setBranches] = useState([]);
  const [editingUserId, setEditingUserId] = useState(null);
  const [searchText, setSearchText] = useState("");

  useEffect(() => {
    let active = true;

    const loadUsers = async () => {
      const [users, roleList, branchList] = await Promise.all([
        fetchUsers(),
        fetchRoles(),
        fetchBranches(),
      ]);
      if (!active) {
        return;
      }

      if (roleList) {
        setRoles(roleList);
      }
      if (branchList) {
        setBranches(branchList);
      }
      setState((current) => ({
        ...current,
        list: users ?? current.list,
        loading: false,
      }));
    };

    loadUsers();
    return () => {
      active = false;
    };
  }, []);

  const handleCloseModal = () => {
    form.resetFields();
    setEditingUserId(null);
    setState((current) => ({ ...current, visible: false }));
  };

  const handleOpenCreateModal = () => {
    form.resetFields();
    setEditingUserId(null);
    const mainBranch = branches.find(
      (branch) => Number(branch.is_main) === 1 && Number(branch.status) === 1
    );
    const firstActiveBranch = branches.find((branch) => Number(branch.status) === 1);
    form.setFieldsValue({
      is_active: 1,
      branch_id: mainBranch?.id ?? firstActiveBranch?.id,
    });
    setState((current) => ({ ...current, visible: true }));
  };

  const clickBtnEdit = (user) => {
    form.resetFields();
    setEditingUserId(user.id);
    form.setFieldsValue({
      name: user.name,
      username: user.username,
      role_id: user.role_id,
      branch_id: user.branch_id,
      is_active: Number(user.is_active) === 1 ? 1 : 0,
    });
    setState((current) => ({ ...current, visible: true }));
  };

  const onFinish = async (values) => {
    const isEditing = editingUserId !== null;
    const name = values.name?.trim();
    const username = values.username?.trim();
    const roleId = Number(values.role_id);
    const branchId = Number(values.branch_id);
    const isActive = Number(values.is_active);
    if (
      !name ||
      !username ||
      (!isEditing && !values.password) ||
      !Number.isInteger(roleId) ||
      roleId < 1 ||
      !Number.isInteger(branchId) ||
      branchId < 1 ||
      ![0, 1].includes(isActive)
    ) {
      message.error("Please provide valid user details.");
      return;
    }

    const payload = {
      name,
      username,
      role_id: roleId,
      branch_id: branchId,
      is_active: isActive,
    };
    if (isEditing) {
      payload.Id = editingUserId;
    } else {
      payload.password = values.password;
    }

    const res = await request(
      isEditing ? "auth/update" : "auth/create",
      isEditing ? "put" : "post",
      payload
    );
    if (!res || res === false || res.error) {
      message.error(res?.error || `Could not ${isEditing ? "update" : "create"} user.`);
      return;
    }

    const users = await fetchUsers();
    if (users) {
      setState((current) => ({ ...current, list: users }));
    }
    handleCloseModal();
    message.success(
      isEditing ? "User updated successfully." : "User created successfully."
    );
  };

  const clickBtnDelete = (user) => {
    Modal.confirm({
      title: "Delete user?",
      content: `Are you sure you want to delete "${user.name}"?`,
      okText: "Delete",
      cancelText: "Cancel",
      okButtonProps: { danger: true },
      onOk: async () => {
        const res = await request("auth/delete", "delete", { Id: user.id });
        if (!res || res === false || res.error) {
          message.error(res?.error || "Could not delete user.");
          return;
        }

        const users = await fetchUsers();
        if (users) {
          setState((current) => ({ ...current, list: users }));
        }
        message.success("User deleted successfully.");
      },
    });
  };

  const searchTerm = searchText.trim().toLowerCase();
  const filteredUsers = state.list.filter((user) =>
    [user.name, user.username, user.role_name, user.branch_name].some((value) =>
      String(value ?? "").toLowerCase().includes(searchTerm)
    )
  );

  return (
    <div>
      <div className="page-sticky-toolbar page-list-toolbar">
        <PageListHeading title="User" count={state.list.length} singular="User" plural="Users" />
        <div className="page-list-toolbar-controls">
          <Input.Search
            style={{ width: 220 }}
            placeholder="Search"
            allowClear
            onChange={(event) => setSearchText(event.target.value)}
          />
          <Button className="user-primary-button" type="primary" icon={<MdAdd />} onClick={handleOpenCreateModal}>
            New
          </Button>
        </div>
      </div>
      <Table
        className="user-table"
        dataSource={filteredUsers}
        loading={state.loading}
        rowKey="id"
        bordered
        pagination={{
          pageSize: 10,
          showSizeChanger: false,
          showTotal: (total) => `Total ${total} users`,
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
          },
          {
            key: "username",
            title: "Username",
            dataIndex: "username",
          },
          {
            key: "role_name",
            title: "Role Name",
            dataIndex: "role_name",
            render: (value) =>
              value ? (
                <Tag className="user-role-badge">{value}</Tag>
              ) : "-",
          },
          {
            key: "branch_name",
            title: "Branch",
            dataIndex: "branch_name",
            render: (value) => value || "-",
          },
          {
            key: "is_active",
            title: "Status",
            dataIndex: "is_active",
            render: (value) =>
              Number(value) === 1 ? (
                <Tag color="green">Active</Tag>
              ) : (
                <Tag color="red">In Active</Tag>
              ),
          },
          {
            key: "action",
            title: "Action",
            align: "center",
            render: (_, user) => (
              <Space>
                <Button
                  className="user-edit-button"
                  onClick={() => clickBtnEdit(user)}
                  type="primary"
                  icon={<MdEdit />}
                  aria-label={`Edit ${user.name}`}
                />
                <Button
                  onClick={() => clickBtnDelete(user)}
                  type="primary"
                  danger
                  icon={<MdDelete />}
                  aria-label={`Delete ${user.name}`}
                />
              </Space>
            ),
          },
        ]}
      />
      <Modal
        title={editingUserId === null ? "New User" : "Edit User"}
        open={state.visible}
        onCancel={handleCloseModal}
        footer={null}
        forceRender
      >
        <Form form={form} layout="vertical" onFinish={onFinish}>
          <Form.Item
            name="name"
            label="Name"
            rules={[{ required: true, message: "Please enter a name." }]}
          >
            <Input />
          </Form.Item>
          <Form.Item
            name="username"
            label="Username"
            rules={[{ required: true, message: "Please enter a username." }]}
          >
            <Input />
          </Form.Item>
          {editingUserId === null && (
            <Form.Item
              name="password"
              label="Password"
              rules={[{ required: true, message: "Please enter a password." }]}
            >
              <Input.Password />
            </Form.Item>
          )}
          <Form.Item
            name="role_id"
            label="Role"
            rules={[{ required: true, message: "Please select a role." }]}
          >
            <Select
              options={roles.map((role) => ({
                value: role.id,
                label: role.name,
              }))}
            />
          </Form.Item>
          <Form.Item
            name="branch_id"
            label="Branch"
            rules={[{ required: true, message: "Please select a branch." }]}
          >
            <Select
              options={branches.map((branch) => ({
                value: branch.id,
                label:
                  Number(branch.status) === 1
                    ? branch.name
                    : `${branch.name} (Inactive)`,
                disabled: Number(branch.status) !== 1 && editingUserId === null,
              }))}
            />
          </Form.Item>
          <Form.Item
            name="is_active"
            label="Status"
            rules={[{ required: true, message: "Please select a status." }]}
          >
            <Select
              options={[
                { value: 1, label: "Active" },
                { value: 0, label: "In Active" },
              ]}
            />
          </Form.Item>
          <Form.Item>
            <Space>
              <Button onClick={handleCloseModal}>Cancel</Button>
              <Button className="user-primary-button" type="primary" htmlType="submit">
                {editingUserId === null ? "Create" : "Update"}
              </Button>
            </Space>
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
}

export default UserPage;
