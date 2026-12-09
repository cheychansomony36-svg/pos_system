import { useEffect, useMemo, useState } from "react";
import {
  Button,
  Form,
  Input,
  InputNumber,
  Modal,
  Select,
  Space,
  Table,
  Tag,
  message,
} from "antd";
import { MdAdd, MdDelete, MdEdit } from "react-icons/md";
import MainPage from "../../component/layout/MainPage";
import PageListHeading from "../../component/layout/PageListHeading";
import { request } from "../../util/helper";
import "./ProductPackagePage.css";

const fetchPackages = async () => {
  const response = await request("product_package", "get");
  if (!response || response.error) {
    message.error(response?.error || "Could not load product packages.");
    return null;
  }
  return Array.isArray(response.list) ? response.list : null;
};

const formatAmount = (value) =>
  `$${Number(value || 0).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

function ProductPackagePage() {
  const [form] = Form.useForm();
  const [packages, setPackages] = useState([]);
  const [products, setProducts] = useState([]);
  const [items, setItems] = useState([]);
  const [editingId, setEditingId] = useState(null);
  const [visible, setVisible] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [searchText, setSearchText] = useState("");
  const [selectedStatus, setSelectedStatus] = useState(null);
  const [appliedFilters, setAppliedFilters] = useState({
    searchText: "",
    status: null,
  });

  useEffect(() => {
    let active = true;
    Promise.all([
      fetchPackages(),
      request("product", "get"),
    ]).then(([packageList, productResponse]) => {
      if (!active) return;
      if (packageList) setPackages(packageList);
      if (productResponse && !productResponse.error && Array.isArray(productResponse.list)) {
        setProducts(productResponse.list);
      }
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, []);

  const productOptions = useMemo(
    () =>
      products.map((product) => ({
        label: `${product.name}${product.barcode ? ` (${product.barcode})` : ""}`,
        value: Number(product.id),
      })),
    [products]
  );

  const filteredPackages = useMemo(() => {
    const keyword = appliedFilters.searchText.trim().toLowerCase();
    return packages.filter((item) => {
      const matchesSearch =
        !keyword ||
        [item.name, item.description]
          .some((value) => String(value || "").toLowerCase().includes(keyword));
      const matchesStatus =
        appliedFilters.status === null ||
        Number(item.status) === appliedFilters.status;
      return matchesSearch && matchesStatus;
    });
  }, [packages, appliedFilters]);

  const closeModal = () => {
    form.resetFields();
    setEditingId(null);
    setItems([]);
    setVisible(false);
  };

  const openNewModal = () => {
    form.resetFields();
    setEditingId(null);
    setItems([{ key: Date.now(), product_id: null, qty: 1 }]);
    form.setFieldsValue({ status: 1, price: 0 });
    setVisible(true);
  };

  const openEditModal = (item) => {
    setEditingId(item.id);
    setItems(
      (item.items || []).map((packageItem, index) => ({
        key: `${item.id}-${packageItem.product_id}-${index}`,
        product_id: Number(packageItem.product_id),
        qty: Number(packageItem.qty) || 1,
      }))
    );
    form.setFieldsValue({
      name: item.name,
      description: item.description,
      price: Number(item.price) || 0,
      status: Number(item.status),
    });
    setVisible(true);
  };

  const updateItem = (key, field, value) => {
    setItems((current) =>
      current.map((item) =>
        item.key === key ? { ...item, [field]: value } : item
      )
    );
  };

  const addItem = () => {
    setItems((current) => [
      ...current,
      { key: `${Date.now()}-${current.length}`, product_id: null, qty: 1 },
    ]);
  };

  const removeItem = (key) => {
    setItems((current) => current.filter((item) => item.key !== key));
  };

  const savePackage = async (values) => {
    if (items.length === 0) {
      message.error("Add at least one product to the package.");
      return;
    }
    if (items.some((item) => !item.product_id || Number(item.qty) < 1)) {
      message.error("Select a product and enter a valid quantity for every item.");
      return;
    }

    const selectedIds = items.map((item) => item.product_id);
    if (new Set(selectedIds).size !== selectedIds.length) {
      message.error("A product can only be added once to a package.");
      return;
    }

    setSaving(true);
    const payload = {
      Id: editingId,
      name: values.name.trim(),
      description: values.description?.trim() || "",
      price: values.price,
      status: values.status,
      items: items.map((item) => ({
        product_id: item.product_id,
        qty: Number(item.qty),
      })),
    };
    const response = await request(
      "product_package",
      editingId ? "put" : "post",
      payload
    );
    setSaving(false);

    if (!response || response.error) {
      message.error(response?.error || "Could not save package.");
      return;
    }
    const list = await fetchPackages();
    if (list) setPackages(list);
    closeModal();
    message.success(editingId ? "Package updated successfully." : "Package created successfully.");
  };

  const deletePackage = (item) => {
    Modal.confirm({
      title: "Delete package?",
      content: `Are you sure you want to delete "${item.name}"?`,
      okText: "Delete",
      cancelText: "Cancel",
      okButtonProps: { danger: true },
      onOk: async () => {
        const response = await request("product_package", "delete", { Id: item.id });
        if (!response || response.error) {
          message.error(response?.error || "Could not delete package.");
          return;
        }
        const list = await fetchPackages();
        if (list) setPackages(list);
        message.success("Package deleted successfully.");
      },
    });
  };

  const applyFilters = () => {
    setAppliedFilters({ searchText, status: selectedStatus });
  };

  const resetFilters = () => {
    setSearchText("");
    setSelectedStatus(null);
    setAppliedFilters({ searchText: "", status: null });
  };

  const columns = [
    { title: "Name", dataIndex: "name", key: "name" },
    {
      title: "Description",
      dataIndex: "description",
      key: "description",
      render: (value) => value || "-",
    },
    {
      title: "Products",
      key: "items",
      render: (_, item) =>
        (item.items || []).map((packageItem) => (
          <Tag key={`${item.id}-${packageItem.product_id}`}>
            {packageItem.product_name || `Product ${packageItem.product_id}`} × {packageItem.qty}
          </Tag>
        )),
    },
    {
      title: "Package Price",
      dataIndex: "price",
      key: "price",
      align: "right",
      render: formatAmount,
    },
    {
      title: "Status",
      dataIndex: "status",
      key: "status",
      render: (status) =>
        Number(status) === 1 ? (
          <Tag color="green">Active</Tag>
        ) : (
          <Tag color="red">Inactive</Tag>
        ),
    },
    {
      title: "Action",
      key: "action",
      align: "right",
      render: (_, item) => (
        <Space>
          <Button
            className="product-package-edit-button"
            type="primary"
            icon={<MdEdit />}
            onClick={() => openEditModal(item)}
          />
          <Button
            type="primary"
            danger
            icon={<MdDelete />}
            onClick={() => deletePackage(item)}
          />
        </Space>
      ),
    },
  ];

  return (
    <MainPage>
      <div className="page-sticky-toolbar page-list-toolbar">
        <PageListHeading
          title="Product Packages"
          count={filteredPackages.length}
          singular="Package"
          plural="Packages"
        />
        <div className="page-list-toolbar-controls">
          <Space size="small" wrap>
            <Input.Search
              allowClear
              placeholder="Search packages"
              value={searchText}
              onChange={(event) => setSearchText(event.target.value)}
              onSearch={applyFilters}
              style={{ width: 220 }}
            />
            <Select
              allowClear
              placeholder="Status"
              value={selectedStatus ?? undefined}
              onChange={(value) => setSelectedStatus(value ?? null)}
              style={{ width: 130 }}
              options={[
                { label: "Active", value: 1 },
                { label: "Inactive", value: 0 },
              ]}
            />
            <Button onClick={resetFilters}>Reset</Button>
            <Button
              className="product-package-primary-button"
              type="primary"
              onClick={applyFilters}
            >
              Filter
            </Button>
          </Space>
          <Button
            className="product-package-primary-button"
            type="primary"
            icon={<MdAdd />}
            onClick={openNewModal}
          >
            New
          </Button>
        </div>
      </div>

      <Modal
        open={visible}
        title={editingId ? "Edit Product Package" : "New Product Package"}
        onCancel={closeModal}
        footer={null}
        width={720}
        destroyOnHidden
      >
        <Form form={form} layout="vertical" onFinish={savePackage} preserve={false}>
          <Form.Item
            name="name"
            label="Package Name"
            rules={[{ required: true, message: "Please enter a package name." }]}
          >
            <Input placeholder="Package name" />
          </Form.Item>
          <Form.Item name="description" label="Description">
            <Input.TextArea rows={3} placeholder="Description" />
          </Form.Item>
          <Form.Item
            name="price"
            label="Package Price"
            rules={[{ required: true, message: "Please enter a package price." }]}
          >
            <InputNumber min={0} precision={2} style={{ width: "100%" }} />
          </Form.Item>
          <Form.Item name="status" label="Status">
            <Select
              options={[
                { label: "Active", value: 1 },
                { label: "Inactive", value: 0 },
              ]}
            />
          </Form.Item>

          <div className="product-package-items">
            <strong>Products in Package</strong>
            {items.map((item) => (
              <div className="product-package-item-row" key={item.key}>
                <Select
                  showSearch
                  optionFilterProp="label"
                  placeholder="Select product"
                  value={item.product_id ?? undefined}
                  options={productOptions}
                  onChange={(value) =>
                    updateItem(item.key, "product_id", Number(value))
                  }
                />
                <InputNumber
                  min={1}
                  precision={0}
                  placeholder="Quantity"
                  value={item.qty}
                  onChange={(value) =>
                    updateItem(item.key, "qty", Number(value) || 1)
                  }
                />
                <Button
                  type="text"
                  danger
                  icon={<MdDelete />}
                  onClick={() => removeItem(item.key)}
                />
              </div>
            ))}
            <Button icon={<MdAdd />} onClick={addItem}>
              Add Product
            </Button>
          </div>

          <Space>
            <Button onClick={closeModal}>Cancel</Button>
            <Button
              className="product-package-primary-button"
              type="primary"
              htmlType="submit"
              loading={saving}
            >
              {editingId ? "Update" : "Save"}
            </Button>
          </Space>
        </Form>
      </Modal>

      <Table
        className="product-package-table"
        columns={columns}
        dataSource={filteredPackages}
        loading={loading}
        rowKey="id"
        pagination={{ pageSize: 10, showSizeChanger: true }}
        scroll={{ x: 900 }}
        locale={{ emptyText: "No product packages found" }}
      />
    </MainPage>
  );
}

export default ProductPackagePage;