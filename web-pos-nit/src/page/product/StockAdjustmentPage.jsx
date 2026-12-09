import { useEffect, useMemo, useState } from "react";
import {
  Button,
  Card,
  Form,
  Input,
  InputNumber,
  Select,
  Space,
  Table,
  Tag,
  message,
} from "antd";
import MainPage from "../../component/layout/MainPage";
import PageListHeading from "../../component/layout/PageListHeading";
import { request } from "../../util/helper";
import "./StockAdjustmentPage.css";

const formatDate = (value) => {
  if (!value) return "-";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "-" : date.toLocaleString();
};

function StockAdjustmentPage() {
  const [form] = Form.useForm();
  const [products, setProducts] = useState([]);
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [selectedProductId, setSelectedProductId] = useState(null);
  const [searchText, setSearchText] = useState("");
  const [typeFilter, setTypeFilter] = useState(null);

  const loadData = async () => {
    setLoading(true);
    const [productResponse, historyResponse] = await Promise.all([
      request("product", "get"),
      request("stock_adjustment", "get"),
    ]);
    if (Array.isArray(productResponse?.list)) setProducts(productResponse.list);
    if (Array.isArray(historyResponse?.list)) setHistory(historyResponse.list);
    setLoading(false);
  };

  useEffect(() => {
    let active = true;

    Promise.all([
      request("product", "get"),
      request("stock_adjustment", "get"),
    ]).then(([productResponse, historyResponse]) => {
      if (!active) return;
      if (Array.isArray(productResponse?.list)) setProducts(productResponse.list);
      if (Array.isArray(historyResponse?.list)) setHistory(historyResponse.list);
      setLoading(false);
    });

    return () => {
      active = false;
    };
  }, []);

  const selectedProduct = useMemo(
    () => products.find((product) => Number(product.id) === Number(selectedProductId)),
    [products, selectedProductId]
  );

  const productOptions = useMemo(
    () =>
      products.map((product) => ({
        label: `${product.name}${product.barcode ? ` (${product.barcode})` : ""}`,
        value: Number(product.id),
      })),
    [products]
  );

  const filteredHistory = useMemo(() => {
    const keyword = searchText.trim().toLowerCase();
    return history.filter((item) => {
      const matchesSearch =
        !keyword ||
        [item.product_name, item.barcode, item.reason, item.create_by]
          .some((value) => String(value || "").toLowerCase().includes(keyword));
      const matchesType =
        typeFilter === null ||
        String(item.adjustment_type).toUpperCase() === typeFilter;
      return matchesSearch && matchesType;
    });
  }, [history, searchText, typeFilter]);

  const resetForm = () => {
    form.resetFields();
    setSelectedProductId(null);
    form.setFieldsValue({
      adjustment_type: "IN",
      quantity: 1,
    });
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
    resetForm();
    await loadData();
  };

  const onProductChange = (productId) => {
    setSelectedProductId(productId ?? null);
  };

  const columns = [
    {
      title: "Date",
      dataIndex: "create_at",
      key: "create_at",
      width: 180,
      render: formatDate,
    },
    {
      title: "Product",
      key: "product",
      render: (_, item) => (
        <div>
          <strong>{item.product_name || "-"}</strong>
          {item.barcode ? <div>{item.barcode}</div> : null}
        </div>
      ),
    },
    {
      title: "Type",
      dataIndex: "adjustment_type",
      key: "adjustment_type",
      width: 110,
      render: (value) => (
        <Tag
          color={
            value === "IN" ? "green" : value === "OUT" ? "red" : "blue"
          }
        >
          {value === "IN" ? "Stock In" : value === "OUT" ? "Stock Out" : "Set"}
        </Tag>
      ),
    },
    {
      title: "Quantity",
      dataIndex: "quantity",
      key: "quantity",
      align: "center",
      width: 100,
    },
    {
      title: "Previous",
      dataIndex: "previous_qty",
      key: "previous_qty",
      align: "center",
      width: 100,
    },
    {
      title: "New",
      dataIndex: "new_qty",
      key: "new_qty",
      align: "center",
      width: 100,
    },
    {
      title: "Reason",
      dataIndex: "reason",
      key: "reason",
      render: (value) => value || "-",
    },
  ];

  return (
    <MainPage>
      <div className="page-sticky-toolbar page-list-toolbar">
        <PageListHeading
          title="Stock Adjustment"
          count={filteredHistory.length}
          singular="Adjustment"
          plural="Adjustments"
        />
        <div className="page-list-toolbar-controls">
          <Space size="small" wrap>
            <Input.Search
              allowClear
              placeholder="Search adjustment"
              value={searchText}
              onChange={(event) => setSearchText(event.target.value)}
              style={{ width: 220 }}
            />
            <Select
              allowClear
              placeholder="Type"
              value={typeFilter ?? undefined}
              onChange={(value) => setTypeFilter(value ?? null)}
              style={{ width: 130 }}
              options={[
                { label: "Stock In", value: "IN" },
                { label: "Stock Out", value: "OUT" },
                { label: "Set", value: "SET" },
              ]}
            />
            <Button
              onClick={() => {
                setSearchText("");
                setTypeFilter(null);
              }}
            >
              Reset
            </Button>
          </Space>
        </div>
      </div>

      <div className="stock-adjustment-layout">
        <Card className="stock-adjustment-form-card" title="New Adjustment">
          <Form
            form={form}
            layout="vertical"
            onFinish={saveAdjustment}
            preserve={false}
            initialValues={{ adjustment_type: "IN", quantity: 1 }}
          >
            <Form.Item
              name="product_id"
              label="Product"
              rules={[{ required: true, message: "Please select a product." }]}
            >
              <Select
                showSearch
                optionFilterProp="label"
                placeholder="Select product"
                loading={loading}
                options={productOptions}
                onChange={onProductChange}
              />
            </Form.Item>

            {selectedProduct && (
              <div className="stock-adjustment-product-stock">
                Current stock: <strong>{Number(selectedProduct.qty) || 0}</strong>
              </div>
            )}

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
              <Input.TextArea
                rows={3}
                maxLength={255}
                placeholder="Damage, correction, found stock..."
              />
            </Form.Item>

            <Button
              className="stock-adjustment-primary-button"
              type="primary"
              htmlType="submit"
              loading={saving}
              block
            >
              Save Adjustment
            </Button>
          </Form>
        </Card>

        <Card className="stock-adjustment-history-card" title="Adjustment History">
          <Table
            columns={columns}
            dataSource={filteredHistory}
            loading={loading}
            rowKey="id"
            pagination={{ pageSize: 10, showSizeChanger: true }}
            scroll={{ x: 900 }}
            locale={{ emptyText: "No stock adjustments found" }}
          />
        </Card>
      </div>
    </MainPage>
  );
}

export default StockAdjustmentPage;