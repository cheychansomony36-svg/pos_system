import { useEffect, useMemo, useRef, useState } from "react";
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
  CheckOutlined,
  DownOutlined,
  FilterOutlined,
  GiftOutlined,
  InboxOutlined,
  PlusOutlined,
  RiseOutlined,
  SearchOutlined,
} from "@ant-design/icons";
import {
  MdAdd,
  MdCardGiftcard,
  MdCheckCircleOutline,
  MdClose,
  MdDelete,
  MdDescription,
  MdEdit,
  MdErrorOutline,
  MdFormatListBulleted,
  MdInventory2,
  MdViewInAr,
  MdVisibility,
} from "react-icons/md";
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

function PackageSparkline({ color = "#8b5cf6", gradientId }) {
  return (
    <svg className="package-stat-spark" viewBox="0 0 76 30" aria-hidden="true">
      <defs>
        <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.2" />
          <stop offset="100%" stopColor={color} stopOpacity="0.01" />
        </linearGradient>
      </defs>
      <path
        d="M 2 24 C 14 23, 22 14, 34 16 C 46 18, 54 6, 74 4 L 74 29 L 2 29 Z"
        fill={`url(#${gradientId})`}
      />
      <path
        d="M 2 24 C 14 23, 22 14, 34 16 C 46 18, 54 6, 74 4"
        fill="none"
        stroke={color}
        strokeWidth="2"
        strokeLinecap="round"
        opacity="0.5"
      />
    </svg>
  );
}

