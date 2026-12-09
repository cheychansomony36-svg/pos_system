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
  Row,
  Select,
  Space,
} from "antd";
import dayjs from "dayjs";
import { MdAdd, MdDelete } from "react-icons/md";
import { useNavigate } from "react-router-dom";
import MainPage from "../../component/layout/MainPage";
import PageListHeading from "../../component/layout/PageListHeading";
import { configStore } from "../../store/configStore";
import { request } from "../../util/helper";
import "./PurchaseProductPage.css";

const formatAmount = (value) => {
  const amount = Number(value);
  return Number.isFinite(amount)
    ? `$${amount.toLocaleString("en-US", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      })}`
    : "$0.00";
};

function PurchaseProductPage() {
  const [form] = Form.useForm();
  const navigate = useNavigate();
  const config = configStore((state) => state.config);
  const setConfig = configStore((state) => state.setConfig);
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const watchedItems = Form.useWatch("items", form) || [];
  const watchedShipping = Form.useWatch("shipp_cost", form) || 0;

  useEffect(() => {
    let active = true;
    Promise.all([
      request("product", "get"),
      request("config", "get"),
    ]).then(([productResponse, configResponse]) => {
      if (!active) return;
      if (productResponse?.list) setProducts(productResponse.list);
      if (configResponse && !configResponse.error) setConfig(configResponse);
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [setConfig]);

  useEffect(() => {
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
  }, [form]);

  const getProductAmount = () =>
    watchedItems.reduce((total, item) => {
      const qty = Number(item?.qty) || 0;
      const cost = Number(item?.cost) || 0;
      const discount = Number(item?.discount) || 0;
      const amount = Number((qty * cost * (1 - discount / 100)).toFixed(2));
      return total + Math.round(amount * 100);
    }, 0) / 100;

  const savePurchase = async (values) => {
    setSaving(true);
    const payload = {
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
      const response = await request("purchase", "post", payload);
      if (!response || response.error) {
        message.error(response?.error || "Could not create purchase.");
        return;
      }
      message.success(response.message || "Purchase created successfully.");
      navigate("/purchase");
    } finally {
      setSaving(false);
    }
  };

  const productAmount = getProductAmount();
  const shippingAmount = Number(watchedShipping) || 0;
  const totalAmount = Number((productAmount + shippingAmount).toFixed(2));

  return (
    <MainPage>
      <div className="page-sticky-toolbar page-list-toolbar">
        <PageListHeading
          title="Purchase Product"
          count={watchedItems.length}
          singular="Product"
          plural="Products"
        />
      </div>

      <Form
        form={form}
        layout="vertical"
        onFinish={savePurchase}
        className="purchase-product-form"
      >
        <Row gutter={16}>
          <Col xs={24} md={8}>
            <Form.Item
              name="supplier_id"
              label="Supplier"
              rules={[{ required: true, message: "Please select a supplier." }]}
            >
              <Select
                placeholder="Select supplier"
                loading={loading}
                options={(config.supplier || []).map((supplier) => ({
                  label: supplier.name,
                  value: Number(supplier.id),
                }))}
              />
            </Form.Item>
          </Col>
          <Col xs={24} md={8}>
            <Form.Item
              name="ref"
              label="Purchase Reference"
              rules={[{ required: true, message: "Please enter a reference." }]}
            >
              <Input maxLength={255} placeholder="e.g. PO-000001" />
            </Form.Item>
          </Col>
          <Col xs={24} md={8}>
            <Form.Item name="status" label="Status" rules={[{ required: true }]}>
              <Select
                options={(config.purchase_status || []).map((status) => ({
                  label: status.label,
                  value: status.value,
                }))}
              />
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
              <Input maxLength={255} placeholder="Shipping company" />
            </Form.Item>
          </Col>
          <Col xs={24} md={8}>
            <Form.Item
              name="shipp_cost"
              label="Shipping Cost"
              rules={[{ required: true }]}
            >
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
            <div className="purchase-product-items">
              {fields.map(({ key, name, ...restField }) => (
                <Row key={key} gutter={8} align="middle">
                  <Col xs={24} md={6}>
                    <Form.Item
                      {...restField}
                      name={[name, "product_id"]}
                      label={name === 0 ? "Product" : ""}
                      rules={[{ required: true, message: "Select product" }]}
                    >
                      <Select
                        showSearch
                        loading={loading}
                        optionFilterProp="label"
                        placeholder="Product"
                        options={products.map((product) => ({
                          label: product.name,
                          value: Number(product.id),
                        }))}
                      />
                    </Form.Item>
                  </Col>
                  <Col xs={12} md={3}>
                    <Form.Item
                      {...restField}
                      name={[name, "qty"]}
                      label={name === 0 ? "Qty" : ""}
                      rules={[{ required: true }]}
                    >
                      <InputNumber min={1} precision={0} style={{ width: "100%" }} />
                    </Form.Item>
                  </Col>
                  <Col xs={12} md={3}>
                    <Form.Item
                      {...restField}
                      name={[name, "cost"]}
                      label={name === 0 ? "Cost" : ""}
                      rules={[{ required: true }]}
                    >
                      <InputNumber min={0} precision={2} style={{ width: "100%" }} />
                    </Form.Item>
                  </Col>
                  <Col xs={12} md={3}>
                    <Form.Item
                      {...restField}
                      name={[name, "discount"]}
                      label={name === 0 ? "Discount %" : ""}
                    >
                      <InputNumber min={0} max={100} precision={2} style={{ width: "100%" }} />
                    </Form.Item>
                  </Col>
                  <Col xs={12} md={4}>
                    <Form.Item
                      {...restField}
                      name={[name, "retail_price"]}
                      label={name === 0 ? "Retail" : ""}
                    >
                      <InputNumber min={0} precision={2} style={{ width: "100%" }} />
                    </Form.Item>
                  </Col>
                  <Col xs={24} md={5}>
                    <Form.Item
                      {...restField}
                      name={[name, "remark"]}
                      label={name === 0 ? "Remark" : ""}
                    >
                      <Space.Compact style={{ width: "100%" }}>
                        <Input />
                        <Button
                          danger
                          icon={<MdDelete />}
                          disabled={fields.length === 1}
                          onClick={() => actions.remove(name)}
                        />
                      </Space.Compact>
                    </Form.Item>
                  </Col>
                </Row>
              ))}
              <Button
                type="dashed"
                block
                icon={<MdAdd />}
                onClick={() => actions.add({
                  product_id: null,
                  qty: 1,
                  cost: 0,
                  discount: 0,
                  retail_price: 0,
                  remark: "",
                  status: form.getFieldValue("status") || "Peding",
                })}
              >
                Add Product
              </Button>
            </div>
          )}
        </Form.List>

        <div className="purchase-product-totals" aria-live="polite">
          <div>
            <span>Product Amount</span>
            <strong>{formatAmount(productAmount)}</strong>
          </div>
          <div>
            <span>Shipping</span>
            <strong>{formatAmount(shippingAmount)}</strong>
          </div>
          <div>
            <span>Total</span>
            <strong>{formatAmount(totalAmount)}</strong>
          </div>
        </div>

        <div className="purchase-product-actions">
          <Space>
            <Button onClick={() => navigate("/purchase")}>Cancel</Button>
            <Button
              className="purchase-product-primary-button"
              type="primary"
              htmlType="submit"
              loading={saving}
            >
              Save Purchase
            </Button>
          </Space>
        </div>
      </Form>
    </MainPage>
  );
}

export default PurchaseProductPage;
