import { useEffect, useMemo, useRef, useState } from "react";
import { request } from "../../util/helper";
import { Button, Form, Input, message, Modal, Select, Space, Table, Tag } from "antd";
import { CheckOutlined, DownOutlined, SearchOutlined } from "@ant-design/icons";
import {
  MdAdd,
  MdApps,
  MdCancel,
  MdCategory,
  MdCheckCircle,
  MdClose,
  MdComputer,
  MdDelete,
  MdDescription,
  MdDesktopWindows,
  MdEdit,
  MdFilterList,
  MdFolderOpen,
  MdHeadphones,
  MdKeyboard,
  MdLaptopMac,
  MdMemory,
  MdMouse,
  MdPrint,
  MdStorage,
} from "react-icons/md";
import MainPage from "../../component/layout/MainPage";
import { configStore } from "../../store/configStore";
import "./CategoryPage.css";

const CategorySparkline = ({ points }) => (
  <svg
    className="category-summary-sparkline"
    viewBox="0 0 78 30"
    role="img"
    aria-label="Trend"
  >
    <path d={points} fill="none" stroke="rgba(255,255,255,.78)" strokeWidth="2" strokeLinecap="round" />
    <circle cx="74" cy="5" r="3.5" fill="#ffffff" />
  </svg>
);

const getCategories = async () => {
  const res = await request("category", "get");
  return Array.isArray(res?.list) ? res.list : null;
};

const isSuccessfulResponse = (response) => {
  if (!response || response === false) {
    return false;
  }

  return !response.error;
};

const CATEGORY_COLOR_SWATCHES = [
  "#7c3aed",
  "#10b981",
  "#3b82f6",
  "#facc15",
  "#ef4444",
  "#06b6d4",
];

const CATEGORY_ICON_CHOICES = [
  { key: "folder", label: "Folder", icon: MdFolderOpen },
  { key: "category", label: "Category", icon: MdCategory },
  { key: "laptop", label: "Laptop", icon: MdLaptopMac },
  { key: "monitor", label: "Display", icon: MdDesktopWindows },
  { key: "computer", label: "Computer", icon: MdComputer },
  { key: "ram", label: "Memory", icon: MdMemory },
  { key: "storage", label: "Storage", icon: MdStorage },
  { key: "keyboard", label: "Keyboard", icon: MdKeyboard },
  { key: "mouse", label: "Mouse", icon: MdMouse },
  { key: "printer", label: "Printer", icon: MdPrint },
  { key: "audio", label: "Audio", icon: MdHeadphones },
];

const CATEGORY_APPEARANCE_KEY = "pos_category_appearance_v1";

