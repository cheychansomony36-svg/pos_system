import { useEffect, useState } from "react";
import {
  Avatar,
  Button,
  Form,
  Input,
  message,
  Modal,
  Select,
  Space,
  Table,
} from "antd";
import {
  CheckOutlined,
  CrownOutlined,
  DeleteOutlined,
  EditOutlined,
  UserAddOutlined,
} from "@ant-design/icons";
import {
  MdAccountTree,
  MdAdd,
  MdBadge,
  MdCreditCard,
  MdGroup,
  MdHowToReg,
  MdLocalAtm,
  MdLockOutline,
  MdMailOutline,
  MdOutlineLocationOn,
  MdOutlinePerson,
  MdOutlineShield,
  MdPersonOutline,
  MdSearch,
  MdStars,
  MdViewInAr,
} from "react-icons/md";
import { request } from "../../util/helper";
import MainPage from "../../component/layout/MainPage";
import StatusSelectField from "../../component/common/StatusSelectField";
import "./UserPage.css";

const AVATAR_TONES = [
  "#7c3aed",
  "#2563eb",
  "#06b6d4",
  "#f59e0b",
  "#ec4899",
  "#10b981",
];

const getRoleToneClass = (roleName) => {
  const lower = String(roleName || "").toLowerCase();
  if (lower.includes("admin")) return "tone-admin";
  if (lower.includes("manager")) return "tone-manager";
  if (lower.includes("account")) return "tone-account";
  if (lower.includes("cashier")) return "tone-cashier";
  if (lower.includes("inventory")) return "tone-inventory";
  return "tone-default";
};

