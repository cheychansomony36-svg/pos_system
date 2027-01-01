import { useEffect, useMemo, useRef, useState } from "react";
import {
  Button,
  Card,
  Descriptions,
  Form,
  Input,
  Modal,
  Select,
  Space,
  Table,
  Tag,
  message,
} from "antd";
import {
  BranchesOutlined,
  CalendarOutlined,
  CarOutlined,
  CheckCircleOutlined,
  CheckOutlined,
  CodeSandboxOutlined,
  DeleteOutlined,
  DownOutlined,
  EnvironmentOutlined,
  FileTextOutlined,
  PlusOutlined,
  ReloadOutlined,
  SearchOutlined,
  ShareAltOutlined,
  SwapOutlined,
  UnorderedListOutlined,
} from "@ant-design/icons";
import {
  MdCheckCircleOutline,
  MdFormatListBulleted,
  MdLocalShipping,
} from "react-icons/md";
import MainPage from "../../component/layout/MainPage";
import { request } from "../../util/helper";
import "./StockTransferPage.css";

const formatTransferDate = (value) => {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  const dateStr = date.toLocaleDateString("en-US");
  const timeStr = date.toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
  });
  return `${dateStr} • ${timeStr}`;
};

function TransferSparkline({ color = "#8b5cf6", gradientId }) {
  return (
    <svg className="transfer-stat-spark" viewBox="0 0 76 30" aria-hidden="true">
      <defs>
        <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.22" />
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
        strokeWidth="2.1"
        strokeLinecap="round"
        opacity="0.7"
      />
    </svg>
  );
}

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
  const [statusPickerOpen, setStatusPickerOpen] = useState(false);
  const statusPickerRef = useRef(null);
  const [detailTransfer, setDetailTransfer] = useState(null);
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

  useEffect(() => {
    if (!statusPickerOpen) return undefined;
    const handleOutside = (event) => {
      if (statusPickerRef.current && !statusPickerRef.current.contains(event.target)) {
        setStatusPickerOpen(false);
      }
    };
    const handleKey = (event) => {
      if (event.key === "Escape") {
        setStatusPickerOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleKey);
    };
  }, [statusPickerOpen]);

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
    setItems((current) => {
      const next = current.filter((item) => item.key !== key);
      return next.length ? next : [{ key: `empty-${Date.now()}`, product_id: null, qty: 1 }];
    });
  };

  const resetForm = () => {
    form.resetFields();
    setItems([{ key: `reset-${Date.now()}`, product_id: null, qty: 1 }]);
    setSourceStock([]);
  };

  const getAvailableQty = (productId) =>
    Number(
      sourceStock.find((product) => Number(product.product_id) === Number(productId))
        ?.qty
    ) || 0;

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

  const historyColumns = [
    {
      title: (
        <span className="transfer-th-label">
          <CalendarOutlined /> Transfer ID
        </span>
      ),
      key: "transfer",
      width: 190,
      render: (_, item) => (
        <div className="transfer-id-cell">
          <strong>{item.transfer_no}</strong>
          <small>{formatTransferDate(item.create_at)}</small>
        </div>
      ),
    },
    {
      title: (
        <span className="transfer-th-label">
          <BranchesOutlined /> Route
        </span>
      ),
      key: "route",
      render: (_, item) => (
        <div className="transfer-route-cell">
          <BranchesOutlined />
          <span>
            {item.source_branch_name || "—"} <em aria-hidden="true">→</em>{" "}
            {item.destination_branch_name || "—"}
          </span>
        </div>
      ),
    },
    {
      title: (
        <span className="transfer-th-label">
          <CodeSandboxOutlined /> Products
        </span>
      ),
      key: "items",
      render: (_, item) => (
        <div className="transfer-products-cell">
          {(item.items || []).map((row, idx) => (
            <span className="transfer-product-inline" key={`${item.id}-${row.product_id}`}>
              {idx > 0 && <span className="transfer-product-sep">•</span>}
              {row.product_name || row.barcode || `Product ${row.product_id}`}{" "}
              <small>× {row.qty}</small>
            </span>
          ))}
        </div>
      ),
    },
    {
      title: (
        <span className="transfer-th-label">
          <CheckCircleOutlined /> Status
        </span>
      ),
      dataIndex: "status",
      key: "status",
      width: 125,
      render: (value) => {
        const statusText = value || "Completed";
        const isTransit = statusText.toLowerCase().includes("transit");
        return (
          <span className={`transfer-status-pill ${isTransit ? "is-transit" : "is-completed"}`}>
            <i aria-hidden="true" />
            {statusText}
          </span>
        );
      },
    },
    {
      title: "Actions",
      key: "actions",
      width: 128,
      align: "right",
      render: (_, item) => (
        <Space size={6}>
          <Button
            size="small"
            className="stock-transfer-details-button"
            onClick={() => setDetailTransfer(item)}
          >
            Details
          </Button>
          <Button
            size="small"
            icon={<FileTextOutlined />}
            aria-label="Transfer document"
            className="stock-transfer-document-button"
            onClick={() => setDetailTransfer(item)}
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
    history.map((item) =>
      `${item.source_branch_name || ""}->${item.destination_branch_name || ""}`
    )
  ).size;

  const statusFilterOptions = [
    {
      value: "All",
      label: "All Statuses",
      triggerLabel: "Status: All",
      badge: `${history.length} Transfers`,
      tone: "all",
      icon: <MdFormatListBulleted size={15} />,
    },
    {
      value: "Completed",
      label: "Completed",
      triggerLabel: "Status: Completed",
      badge: `${completedCount} Completed`,
      tone: "completed",
      icon: <MdCheckCircleOutline size={15} />,
    },
    {
      value: "In Transit",
      label: "In Transit",
      triggerLabel: "Status: In Transit",
      badge: `${inTransitCount} Active`,
      tone: "transit",
      icon: <MdLocalShipping size={15} />,
    },
  ];

  const selectedStatusOption =
    statusFilterOptions.find((opt) => opt.value === statusFilter) ||
    statusFilterOptions[1];

  return (
    <MainPage>
      <div className="stock-transfer-page">
        <section className="stock-transfer-summary" aria-label="Stock transfer summary">
          <article className="stock-transfer-summary-card card-violet">
            <span className="stock-transfer-summary-icon violet">
              <SwapOutlined />
            </span>
            <div className="summary-copy">
              <span className="summary-label">TOTAL TRANSFERS</span>
              <strong>{history.length} {history.length === 1 ? "Transfer" : "Transfers"}</strong>
              <span className="summary-pill is-violet">+12% MoM</span>
            </div>
            {/* <TransferSparkline color="#8b5cf6" gradientId="trTotalSpark" /> */}
          </article>

          <article className="stock-transfer-summary-card card-amber">
            <span className="stock-transfer-summary-icon amber">
              <CarOutlined />
            </span>
            <div className="summary-copy">
              <span className="summary-label">IN TRANSIT</span>
              <strong>{inTransitCount} Active</strong>
              <span className="summary-pill is-amber">On Route</span>
            </div>
            {/* <TransferSparkline color="#f59e0b" gradientId="trTransitSpark" /> */}
          </article>

          <article className="stock-transfer-summary-card card-green">
            <span className="stock-transfer-summary-icon green">
              <CheckCircleOutlined />
            </span>
            <div className="summary-copy">
              <span className="summary-label">COMPLETED</span>
              <strong>{completedCount} Completed</strong>
              <span className="summary-pill is-green">100% Success</span>
            </div>
            {/* <TransferSparkline color="#10b981" gradientId="trDoneSpark" /> */}
          </article>

          <article className="stock-transfer-summary-card card-cyan">
            <span className="stock-transfer-summary-icon cyan">
              <ShareAltOutlined />
            </span>
            <div className="summary-copy">
              <span className="summary-label">ROUTE COVERAGE</span>
              <strong>{routeCount} Main {routeCount === 1 ? "Route" : "Routes"}</strong>
            </div>
            {/* <TransferSparkline color="#06b6d4" gradientId="trRouteSpark" /> */}
          </article>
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
            <div className="stock-transfer-status-filter-wrap" ref={statusPickerRef}>
              <button
                type="button"
                className={`stock-transfer-status-trigger ${
                  statusPickerOpen ? "is-open" : ""
                }`}
                onClick={() => setStatusPickerOpen((prev) => !prev)}
                aria-haspopup="listbox"
                aria-expanded={statusPickerOpen}
              >
                <span className="stock-transfer-status-trigger-text">
                  {selectedStatusOption.triggerLabel}
                </span>
                <DownOutlined className="stock-transfer-status-arrow" />
              </button>

              {statusPickerOpen && (
                <div
                  className="stock-transfer-status-dropdown"
                  role="listbox"
                  aria-label="Filter by transfer status"
                >
                  <div className="stock-transfer-status-kicker">
                    FILTER BY TRANSFER STATUS
                  </div>
                  <div className="stock-transfer-status-list">
                    {statusFilterOptions.map((opt) => {
                      const isActive = opt.value === statusFilter;
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          role="option"
                          aria-selected={isActive}
                          className={`stock-transfer-status-option ${
                            isActive ? "is-active" : ""
                          }`}
                          onClick={() => {
                            setStatusFilter(opt.value);
                            setStatusPickerOpen(false);
                          }}
                        >
                          <span className={`stock-transfer-status-ico tone-${opt.tone}`}>
                            {opt.icon}
                          </span>
                          <span className="stock-transfer-status-name">{opt.label}</span>
                          <span className={`stock-transfer-status-pill tone-${opt.tone}`}>
                            {opt.badge}
                          </span>
                          {isActive && (
                            <CheckOutlined className="stock-transfer-status-check" />
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
            <Button
              className="stock-transfer-reset"
              icon={<ReloadOutlined />}
              onClick={() => {
                setSearchText("");
                setStatusFilter("Completed");
              }}
            >
              Reset
            </Button>
            {/* <Button
              type="primary"
              className="stock-transfer-create"
              icon={<PlusOutlined />}
              onClick={() => form.scrollToField?.("source_branch_id")}
            >
              Create New Transfer
            </Button> */}
          </div>
        </section>

        <div className="stock-transfer-layout">
          <Card className="stock-transfer-form-card" styles={{ body: { padding: 18 } }}>
            <div className="stock-transfer-card-head">
              <div className="stock-transfer-card-title">
                <SwapOutlined />
                <strong>New Stock Transfer</strong>
              </div>
              <span className="quick-form-badge">Quick Form</span>
            </div>

            <Form
              form={form}
              layout="vertical"
              onFinish={saveTransfer}
              preserve={false}
            >
              <div className="transfer-label-row">
                <span className="transfer-required-hint">Required</span>
              </div>
              <Form.Item
                name="source_branch_id"
                label="From Branch"
                rules={[{ required: true, message: "Please select a source branch." }]}
              >
                <Select
                  placeholder={
                    <span className="select-placeholder-with-icon">
                      <EnvironmentOutlined /> Select source branch
                    </span>
                  }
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
                  placeholder={
                    <span className="select-placeholder-with-icon">
                      <EnvironmentOutlined /> Select destination branch
                    </span>
                  }
                  options={destinationBranchOptions}
                  loading={loading}
                />
              </Form.Item>

              <Form.Item name="remark" label="Remark" className="transfer-remark-item">
                <Input.TextArea
                  rows={2}
                  maxLength={250}
                  showCount
                  placeholder="Transferring stock for Q4 demand fulfillment..."
                />
              </Form.Item>

              <div className="transfer-products-heading">
                <CodeSandboxOutlined />
                <strong>Products to Transfer</strong>
              </div>

              {items.map((item) => {
                const maxQty = item.product_id ? getAvailableQty(item.product_id) : undefined;
                return (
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
                    <div className="transfer-qty-stepper">
                      <button
                        type="button"
                        aria-label="Decrease quantity"
                        disabled={Number(item.qty) <= 1}
                        onClick={() =>
                          updateItem(item.key, "qty", Math.max(1, Number(item.qty || 1) - 1))
                        }
                      >
                        −
                      </button>
                      <span>{Number(item.qty) || 1}</span>
                      <button
                        type="button"
                        aria-label="Increase quantity"
                        disabled={maxQty !== undefined && Number(item.qty) >= maxQty}
                        onClick={() =>
                          updateItem(item.key, "qty", Number(item.qty || 1) + 1)
                        }
                      >
                        +
                      </button>
                    </div>
                    <Button
                      type="text"
                      danger
                      className="transfer-delete-item"
                      icon={<DeleteOutlined />}
                      onClick={() => removeItem(item.key)}
                    />
                  </div>
                );
              })}

              <Button
                icon={<PlusOutlined />}
                onClick={addItem}
                className="stock-transfer-add-product"
              >
                Add Product
              </Button>

              <div className="stock-transfer-form-actions">
                <Button icon={<ReloadOutlined />} onClick={resetForm} className="transfer-form-reset">Reset</Button>
                <Button
                  className="stock-transfer-primary-button"
                  type="primary"
                  htmlType="submit"
                  loading={saving}
                  icon={<SwapOutlined />}
                >
                  Transfer Stock
                </Button>
              </div>
            </Form>
          </Card>

          <Card className="stock-transfer-history-card" styles={{ body: { padding: 0 } }}>
            <div className="stock-transfer-history-heading">
              <div className="history-heading-left">
                <strong>Transfer History</strong>
                <span>{filteredHistory.length} Records Found</span>
              </div>
              <Button
                type="text"
                className="history-view-btn"
                icon={<UnorderedListOutlined />}
                aria-label="List view"
              />
            </div>
            <Table
              columns={historyColumns}
              dataSource={filteredHistory}
              loading={loading}
              rowKey="id"
              pagination={{
                defaultPageSize: 10,
                pageSizeOptions: ["10", "20", "50"],
                showSizeChanger: true,
                showTotal: (total, range) =>
                  total > 0
                    ? `Showing ${range[0]} to ${range[1]} of ${total} entries`
                    : "Showing 0 entries",
              }}
              scroll={{ x: 760 }}
              locale={{ emptyText: "No stock transfers found" }}
              className="stock-transfer-history-table"
            />
          </Card>
        </div>
      </div>

      <Modal
        className="stock-transfer-detail-modal"
        title={`Stock Transfer — ${detailTransfer?.transfer_no || ""}`}
        open={Boolean(detailTransfer)}
        onCancel={() => setDetailTransfer(null)}
        footer={<Button onClick={() => setDetailTransfer(null)}>Close</Button>}
        width={580}
      >
        {detailTransfer && (
          <div className="transfer-detail-modal">
            <Descriptions bordered column={1} size="small">
              <Descriptions.Item label="Transfer ID">
                <strong>{detailTransfer.transfer_no}</strong>
              </Descriptions.Item>
              <Descriptions.Item label="Date">
                {formatTransferDate(detailTransfer.create_at)}
              </Descriptions.Item>
              <Descriptions.Item label="Route">
                {detailTransfer.source_branch_name || "—"} →{" "}
                {detailTransfer.destination_branch_name || "—"}
              </Descriptions.Item>
              <Descriptions.Item label="Status">
                <Tag color="green">{detailTransfer.status || "Completed"}</Tag>
              </Descriptions.Item>
              <Descriptions.Item label="Remark">
                {detailTransfer.remark || "—"}
              </Descriptions.Item>
            </Descriptions>
            <div className="transfer-detail-items">
              <strong>Transferred Products</strong>
              {(detailTransfer.items || []).map((row) => (
                <div className="transfer-detail-item" key={row.product_id}>
                  <span>{row.product_name || row.barcode || `Product ${row.product_id}`}</span>
                  <b>× {row.qty}</b>
                </div>
              ))}
            </div>
          </div>
        )}
      </Modal>
    </MainPage>
  );
}

export default StockTransferPage;
