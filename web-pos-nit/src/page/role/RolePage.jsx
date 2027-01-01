import { useEffect, useState } from "react";
import {
  Avatar,
  Button,
  Form,
  Input,
  message,
  Modal,
  Space,
  Table,
} from "antd";
import { CheckOutlined, DeleteOutlined, EditOutlined } from "@ant-design/icons";
import {
  MdAdd,
  MdAdminPanelSettings,
  MdBadge,
  MdCode,
  MdHowToReg,
  MdSearch,
  MdShield,
} from "react-icons/md";
import { request } from "../../util/helper";
import MainPage from "../../component/layout/MainPage";
import "./RolePage.css";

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
  const [pagination, setPagination] = useState({ current: 1, pageSize: 10 });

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
  const totalRoles = state.list.length;
  const activeRoles = state.list.filter(
    (role) => role.status === undefined || role.status === null || Number(role.status) === 1
  ).length;
  const privilegedRoles = state.list.filter((role) => {
    const lower = String(role.name || role.code || "").toLowerCase();
    return lower.includes("admin") || lower.includes("manager");
  }).length;
  const standardRoles = Math.max(0, totalRoles - privilegedRoles);
  const roleNamesSummary = state.list
    .map((role) => String(role.name || "").trim())
    .filter(Boolean)
    .slice(0, 2)
    .join(", ");

  return (
    <MainPage>
      <div className="role-page">
        <section className="role-header-card" aria-label="Role management controls">
          <div className="role-header-left">
            <h1 className="role-header-title">Role Management</h1>
            <div className="role-header-meta">
              <span className="role-total-text">
                Total: {totalRoles} {totalRoles === 1 ? "Role" : "Roles"}
              </span>
              <span className="role-active-count-badge">{activeRoles} Active</span>
            </div>
          </div>

          <div className="role-header-controls">
            <Input
              className="role-search-input"
              prefix={<MdSearch className="role-search-ico" aria-hidden="true" />}
              placeholder="Search role by name or code..."
              value={searchText}
              allowClear
              onChange={(event) => {
                setSearchText(event.target.value);
                setPagination((prev) => ({ ...prev, current: 1 }));
              }}
            />
            <Button
              className="role-primary-button"
              type="primary"
              icon={<MdAdd />}
              onClick={handleOpenModal}
            >
              New Role
            </Button>
          </div>
        </section>

        <section className="role-kpi-grid" aria-label="Role statistics">
          <article className="role-kpi-card">
            <span className="role-kpi-icon tone-blue" aria-hidden="true">
              <MdAdminPanelSettings />
            </span>
            <div className="role-kpi-copy">
              <span className="role-kpi-label">TOTAL ROLES</span>
              <strong className="role-kpi-value">
                {totalRoles} {totalRoles === 1 ? "Role" : "Roles"}
              </strong>
            </div>
          </article>

          <article className="role-kpi-card">
            <span className="role-kpi-icon tone-green" aria-hidden="true">
              <MdHowToReg />
            </span>
            <div className="role-kpi-copy">
              <span className="role-kpi-label">ACTIVE ROLES</span>
              <strong className="role-kpi-value">{activeRoles} Active</strong>
            </div>
          </article>

          <article className="role-kpi-card">
            <span className="role-kpi-icon tone-purple" aria-hidden="true">
              <MdShield />
            </span>
            <div className="role-kpi-copy">
              <span className="role-kpi-label">ACCESS TIERS</span>
              <strong className="role-kpi-value">
                {privilegedRoles} Admin, {standardRoles} Staff
              </strong>
            </div>
          </article>

          <article className="role-kpi-card">
            <span className="role-kpi-icon tone-amber" aria-hidden="true">
              <MdCode />
            </span>
            <div className="role-kpi-copy">
              <span className="role-kpi-label">SYSTEM ROLES</span>
              <strong className="role-kpi-value" title={roleNamesSummary}>
                {roleNamesSummary || `${totalRoles} Roles`}
              </strong>
            </div>
          </article>
        </section>

        <Table
          className="role-table"
          dataSource={filteredRoles}
          loading={state.loading}
          rowKey="id"
          scroll={{ x: 760 }}
          pagination={{
            current: pagination.current,
            pageSize: pagination.pageSize,
            pageSizeOptions: ["10", "20", "50"],
            showSizeChanger: true,
            showTotal: (total, range) =>
              total ? `Showing ${range[0]} to ${range[1]} of ${total} roles` : "Showing 0 roles",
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
              title: "Role Name",
              dataIndex: "name",
              width: 240,
              render: (value, role, index) => {
                const displayName = String(value || "-").trim() || "-";
                const initial = displayName.charAt(0).toUpperCase() || "?";
                const avatarTone = AVATAR_TONES[(role.id ?? index) % AVATAR_TONES.length];
                return (
                  <div className="role-name-cell">
                    <Avatar className="role-avatar" style={{ backgroundColor: avatarTone }}>
                      {initial}
                    </Avatar>
                    <span className={`role-name-badge ${getRoleToneClass(displayName)}`}>
                      {displayName}
                    </span>
                  </div>
                );
              },
            },
            {
              key: "code",
              title: "Code",
              dataIndex: "code",
              width: 220,
              render: (value) =>
                value ? (
                  <span className="role-code-pill">
                    <MdCode className="role-code-ico" aria-hidden="true" />
                    <span>{value}</span>
                  </span>
                ) : (
                  "-"
                ),
            },
            {
              key: "status",
              title: "Status",
              align: "center",
              width: 150,
              render: (_, role) => {
                const status = role.status;
                const isActive = status === undefined || status === null || Number(status) === 1;
                return isActive ? (
                  <span className="role-status-pill is-active">
                    <i className="role-status-dot" aria-hidden="true" />
                    Active
                  </span>
                ) : (
                  <span className="role-status-pill is-inactive">
                    <i className="role-status-dot" aria-hidden="true" />
                    Inactive
                  </span>
                );
              },
            },
            {
              key: "action",
              title: "Actions",
              align: "center",
              width: 130,
              render: (_, role) => (
                <Space size={8}>
                  <Button
                    className="role-edit-button"
                    onClick={() => clickBtnEdit(role)}
                    type="primary"
                    icon={<EditOutlined />}
                    aria-label={`Edit ${role.name}`}
                  />
                  <Button
                    className="role-delete-button"
                    onClick={() => clickBtnDelete(role)}
                    type="primary"
                    danger
                    icon={<DeleteOutlined />}
                    aria-label={`Delete ${role.name}`}
                  />
                </Space>
              ),
            },
          ]}
        />

        <Modal
          title={null}
          className="role-form-modal"
          open={state.visible}
          onCancel={handleCloseModal}
          footer={null}
          width={500}
          centered
          forceRender
        >
          <div className="role-modal-head">
            <span className="role-modal-badge" aria-hidden="true">
              <MdBadge />
            </span>
            <h3>{editingRoleId === null ? "New Role" : "Edit Role"}</h3>
          </div>
          <Form form={form} layout="vertical" onFinish={onFinish} className="role-modal-form">
            <Form.Item
              name="name"
              label="Role Name"
              rules={[{ required: true, message: "Please enter a role name." }]}
            >
              <Input placeholder="e.g., Manager" />
            </Form.Item>

            <Form.Item
              name="code"
              label="Role Code"
              rules={[{ required: true, message: "Please enter a role code." }]}
            >
              <Input placeholder="e.g., manager" />
            </Form.Item>

            <div className="role-modal-footer">
              <Button className="role-modal-cancel" onClick={handleCloseModal}>
                Cancel
              </Button>
              <Button
                className="role-modal-submit"
                type="primary"
                htmlType="submit"
                icon={<CheckOutlined />}
              >
                {editingRoleId === null ? "Save Role" : "Update Role"}
              </Button>
            </div>
          </Form>
        </Modal>
      </div>
    </MainPage>
  );
}

export default RolePage;
