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
import {
  CheckCircleOutlined,
  GiftOutlined,
  InboxOutlined,
  RiseOutlined,
  SearchOutlined,
} from "@ant-design/icons";
import { MdAdd, MdDelete, MdEdit, MdVisibility } from "react-icons/md";
import MainPage from "../../component/layout/MainPage";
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
  const [viewingPackage, setViewingPackage] = useState(null);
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

  useEffect(() => {
    const handleGlobalSearch = (event) => {
      const value = String(event.detail ?? "");
      setSearchText(value);
      setAppliedFilters((current) => ({ ...current, searchText: value }));
    };
    window.addEventListener("product_package_global_search", handleGlobalSearch);
    return () => window.removeEventListener("product_package_global_search", handleGlobalSearch);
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

  const activeCount = packages.filter((item) => Number(item.status) === 1).length;
  const packageValue = packages.reduce(
    (total, item) => total + (Number(item.price) || 0),
    0
  );
  const promoCount = packages.filter(
    (item) =>
      Number(item.status) === 1 &&
      /\b(promo|promotion|discount|special offer)\b/i.test(
        `${item.name || ""} ${item.description || ""}`
      )
  ).length;

  const columns = [
    {
      title: "ID",
      dataIndex: "id",
      key: "id",
      width: 90,
      sorter: (a, b) => Number(a.id) - Number(b.id),
      render: (id) => `PKG-${String(id).padStart(2, "0")}`,
    },
    {
      title: "Package Name",
      dataIndex: "name",
      key: "name",
      sorter: (a, b) => String(a.name || "").localeCompare(String(b.name || "")),
      render: (name) => <strong className="product-package-name">{name}</strong>,
    },
    {
      title: "Description",
      dataIndex: "description",
      key: "description",
      render: (value) => value || "—",
    },
    {
      title: "Products Included",
      key: "items",
      render: (_, item) =>
        <div className="product-package-product-tags">
          {(item.items || []).map((packageItem) => (
            <Tag key={`${item.id}-${packageItem.product_id}`}>
              {packageItem.product_name || `Product ${packageItem.product_id}`}
              {Number(packageItem.qty) > 1 ? ` ×${packageItem.qty}` : ""}
            </Tag>
          ))}
        </div>,
    },
    {
      title: "Price",
      dataIndex: "price",
      key: "price",
      align: "right",
      sorter: (a, b) => Number(a.price) - Number(b.price),
      render: (value) => <strong className="product-package-price">{formatAmount(value)}</strong>,
    },
    {
      title: "Status",
      dataIndex: "status",
      key: "status",
      render: (status) =>
        Number(status) === 1 ? (
          <Tag className="product-package-status is-active">Active</Tag>
        ) : (
          <Tag className="product-package-status is-inactive">Inactive</Tag>
        ),
    },
    {
      title: "Action",
      key: "action",
      align: "center",
      width: 150,
      render: (_, item) => (
        <Space size={6}>
          <Button
            className="product-package-edit-button"
            type="primary"
            aria-label={`Edit ${item.name}`}
            icon={<MdEdit />}
            onClick={() => openEditModal(item)}
          />
          <Button
            className="product-package-delete-button"
            aria-label={`Delete ${item.name}`}
            icon={<MdDelete />}
            onClick={() => deletePackage(item)}
          />
          <Button
            className="product-package-view-button"
            aria-label={`View ${item.name}`}
            icon={<MdVisibility />}
            onClick={() => setViewingPackage(item)}
          />
        </Space>
      ),
    },
  ];

  return (
    <MainPage>
      <div className="product-package-page">
      <section className="product-package-stats" aria-label="Package overview">
        <article className="product-package-stat-card stat-total">
          <span className="product-package-stat-icon"><InboxOutlined /></span>
          <div><small>Total Packages</small><strong>{packages.length} Packages</strong></div>
        </article>
        <article className="product-package-stat-card stat-active">
          <span className="product-package-stat-icon"><CheckCircleOutlined /></span>
          <div><small>Active Packages</small><strong>{activeCount} Active</strong></div>
        </article>
        <article className="product-package-stat-card stat-value">
          <span className="product-package-stat-icon"><RiseOutlined /></span>
          <div><small>Package Value</small><strong>{formatAmount(packageValue)}</strong></div>
        </article>
        <article className="product-package-stat-card stat-promo">
          <span className="product-package-stat-icon"><GiftOutlined /></span>
          <div><small>Special Promos</small><strong>{promoCount} Live</strong></div>
        </article>
      </section>
      <div className="page-sticky-toolbar page-list-toolbar product-package-toolbar">
        <div className="product-package-toolbar-heading">
          <h1>Product Packages</h1>
          <span>{packages.length} Packages</span>
        </div>
        <div className="product-package-toolbar-controls">
            <Input
              allowClear
              placeholder="Search packages..."
              prefix={<SearchOutlined />}
              value={searchText}
              onChange={(event) => setSearchText(event.target.value)}
              onPressEnter={applyFilters}
              className="product-package-search"
            />
            <Select
              allowClear
              placeholder="Status: All"
              value={selectedStatus ?? undefined}
              onChange={(value) => setSelectedStatus(value ?? null)}
              className="product-package-status-filter"
              options={[
                { label: "Active", value: 1 },
                { label: "Inactive", value: 0 },
              ]}
            />
            <Button className="product-package-reset-button" onClick={resetFilters}>Reset</Button>
            <Button
              className="product-package-primary-button product-package-filter-button"
              type="primary"
              onClick={applyFilters}
            >
              Filter
            </Button>
          <Button
            className="product-package-primary-button product-package-new-button"
            type="primary"
            icon={<MdAdd />}
            onClick={openNewModal}
          >
            New Package
          </Button>
        </div>
      </div>

      <Modal
        open={Boolean(viewingPackage)}
        title={viewingPackage?.name || "Package details"}
        footer={<Button onClick={() => setViewingPackage(null)}>Close</Button>}
        onCancel={() => setViewingPackage(null)}
        width={560}
      >
        {viewingPackage && (
          <div className="product-package-view-details">
            <p>{viewingPackage.description || "No description provided."}</p>
            <div><span>Package ID</span><strong>PKG-{String(viewingPackage.id).padStart(2, "0")}</strong></div>
            <div><span>Price</span><strong>{formatAmount(viewingPackage.price)}</strong></div>
            <div><span>Status</span><strong>{Number(viewingPackage.status) === 1 ? "Active" : "Inactive"}</strong></div>
            <section>
              <span>Products Included</span>
              {(viewingPackage.items || []).length ? (
                (viewingPackage.items || []).map((item) => (
                  <div key={`${viewingPackage.id}-${item.product_id}`}>
                    {item.product_name || `Product ${item.product_id}`} <b>× {item.qty}</b>
                  </div>
                ))
              ) : <p>No products added to this package.</p>}
            </section>
          </div>
        )}
      </Modal>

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
        pagination={{
          pageSize: 8,
          showSizeChanger: false,
          showTotal: (total, range) => `Showing ${range[0]} to ${range[1]} of ${total} packages`,
        }}
        scroll={{ x: 900 }}
        locale={{ emptyText: "No product packages found" }}
      />
      </div>
    </MainPage>
  );
}

export default ProductPackagePage;