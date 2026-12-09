import { useEffect, useState } from "react";
import { request } from "../../util/helper";
import { Button, Form, Input, message, Modal, Select, Space, Table, Tag } from "antd";
import { MdDelete, MdEdit, MdAdd } from "react-icons/md";
import MainPage from "../../component/layout/MainPage";
import PageListHeading from "../../component/layout/PageListHeading";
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

function CategoryPage() {
  const setConfig = configStore((state) => state.setConfig);
  const [formRef] = Form.useForm();
  const [list, setList] = useState([]);
  const [loading, setLoading] = useState(false);
  const [categoryId, setCategoryId] = useState(null);
  const [searchText, setSearchText] = useState("");
  const [selectedType, setSelectedType] = useState(null);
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
    <div>
      <div className="page-sticky-toolbar page-list-toolbar">
        <PageListHeading title="Category" count={list.length} singular="Category" plural="Categories" />
        <div className="page-list-toolbar-controls">
          <Space size={10} wrap>
          <Input.Search
            allowClear
            placeholder="Search categories"
            value={searchText}
            onChange={(event) => setSearchText(event.target.value)}
            onSearch={applyFilters}
            style={{ width: 260 }}
          />
          <Select
            allowClear
            size=""
            placeholder="Type"
            value={selectedType}
            onChange={(value) => setSelectedType(value ?? null)}
            style={{ width: 187 }}
            options={[
              { label: "Active", value: 1 },
              { label: "Inactive", value: 0 },
            ]}
          />
          <Button className="category-primary-button" type="primary" size="" onClick={applyFilters}>
            Filter
          </Button>
          </Space>
          <Button className="category-primary-button" type="primary" icon={<MdAdd />} onClick={onClickAddBtn}>
            New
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
        rowKey="id"
        pagination={{ pageSize: 10, showSizeChanger: false }}
        columns={[
          {
            key: "No",
            title: "No",
            render: (item, data, index) => index + 1,
          },
          {
            key: "Name",
            title: "Name",
            dataIndex: "name",
          },
          {
            key: "Description",
            title: "Description",
            dataIndex: "description",
          },
          {
            key: "Status",
            title: "Status",
            dataIndex: "status",
            render: (status) =>
              status === 1 ? (
                <Tag color="green">Active</Tag>
              ) : (
                <Tag color="red">Inactive</Tag>
              ),
          },
          {
            key: "Action",
            title: "Action",
            render: (_, data) => (
              <Space>
                <Button
                  className="category-edit-button"
                  type="primary"
                  icon={<MdEdit />}
                  onClick={() => onClickEdit(data)}
                />
                <Button
                  type="primary"
                  danger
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
