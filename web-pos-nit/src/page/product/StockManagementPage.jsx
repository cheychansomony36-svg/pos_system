import { useEffect, useMemo, useRef, useState } from "react";
import {
  Button,
  Card,
  Form,
  Input,
  InputNumber,
  Modal,
  Select,
  Statistic,
  Table,
  Tabs,
  Tag,
  message,
  Space,
} from "antd";
import {
  MdCancel,
  MdCheckCircleOutline,
  MdClose,
  MdDescription,
  MdEdit,
  MdErrorOutline,
  MdFormatListBulleted,
  MdInventory2,
  MdSwapVert,
  MdViewInAr,
} from "react-icons/md";
import {
  BoxPlotOutlined,
  CheckOutlined,
  ContainerOutlined,
  DownOutlined,
  WarningOutlined,
  SearchOutlined,
  FilterOutlined,
  PlusOutlined,
  EditOutlined,
  ReloadOutlined,
} from "@ant-design/icons";
import MainPage from "../../component/layout/MainPage";
import PageListHeading from "../../component/layout/PageListHeading";
import { request } from "../../util/helper";
import "./StockManagementPage.css";

const formatDate = (value) => {
  if (!value) return "-";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "-" : date.toLocaleString();
};

const getStatus = (qty) => {
  const quantity = Number(qty) || 0;
  if (quantity <= 0) return "out";
  if (quantity <= 5) return "low";
  return "available";
};

