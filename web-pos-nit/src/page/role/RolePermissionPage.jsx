import { useEffect, useMemo, useState } from "react";
import { Button, Checkbox, Select, Space, Table, Tag, message } from "antd";
import { MdSave } from "react-icons/md";
import { request } from "../../util/helper";
import PageListHeading from "../../component/layout/PageListHeading";
import "./RolePermissionPage.css";

function RolePermissionPage() {
  const [roles, setRoles] = useState([]);
  const [permissions, setPermissions] = useState([]);
  const [assigned, setAssigned] = useState([]);
  const [selectedRoleId, setSelectedRoleId] = useState(null);
  const [selectedPermissionIds, setSelectedPermissionIds] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;

    const load = async () => {
      const res = await request("role_permission", "get");
      if (!active) return;

      if (!res || res === false || res.error) {
        message.error(res?.error || "Could not load role permissions.");
        setLoading(false);
        return;
      }

      const roleList = Array.isArray(res.roles) ? res.roles : [];
      const permissionList = Array.isArray(res.permissions) ? res.permissions : [];
      setRoles(roleList);
      setPermissions(permissionList);
      setAssigned(Array.isArray(res.assigned) ? res.assigned : []);
      setLoading(false);

      if (roleList.length) {
        setSelectedRoleId(roleList[0].id);
      }
    };

    load();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (selectedRoleId === null) {
      setSelectedPermissionIds([]);
      return;
    }

    setSelectedPermissionIds(
      assigned
        .filter((item) => Number(item.role_id) === Number(selectedRoleId))
        .map((item) => Number(item.permission_id))
    );
  }, [assigned, selectedRoleId]);

  const selectedRole = useMemo(
    () => roles.find((role) => Number(role.id) === Number(selectedRoleId)),
    [roles, selectedRoleId]
  );

  const permissionGroups = useMemo(() => {
    const groups = new Map();
    permissions.forEach((permission) => {
      const name = permission.group || "Other";
      if (!groups.has(name)) groups.set(name, []);
      groups.get(name).push(permission);
    });
    return [...groups.entries()];
  }, [permissions]);

  const togglePermission = (permissionId, checked) => {
    setSelectedPermissionIds((current) => {
      if (checked) {
        return current.includes(permissionId)
          ? current
          : [...current, permissionId];
      }
      return current.filter((id) => id !== permissionId);
    });
  };

  const toggleGroup = (groupPermissions, checked) => {
    const ids = groupPermissions.map((permission) => Number(permission.id));
    setSelectedPermissionIds((current) => checked
      ? [...new Set([...current, ...ids])]
      : current.filter((id) => !ids.includes(id))
    );
  };

  const savePermissions = async () => {
    if (selectedRoleId === null) {
      message.error("Please select a role.");
      return;
    }

    setSaving(true);
    const res = await request("role_permission", "put", {
      role_id: selectedRoleId,
      permission_ids: selectedPermissionIds,
    });
    setSaving(false);

    if (!res || res === false || res.error) {
      message.error(res?.error || "Could not update role permissions.");
      return;
    }

    setAssigned((current) => [
      ...current.filter((item) => Number(item.role_id) !== Number(selectedRoleId)),
      ...selectedPermissionIds.map((permissionId) => ({
        role_id: selectedRoleId,
        permission_id: permissionId,
      })),
    ]);
    message.success("Role permissions updated successfully.");
  };

  const columns = [
    {
      title: "Permission",
      dataIndex: "name",
      key: "name",
      render: (value) => value || "-",
    },
    {
      title: "Route",
      dataIndex: "web_route_key",
      key: "web_route_key",
      render: (value) => value ? <Tag>{value}</Tag> : "-",
    },
    {
      title: "Menu",
      dataIndex: "is_menu_web",
      key: "is_menu_web",
      width: 100,
      align: "center",
      render: (value) => Number(value) === 1 ? <Tag color="green">Yes</Tag> : <Tag>No</Tag>,
    },
    {
      title: "Access",
      key: "access",
      width: 100,
      align: "center",
      render: (_, permission) => (
        <Checkbox
          checked={selectedPermissionIds.includes(Number(permission.id))}
          onChange={(event) => togglePermission(Number(permission.id), event.target.checked)}
        />
      ),
    },
  ];

  return (
    <div className="role-permission-page">
      <div className="page-sticky-toolbar page-list-toolbar">
        <PageListHeading
          title="Role Permission"
          count={permissions.length}
          singular="Permission"
          plural="Permissions"
        />
        <Space>
          <Select
            className="role-permission-select"
            value={selectedRoleId}
            loading={loading}
            placeholder="Select role"
            options={roles.map((role) => ({
              value: role.id,
              label: role.name,
            }))}
            onChange={setSelectedRoleId}
          />
          <Button
            className="role-permission-save"
            type="primary"
            icon={<MdSave />}
            loading={saving}
            disabled={selectedRoleId === null}
            onClick={savePermissions}
          >
            Save
          </Button>
        </Space>
      </div>

      {selectedRole && (
        <div className="role-permission-summary">
          <span>Role</span>
          <Tag className="role-permission-role-tag">{selectedRole.name}</Tag>
          <span>{selectedPermissionIds.length} permissions selected</span>
        </div>
      )}

      <div className="role-permission-groups">
        {permissionGroups.map(([groupName, groupPermissions]) => {
          const ids = groupPermissions.map((permission) => Number(permission.id));
          const selectedCount = ids.filter((id) => selectedPermissionIds.includes(id)).length;

          return (
            <section className="role-permission-group" key={groupName}>
              <div className="role-permission-group-header">
                <Checkbox
                  checked={selectedCount === ids.length}
                  indeterminate={selectedCount > 0 && selectedCount < ids.length}
                  onChange={(event) => toggleGroup(groupPermissions, event.target.checked)}
                >
                  {groupName}
                </Checkbox>
                <Tag>{selectedCount}/{ids.length}</Tag>
              </div>
              <Table
                size="small"
                rowKey="id"
                loading={loading}
                dataSource={groupPermissions}
                columns={columns}
                pagination={false}
              />
            </section>
          );
        })}
      </div>
    </div>
  );
}

export default RolePermissionPage;
