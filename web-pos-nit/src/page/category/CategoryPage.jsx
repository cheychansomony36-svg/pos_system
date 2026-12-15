import { useEffect, useState } from "react";
import { request } from "../../util/helper";
import { Button, Form, Input, message, Modal, Select, Space, Table, Tag } from "antd";
import { SearchOutlined } from "@ant-design/icons";
import { MdDelete, MdEdit, MdAdd, MdFilterList } from "react-icons/md";
import MainPage from "../../component/layout/MainPage";
import { configStore } from "../../store/configStore";
import "./CategoryPage.css";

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
          <div className="category-type-filter-wrap">
            <span className="category-type-label">Type</span>
            <Select
              allowClear
              placeholder="All Types"
              value={selectedType}
              onChange={(value) => setSelectedType(value ?? null)}
              className="category-type-filter"
              options={[
                { label: "Active", value: 1 },
                { label: "Inactive", value: 0 },
              ]}
            />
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
        open={state.visibleModal}
        forceRender
        title={categoryId ? "Edit Category" : "New Category"}
        footer={null}
        onCancel={onCloseModal}
      >
        <Form layout="vertical" onFinish={onFinish} preserve={false} form={formRef} >
          <Form.Item name="Name" label="Category Name" rules={[{ required: true, message: "Please enter a category name." }]}>
            <Input placeholder="Input Category Name" />
          </Form.Item>

          <Form.Item name={"Description"} label="Description">
            <Input.TextArea placeholder="Description" />
          </Form.Item>

          <Form.Item name={"Status"} label="Status">
            <Select
              options={[
                {
                  label: "Active",
                  value: 1,
                },
                {
                  label: "Inactive",
                  value: 0,
                },
              ]}
            />
          </Form.Item>

          <Space>
          <Button onClick={onCloseModal}>Cancel</Button>
          <Button className="category-primary-button" type="primary" htmlType="submit" loading={loading}>
            {categoryId ? "Update" : "Save"}
          </Button>
        </Space>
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
            render: (name) => (
              <span className="category-name-cell">
                <span className="category-name-icon" aria-hidden="true">{getCategoryGlyph(name)}</span>
                <strong>{name}</strong>
              </span>
            ),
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
