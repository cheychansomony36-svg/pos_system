import { useEffect, useMemo, useState } from "react";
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
import { MdEdit } from "react-icons/md";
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
  const [appliedFilters, setAppliedFilters] = useState({
    searchText: "",
    status: null,
  });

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
    return () => {
      active = false;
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
    { title: "Product Name", dataIndex: "name", key: "name" },
    { title: "Category", dataIndex: "category_name", key: "category_name", render: (value) => value || "-" },
    { title: "Brand", dataIndex: "brand", key: "brand", render: (value) => value || "-" },
    {
      title: "Stock",
      dataIndex: "qty",
      key: "qty",
      align: "center",
      width: 110,
      sorter: (a, b) => (Number(a.qty) || 0) - (Number(b.qty) || 0),
      render: (value) => {
        const quantity = Number(value) || 0;
        const status = getStatus(quantity);
        return (
          <Tag className={`stock-status-tag stock-status-${status}`}>
            {status === "out" ? "Out" : status === "low" ? `Low: ${quantity}` : quantity}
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
        <Button
          className="stock-management-adjust-button"
          type="primary"
          icon={<MdEdit />}
          onClick={() => openAdjustment(product)}
        >
          Adjust
        </Button>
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
      <div className="page-sticky-toolbar page-list-toolbar">
        <PageListHeading
          title="Stock Management"
          count={filteredProducts.length}
          singular="Product"
          plural="Products"
        />
        <div className="page-list-toolbar-controls">
          <Space size="small" wrap>
            <Input.Search
              allowClear
              placeholder="Search products"
              value={searchText}
              onChange={(event) => setSearchText(event.target.value)}
              onSearch={applyFilters}
              style={{ width: 220 }}
            />
            <Select
              allowClear
              placeholder="Stock Status"
              value={selectedStatus ?? undefined}
              onChange={(value) => setSelectedStatus(value ?? null)}
              style={{ width: 150 }}
              options={[
                { label: "Available", value: "available" },
                { label: "Low Stock", value: "low" },
                { label: "Out of Stock", value: "out" },
              ]}
            />
            <Button onClick={resetFilters}>Reset</Button>
            <Button
              className="stock-management-primary-button"
              type="primary"
              onClick={applyFilters}
            >
              Filter
            </Button>
          </Space>
        </div>
      </div>

      <div className="stock-management-summary">
        <Card><Statistic title="Total Products" value={summary.total} /></Card>
        <Card><Statistic title="Available Units" value={summary.available} /></Card>
        <Card>
          <Statistic title="Low / Out of Stock" value={`${summary.low} / ${summary.out}`} />
        </Card>
      </div>

      <Tabs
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

      <Modal
        open={visible}
        title="Adjust Stock"
        onCancel={closeAdjustment}
        footer={null}
        destroyOnHidden
      >
        {selectedProduct && (
          <div style={{ marginBottom: 16 }}>
            <strong>{selectedProduct.name}</strong>
            <div>Current Stock: {Number(selectedProduct.qty) || 0}</div>
          </div>
        )}
        <Form form={form} layout="vertical" onFinish={saveAdjustment} preserve={false}>
          <Form.Item name="product_id" hidden>
            <Input />
          </Form.Item>
          <Form.Item
            name="adjustment_type"
            label="Adjustment Type"
            rules={[{ required: true }]}
          >
            <Select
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
            <InputNumber min={0} precision={0} style={{ width: "100%" }} />
          </Form.Item>
          <Form.Item name="reason" label="Reason">
            <Input.TextArea rows={3} maxLength={255} placeholder="Optional reason" />
          </Form.Item>
          <Space>
            <Button onClick={closeAdjustment}>Cancel</Button>
            <Button
              className="stock-management-primary-button"
              type="primary"
              htmlType="submit"
              loading={saving}
            >
              Save Adjustment
            </Button>
          </Space>
        </Form>
      </Modal>
    </MainPage>
  );
}

export default StockManagementPage;