import { useEffect, useState } from "react";
import {
  Alert,
  Button,
  Col,
  DatePicker,
  Form,
  Input,
  InputNumber,
  message,
  Modal,
  Row,
  Select,
  Space,
  Table,
  Tag,
} from "antd";
import dayjs from "dayjs";
import { MdAdd, MdDelete, MdEdit, MdVisibility } from "react-icons/md";
import MainPage from "../../component/layout/MainPage";
import PageListHeading from "../../component/layout/PageListHeading";
import { configStore } from "../../store/configStore";
import { request } from "../../util/helper";
import "./PurchasePage.css";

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
  value ? dayjs(value).format("YYYY-MM-DD") : "-";

const calculateProductAmount = (items) =>
  items.reduce((totalCents, item) => {
    const qty = Number(item?.qty) || 0;
    const cost = Number(item?.cost) || 0;
    const discount = Number(item?.discount) || 0;
    const amount = Number((qty * cost * (1 - discount / 100)).toFixed(2));
    return totalCents + Math.round(amount * 100);
  }, 0) / 100;

const fetchPurchases = async () => {
  const res = await request("purchase", "get");
  if (!res || res.error) {
    message.error(res?.error || "Could not load purchases.");
    return null;
  }
  return Array.isArray(res.list) ? res.list : null;
};

const statusColor = (status) => ({
  Peding: "default",
  Approved: "blue",
  Shiped: "orange",
  Received: "green",
}[status] || "default");

const returnStatusColor = (status) => ({
  Returned: "red",
  "Partially Returned": "orange",
  "Not Returned": "default",
}[status] || "default");

