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
import { MdAdd, MdDelete } from "react-icons/md";
import MainPage from "../../component/layout/MainPage";
import PageListHeading from "../../component/layout/PageListHeading";
import { request } from "../../util/helper";
import "./StockTransferPage.css";

const formatDate = (value) => {
  if (!value) return "-";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "-" : date.toLocaleString();
};

function StockTransferPage() {
  const [form] = Form.useForm();
  const [branches, setBranches] = useState([]);
  const [sourceStock, setSourceStock] = useState([]);
  const [history, setHistory] = useState([]);
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [searchText, setSearchText] = useState("");
  const sourceBranchId = Form.useWatch("source_branch_id", form);
  const destinationBranchId = Form.useWatch("destination_branch_id", form);

  const loadHistory = async () => {
    const response = await request("stock_transfer", "get");
    if (Array.isArray(response?.list)) setHistory(response.list);
  };

  useEffect(() => {
    let active = true;
    Promise.all([
      request("branch", "get"),
      request("stock_transfer", "get"),
    ]).then(([branchResponse, transferResponse]) => {
      if (!active) return;
      if (Array.isArray(branchResponse?.list)) {
        setBranches(branchResponse.list.filter((branch) => Number(branch.status) === 1));
      }
      if (Array.isArray(transferResponse?.list)) setHistory(transferResponse.list);
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    setItems([{ key: `initial-${Date.now()}`, product_id: null, qty: 1 }]);
  }, [form]);

  const loadSourceStock = async (branchId) => {
    setItems([{ key: `source-${Date.now()}`, product_id: null, qty: 1 }]);
    setSourceStock([]);
    if (!branchId) return;
    if (Number(destinationBranchId) === Number(branchId)) {
      form.setFieldValue("destination_branch_id", undefined);
    }
    setLoading(true);
    const response = await request("stock_transfer/stock", "get", {
      branch_id: branchId,
    });
    if (Array.isArray(response?.list)) setSourceStock(response.list);
    setLoading(false);
  };

  const branchOptions = useMemo(
    () =>
      branches.map((branch) => ({
        label: `${branch.name}${branch.is_main ? " (Main)" : ""}`,
        value: Number(branch.id),
      })),
    [branches]
  );

  const sourceBranchOptions = useMemo(
    () =>
      branchOptions.filter(
        (option) => Number(option.value) !== Number(destinationBranchId)
      ),
    [branchOptions, destinationBranchId]
  );

  const destinationBranchOptions = useMemo(
    () =>
      branchOptions.filter(
        (option) => Number(option.value) !== Number(sourceBranchId)
      ),
    [branchOptions, sourceBranchId]
  );

  const stockOptions = useMemo(
    () =>
      sourceStock.map((product) => ({
        label: `${product.name} — Available: ${Number(product.qty) || 0}`,
        value: Number(product.product_id),
        disabled: Number(product.qty) < 1,
      })),
    [sourceStock]
  );

  const filteredHistory = useMemo(() => {
    const keyword = searchText.trim().toLowerCase();
    if (!keyword) return history;
    return history.filter((item) =>
      [
        item.transfer_no,
        item.source_branch_name,
        item.destination_branch_name,
        item.remark,
        ...(item.items || []).map((row) => row.product_name),
      ].some((value) => String(value || "").toLowerCase().includes(keyword))
    );
  }, [history, searchText]);

  const addItem = () => {
    setItems((current) => [
      ...current,
      { key: `${Date.now()}-${current.length}`, product_id: null, qty: 1 },
    ]);
  };

  const updateItem = (key, field, value) => {
    setItems((current) =>
      current.map((item) =>
        item.key === key ? { ...item, [field]: value } : item
      )
    );
  };

  const removeItem = (key) => {
    setItems((current) => current.filter((item) => item.key !== key));
  };

  const resetForm = () => {
    form.resetFields();
    setItems([{ key: `reset-${Date.now()}`, product_id: null, qty: 1 }]);
    setSourceStock([]);
  };

  const saveTransfer = async (values) => {
    if (!items.length) {
      message.error("Add at least one product to transfer.");
      return;
    }
    if (items.some((item) => !item.product_id || Number(item.qty) < 1)) {
      message.error("Select a product and enter a valid quantity for every item.");
      return;
    }
    const insufficientItem = items.find(
      (item) => Number(item.qty) > getAvailableQty(item.product_id)
    );
    if (insufficientItem) {
      const available = getAvailableQty(insufficientItem.product_id);
      const productName =
        sourceStock.find(
          (product) =>
            Number(product.product_id) === Number(insufficientItem.product_id)
        )?.name || "Selected product";
      message.error(
        `Not enough stock for ${productName}. Available at source branch: ${available}.`
      );
      return;
    }
    if (Number(values.source_branch_id) === Number(values.destination_branch_id)) {
      message.error("Source and destination branches must be different.");
      return;
    }
    const selectedIds = items.map((item) => item.product_id);
    if (new Set(selectedIds).size !== selectedIds.length) {
      message.error("A product can only be added once.");
      return;
    }

    setSaving(true);
    const response = await request("stock_transfer", "post", {
      source_branch_id: values.source_branch_id,
      destination_branch_id: values.destination_branch_id,
      remark: values.remark?.trim() || "",
      items: items.map((item) => ({
        product_id: item.product_id,
        qty: Number(item.qty),
      })),
    });
    setSaving(false);

    if (!response || response.error) {
      message.error(response?.error || "Could not transfer stock.");
      return;
    }
    message.success(response.message || "Stock transferred successfully.");
    resetForm();
    await loadHistory();
  };

  const getAvailableQty = (productId) =>
    Number(
      sourceStock.find((product) => Number(product.product_id) === Number(productId))
        ?.qty
    ) || 0;

  const historyColumns = [
    {
      title: "Transfer",
      key: "transfer",
      width: 190,
      render: (_, item) => (
        <div>
          <strong>{item.transfer_no}</strong>
          <div>{formatDate(item.create_at)}</div>
        </div>
      ),
    },
    {
      title: "Route",
      key: "route",
      render: (_, item) => (
        <span>
          {item.source_branch_name || "-"} → {item.destination_branch_name || "-"}
        </span>
      ),
    },
    {
      title: "Products",
      key: "items",
      render: (_, item) =>
        (item.items || []).map((row) => (
          <Tag key={`${item.id}-${row.product_id}`}>
            {row.product_name || row.barcode || `Product ${row.product_id}`} × {row.qty}
          </Tag>
        )),
    },
    {
      title: "Status",
      dataIndex: "status",
      key: "status",
      width: 110,
      render: (value) => <Tag color="green">{value || "Completed"}</Tag>,
    },
  ];

  return (
    <MainPage>
      <div className="page-sticky-toolbar page-list-toolbar">
        <PageListHeading
          title="Stock Transfer"
          count={filteredHistory.length}
          singular="Transfer"
          plural="Transfers"
        />
        <div className="page-list-toolbar-controls">
          <Input.Search
            allowClear
            placeholder="Search transfers"
            value={searchText}
            onChange={(event) => setSearchText(event.target.value)}
            style={{ width: 220 }}
          />
        </div>
      </div>

      <div className="stock-transfer-layout">
        <Card className="stock-transfer-form-card" title="New Stock Transfer">
          <Form
            form={form}
            layout="vertical"
            onFinish={saveTransfer}
            preserve={false}
          >
            <Form.Item
              name="source_branch_id"
              label="From Branch"
              rules={[{ required: true, message: "Please select a source branch." }]}
            >
              <Select
                placeholder="Select source branch"
                options={sourceBranchOptions}
                loading={loading}
                onChange={loadSourceStock}
              />
            </Form.Item>

            <Form.Item
              name="destination_branch_id"
              label="To Branch"
              rules={[{ required: true, message: "Please select a destination branch." }]}
            >
              <Select
                placeholder="Select destination branch"
                options={destinationBranchOptions}
                loading={loading}
              />
            </Form.Item>

            <Form.Item name="remark" label="Remark">
              <Input.TextArea rows={2} maxLength={255} placeholder="Optional remark" />
            </Form.Item>

            <div style={{ marginBottom: 12 }}>
              <strong>Products to Transfer</strong>
            </div>
            {items.map((item) => (
              <div className="stock-transfer-item-row" key={item.key}>
                <Select
                  showSearch
                  optionFilterProp="label"
                  placeholder="Select product"
                  value={item.product_id ?? undefined}
                  options={stockOptions}
                  onChange={(value) =>
                    updateItem(item.key, "product_id", Number(value))
                  }
                />
                <InputNumber
                  min={1}
                  max={item.product_id ? getAvailableQty(item.product_id) : undefined}
                  precision={0}
                  placeholder="Qty"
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
            <Button icon={<MdAdd />} onClick={addItem} block style={{ marginBottom: 16 }}>
              Add Product
            </Button>

            <Space>
              <Button onClick={resetForm}>Reset</Button>
              <Button
                className="stock-transfer-primary-button"
                type="primary"
                htmlType="submit"
                loading={saving}
              >
                Transfer Stock
              </Button>
            </Space>
          </Form>
        </Card>

        <Card className="stock-transfer-history-card" title="Transfer History">
          <Table
            columns={historyColumns}
            dataSource={filteredHistory}
            loading={loading}
            rowKey="id"
            pagination={{ pageSize: 10, showSizeChanger: true }}
            scroll={{ x: 900 }}
            locale={{ emptyText: "No stock transfers found" }}
          />
        </Card>
      </div>
    </MainPage>
  );
}

export default StockTransferPage;