const renderRoleOptionIcon = (roleName) => {
  const lower = String(roleName || "").toLowerCase();
  if (lower.includes("inventory")) {
    return (
      <span className="user-role-opt-ico tone-inventory" aria-hidden="true">
        <MdViewInAr />
      </span>
    );
  }
  if (lower.includes("cashier")) {
    return (
      <span className="user-role-opt-ico tone-cashier" aria-hidden="true">
        <MdLocalAtm />
      </span>
    );
  }
  if (lower.includes("account")) {
    return (
      <span className="user-role-opt-ico tone-account" aria-hidden="true">
        <MdCreditCard />
      </span>
    );
  }
  if (lower.includes("manager")) {
    return (
      <span className="user-role-opt-ico tone-manager" aria-hidden="true">
        <MdStars />
      </span>
    );
  }
  if (lower.includes("admin")) {
    return (
      <span className="user-role-opt-ico tone-admin" aria-hidden="true">
        <CrownOutlined />
      </span>
    );
  }
  return (
    <span className="user-role-opt-ico tone-default" aria-hidden="true">
      <MdBadge />
    </span>
  );
};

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
  const [pagination, setPagination] = useState({ current: 1, pageSize: 10 });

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

  const totalUsers = state.list.length;
  const activeUsers = state.list.filter((user) => Number(user.is_active) === 1).length;
  const adminCount = state.list.filter((user) =>
    String(user.role_name || "").toLowerCase().includes("admin")
  ).length;
  const managerCount = state.list.filter((user) =>
    String(user.role_name || "").toLowerCase().includes("manager")
  ).length;
  const uniqueBranchNames = Array.from(
    new Set(
      state.list
        .map((user) => String(user.branch_name || "").trim())
        .filter(Boolean)
    )
  );
  const branchSummary =
    uniqueBranchNames.length > 0
      ? uniqueBranchNames.slice(0, 2).join(", ") +
        (uniqueBranchNames.length > 2 ? ` +${uniqueBranchNames.length - 2}` : "")
      : `${branches.length} ${branches.length === 1 ? "Branch" : "Branches"}`;

  return (
    <MainPage>
      <div className="user-page">
        <section className="user-header-card" aria-label="User management controls">
          <div className="user-header-left">
            <h1 className="user-header-title">User Management</h1>
            <div className="user-header-meta">
              <span className="user-total-text">
                Total: {totalUsers} {totalUsers === 1 ? "User" : "Users"}
              </span>
              <span className="user-active-count-badge">{activeUsers} Active</span>
            </div>
          </div>

          <div className="user-header-controls">
            <Input
              className="user-search-input"
              prefix={<MdSearch className="user-search-ico" aria-hidden="true" />}
              placeholder="Search user by name, username, or role..."
              value={searchText}
              allowClear
              onChange={(event) => {
                setSearchText(event.target.value);
                setPagination((prev) => ({ ...prev, current: 1 }));
              }}
            />
            <Button
              className="user-primary-button"
              type="primary"
              icon={<MdAdd />}
              onClick={handleOpenCreateModal}
            >
              New User
            </Button>
          </div>
        </section>

        <section className="user-kpi-grid" aria-label="User statistics">
          <article className="user-kpi-card">
            <span className="user-kpi-icon tone-blue" aria-hidden="true">
              <MdGroup />
            </span>
            <div className="user-kpi-copy">
              <span className="user-kpi-label">TOTAL USERS</span>
              <strong className="user-kpi-value">
                {totalUsers} {totalUsers === 1 ? "User" : "Users"}
              </strong>
            </div>
          </article>

          <article className="user-kpi-card">
            <span className="user-kpi-icon tone-green" aria-hidden="true">
              <MdHowToReg />
            </span>
            <div className="user-kpi-copy">
              <span className="user-kpi-label">ACTIVE USERS</span>
              <strong className="user-kpi-value">{activeUsers} Active</strong>
            </div>
          </article>

          <article className="user-kpi-card">
            <span className="user-kpi-icon tone-purple" aria-hidden="true">
              <MdOutlinePerson />
            </span>
            <div className="user-kpi-copy">
              <span className="user-kpi-label">ADMIN ROLES</span>
              <strong className="user-kpi-value">
                {adminCount} Admin, {managerCount} Manager
              </strong>
            </div>
          </article>

          <article className="user-kpi-card">
            <span className="user-kpi-icon tone-amber" aria-hidden="true">
              <MdAccountTree />
            </span>
            <div className="user-kpi-copy">
              <span className="user-kpi-label">SYSTEM BRANCHES</span>
              <strong className="user-kpi-value" title={uniqueBranchNames.join(", ")}>
                {branchSummary}
              </strong>
            </div>
          </article>
        </section>

        <Table
          className="user-table"
          dataSource={filteredUsers}
          loading={state.loading}
          rowKey="id"
          scroll={{ x: 860 }}
          pagination={{
            current: pagination.current,
            pageSize: pagination.pageSize,
            pageSizeOptions: ["10", "20", "50"],
            showSizeChanger: true,
            showTotal: (total, range) =>
              total ? `Showing ${range[0]} to ${range[1]} of ${total} users` : "Showing 0 users",
            onChange: (page, pageSize) => setPagination({ current: page, pageSize }),
          }}
          columns={[
            {
              key: "no",
              title: "No.",
              width: 72,
              render: (_, __, index) =>
                (pagination.current - 1) * pagination.pageSize + index + 1,
            },
            {
              key: "name",
              title: "Name",
              dataIndex: "name",
              width: 210,
              render: (value, user, index) => {
                const displayName = String(value || "-").trim() || "-";
                const initial = displayName.charAt(0).toUpperCase() || "?";
                const avatarTone = AVATAR_TONES[(user.id ?? index) % AVATAR_TONES.length];
                return (
                  <div className="user-name-cell">
                    <Avatar className="user-avatar" style={{ backgroundColor: avatarTone }}>
                      {initial}
                    </Avatar>
                    <span className="user-name-text">{displayName}</span>
                  </div>
                );
              },
            },
            {
              key: "username",
              title: "Username",
              dataIndex: "username",
              width: 230,
              render: (value) => <span className="user-username-text">{value || "-"}</span>,
            },
            {
              key: "role_name",
              title: "Role Name",
              dataIndex: "role_name",
              align: "center",
              width: 150,
              render: (value) =>
                value ? (
                  <span className={`user-role-badge ${getRoleToneClass(value)}`}>
                    {value}
                  </span>
                ) : (
                  "-"
                ),
            },
            {
              key: "branch_name",
              title: "Branch",
              dataIndex: "branch_name",
              width: 180,
              render: (value) =>
                value ? (
                  <span className="user-branch-cell">
                    <MdOutlineLocationOn className="user-branch-ico" aria-hidden="true" />
                    <span>{value}</span>
                  </span>
                ) : (
                  "-"
                ),
            },
            {
              key: "is_active",
              title: "Status",
              dataIndex: "is_active",
              align: "center",
              width: 140,
              render: (value) =>
                Number(value) === 1 ? (
                  <span className="user-status-pill is-active">
                    <i className="user-status-dot" aria-hidden="true" />
                    Active
                  </span>
                ) : (
                  <span className="user-status-pill is-inactive">
                    <i className="user-status-dot" aria-hidden="true" />
                    Inactive
                  </span>
                ),
            },
            {
              key: "action",
              title: "Actions",
              align: "center",
              width: 120,
              render: (_, user) => (
                <Space size={8}>
                  <Button
                    className="user-edit-button"
                    onClick={() => clickBtnEdit(user)}
                    type="primary"
                    icon={<EditOutlined />}
                    aria-label={`Edit ${user.name}`}
                  />
                  <Button
                    className="user-delete-button"
                    onClick={() => clickBtnDelete(user)}
                    type="primary"
                    danger
                    icon={<DeleteOutlined />}
                    aria-label={`Delete ${user.name}`}
                  />
                </Space>
              ),
            },
          ]}
        />

        <Modal
          title={null}
          className="user-form-modal"
          open={state.visible}
          onCancel={handleCloseModal}
          footer={null}
          width={520}
          centered
          forceRender
        >
          <div className="user-modal-head">
            <span className="user-modal-badge" aria-hidden="true">
              <UserAddOutlined />
            </span>
            <h3>{editingUserId === null ? "New User" : "Edit User"}</h3>
          </div>
          <Form form={form} layout="vertical" onFinish={onFinish} className="user-modal-form">
            <Form.Item
              name="name"
              label="Name"
              rules={[{ required: true, message: "Please enter a name." }]}
            >
              <Input
                prefix={<MdPersonOutline className="user-modal-input-ico" />}
                placeholder="Enter full name"
              />
            </Form.Item>
            <Form.Item
              name="username"
              label="Username"
              rules={[{ required: true, message: "Please enter a username." }]}
            >
              <Input
                prefix={<MdMailOutline className="user-modal-input-ico" />}
                placeholder="name@gmail.com"
              />
            </Form.Item>
            {editingUserId === null && (
              <Form.Item
                name="password"
                label="Password"
                rules={[{ required: true, message: "Please enter a password." }]}
              >
                <Input.Password
                  prefix={<MdLockOutline className="user-modal-input-ico" />}
                  placeholder="Enter password"
                />
              </Form.Item>
            )}
            <Form.Item
              name="role_id"
              label="Role"
              rules={[{ required: true, message: "Please select a role." }]}
            >
              <Select
                placeholder="Select role"
                prefix={<MdOutlineShield className="user-modal-input-ico" />}
                classNames={{ popup: { root: "user-role-select-popup" } }}
                options={roles.map((role) => ({
                  value: role.id,
                  label: role.name,
                  code: role.code,
                }))}
                optionRender={(option) => (
                  <div className="user-role-opt-row">
                    <span className="user-role-opt-left">
                      {renderRoleOptionIcon(option.label)}
                      <span className="user-role-opt-name">{option.label}</span>
                    </span>
                    {option.data?.code ? (
                      <span className="user-role-opt-code">{option.data.code}</span>
                    ) : null}
                  </div>
                )}
              />
            </Form.Item>
            <Form.Item
              name="branch_id"
              label="Branch"
              rules={[{ required: true, message: "Please select a branch." }]}
            >
              <Select
                placeholder="Select branch"
                prefix={<MdOutlineLocationOn className="user-modal-input-ico" />}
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
              <StatusSelectField />
            </Form.Item>
            <div className="user-modal-footer">
              <Button className="user-modal-cancel" onClick={handleCloseModal}>
                Cancel
              </Button>
              <Button
                className="user-modal-submit"
                type="primary"
                htmlType="submit"
                icon={<CheckOutlined />}
              >
                {editingUserId === null ? "Create User" : "Update User"}
              </Button>
            </div>
          </Form>
        </Modal>
      </div>
    </MainPage>
  );
}

export default UserPage;
