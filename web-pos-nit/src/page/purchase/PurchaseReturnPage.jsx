import { useEffect, useMemo, useState } from "react";
import {
  Alert,
  Button,
  Form,
  Input,
  InputNumber,
  message,
  Modal,
  Select,
  Space,
  Table,
  Tag,
} from "antd";
import dayjs from "dayjs";
import { MdAdd, MdDelete, MdEdit, MdVisibility } from "react-icons/md";
import MainPage from "../../component/layout/MainPage";
import PageListHeading from "../../component/layout/PageListHeading";
import { request } from "../../util/helper";
import "./PurchasePage.css";
import "./PurchaseReturnPage.css";

const formatAmount = (value) => {
  const amount = Number(value);
  return Number.isFinite(amount)
    ? `$${amount.toLocaleString("en-US", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      })}`
    : "-";
};

const formatDate = (value) =>
  value && dayjs(value).isValid() ? dayjs(value).format("YYYY-MM-DD HH:mm") : "-";

const formatReturnNumber = (id) => `PR-${String(id).padStart(6, "0")}`;

function PurchaseReturnPage() {
  const [form] = Form.useForm();
  const [returns, setReturns] = useState([]);
  const [eligibleItems, setEligibleItems] = useState([]);
  const [returnQuantities, setReturnQuantities] = useState({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [returnModalOpen, setReturnModalOpen] = useState(false);
  const [editingReturnId, setEditingReturnId] = useState(null);
  const [editEligibleItems, setEditEligibleItems] = useState([]);
  const [selectedPurchaseId, setSelectedPurchaseId] = useState(null);
  const [searchText, setSearchText] = useState("");
  const [detailReturn, setDetailReturn] = useState(null);
  const [detailItems, setDetailItems] = useState([]);
  const [detailLoading, setDetailLoading] = useState(false);

  const refreshData = async () => {
    const [returnResponse, eligibleResponse] = await Promise.all([
      request("purchase-return", "GET"),
      request("purchase-return/eligible", "GET"),
    ]);

    let successful = true;
    if (!returnResponse || returnResponse.error) {
      message.error(returnResponse?.error || "Could not load purchase returns.");
      successful = false;
    } else if (!Array.isArray(returnResponse.list)) {
      message.error("The purchase return response is invalid.");
      successful = false;
    } else {
      setReturns(returnResponse.list);
    }

    if (!eligibleResponse || eligibleResponse.error) {
      message.error(eligibleResponse?.error || "Could not load returnable products.");
      successful = false;
    } else if (!Array.isArray(eligibleResponse.list)) {
      message.error("The returnable products response is invalid.");
      successful = false;
    } else {
      setEligibleItems(eligibleResponse.list);
    }

    return successful;
  };

  useEffect(() => {
    let active = true;
    const loadData = async () => {
      const [returnResponse, eligibleResponse] = await Promise.all([
        request("purchase-return", "GET"),
        request("purchase-return/eligible", "GET"),
      ]);
      if (!active) return;

      if (!returnResponse || returnResponse.error) {
        message.error(returnResponse?.error || "Could not load purchase returns.");
      } else if (Array.isArray(returnResponse.list)) {
        setReturns(returnResponse.list);
      } else {
        message.error("The purchase return response is invalid.");
      }

      if (!eligibleResponse || eligibleResponse.error) {
        message.error(eligibleResponse?.error || "Could not load returnable products.");
      } else if (Array.isArray(eligibleResponse.list)) {
        setEligibleItems(eligibleResponse.list);
      } else {
        message.error("The returnable products response is invalid.");
      }
      setLoading(false);
    };

    loadData();
    return () => {
      active = false;
    };
  }, []);

  const modalEligibleItems = editingReturnId ? editEligibleItems : eligibleItems;

  const purchaseOptions = useMemo(() => {
    const purchases = new Map();
    modalEligibleItems.forEach((item) => {
      if (!purchases.has(Number(item.purchase_id))) {
        purchases.set(Number(item.purchase_id), {
          value: Number(item.purchase_id),
          label: `${item.purchase_ref} — ${item.supplier_name || "Supplier"} — ${item.purchase_status}`,
        });
      }
    });
    return Array.from(purchases.values());
  }, [modalEligibleItems]);

  const selectedPurchaseItems = useMemo(
    () => modalEligibleItems.filter(
      (item) => Number(item.purchase_id) === Number(selectedPurchaseId)
    ),
    [modalEligibleItems, selectedPurchaseId]
  );

  const expectedSettlement = selectedPurchaseItems.reduce((total, item) => {
    const qty = Number(returnQuantities[item.purchase_product_id]) || 0;
    const amount =
      qty *
      (Number(item.cost) || 0) *
      (1 - (Number(item.discount) || 0) / 100);
    return total + Math.round(amount * 100) / 100;
  }, 0);

  const search = searchText.trim().toLowerCase();
  const filteredReturns = returns.filter((item) =>
    [
      formatReturnNumber(item.id),
      item.purchase_ref,
      item.supplier_name,
      item.settlement_type,
      item.reason,
    ].some((value) => String(value ?? "").toLowerCase().includes(search))
  );

  const closeReturnModal = () => {
    setReturnModalOpen(false);
    setEditingReturnId(null);
    setEditEligibleItems([]);
    setSelectedPurchaseId(null);
    setReturnQuantities({});
    form.resetFields();
  };

  const openReturnModal = () => {
    if (eligibleItems.length === 0) {
      message.info(
        "There are no received purchases with unreturned products in stock. Mark a purchase as Received after the goods arrive, then try again."
      );
      return;
    }
    form.resetFields();
    form.setFieldsValue({ settlement_type: "refund" });
    setEditingReturnId(null);
    setEditEligibleItems([]);
    setSelectedPurchaseId(null);
    setReturnQuantities({});
    setReturnModalOpen(true);
  };

  const openEditReturn = async (record) => {
    const [detailResponse, eligibleResponse] = await Promise.all([
      request("purchase-return/detail", "GET", { id: record.id }),
      request("purchase-return/eligible", "GET", { return_id: record.id }),
    ]);
    if (!detailResponse || detailResponse.error) {
      message.error(detailResponse?.error || "Could not load return details.");
      return;
    }
    if (!eligibleResponse || eligibleResponse.error) {
      message.error(eligibleResponse?.error || "Could not load editable return products.");
      return;
    }

    const purchaseReturn = detailResponse.purchase_return;
    const availableItems = Array.isArray(eligibleResponse.list)
      ? eligibleResponse.list
      : [];
    if (!purchaseReturn || !availableItems.length) {
      message.error("This purchase return has no editable products.");
      return;
    }

    setEditingReturnId(Number(record.id));
    setEditEligibleItems(availableItems);
    setSelectedPurchaseId(Number(purchaseReturn.purchase_id));
    setReturnQuantities(
      availableItems.reduce((quantities, item) => {
        quantities[item.purchase_product_id] = Number(item.current_return_qty) || 0;
        return quantities;
      }, {})
    );
    form.setFieldsValue({
      purchase_id: Number(purchaseReturn.purchase_id),
      settlement_type: purchaseReturn.settlement_type,
      reason: purchaseReturn.reason || "",
    });
    setReturnModalOpen(true);
  };

  const submitReturn = async (values) => {
    const items = selectedPurchaseItems
      .map((item) => ({
        purchase_product_id: Number(item.purchase_product_id),
        qty: Number(returnQuantities[item.purchase_product_id]) || 0,
      }))
      .filter((item) => item.qty > 0);

    if (!selectedPurchaseId) {
      message.warning("Please select a purchase.");
      return;
    }
    if (!items.length) {
      message.warning("Enter a return quantity for at least one product.");
      return;
    }

    setSaving(true);
    try {
      const response = await request(
        "purchase-return",
        editingReturnId ? "PUT" : "POST",
        {
          ...(editingReturnId
            ? { Id: editingReturnId }
            : { purchase_id: Number(selectedPurchaseId) }),
          settlement_type: values.settlement_type,
          reason: values.reason?.trim() || "",
          items,
        }
      );
      if (!response || response.error) {
        message.error(response?.error || "Could not save the purchase return.");
        return;
      }

      message.success(
        response.message ||
          (editingReturnId
            ? "Purchase return updated successfully."
            : "Purchase return recorded successfully.")
      );
      closeReturnModal();
      await refreshData();
    } finally {
      setSaving(false);
    }
  };

  const showDetail = async (record) => {
    setDetailReturn(record);
    setDetailItems([]);
    setDetailLoading(true);
    try {
      const response = await request("purchase-return/detail", "GET", {
        id: record.id,
      });
      if (!response || response.error) {
        message.error(response?.error || "Could not load return details.");
        return;
      }
      setDetailReturn(response.purchase_return || record);
      setDetailItems(Array.isArray(response.list) ? response.list : []);
    } finally {
      setDetailLoading(false);
    }
  };

  const deleteReturn = (record) => {
    Modal.confirm({
      title: "Delete purchase return?",
      content: "This permanently removes the return record and restores the returned quantities to product stock.",
      okText: "Delete",
      okButtonProps: { danger: true },
      onOk: async () => {
        const response = await request("purchase-return", "DELETE", {
          Id: record.id,
        });
        if (!response || response.error) {
          message.error(response?.error || "Could not delete the purchase return.");
          return;
        }
        message.success(response.message || "Purchase return deleted successfully.");
        await refreshData();
      },
    });
  };

  const returnColumns = [
    {
      title: "Return No.",
      dataIndex: "id",
      key: "id",
      render: formatReturnNumber,
    },
    { title: "Purchase Ref", dataIndex: "purchase_ref", key: "purchase_ref" },
    { title: "Supplier", dataIndex: "supplier_name", key: "supplier_name" },
    {
      title: "Returned At",
      dataIndex: "returned_at",
      key: "returned_at",
      render: formatDate,
    },
    { title: "Lines", dataIndex: "line_count", key: "line_count", align: "center" },
    { title: "Qty", dataIndex: "total_qty", key: "total_qty", align: "center" },
    {
      title: "Settlement",
      dataIndex: "settlement_type",
      key: "settlement_type",
      align: "center",
      render: (value) => (
        <Tag color={value === "credit" ? "purple" : "blue"}>
          {value === "credit" ? "Supplier Credit" : "Refund"}
        </Tag>
      ),
    },
    {
      title: "Amount",
      dataIndex: "settlement_amount",
      key: "settlement_amount",
      align: "right",
      render: formatAmount,
    },
    {
      title: "Action",
      key: "action",
      align: "center",
      width: 150,
      render: (_, record) => (
        <Space>
          <Button
            aria-label={`View ${formatReturnNumber(record.id)}`}
            icon={<MdVisibility />}
            onClick={() => showDetail(record)}
          />
          <Button
            aria-label={`Edit ${formatReturnNumber(record.id)}`}
            icon={<MdEdit />}
            onClick={() => openEditReturn(record)}
          />
          <Button
            danger
            aria-label={`Delete ${formatReturnNumber(record.id)}`}
            icon={<MdDelete />}
            onClick={() => deleteReturn(record)}
          />
        </Space>
      ),
    },
  ];

  const eligibleColumns = [
    { title: "Product", dataIndex: "product_name", key: "product_name" },
    {
      title: "Purchased",
      dataIndex: "purchased_qty",
      key: "purchased_qty",
      align: "center",
    },
    {
      title: "Returned",
      dataIndex: "returned_qty",
      key: "returned_qty",
      align: "center",
    },
    {
      title: "Available",
      dataIndex: "remaining_qty",
      key: "remaining_qty",
      align: "center",
    },
    {
      title: "In Stock",
      dataIndex: "stock_qty",
      key: "stock_qty",
      align: "center",
    },
    {
      title: "Cost",
      dataIndex: "cost",
      key: "cost",
      align: "right",
      render: formatAmount,
    },
    {
      title: "Return Qty",
      key: "return_qty",
      align: "center",
      width: 130,
      render: (_, item) => (
        <InputNumber
          aria-label={`Return quantity for ${item.product_name}`}
          min={0}
          max={Math.min(Number(item.remaining_qty), Number(item.stock_qty))}
          precision={0}
          value={returnQuantities[item.purchase_product_id] ?? 0}
          onChange={(value) =>
            setReturnQuantities((current) => ({
              ...current,
              [item.purchase_product_id]: value ?? 0,
            }))
          }
        />
      ),
    },
  ];

  const detailColumns = [
    { title: "Product", dataIndex: "product_name", key: "product_name" },
    { title: "Qty", dataIndex: "qty", key: "qty", align: "center" },
    {
      title: "Cost",
      dataIndex: "cost",
      key: "cost",
      align: "right",
      render: formatAmount,
    },
    {
      title: "Discount",
      dataIndex: "discount",
      key: "discount",
      align: "center",
      render: (value) => `${Number(value || 0).toFixed(2)}%`,
    },
    {
      title: "Amount",
      dataIndex: "amount",
      key: "amount",
      align: "right",
      render: formatAmount,
    },
  ];

  return (
    <MainPage>
      <div className="page-sticky-toolbar page-list-toolbar">
        <PageListHeading
          title="Purchase Return"
          count={filteredReturns.length}
          singular="Return"
          plural="Returns"
        />
        <div className="page-list-toolbar-controls">
          <Space size="small" wrap>
            <Input.Search
              allowClear
              placeholder="Search returns"
              value={searchText}
              onChange={(event) => setSearchText(event.target.value)}
            />
            <Button
              className="purchase-primary-button"
              type="primary"
              icon={<MdAdd />}
              onClick={openReturnModal}
            >
              New Return
            </Button>
          </Space>
        </div>
      </div>

      <Table
        className="purchase-table"
        rowKey="id"
        loading={loading}
        dataSource={filteredReturns}
        columns={returnColumns}
        scroll={{ x: 1100 }}
        pagination={{ pageSize: 10, showSizeChanger: true }}
        locale={{ emptyText: loading ? " " : "No purchase returns found" }}
      />

      <Modal
        title={editingReturnId ? "Edit Purchase Return" : "Record Purchase Return"}
        open={returnModalOpen}
        onCancel={closeReturnModal}
        footer={null}
        width={1000}
        destroyOnHidden
      >
        <Form
          form={form}
          layout="vertical"
          onFinish={submitReturn}
          initialValues={{ settlement_type: "refund" }}
        >
          <div className="purchase-return-form-fields">
            <Form.Item
              name="purchase_id"
              label="Purchase"
              rules={[{ required: true, message: "Please select a purchase." }]}
            >
              <Select
                showSearch
                optionFilterProp="label"
                placeholder="Select purchase"
                options={purchaseOptions}
                disabled={Boolean(editingReturnId)}
                onChange={(value) => {
                  setSelectedPurchaseId(value);
                  setReturnQuantities({});
                }}
              />
            </Form.Item>
            <Form.Item
              name="settlement_type"
              label="Supplier Settlement"
              rules={[{ required: true, message: "Please choose a settlement type." }]}
            >
              <Select
                options={[
                  { value: "refund", label: "Refund received" },
                  { value: "credit", label: "Supplier credit" },
                ]}
              />
            </Form.Item>
          </div>

          <Form.Item name="reason" label="Reason">
            <Input.TextArea maxLength={500} rows={2} placeholder="Optional reason for return" />
          </Form.Item>

          <Table
            className="purchase-table"
            rowKey="purchase_product_id"
            dataSource={selectedPurchaseItems}
            columns={eligibleColumns}
            pagination={false}
            scroll={{ x: 800 }}
            locale={{ emptyText: "Select a purchase to see returnable products" }}
          />

          <div className="purchase-return-settlement" aria-live="polite">
            <span>Recorded settlement amount</span>
            <strong>{formatAmount(expectedSettlement)}</strong>
          </div>
          <Alert
            className="purchase-return-note"
            type="info"
            showIcon
            message="The return amount is calculated from the purchase cost after discount. Shipping is excluded."
          />

          <div className="purchase-return-actions">
            <Space>
              <Button onClick={closeReturnModal}>Cancel</Button>
              <Button
                className="purchase-primary-button"
                type="primary"
                htmlType="submit"
                loading={saving}
              >
                {editingReturnId ? "Update Return" : "Save Return"}
              </Button>
            </Space>
          </div>
        </Form>
      </Modal>

      <Modal
        title={`Purchase Return - ${detailReturn ? formatReturnNumber(detailReturn.id) : ""}`}
        open={Boolean(detailReturn)}
        onCancel={() => setDetailReturn(null)}
        footer={null}
        width={900}
        destroyOnHidden
      >
        {detailReturn && (
          <>
            <div className="purchase-return-detail-summary">
              <div>
                Purchase<strong>{detailReturn.purchase_ref || "-"}</strong>
              </div>
              <div>
                Supplier<strong>{detailReturn.supplier_name || "-"}</strong>
              </div>
              <div>
                Returned At<strong>{formatDate(detailReturn.returned_at)}</strong>
              </div>
              <div>
                Settlement
                <strong>
                  {detailReturn.settlement_type === "credit"
                    ? "Supplier Credit"
                    : "Refund"}
                </strong>
              </div>
              <div>
                Amount<strong>{formatAmount(detailReturn.settlement_amount)}</strong>
              </div>
              <div>
                Reason<strong>{detailReturn.reason || "-"}</strong>
              </div>
            </div>
            <Table
              rowKey="id"
              loading={detailLoading}
              dataSource={detailItems}
              columns={detailColumns}
              pagination={false}
              scroll={{ x: 650 }}
              locale={{ emptyText: detailLoading ? " " : "No returned items" }}
            />
          </>
        )}
      </Modal>
    </MainPage>
  );
}

export default PurchaseReturnPage;