function PurchasePage() {
  const [form] = Form.useForm();
  const watchedItems = Form.useWatch("items", form) || [];
  const watchedShipping = Form.useWatch("shipp_cost", form) || 0;
  const config = configStore((state) => state.config);
  const setConfig = configStore((state) => state.setConfig);
  const [purchases, setPurchases] = useState([]);
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [visible, setVisible] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [searchText, setSearchText] = useState("");
  const [selectedSupplier, setSelectedSupplier] = useState(null);
  const [selectedStatus, setSelectedStatus] = useState(null);
  const [detailPurchase, setDetailPurchase] = useState(null);
  const [detailItems, setDetailItems] = useState([]);
  const productAmount = calculateProductAmount(watchedItems);
  const shippingAmount = Number(watchedShipping) || 0;
  const totalAmount = Number((productAmount + shippingAmount).toFixed(2));

  useEffect(() => {
    let active = true;
    Promise.all([
      fetchPurchases(),
      request("product", "get"),
      request("config", "get"),
    ]).then(([purchaseList, productResponse, configResponse]) => {
      if (!active) return;
      if (purchaseList) setPurchases(purchaseList);
      if (productResponse?.list) setProducts(productResponse.list);
      if (configResponse && !configResponse.error) setConfig(configResponse);
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [setConfig]);

  const closeModal = () => {
    form.resetFields();
    setEditingId(null);
    setVisible(false);
  };

  const openNewModal = () => {
    form.resetFields();
    form.setFieldsValue({
      shipp_cost: 0,
      paid_amount: 0,
      paid_date: dayjs(),
      status: "Peding",
      items: [{
        product_id: null,
        qty: 1,
        cost: 0,
        discount: 0,
        retail_price: 0,
        remark: "",
        status: "Peding",
      }],
    });
    setEditingId(null);
    setVisible(true);
  };

  const openEditModal = async (purchase) => {
    setLoading(true);
    const response = await request("purchase/detail", "get", { id: purchase.id });
    setLoading(false);
    if (!response || response.error) {
      message.error(response?.error || "Could not load purchase details.");
      return;
    }
    const items = (response.list || []).map((item) => ({
      product_id: item.product_id,
      qty: item.qty,
      cost: item.cost,
      discount: item.discount,
      retail_price: item.retail_price,
      remark: item.remark,
      status: item.status,
    }));
    form.setFieldsValue({
      supplier_id: purchase.supplier_id,
      ref: purchase.ref,
      shipp_company: purchase.shipp_company,
      shipp_cost: purchase.shipp_cost,
      paid_amount: purchase.paid_amount,
      paid_date: purchase.paid_date ? dayjs(purchase.paid_date) : null,
      status: purchase.status,
      items,
    });
    setEditingId(purchase.id);
    setVisible(true);
  };

  const savePurchase = async (values) => {
    setLoading(true);
    const payload = {
      Id: editingId,
      supplier_id: values.supplier_id,
      ref: values.ref?.trim(),
      shipp_company: values.shipp_company?.trim() || "",
      shipp_cost: values.shipp_cost ?? 0,
      paid_amount: values.paid_amount ?? 0,
      paid_date: values.paid_date?.format("YYYY-MM-DD HH:mm:ss") || null,
      status: values.status,
      items: values.items,
    };
    try {
      const res = await request("purchase", editingId ? "put" : "post", payload);
      if (!res || res.error) {
        message.error(res?.error || "Could not save purchase.");
        return;
      }
      const list = await fetchPurchases();
      if (list) setPurchases(list);
      closeModal();
      message.success(res.message || "Purchase saved successfully.");
    } finally {
      setLoading(false);
    }
  };

  const deletePurchase = (purchase) => {
    Modal.confirm({
      title: "Delete purchase?",
      content: `Delete purchase "${purchase.ref}"?`,
      okText: "Delete",
      okButtonProps: { danger: true },
      onOk: async () => {
        const res = await request("purchase", "delete", { Id: purchase.id });
        if (!res || res.error) {
          message.error(res?.error || "Could not delete purchase.");
          return;
        }
        const list = await fetchPurchases();
        if (list) setPurchases(list);
        message.success("Purchase deleted successfully.");
      },
    });
  };

  const showDetail = async (purchase) => {
    setDetailPurchase(purchase);
    setDetailItems([]);
    const res = await request("purchase/detail", "get", { id: purchase.id });
    if (res && !res.error) setDetailItems(res.list || []);
    else message.error(res?.error || "Could not load purchase details.");
  };

  const search = searchText.trim().toLowerCase();
  const filteredPurchases = purchases.filter((purchase) =>
    (!search ||
      [purchase.ref, purchase.supplier_name, purchase.supplier_code, purchase.shipp_company]
        .some((value) => String(value ?? "").toLowerCase().includes(search))) &&
    (!selectedSupplier || Number(purchase.supplier_id) === Number(selectedSupplier)) &&
    (!selectedStatus || purchase.status === selectedStatus)
  );

  const detailColumns = [
    { title: "Product", dataIndex: "product_name", key: "product_name" },
    { title: "Qty", dataIndex: "qty", key: "qty", align: "center", width: 80 },
    { title: "Cost", dataIndex: "cost", key: "cost", align: "right", render: formatAmount },
    { title: "Discount", dataIndex: "discount", key: "discount", align: "center", render: (v) => `${Number(v || 0).toFixed(2)}%` },
    { title: "Amount", dataIndex: "amount", key: "amount", align: "right", render: formatAmount },
  ];

  return (
    <MainPage>
      <div className="page-sticky-toolbar page-list-toolbar">
        <PageListHeading
          title="Purchase"
          count={filteredPurchases.length}
          singular="Purchase"
          plural="Purchases"
        />
        <div className="page-list-toolbar-controls">
          <Space size="small" wrap>
            <Input.Search
              allowClear
              placeholder="Search purchases"
              value={searchText}
              onChange={(event) => setSearchText(event.target.value)}
            />
            <Select
              allowClear
              className="purchase-filter-select"
              placeholder="Supplier"
              value={selectedSupplier ?? undefined}
              onChange={(value) => setSelectedSupplier(value ?? null)}
              options={(config.supplier || []).map((supplier) => ({
                label: supplier.name,
                value: Number(supplier.id),
              }))}
            />
            <Select
              allowClear
              className="purchase-filter-select"
              placeholder="Status"
              value={selectedStatus ?? undefined}
              onChange={(value) => setSelectedStatus(value ?? null)}
              options={(config.purchase_status || []).map((status) => ({
                label: status.label,
                value: status.value,
              }))}
            />
          </Space>
          <Button
            className="purchase-primary-button"
            type="primary"
            icon={<MdAdd />}
            onClick={openNewModal}
          >
            New
          </Button>
        </div>
      </div>

      <Table
        className="purchase-table"
        rowKey="id"
        loading={loading}
        dataSource={filteredPurchases}
        scroll={{ x: 1100 }}
        pagination={{ pageSize: 10, showSizeChanger: true }}
        locale={{ emptyText: loading ? " " : "No purchases found" }}
        columns={[
          { title: "Purchase Ref", dataIndex: "ref", key: "ref" },
          { title: "Supplier", dataIndex: "supplier_name", key: "supplier_name" },
          { title: "Shipping", dataIndex: "shipp_company", key: "shipp_company", render: (v) => v || "-" },
          { title: "Qty", dataIndex: "product_qty", key: "product_qty", align: "center" },
          { title: "Product Amount", dataIndex: "product_amount", key: "product_amount", align: "right", render: formatAmount },
          { title: "Shipping Cost", dataIndex: "shipp_cost", key: "shipp_cost", align: "right", render: formatAmount },
          { title: "Total", dataIndex: "total_amount", key: "total_amount", align: "right", render: formatAmount },
          {
            title: "Paid",
            dataIndex: "paid_amount",
            key: "paid_amount",
            align: "right",
            render: (value, purchase) => {
              const overpaidCents = Math.round(
                (Number(value) - Number(purchase.total_amount)) * 100
              );
              return (
                <div>
                  {formatAmount(value)}
                  {overpaidCents > 0 && (
                    <div>
                      <Tag color="orange">
                        Overpaid {formatAmount(overpaidCents / 100)}
                      </Tag>
                    </div>
                  )}
                </div>
              );
            },
          },
          { title: "Status", dataIndex: "status", key: "status", align: "center", render: (v) => <Tag color={statusColor(v)}>{v || "-"}</Tag> },
          {
            title: "Return Status",
            dataIndex: "return_status",
            key: "return_status",
            align: "center",
            render: (value) => (
              <Tag color={returnStatusColor(value)}>
                {value || "Not Returned"}
              </Tag>
            ),
          },
          { title: "Date", dataIndex: "create_at", key: "create_at", render: formatDate },
          {
            title: "Action",
            key: "action",
            align: "center",
            width: 150,
            render: (_, purchase) => (
              <Space>
                <Button icon={<MdVisibility />} onClick={() => showDetail(purchase)} />
                <Button className="purchase-edit-button" icon={<MdEdit />} onClick={() => openEditModal(purchase)} />
                <Button danger icon={<MdDelete />} onClick={() => deletePurchase(purchase)} />
              </Space>
            ),
          },
        ]}
      />

      <Modal
        title={editingId ? "Edit Purchase" : "New Purchase"}
        open={visible}
        onCancel={closeModal}
        footer={null}
        width={980}
        destroyOnHidden
      >
        <Form form={form} layout="vertical" onFinish={savePurchase}>
          <Row gutter={16}>
            <Col xs={24} md={8}>
              <Form.Item name="supplier_id" label="Supplier" rules={[{ required: true, message: "Please select a supplier." }]}>
                <Select placeholder="Select supplier" options={(config.supplier || []).map((supplier) => ({ label: supplier.name, value: Number(supplier.id) }))} />
              </Form.Item>
            </Col>
            <Col xs={24} md={8}>
              <Form.Item name="ref" label="Purchase Reference" rules={[{ required: true, message: "Please enter a purchase reference." }]}>
                <Input maxLength={255} placeholder="e.g. PO-000001" />
              </Form.Item>
            </Col>
            <Col xs={24} md={8}>
              <Form.Item name="status" label="Status" rules={[{ required: true }]}>
                <Select options={(config.purchase_status || []).map((status) => ({ label: status.label, value: status.value }))} />
              </Form.Item>
            </Col>
          </Row>
          <Alert
            type="info"
            showIcon
            message="Inventory is updated only when the purchase status is Received."
            style={{ marginBottom: 16 }}
          />
          <Row gutter={16}>
            <Col xs={24} md={8}>
              <Form.Item name="shipp_company" label="Shipping Company">
                <Input maxLength={255} />
              </Form.Item>
            </Col>
            <Col xs={24} md={8}>
              <Form.Item name="shipp_cost" label="Shipping Cost" rules={[{ required: true }]}>
                <InputNumber min={0} precision={2} style={{ width: "100%" }} />
              </Form.Item>
            </Col>
            <Col xs={24} md={8}>
              <Form.Item
                name="paid_amount"
                label="Paid Amount"
                dependencies={["items", "shipp_cost"]}
                rules={[
                  {
                    validator: (_, value) =>
                      Math.round((Number(value) || 0) * 100) <=
                      Math.round(totalAmount * 100)
                        ? Promise.resolve()
                        : Promise.reject(
                            new Error("Paid amount cannot exceed the purchase total.")
                          ),
                  },
                ]}
              >
                <InputNumber
                  min={0}
                  max={totalAmount}
                  precision={2}
                  style={{ width: "100%" }}
                />
              </Form.Item>
            </Col>
          </Row>
          <Row gutter={16}>
            <Col xs={24} md={8}>
              <Form.Item name="paid_date" label="Paid Date">
                <DatePicker showTime style={{ width: "100%" }} />
              </Form.Item>
            </Col>
          </Row>

          <Form.List name="items">
            {(fields, actions) => (
              <div className="purchase-modal-items">
                {fields.map(({ key, name, ...restField }) => (
                  <Row key={key} gutter={8} align="middle">
                    <Col xs={24} md={6}>
                      <Form.Item {...restField} name={[name, "product_id"]} label={name === 0 ? "Product" : ""} rules={[{ required: true, message: "Select product" }]}>
                        <Select
                          showSearch
                          optionFilterProp="label"
                          placeholder="Product"
                          options={products.map((product) => ({ label: product.name, value: Number(product.id) }))}
                        />
                      </Form.Item>
                    </Col>
                    <Col xs={12} md={3}>
                      <Form.Item {...restField} name={[name, "qty"]} label={name === 0 ? "Qty" : ""} rules={[{ required: true }]}>
                        <InputNumber min={1} precision={0} style={{ width: "100%" }} />
                      </Form.Item>
                    </Col>
                    <Col xs={12} md={3}>
                      <Form.Item {...restField} name={[name, "cost"]} label={name === 0 ? "Cost" : ""} rules={[{ required: true }]}>
                        <InputNumber min={0} precision={2} style={{ width: "100%" }} />
                      </Form.Item>
                    </Col>
                    <Col xs={12} md={3}>
                      <Form.Item {...restField} name={[name, "discount"]} label={name === 0 ? "Discount %" : ""}>
                        <InputNumber min={0} max={100} precision={2} style={{ width: "100%" }} />
                      </Form.Item>
                    </Col>
                    <Col xs={12} md={4}>
                      <Form.Item {...restField} name={[name, "retail_price"]} label={name === 0 ? "Retail" : ""}>
                        <InputNumber min={0} precision={2} style={{ width: "100%" }} />
                      </Form.Item>
                    </Col>
                    <Col xs={24} md={5}>
                      <Form.Item {...restField} name={[name, "remark"]} label={name === 0 ? "Remark" : ""}>
                        <Space.Compact style={{ width: "100%" }}>
                          <Input />
                          <Button danger icon={<MdDelete />} onClick={() => actions.remove(name)} />
                        </Space.Compact>
                      </Form.Item>
                    </Col>
                  </Row>
                ))}
                <Button type="dashed" block onClick={() => actions.add({
                  product_id: null,
                  qty: 1,
                  cost: 0,
                  discount: 0,
                  retail_price: 0,
                  remark: "",
                  status: form.getFieldValue("status") || "Peding",
                })}>
                  + Add Product
                </Button>
              </div>
            )}
          </Form.List>

          <div className="purchase-modal-totals" aria-live="polite">
            <div>
              <span>Product Amount</span>
              <strong>
                {formatAmount(productAmount)}
              </strong>
            </div>
            <div>
              <span>Shipping</span>
              <strong>{formatAmount(shippingAmount)}</strong>
            </div>
            <div>
              <span>Total</span>
              <strong>
                {formatAmount(totalAmount)}
              </strong>
            </div>
          </div>

          <div style={{ textAlign: "right", marginTop: 16 }}>
            <Space>
              <Button onClick={closeModal}>Cancel</Button>
              <Button className="purchase-primary-button" type="primary" htmlType="submit" loading={loading}>
                {editingId ? "Update" : "Save"}
              </Button>
            </Space>
          </div>
        </Form>
      </Modal>

      <Modal
        title={`Purchase Details - ${detailPurchase?.ref || ""}`}
        open={Boolean(detailPurchase)}
        onCancel={() => setDetailPurchase(null)}
        footer={null}
        width={900}
        destroyOnHidden
      >
        {detailPurchase && (
          <div className="purchase-detail-summary">
            <div>Supplier<strong>{detailPurchase.supplier_name || "-"}</strong></div>
            <div>Total<strong>{formatAmount(detailPurchase.total_amount)}</strong></div>
            <div>Status<strong>{detailPurchase.status || "-"}</strong></div>
          </div>
        )}
        <Table
          rowKey="id"
          dataSource={detailItems}
          pagination={false}
          scroll={{ x: 700 }}
          columns={detailColumns}
          locale={{ emptyText: "No purchase products" }}
        />
      </Modal>
    </MainPage>
  );
}

export default PurchasePage;
