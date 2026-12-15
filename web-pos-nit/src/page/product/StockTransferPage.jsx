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
import {
  CheckCircleOutlined,
  CarOutlined,
  ShareAltOutlined,
  SwapOutlined,
  ShopOutlined,
  PlusOutlined,
  SearchOutlined,
  DeleteOutlined,
  FileTextOutlined,
} from "@ant-design/icons";
import MainPage from "../../component/layout/MainPage";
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
  const [statusFilter, setStatusFilter] = useState("Completed");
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

  useEffect(() => {
    const handleHeaderSearch = (event) => setSearchText(event.detail || "");
    window.addEventListener("stock_transfer_global_search", handleHeaderSearch);
    return () =>
      window.removeEventListener("stock_transfer_global_search", handleHeaderSearch);
  }, []);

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
    return history.filter((item) => {
      const status = String(item.status || "Completed").toLowerCase();
      const matchesStatus =
        statusFilter === "All" ||
        status.includes(statusFilter.toLowerCase());
      if (!matchesStatus) return false;
      if (!keyword) return true;
      return [
        item.transfer_no,
        item.source_branch_name,
        item.destination_branch_name,
        item.remark,
        ...(item.items || []).map((row) => row.product_name),
      ].some((value) => String(value || "").toLowerCase().includes(keyword));
    });
  }, [history, searchText, statusFilter]);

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
    {
      title: "Actions",
      key: "actions",
      width: 120,
      align: "right",
      render: () => (
        <Space>
          <Button size="small" className="stock-transfer-details-button">
            Details
          </Button>
          <Button
            size="small"
            icon={<FileTextOutlined />}
            aria-label="Transfer document"
            className="stock-transfer-document-button"
          />
        </Space>
      ),
    },
  ];

  const completedCount = history.filter(
    (item) => String(item.status || "Completed").toLowerCase() === "completed"
  ).length;
  const inTransitCount = history.filter(
    (item) => String(item.status || "").toLowerCase().includes("transit")
  ).length;
  const routeCount = new Set(
    history.flatMap((item) => [
      `${item.source_branch_name || ""}->${item.destination_branch_name || ""}`,
    ])
  ).size;

  return (
    <MainPage>
      <div className="stock-transfer-page">
        <section className="stock-transfer-summary" aria-label="Stock transfer summary">
          <div className="stock-transfer-summary-card">
            <span className="stock-transfer-summary-icon violet"><SwapOutlined /></span>
            <div>
              <span>Total Transfers</span>
              <strong>{history.length} Transfers</strong>
            </div>
            <i className="summary-dot violet" />
          </div>
          <div className="stock-transfer-summary-card">
            <span className="stock-transfer-summary-icon amber"><CarOutlined /></span>
            <div>
              <span>In Transit</span>
              <strong>{inTransitCount} Active</strong>
            </div>
            <i className="summary-dot amber" />
          </div>
          <div className="stock-transfer-summary-card">
            <span className="stock-transfer-summary-icon green"><CheckCircleOutlined /></span>
            <div>
              <span>Completed</span>
              <strong>{completedCount} Completed</strong>
            </div>
          </div>
          <div className="stock-transfer-summary-card">
            <span className="stock-transfer-summary-icon cyan"><ShareAltOutlined /></span>
            <div>
              <span>Route Coverage</span>
              <strong>{routeCount} Main Routes</strong>
            </div>
          </div>
        </section>

        <section className="stock-transfer-toolbar">
          <div className="stock-transfer-toolbar-title">
            <strong>Stock Transfer</strong>
            <span>{history.length} Total Transfers</span>
          </div>
          <div className="stock-transfer-toolbar-actions">
            <Input
              allowClear
              prefix={<SearchOutlined />}
              placeholder="Search transfers..."
              value={searchText}
              onChange={(event) => setSearchText(event.target.value)}
              className="stock-transfer-search"
            />
            <Select
              value={statusFilter}
              onChange={setStatusFilter}
              className="stock-transfer-status"
              options={[
                { value: "Completed", label: "Status: Completed" },
                { value: "In Transit", label: "Status: In Transit" },
                { value: "All", label: "Status: All" },
              ]}
            />
            <Button
              className="stock-transfer-reset"
              onClick={() => {
                setSearchText("");
                setStatusFilter("Completed");
              }}
            >
              Reset
            </Button>
            <Button
              type="primary"
              className="stock-transfer-create"
              icon={<PlusOutlined />}
              onClick={() => form.scrollToField?.("source_branch_id")}
            >
              Create New Transfer
            </Button>
          </div>
        </section>

        <div className="stock-transfer-layout">
        <Card className="stock-transfer-form-card" styles={{ body: { padding: 18 } }}>
          <div className="stock-transfer-card-title">
            <SwapOutlined />
            <strong>New Stock Transfer</strong>
          </div>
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
                suffixIcon={<ShopOutlined />}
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
                suffixIcon={<ShopOutlined />}
              />
            </Form.Item>

            <Form.Item name="remark" label="Remark">
              <Input.TextArea rows={2} maxLength={255} placeholder="Transferring stock for Q4 demand fulfillment..." />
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
                  icon={<DeleteOutlined />}
                  onClick={() => removeItem(item.key)}
                />
              </div>
            ))}
            <Button icon={<PlusOutlined />} onClick={addItem} block className="stock-transfer-add-product">
              Add Product
            </Button>

            <Space className="stock-transfer-form-actions">
              <Button onClick={resetForm}>Reset</Button>
              <Button
                className="stock-transfer-primary-button"
                type="primary"
                htmlType="submit"
                loading={saving}
                icon={<SwapOutlined />}
              >
                Transfer Stock
              </Button>
            </Space>
          </Form>
        </Card>

        <Card className="stock-transfer-history-card" styles={{ body: { padding: 0 } }}>
          <div className="stock-transfer-history-heading">
            <strong>Transfer History</strong>
            <span>{filteredHistory.length} Records</span>
          </div>
          <Table
            columns={historyColumns}
            dataSource={filteredHistory}
            loading={loading}
            rowKey="id"
            pagination={{ pageSize: 10, showSizeChanger: true }}
            scroll={{ x: 900 }}
            locale={{ emptyText: "No stock transfers found" }}
            className="stock-transfer-history-table"
          />
        </Card>
      </div>
      </div>
    </MainPage>
  );
}

export default StockTransferPage;