const loadCategoryAppearances = () => {
  try {
    const raw = localStorage.getItem(CATEGORY_APPEARANCE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
};

const getCategoryGlyph = (name) => {
  const categoryName = String(name ?? "").toLowerCase();
  if (categoryName.includes("ram") || categoryName.includes("memory")) return "▥";
  if (categoryName.includes("laptop")) return "▱";
  if (categoryName.includes("monitor") || categoryName.includes("computer")) return "▣";
  if (categoryName.includes("keyboard")) return "⌨";
  if (categoryName.includes("mouse")) return "◉";
  if (categoryName.includes("printer")) return "▤";
  return "▦";
};

function CategoryPage() {
  const setConfig = configStore((state) => state.setConfig);
  const [formRef] = Form.useForm();
  const [list, setList] = useState([]);
  const [loading, setLoading] = useState(false);
  const [categoryId, setCategoryId] = useState(null);
  const [searchText, setSearchText] = useState("");
  const [selectedType, setSelectedType] = useState(null);
  const [currentPage, setCurrentPage] = useState(1);
  const [selectedSwatch, setSelectedSwatch] = useState(CATEGORY_COLOR_SWATCHES[0]);
  const [selectedIconKey, setSelectedIconKey] = useState(CATEGORY_ICON_CHOICES[0].key);
  const [categoryAppearances, setCategoryAppearances] = useState(loadCategoryAppearances);
  const [typePickerOpen, setTypePickerOpen] = useState(false);
  const typePickerRef = useRef(null);
  const [appliedFilters, setAppliedFilters] = useState({
    searchText: "",
    status: null,
  });
  const [state, setstate] = useState({
    visibleModal: false,
    name: "",
    description: "",
    status: 1,
    parentId: null,
  });

  useEffect(() => {
    let active = true;
    Promise.all([getCategories(), request("config", "get")]).then(
      ([categories, configResponse]) => {
        if (!active) {
          return;
        }
        if (categories) {
          setList(categories);
        }
        if (configResponse && configResponse !== false && !configResponse.error) {
          setConfig(configResponse);
        }
      }
    );
    return () => {
      active = false;
    };
  }, [setConfig]);

  useEffect(() => {
    if (!typePickerOpen) return undefined;
    const handleOutside = (event) => {
      if (typePickerRef.current && !typePickerRef.current.contains(event.target)) {
        setTypePickerOpen(false);
      }
    };
    const handleEscape = (event) => {
      if (event.key === "Escape") setTypePickerOpen(false);
    };
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleEscape);
    };
  }, [typePickerOpen]);

  const statusCounts = useMemo(() => {
    const activeCount = list.filter((item) => Number(item.status) === 1).length;
    const inactiveCount = list.length - activeCount;
    return {
      all: list.length,
      active: activeCount,
      inactive: inactiveCount,
    };
  }, [list]);
  
  // Use For getList
  const onFinish = async (item) => {
    const name = typeof item.Name === "string" ? item.Name.trim() : "";
    if (!name) {
      message.error("Please enter a category name.");
      return;
    }

    setLoading(true);
    try {
      const id = categoryId;
      const method = id ? "put" : "post";
      const res = await request("category", method, {
        Id: id,
        name,
        description: item.Description?.trim() || "",
        status: item.Status ?? 1,
        parent_id: null,
      });

      if (!isSuccessfulResponse(res)) {
        message.error(res?.error || "Could not save category.");
        return;
      }

      const categories = await getCategories();
      if (categories) {
        setList(categories);
        setCurrentPage(1);
        const savedTarget = categories.find(
          (cat) =>
            (id && Number(cat.id) === Number(id)) ||
            String(cat.name || "").trim().toLowerCase() === name.toLowerCase()
        );
        const appearanceKey = savedTarget?.id ? String(savedTarget.id) : name.toLowerCase();
        const nextAppearances = {
          ...categoryAppearances,
          [appearanceKey]: { color: selectedSwatch, icon: selectedIconKey },
        };
        setCategoryAppearances(nextAppearances);
        try {
          localStorage.setItem(CATEGORY_APPEARANCE_KEY, JSON.stringify(nextAppearances));
        } catch {
          // Ignore storage quota issues
        }
      }
      setstate({
        visibleModal: false,
        name: "",
        description: "",
        status: 1,
        parentId: null,
      });
      setCategoryId(null);
      message.success(id ? "Category updated successfully." : "Category added successfully.");
    } finally {
      setLoading(false);
    }
  };

  // Use For Edit
  const onClickEdit = (data) => {
    setCategoryId(data.id);
    const saved = categoryAppearances[String(data.id)] || {};
    setSelectedSwatch(saved.color || CATEGORY_COLOR_SWATCHES[0]);
    setSelectedIconKey(saved.icon || CATEGORY_ICON_CHOICES[0].key);
    setstate((prev) => ({
      ...prev,
      visibleModal: true,
    }));
    formRef.setFieldsValue({
      Name: data.name,
      Description: data.description,
      Status: data.status,
    });
  };

  // Use For remove
  const onClickDelete = (data) => {
    const id = data.id;
    if (!id) {
      message.error("Could not remove category: missing category ID.");
      return;
    }

    Modal.confirm({
      title: "Remove category?",
      content: `Are you sure you want to remove "${data.name}"?`,
      okText: "Remove",
      cancelText: "Cancel",
      okButtonProps: { danger: true },
      onOk: async () => {
        const res = await request("category", "delete", {
          Id: id,
        });
        const affectedRows = res?.affectedRows ?? res?.data?.affectedRows ?? 0;

        if (!affectedRows) {
          message.error(
            res?.error ||
              "Could not remove category. Reassign or remove its products first."
          );
          return;
        }

        const categories = await getCategories();
        if (categories) {
          setList(categories);
          setCurrentPage((page) => Math.min(page, Math.max(1, Math.ceil(categories.length / 7))));
        }
        message.success("Category removed successfully.");
      },
    });
  };

  // Use For (+ New) Form 
  const onClickAddBtn = () => {
    formRef.resetFields();
    setCategoryId(null);
    setSelectedSwatch(CATEGORY_COLOR_SWATCHES[0]);
    setSelectedIconKey(CATEGORY_ICON_CHOICES[0].key);
    formRef.setFieldsValue({
      Status: 1,
    });
    setstate((prev) => ({
      ...prev,
      visibleModal: true,
    }));
  };
  
   // Use For Close Form
  const onCloseModal = () => {
    formRef.resetFields();
    setCategoryId(null);
    setstate((prev) => ({
      ...prev,
      visibleModal: false,
    }));
  };

  const applyFilters = () => {
    setAppliedFilters({
      searchText,
      status: selectedType,
    });
    setCurrentPage(1);
  };

  const searchTerm = appliedFilters.searchText.trim().toLowerCase();
  const filteredCategories = list.filter((category) => {
    const matchesSearch =
      !searchTerm ||
      [
        category.name,
        category.description,
        category.status === 1 ? "Active" : "Inactive",
      ].some((value) =>
        String(value ?? "").toLowerCase().includes(searchTerm)
      );
    const matchesType =
      appliedFilters.status === null ||
      category.status === appliedFilters.status;

    return matchesSearch && matchesType;
  });
  
  return (
    <MainPage>
    <div className="category-management-page">
      <div className="category-toolbar">
        <div className="category-toolbar-heading">
          <h1>Category</h1>
          <span>{list.length} Total Categories</span>
        </div>
        <div className="category-toolbar-controls">
          <Input
            allowClear
            prefix={<SearchOutlined className="category-search-icon" />}
            placeholder="Search categories..."
            value={searchText}
            onChange={(event) => setSearchText(event.target.value)}
            onPressEnter={applyFilters}
            className="category-search"
          />
          <div className="category-type-filter-wrap" ref={typePickerRef}>
            <span className="category-type-label">Type</span>
            <button
              type="button"
              className={`category-type-trigger ${typePickerOpen ? "is-open" : ""}`}
              aria-haspopup="listbox"
              aria-expanded={typePickerOpen}
              aria-label="Filter by status"
              onClick={() => setTypePickerOpen((open) => !open)}
            >
              <span>
                {selectedType === 1
                  ? "Active"
                  : selectedType === 0
                    ? "Inactive"
                    : "All Types"}
              </span>
              <DownOutlined
                className={`category-type-arrow ${typePickerOpen ? "is-open" : ""}`}
              />
            </button>

            {typePickerOpen && (
              <div className="category-type-dropdown" role="dialog" aria-label="Filter by status">
                <div className="category-type-kicker">FILTER BY STATUS</div>
                <div className="category-type-list" role="listbox">
                  {[
                    {
                      value: null,
                      label: "All Types",
                      pill: `${statusCounts.all} ${statusCounts.all === 1 ? "item" : "items"}`,
                      tone: "all",
                      icon: MdApps,
                    },
                    {
                      value: 1,
                      label: "Active",
                      pill: `${statusCounts.active} Active`,
                      tone: "active",
                      icon: MdCheckCircle,
                    },
                    {
                      value: 0,
                      label: "Inactive",
                      pill: `${statusCounts.inactive} Inactive`,
                      tone: "inactive",
                      icon: MdCancel,
                    },
                  ].map((item) => {
                    const Icon = item.icon;
                    const active = selectedType === item.value;
                    return (
                      <button
                        type="button"
                        role="option"
                        aria-selected={active}
                        key={String(item.value)}
                        className={`category-type-option ${active ? "is-active" : ""}`}
                        onClick={() => {
                          setSelectedType(item.value);
                          setAppliedFilters((prev) => ({ ...prev, status: item.value }));
                          setCurrentPage(1);
                          setTypePickerOpen(false);
                        }}
                      >
                        <span className={`category-type-ico tone-${item.tone}`}>
                          <Icon aria-hidden="true" />
                        </span>
                        <span className="category-type-name">{item.label}</span>
                        <span className={`category-type-pill tone-${item.tone}`}>{item.pill}</span>
                        <span className="category-type-check" aria-hidden="true">
                          {active && <CheckOutlined />}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
          <Button className="category-primary-button category-filter-button" type="primary" icon={<MdFilterList />} onClick={applyFilters}>
            Filter
          </Button>
          <Button className="category-add-button" type="primary" icon={<MdAdd />} onClick={onClickAddBtn}>
            Add New Category
          </Button>
        </div>
      </div>
      <Modal
        className="category-form-modal"
        open={state.visibleModal}
        forceRender
        title={null}
        footer={null}
        width={520}
        centered
        closeIcon={<MdClose />}
        onCancel={onCloseModal}
      >
        <div className="category-modal-head">
          <span className="category-modal-badge" aria-hidden="true">
            <MdCategory />
          </span>
          <div>
            <h3>{categoryId ? "Edit Category" : "New Category"}</h3>
            <p>
              {categoryId
                ? "Update category details, status, and appearance for inventory organization."
                : "Create a new category to group, organize, and manage your inventory items."}
            </p>
          </div>
        </div>

        <Form
          layout="vertical"
          onFinish={onFinish}
          preserve={false}
          form={formRef}
          className="category-modal-form"
        >
          <div className="category-label-wrap">
            <span className="category-required-hint">Required</span>
          </div>
          <Form.Item
            name="Name"
            label="Category Name"
            rules={[{ required: true, message: "Please enter a category name." }]}
          >
            <Input
              prefix={<MdFolderOpen className="category-input-prefix" />}
              placeholder="Enter category name (e.g., Audio, Storage, Display...)"
              maxLength={100}
            />
          </Form.Item>

          <Form.Item name="Description" label="Description">
            <div className="category-textarea-wrap">
              <MdDescription className="category-textarea-ico" />
              <Input.TextArea
                placeholder="Describe the items included in this category..."
                rows={3}
                maxLength={250}
                showCount
              />
            </div>
          </Form.Item>

          <Form.Item
            name="Status"
            label="Status"
            extra="Active categories can be assigned immediately to products."
          >
            <Select
              options={[
                {
                  label: (
                    <span className="category-select-option">
                      <i className="is-green" aria-hidden="true" /> Active
                    </span>
                  ),
                  value: 1,
                },
                {
                  label: (
                    <span className="category-select-option">
                      <i className="is-red" aria-hidden="true" /> Inactive
                    </span>
                  ),
                  value: 0,
                },
              ]}
            />
          </Form.Item>

          <div className="category-appearance-row">
            <span className="category-appearance-label">Category Color &amp; Icon</span>
            <div className="category-appearance-controls">
              <div className="category-swatches" role="radiogroup" aria-label="Category color">
                {CATEGORY_COLOR_SWATCHES.map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    aria-label={`Color ${hex}`}
                    className={`category-swatch ${selectedSwatch === hex ? "is-selected" : ""}`}
                    style={{ background: hex }}
                    onClick={() => setSelectedSwatch(hex)}
                  />
                ))}
              </div>
              <Select
                className="category-icon-picker"
                value={selectedIconKey}
                onChange={setSelectedIconKey}
                popupMatchSelectWidth={false}
                aria-label="Category icon"
                options={CATEGORY_ICON_CHOICES.map(({ key, label, icon: IconComp }) => ({
                  value: key,
                  label: (
                    <span className="category-icon-choice">
                      <IconComp />
                      <span className="category-icon-choice-text">{label}</span>
                    </span>
                  ),
                }))}
              />
            </div>
          </div>

          <div className="category-modal-footer">
            <Button className="category-modal-cancel" onClick={onCloseModal}>
              Cancel
            </Button>
            <Button
              className="category-modal-submit"
              type="primary"
              htmlType="submit"
              icon={<MdAdd />}
              loading={loading}
            >
              {categoryId ? "Update Category" : "Save Category"}
            </Button>
          </div>
        </Form>
      </Modal>
      <Table
        className="category-table"
        dataSource={filteredCategories}
        loading={loading}
        rowKey="id"
        pagination={{
          current: currentPage,
          pageSize: 7,
          showSizeChanger: false,
          showTotal: (total, range) => `Showing ${range[0]} - ${range[1]} of ${total} entries`,
          onChange: setCurrentPage,
        }}
        columns={[
          {
            key: "No",
            title: "No",
            width: 82,
            render: (item, data, index) => (currentPage - 1) * 7 + index + 1,
          },
          {
            key: "Name",
            title: "Category Name",
            dataIndex: "name",
            sorter: (a, b) => String(a.name || "").localeCompare(String(b.name || "")),
            render: (name, record) => {
              const saved = categoryAppearances[String(record.id)] || {};
              const customChoice = CATEGORY_ICON_CHOICES.find((c) => c.key === saved.icon);
              const CustomIcon = customChoice?.icon;
              return (
                <span className="category-name-cell">
                  <span
                    className="category-name-icon"
                    style={saved.color ? { color: saved.color } : undefined}
                    aria-hidden="true"
                  >
                    {CustomIcon ? <CustomIcon /> : getCategoryGlyph(name)}
                  </span>
                  <strong>{name}</strong>
                </span>
              );
            },
          },
          {
            key: "Description",
            title: "Description",
            dataIndex: "description",
            sorter: (a, b) => String(a.description || "").localeCompare(String(b.description || "")),
            render: (description) => description || "—",
          },
          {
            key: "Status",
            title: "Status",
            dataIndex: "status",
            width: 160,
            sorter: (a, b) => Number(a.status) - Number(b.status),
            render: (status) =>
              status === 1 ? (
                <Tag className="category-status-tag is-active">Active</Tag>
              ) : (
                <Tag className="category-status-tag is-inactive">Inactive</Tag>
              ),
          },
          {
            key: "Action",
            title: "Actions",
            width: 180,
            align: "center",
            render: (_, data) => (
              <Space size={8}>
                <Button
                  className="category-edit-button"
                  type="primary"
                  icon={<MdEdit />}
                  onClick={() => onClickEdit(data)}
                />
                <Button
                  className="category-delete-button"
                  icon={<MdDelete />}
                  onClick={() => onClickDelete(data)}
                />
              </Space>
            ),
          },
        ]}
      />
    </div>
    </MainPage>
  );
}

export default CategoryPage;