function StockManagementPage() {
  const [form] = Form.useForm();
  const [products, setProducts] = useState([]);
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [visible, setVisible] = useState(false);
  const [selectedProduct, setSelectedProduct] = useState(null);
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

  const loadData = async () => {
    setLoading(true);
    const [productResponse, adjustmentResponse] = await Promise.all([
      request("product", "get"),
      request("stock_adjustment", "get"),
    ]);
    if (productResponse?.list && Array.isArray(productResponse.list)) {
      setProducts(productResponse.list);
    }
    if (adjustmentResponse?.list && Array.isArray(adjustmentResponse.list)) {
      setHistory(adjustmentResponse.list);
    }
    setLoading(false);
  };

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      const [productResponse, adjustmentResponse] = await Promise.all([
        request("product", "get"),
        request("stock_adjustment", "get"),
      ]);
      if (!active) return;
      if (Array.isArray(productResponse?.list)) setProducts(productResponse.list);
      if (Array.isArray(adjustmentResponse?.list)) setHistory(adjustmentResponse.list);
      setLoading(false);
    };
    load();
    const handleGlobalSearch = (event) => {
      const value = event.detail ?? "";
      setSearchText(value);
      setAppliedFilters((current) => ({ ...current, searchText: value }));
    };
    window.addEventListener("stock_global_search", handleGlobalSearch);
    return () => {
      active = false;
      window.removeEventListener("stock_global_search", handleGlobalSearch);
    };
  }, []);

  const filteredProducts = useMemo(() => {
    const keyword = appliedFilters.searchText.trim().toLowerCase();
    return products.filter((product) => {
      const matchesSearch =
        !keyword ||
        [product.name, product.barcode, product.brand, product.category_name]
          .some((value) => String(value || "").toLowerCase().includes(keyword));
      const status = getStatus(product.qty);
      const matchesStatus =
        appliedFilters.status === null || status === appliedFilters.status;
      return matchesSearch && matchesStatus;
    });
  }, [products, appliedFilters]);

  const summary = useMemo(() => {
    const available = products.reduce((total, product) => total + (Number(product.qty) || 0), 0);
    return {
      total: products.length,
      availableItems: products.filter((product) => getStatus(product.qty) === "available").length,
      low: products.filter((product) => getStatus(product.qty) === "low").length,
      out: products.filter((product) => getStatus(product.qty) === "out").length,
      available,
    };
  }, [products]);

  const openAdjustment = (product) => {
    setSelectedProduct(product);
    form.resetFields();
    form.setFieldsValue({
      product_id: product.id,
      adjustment_type: "IN",
      quantity: 1,
      reason: "",
    });
    setVisible(true);
  };

  const closeAdjustment = () => {
    form.resetFields();
    setSelectedProduct(null);
    setVisible(false);
  };

  const saveAdjustment = async (values) => {
    setSaving(true);
    const response = await request("stock_adjustment", "post", {
      product_id: values.product_id,
      adjustment_type: values.adjustment_type,
      quantity: values.quantity,
      reason: values.reason?.trim() || "",
    });
    setSaving(false);
    if (!response || response.error) {
      message.error(response?.error || "Could not adjust stock.");
      return;
    }
    message.success(response.message || "Stock adjusted successfully.");
    closeAdjustment();
    await loadData();
  };

  const applyFilters = () => {
    setAppliedFilters({ searchText, status: selectedStatus });
  };

  const resetFilters = () => {
    setSearchText("");
    setSelectedStatus(null);
    setAppliedFilters({ searchText: "", status: null });
  };

  const productColumns = [
    { title: "Barcode", dataIndex: "barcode", key: "barcode", width: 130, render: (value) => value || "-" },
    {
      title: "Product Name",
      dataIndex: "name",
      key: "name",
      render: (value, product) => (
        <div className="stock-product-name">
          {product.image || product.image_url || product.photo ? (
            <img
              src={product.image || product.image_url || product.photo}
              alt=""
              className="stock-product-image"
            />
          ) : (
            <span className="stock-product-image stock-product-image-fallback">
              <BoxPlotOutlined />
            </span>
          )}
          <span>{value || "-"}</span>
        </div>
      ),
    },
    { title: "Category", dataIndex: "category_name", key: "category_name", render: (value) => value || "-" },
    { title: "Brand", dataIndex: "brand", key: "brand", render: (value) => value || "-" },
    {
      title: "Stock Level",
      dataIndex: "qty",
      key: "qty",
      align: "center",
      width: 120,
      sorter: (a, b) => (Number(a.qty) || 0) - (Number(b.qty) || 0),
      render: (value) => {
        const quantity = Number(value) || 0;
        const status = getStatus(quantity);
        return (
          <Tag className={`stock-status-tag stock-status-${status}`}>
            {status === "out" ? "0 - Out" : status === "low" ? `${quantity} - Low` : `${quantity} Units`}
          </Tag>
        );
      },
    },
    {
      title: "Status",
      key: "stock_status",
      align: "center",
      width: 110,
      render: (_, product) => {
        const status = getStatus(product.qty);
        return (
          <Tag className={`stock-state-tag stock-state-${status}`}>
            {status === "out" ? "Out of Stock" : status === "low" ? "Low Stock" : "In Stock"}
          </Tag>
        );
      },
    },
    {
      title: "Action",
      key: "action",
      align: "right",
      width: 120,
      render: (_, product) => (
        <div className="stock-table-actions">
          <Button
            className="stock-management-adjust-button"
            type="primary"
            icon={<EditOutlined />}
            onClick={() => openAdjustment(product)}
          >
            Adjust
          </Button>
          <Button
            className="stock-management-edit-button"
            type="text"
            icon={<MdEdit />}
            aria-label={`Edit ${product.name}`}
          />
        </div>
      ),
    },
  ];

  const historyColumns = [
    { title: "Date", dataIndex: "create_at", key: "create_at", render: formatDate, width: 180 },
    { title: "Barcode", dataIndex: "barcode", key: "barcode", width: 130, render: (value) => value || "-" },
    { title: "Product", dataIndex: "product_name", key: "product_name" },
    {
      title: "Type",
      dataIndex: "adjustment_type",
      key: "adjustment_type",
      width: 100,
      render: (value) => (
        <Tag color={value === "IN" ? "green" : value === "OUT" ? "red" : "blue"}>
          {value === "IN" ? "Stock In" : value === "OUT" ? "Stock Out" : "Set"}
        </Tag>
      ),
    },
    { title: "Quantity", dataIndex: "quantity", key: "quantity", align: "center", width: 100 },
    { title: "Previous", dataIndex: "previous_qty", key: "previous_qty", align: "center", width: 100 },
    { title: "New", dataIndex: "new_qty", key: "new_qty", align: "center", width: 100 },
    { title: "Reason", dataIndex: "reason", key: "reason", render: (value) => value || "-" },
  ];

  return (
    <MainPage>
      <div className="stock-management-summary">
        <article className="stock-summary-card stock-summary-total">
          <div className="stock-summary-head">
            <span className="stock-summary-icon"><BoxPlotOutlined /></span>
            <span className="stock-summary-badge">Active Inventory</span>
          </div>
          <div className="stock-summary-copy">
            <span>TOTAL PRODUCTS</span>
            <strong>{summary.total}</strong>
          </div>
        </article>
        <article className="stock-summary-card stock-summary-available">
          <div className="stock-summary-head">
            <span className="stock-summary-icon"><ContainerOutlined /></span>
            <span className="stock-summary-badge">Live Stock</span>
          </div>
          <div className="stock-summary-copy">
            <span>AVAILABLE UNITS</span>
            <strong>{summary.available}</strong>
          </div>
        </article>
        <article className="stock-summary-card stock-summary-low">
          <div className="stock-summary-head">
            <span className="stock-summary-icon"><WarningOutlined /></span>
            <span className="stock-summary-badge">Requires reorder</span>
          </div>
          <div className="stock-summary-copy">
            <span>LOW STOCK</span>
            <strong>{summary.low} Products</strong>
          </div>
        </article>
        <article className="stock-summary-card stock-summary-out">
          <div className="stock-summary-head">
            <span className="stock-summary-icon"><WarningOutlined /></span>
            <span className="stock-summary-badge">Needs attention</span>
          </div>
          <div className="stock-summary-copy">
            <span>OUT OF STOCK</span>
            <strong>{summary.out} Products</strong>
          </div>
        </article>
      </div>

      <Card className="stock-inventory-card" bordered={false}>
        <div className="stock-inventory-toolbar">
          <div className="stock-inventory-heading">
            <h2>Stock Inventory</h2>
            <span>{filteredProducts.length} Products</span>
          </div>
          <div className="stock-inventory-controls">
            <Input
              allowClear
              prefix={<SearchOutlined />}
              placeholder="Search products..."
              value={searchText}
              onChange={(event) => setSearchText(event.target.value)}
              onPressEnter={applyFilters}
              className="stock-inventory-search"
            />
            <div className="stock-status-filter-wrap" ref={statusPickerRef}>
              <button
                type="button"
                className={`stock-status-trigger ${statusPickerOpen ? "is-open" : ""}`}
                aria-haspopup="listbox"
                aria-expanded={statusPickerOpen}
                aria-label="Filter by stock status"
                onClick={() => setStatusPickerOpen((open) => !open)}
              >
                <span>
                  {selectedStatus === "available"
                    ? "Available (In Stock)"
                    : selectedStatus === "low"
                      ? "Low Stock"
                      : selectedStatus === "out"
                        ? "Out of Stock"
                        : "Stock Status"}
                </span>
                <DownOutlined
                  className={`stock-status-arrow ${statusPickerOpen ? "is-open" : ""}`}
                />
              </button>

              {statusPickerOpen && (
                <div className="stock-status-dropdown" role="dialog" aria-label="Filter by stock status">
                  <div className="stock-status-kicker">FILTER BY STOCK STATUS</div>
                  <div className="stock-status-list" role="listbox">
                    {[
                      {
                        value: null,
                        label: "All Statuses",
                        pill: `${summary.total} ${summary.total === 1 ? "Item" : "Items"}`,
                        tone: "all",
                        icon: MdFormatListBulleted,
                      },
                      {
                        value: "available",
                        label: "Available (In Stock)",
                        pill: `${summary.availableItems} ${summary.availableItems === 1 ? "Item" : "Items"}`,
                        tone: "available",
                        icon: MdCheckCircleOutline,
                      },
                      {
                        value: "low",
                        label: "Low Stock",
                        pill: `${summary.low} ${summary.low === 1 ? "Item" : "Items"}`,
                        tone: "low",
                        icon: MdErrorOutline,
                      },
                      {
                        value: "out",
                        label: "Out of Stock",
                        pill: `${summary.out} ${summary.out === 1 ? "Item" : "Items"}`,
                        tone: "out",
                        icon: MdCancel,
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
                          className={`stock-status-option ${active ? "is-active" : ""}`}
                          onClick={() => {
                            setSelectedStatus(item.value);
                            setAppliedFilters((prev) => ({ ...prev, status: item.value }));
                            setStatusPickerOpen(false);
                          }}
                        >
                          <span className={`stock-status-ico tone-${item.tone}`}>
                            <Icon aria-hidden="true" />
                          </span>
                          <span className="stock-status-name">{item.label}</span>
                          <span className={`stock-status-pill tone-${item.tone}`}>{item.pill}</span>
                          <span className="stock-status-check" aria-hidden="true">
                            {active && <CheckOutlined />}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
            <Button className="stock-reset-button" icon={<ReloadOutlined />} onClick={resetFilters}>Reset</Button>
            <Button className="stock-filter-button" type="primary" icon={<FilterOutlined />} onClick={applyFilters}>Filter</Button>
            <Button
              className="stock-add-button"
              type="primary"
              icon={<PlusOutlined />}
              onClick={() => {
                if (products.length) openAdjustment(products[0]);
                else message.info("No products available to adjust.");
              }}
            >
              Add Stock
            </Button>
          </div>
        </div>

        <Tabs
          className="stock-inventory-tabs"
          items={[
          {
            key: "stock",
            label: "Current Stock",
            children: (
              <div className="stock-management-table">
                <Table
                  columns={productColumns}
                  dataSource={filteredProducts}
                  loading={loading}
                  rowKey="id"
                  pagination={{ pageSize: 10, showSizeChanger: true }}
                  scroll={{ x: 900 }}
                  locale={{ emptyText: "No stock records found" }}
                />
              </div>
            ),
          },
          {
            key: "history",
            label: "Adjustment History",
            children: (
              <div className="stock-management-table">
                <Table
                  columns={historyColumns}
                  dataSource={history}
                  loading={loading}
                  rowKey="id"
                  pagination={{ pageSize: 10, showSizeChanger: true }}
                  scroll={{ x: 1000 }}
                  locale={{ emptyText: "No stock adjustments found" }}
                />
              </div>
            ),
          },
          ]}
        />
      </Card>

      <Modal
        className="stock-adjust-modal"
        open={visible}
        title={null}
        onCancel={closeAdjustment}
        footer={null}
        width={520}
        centered
        closeIcon={<MdClose />}
        destroyOnHidden
      >
        <div className="stock-modal-head">
          <div className="stock-modal-badge">
            <MdInventory2 />
          </div>
          <div className="stock-modal-title-wrap">
            <h3>Adjust Stock</h3>
            <p>
              Modify inventory levels, record stock addition or reduction, and document reasons.
            </p>
          </div>
        </div>

        {selectedProduct && (() => {
          const currentQty = Number(selectedProduct.qty) || 0;
          const status = getStatus(currentQty);
          const thumbSrc = selectedProduct.image || selectedProduct.image_url || selectedProduct.photo;
          const statusLabel =
            status === "out" ? "Out of Stock" : status === "low" ? "Low Stock" : "In Stock";
          return (
            <div className="stock-modal-product-banner">
              <div className="stock-modal-product-left">
                {thumbSrc ? (
                  <img src={thumbSrc} alt="" className="stock-modal-product-thumb" />
                ) : (
                  <span className="stock-modal-product-thumb stock-modal-product-fallback">
                    <BoxPlotOutlined />
                  </span>
                )}
                <strong>{selectedProduct.name}</strong>
              </div>
              <div className="stock-modal-product-right">
                <div className="stock-modal-current-qty">
                  <span>Current Stock:</span>
                  <strong>{currentQty} Units</strong>
                </div>
                <span className={`stock-modal-status-pill is-${status}`}>
                  <i aria-hidden="true" /> {statusLabel}
                </span>
              </div>
            </div>
          );
        })()}

        <Form
          form={form}
          layout="vertical"
          onFinish={saveAdjustment}
          preserve={false}
          className="stock-modal-form"
        >
          <Form.Item name="product_id" hidden>
            <Input />
          </Form.Item>
          <Form.Item
            name="adjustment_type"
            label="Adjustment Type"
            rules={[{ required: true }]}
          >
            <Select
              prefix={<MdSwapVert className="stock-input-ico" />}
              placeholder="Select adjustment type (e.g., Stock In / Stock Out / Audit Discrepancy)"
              options={[
                { label: "Stock In (+)", value: "IN" },
                { label: "Stock Out (-)", value: "OUT" },
                { label: "Set Exact Quantity", value: "SET" },
              ]}
            />
          </Form.Item>
          <Form.Item
            name="quantity"
            label="Quantity"
            rules={[{ required: true, message: "Please enter a quantity." }]}
          >
            <InputNumber
              min={0}
              precision={0}
              prefix={<MdViewInAr className="stock-input-ico" />}
              suffix={<span className="stock-units-suffix">Units</span>}
              placeholder="Enter adjustment quantity (e.g., 10)"
              className="stock-modal-number"
            />
          </Form.Item>
          <Form.Item name="reason" label="Reason / Notes">
            <div className="stock-textarea-wrap">
              <MdDescription className="stock-textarea-ico" />
              <Input.TextArea
                rows={3}
                maxLength={500}
                showCount
                placeholder="Provide a reason for this adjustment (e.g., Supplier restock, damaged goods, physical inventory audit...)"
              />
            </div>
          </Form.Item>

          <div className="stock-reason-chips">
            {[
              { label: "Restock", type: "IN", text: "Supplier restock" },
              { label: "Damaged", type: "OUT", text: "Damaged goods" },
              { label: "Returned", type: "IN", text: "Customer / supplier return" },
              { label: "Discrepancy", type: "SET", text: "Physical inventory audit discrepancy" },
            ].map((chip) => (
              <button
                key={chip.label}
                type="button"
                className="stock-reason-chip"
                onClick={() => {
                  form.setFieldsValue({
                    adjustment_type: chip.type,
                    reason: chip.text,
                  });
                }}
              >
                {chip.label}
              </button>
            ))}
          </div>

          <div className="stock-modal-footer">
            <Button className="stock-modal-cancel" onClick={closeAdjustment}>
              Cancel
            </Button>
            <Button
              className="stock-modal-submit"
              type="primary"
              htmlType="submit"
              icon={<MdCheckCircleOutline />}
              loading={saving}
            >
              Save Adjustment
            </Button>
          </div>
        </Form>
      </Modal>
    </MainPage>
  );
}

export default StockManagementPage;