function EmptyPackageGraphic() {
  return (
    <svg className="package-empty-graphic" viewBox="0 0 88 88" aria-hidden="true">
      <defs>
        <linearGradient id="pkgBoxLeft" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#6366f1" />
          <stop offset="100%" stopColor="#4f46e5" />
        </linearGradient>
        <linearGradient id="pkgBoxRight" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#a855f7" />
          <stop offset="100%" stopColor="#7c3aed" />
        </linearGradient>
        <linearGradient id="pkgBoxTop" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#38bdf8" />
          <stop offset="100%" stopColor="#818cf8" />
        </linearGradient>
      </defs>
      <circle cx="44" cy="48" r="30" fill="#eef2ff" />
      <polygon points="44,18 68,31 44,44 20,31" fill="url(#pkgBoxTop)" />
      <polygon points="20,31 44,44 44,70 20,57" fill="url(#pkgBoxLeft)" />
      <polygon points="68,31 44,44 44,70 68,57" fill="url(#pkgBoxRight)" />
      <polygon points="32,24.5 56,37.5 50,40.8 26,27.8" fill="#a5f3fc" opacity="0.85" />
      <path d="M22 18 L24 13 L26 18 L31 20 L26 22 L24 27 L22 22 L17 20 Z" fill="#34d399" />
      <circle cx="69" cy="21" r="3" fill="#38bdf8" />
      <circle cx="17" cy="61" r="2.2" fill="#a78bfa" />
    </svg>
  );
}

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
  const [statusPickerOpen, setStatusPickerOpen] = useState(false);
  const statusPickerRef = useRef(null);
  const [appliedFilters, setAppliedFilters] = useState({
    searchText: "",
    status: null,
  });

  useEffect(() => {
    if (!statusPickerOpen) return undefined;
    const handleOutside = (event) => {
      if (statusPickerRef.current && !statusPickerRef.current.contains(event.target)) {
        setStatusPickerOpen(false);
      }
    };
    const handleEscape = (event) => {
      if (event.key === "Escape") setStatusPickerOpen(false);
    };
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleEscape);
    };
  }, [statusPickerOpen]);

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
          <div className="package-stat-head">
            <span className="product-package-stat-icon"><InboxOutlined /></span>
            <span className="package-stat-status"><i />Live Catalog</span>
          </div>
          <div className="package-stat-body">
            <div>
              <small>TOTAL PACKAGES</small>
              <strong>{packages.length} {packages.length === 1 ? "Package" : "Packages"}</strong>
            </div>
            <PackageSparkline color="#ffffff" gradientId="pkgTotalSpark" />
          </div>
        </article>

        <article className="product-package-stat-card stat-active">
          <div className="package-stat-head">
            <span className="product-package-stat-icon"><CheckCircleOutlined /></span>
            <span className="package-stat-status"><i />Live System</span>
          </div>
          <div className="package-stat-body">
            <div>
              <small>ACTIVE PACKAGES</small>
              <strong>{activeCount} Active</strong>
            </div>
            <PackageSparkline color="#ffffff" gradientId="pkgActiveSpark" />
          </div>
        </article>

        <article className="product-package-stat-card stat-value">
          <div className="package-stat-head">
            <span className="product-package-stat-icon"><RiseOutlined /></span>
            <span className="package-stat-status"><i />Active Value</span>
          </div>
          <div className="package-stat-body">
            <div>
              <small>PACKAGE VALUE</small>
              <strong>{formatAmount(packageValue)}</strong>
            </div>
            <PackageSparkline color="#ffffff" gradientId="pkgValueSpark" />
          </div>
        </article>

        <article className="product-package-stat-card stat-promo">
          <div className="package-stat-head">
            <span className="product-package-stat-icon"><GiftOutlined /></span>
            <span className="package-stat-status"><i />Active Promos</span>
          </div>
          <div className="package-stat-body">
            <div>
              <small>SPECIAL PROMOS</small>
              <strong>{promoCount} Live</strong>
            </div>
            <PackageSparkline color="#ffffff" gradientId="pkgPromoSpark" />
          </div>
        </article>
      </section>
      <div className="page-sticky-toolbar page-list-toolbar product-package-toolbar">
        <div className="product-package-toolbar-heading">
          <h1>Product Packages</h1>
          <span>{packages.length} {packages.length === 1 ? "Package" : "Packages"}</span>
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
            <div className="pkg-status-filter-wrap" ref={statusPickerRef}>
              <button
                type="button"
                className={`pkg-status-trigger ${statusPickerOpen ? "is-open" : ""}`}
                aria-haspopup="listbox"
                aria-expanded={statusPickerOpen}
                aria-label="Filter by status"
                onClick={() => setStatusPickerOpen((open) => !open)}
              >
                <span>
                  {selectedStatus === 1
                    ? "Status: Active"
                    : selectedStatus === 0
                      ? "Status: Inactive"
                      : "Status: All"}
                </span>
                <DownOutlined
                  className={`pkg-status-arrow ${statusPickerOpen ? "is-open" : ""}`}
                />
              </button>

              {statusPickerOpen && (
                <div className="pkg-status-dropdown" role="dialog" aria-label="Filter by status">
                  <div className="pkg-status-kicker">FILTER BY STATUS</div>
                  <div className="pkg-status-list" role="listbox">
                    {[
                      {
                        value: null,
                        label: "All Statuses",
                        pill: `${packages.length} ${packages.length === 1 ? "Package" : "Packages"}`,
                        tone: "all",
                        icon: MdFormatListBulleted,
                      },
                      {
                        value: 1,
                        label: "Active",
                        pill: `${activeCount} Active`,
                        tone: "active",
                        icon: MdCheckCircleOutline,
                      },
                      {
                        value: 0,
                        label: "Inactive",
                        pill: `${packages.length - activeCount} Inactive`,
                        tone: "inactive",
                        icon: MdErrorOutline,
                      },
                    ].map((item) => {
                      const Icon = item.icon;
                      const active = selectedStatus === item.value;
                      return (
                        <button
                          type="button"
                          role="option"
                          aria-selected={active}
                          key={String(item.value)}
                          className={`pkg-status-option ${active ? "is-active" : ""}`}
                          onClick={() => {
                            setSelectedStatus(item.value);
                            setAppliedFilters((prev) => ({ ...prev, status: item.value }));
                            setStatusPickerOpen(false);
                          }}
                        >
                          <span className={`pkg-status-ico tone-${item.tone}`}>
                            <Icon aria-hidden="true" />
                          </span>
                          <span className="pkg-status-name">{item.label}</span>
                          <span className={`pkg-status-pill tone-${item.tone}`}>{item.pill}</span>
                          <span className="pkg-status-check" aria-hidden="true">
                            {active && <CheckOutlined />}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
            <Button className="product-package-reset-button" onClick={resetFilters}>Reset</Button>
            <Button
              className="product-package-primary-button product-package-filter-button"
              type="primary"
              icon={<FilterOutlined />}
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
        className="product-package-modal"
        open={visible}
        title={null}
        onCancel={closeModal}
        footer={null}
        width={620}
        centered
        closeIcon={<MdClose />}
        destroyOnHidden
      >
        <div className="pkg-modal-head">
          <div className="pkg-modal-badge">
            <MdCardGiftcard />
          </div>
          <div className="pkg-modal-title-wrap">
            <h3>{editingId ? "Edit Product Package" : "New Product Package"}</h3>
            <p>Bundle items together into special promotional packages with custom pricing.</p>
          </div>
        </div>

        <Form form={form} layout="vertical" onFinish={savePackage} preserve={false} className="pkg-modal-form">
          <Form.Item
            name="name"
            label="Package Name"
            rules={[{ required: true, message: "Please enter a package name." }]}
          >
            <Input
              prefix={<MdViewInAr className="pkg-input-ico" />}
              suffix={<span className="pkg-required-chip">Required</span>}
              placeholder="Enter package name (e.g., Ultimate Tech Bundle 2026)"
              maxLength={120}
            />
          </Form.Item>

          <Form.Item name="description" label="Description">
            <div className="pkg-textarea-wrap">
              <MdDescription className="pkg-textarea-ico" />
              <Input.TextArea
                rows={3}
                maxLength={250}
                showCount
                placeholder="Describe the package contents, eligibility, or promotional details..."
              />
            </div>
          </Form.Item>

          <Form.Item
            name="price"
            label="Package Price"
            rules={[{ required: true, message: "Please enter a package price." }]}
          >
            <InputNumber
              min={0}
              precision={2}
              controls={false}
              prefix={<span className="pkg-currency-prefix">$</span>}
              suffix={<span className="pkg-price-hint">Special Bundle Price</span>}
              placeholder="0.00"
              className="pkg-price-input"
            />
          </Form.Item>

          <Form.Item
            name="status"
            label="Status"
            extra="Active packages are available immediately in catalog."
          >
            <Select
              options={[
                {
                  value: 1,
                  label: (
                    <span className="pkg-status-opt">
                      <i className="is-green" aria-hidden="true" /> Active
                    </span>
                  ),
                },
                {
                  value: 0,
                  label: (
                    <span className="pkg-status-opt">
                      <i className="is-red" aria-hidden="true" /> Inactive
                    </span>
                  ),
                },
              ]}
            />
          </Form.Item>

          <div className="product-package-items">
            <div className="pkg-items-head">
              <strong>Products in Package</strong>
              <span>Itemized Bundle</span>
            </div>
            {items.map((item) => (
              <div className="product-package-item-row" key={item.key}>
                <Select
                  showSearch
                  optionFilterProp="label"
                  prefix={<MdInventory2 className="pkg-input-ico" />}
                  placeholder="Select product..."
                  value={item.product_id ?? undefined}
                  options={productOptions}
                  onChange={(value) =>
                    updateItem(item.key, "product_id", Number(value))
                  }
                />
                <InputNumber
                  min={1}
                  precision={0}
                  placeholder="1"
                  value={item.qty}
                  className="pkg-qty-input"
                  onChange={(value) =>
                    updateItem(item.key, "qty", Number(value) || 1)
                  }
                />
                <Button
                  className="pkg-remove-row-btn"
                  type="primary"
                  danger
                  aria-label="Remove product row"
                  icon={<MdDelete />}
                  onClick={() => removeItem(item.key)}
                />
              </div>
            ))}
            <Button
              className="pkg-add-item-btn"
              icon={<MdAdd />}
              onClick={addItem}
              block
            >
              Add Product
            </Button>
          </div>

          <div className="pkg-modal-footer">
            <Button className="pkg-modal-cancel" onClick={closeModal}>
              Cancel
            </Button>
            <Button
              className="pkg-modal-submit"
              type="primary"
              htmlType="submit"
              icon={<MdAdd />}
              loading={saving}
            >
              {editingId ? "Update Package" : "Create Package"}
            </Button>
          </div>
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
        locale={{
          emptyText: (
            <div className="product-package-empty">
              <EmptyPackageGraphic />
              <strong>No product packages found</strong>
              <p>Create a new package to bundle products, set promotional prices, and boost sales.</p>
              <Button icon={<PlusOutlined />} onClick={openNewModal} className="product-package-empty-btn">
                Create First Package
              </Button>
            </div>
          ),
        }}
      />
      </div>
    </MainPage>
  );
}

export default ProductPackagePage;