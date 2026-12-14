import { useEffect, useState } from "react";
import {
  Button,
  Col,
  DatePicker,
  Form,
  Input,
  InputNumber,
  message,
  Row,
  Select,
  Tag,
} from "antd";
import dayjs from "dayjs";
import {
  MdAdd,
  MdCheckCircleOutline,
  MdDeleteOutline,
  MdDescription,
  MdInfo,
  MdInventory2,
  MdLocalShipping,
} from "react-icons/md";
import { useNavigate } from "react-router-dom";
import MainPage from "../../component/layout/MainPage";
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

const statusTagColor = (value) =>
  ({
    Peding: "gold",
    Approved: "blue",
    Shiped: "cyan",
    Received: "green",
  }[value] || "default");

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
      items: [
        {
          product_id: null,
          qty: 1,
          cost: 0,
          discount: 0,
          retail_price: 0,
          remark: "",
          status: "Peding",
        },
      ],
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

  const statusOptions = (config.purchase_status || []).map((status) => ({
    label: (
      <Tag color={statusTagColor(status.value)} style={{ marginInlineEnd: 0 }}>
        {status.label}
      </Tag>
    ),
    value: status.value,
  }));

  return (
    <MainPage>
      <Form
        form={form}
        layout="vertical"
        onFinish={savePurchase}
        className="purchase-product-form"
      >
        <div className="purchase-product-page">
          <header className="purchase-product-header-card">
            <div>
              <h1 className="purchase-product-header-title">Create Purchase Product</h1>
              <p className="purchase-product-header-sub">
                Total: {watchedItems.length}{" "}
                {watchedItems.length === 1 ? "Product" : "Products"} • Fill out
                supplier and procurement details below
              </p>
            </div>
            <div className="purchase-product-header-actions">
              <Button
                className="purchase-product-secondary-button"
                onClick={() => navigate("/purchase")}
              >
                Cancel
              </Button>
              <Button
                className="purchase-product-primary-button"
                type="primary"
                htmlType="submit"
                icon={<MdCheckCircleOutline />}
                loading={saving}
              >
                Confirm Purchase Order
              </Button>
            </div>
          </header>

          <div className="purchase-product-info-banner" role="status">
            <MdInfo aria-hidden="true" />
            <span>Inventory is updated only when the purchase status is Received.</span>
          </div>

          <div className="purchase-product-workspace">
            <div className="purchase-product-left-col">
              <section className="purchase-product-card">
                <h2 className="purchase-product-card-title">
                  Supplier &amp; Purchase Reference
                </h2>
                <Row gutter={12}>
                  <Col xs={24} sm={12}>
                    <Form.Item
                      name="supplier_id"
                      label="Supplier"
                      rules={[{ required: true, message: "Please select a supplier." }]}
                    >
                      <Select
                        placeholder="Select supplier"
                        loading={loading}
                        showSearch
                        optionFilterProp="label"
                        options={(config.supplier || []).map((supplier) => ({
                          label: supplier.name,
                          value: Number(supplier.id),
                        }))}
                      />
                    </Form.Item>
                  </Col>
                  <Col xs={24} sm={12}>
                    <Form.Item
                      name="ref"
                      label="Purchase Reference"
                      rules={[{ required: true, message: "Please enter a reference." }]}
                    >
                      <Input
                        maxLength={255}
                        prefix={
                          <MdDescription
                            className="purchase-product-input-icon"
                            aria-hidden="true"
                          />
                        }
                        placeholder="e.g. PO-000001"
                      />
                    </Form.Item>
                  </Col>
                  <Col span={24}>
                    <Form.Item name="status" label="Status" rules={[{ required: true }]}>
                      <Select options={statusOptions} />
                    </Form.Item>
                  </Col>
                </Row>
              </section>

              <section className="purchase-product-card">
                <h2 className="purchase-product-card-title">
                  Logistics &amp; Payment Details
                </h2>
                <Row gutter={12}>
                  <Col xs={24} sm={12}>
                    <Form.Item name="shipp_company" label="Shipping Company">
                      <Input
                        maxLength={255}
                        prefix={
                          <MdLocalShipping
                            className="purchase-product-input-icon"
                            aria-hidden="true"
                          />
                        }
                        placeholder="Shipping company"
                      />
                    </Form.Item>
                  </Col>
                  <Col xs={24} sm={12}>
                    <Form.Item
                      name="shipp_cost"
                      label="Shipping Cost ($)"
                      rules={[{ required: true }]}
                    >
                      <InputNumber
                        min={0}
                        precision={2}
                        prefix="$"
                        style={{ width: "100%" }}
                      />
                    </Form.Item>
                  </Col>
                  <Col xs={24} sm={12}>
                    <Form.Item
                      name="paid_amount"
                      label="Paid Amount ($)"
                      dependencies={["items", "shipp_cost"]}
                      rules={[
                        {
                          validator: (_, value) =>
                            Math.round((Number(value) || 0) * 100) <=
                            Math.round(totalAmount * 100)
                              ? Promise.resolve()
                              : Promise.reject(
                                  new Error(
                                    "Paid amount cannot exceed the purchase total."
                                  )
                                ),
                        },
                      ]}
                    >
                      <InputNumber
                        min={0}
                        max={totalAmount}
                        precision={2}
                        prefix="$"
                        style={{ width: "100%" }}
                      />
                    </Form.Item>
                  </Col>
                  <Col xs={24} sm={12}>
                    <Form.Item name="paid_date" label="Paid Date">
                      <DatePicker
                        showTime
                        format="YYYY-MM-DD HH:mm:ss"
                        style={{ width: "100%" }}
                      />
                    </Form.Item>
                  </Col>
                </Row>
              </section>
            </div>

            <section className="purchase-product-card">
              <div className="purchase-product-card-head">
                <h2 className="purchase-product-card-title">Product Items</h2>
                <p className="purchase-product-card-sub">
                  Product list view of items to purchase with clear line totals
                </p>
              </div>

              <Form.List name="items">
                {(fields, actions) => (
                  <>
                    <div className="purchase-product-items-table">
                      <div className="purchase-product-items-head">
                        <span className="is-required">Product</span>
                        <span className="is-required">Qty</span>
                        <span className="is-required">Cost ($)</span>
                        <span>Discount %</span>
                        <span>Retail ($)</span>
                        <span>Total ($)</span>
                        <span>Remark</span>
                        <span style={{ textAlign: "center" }}>Action</span>
                      </div>

                      {fields.map(({ key, name, ...restField }) => {
                        const rowItem = watchedItems[name] || {};
                        const rowQty = Number(rowItem.qty) || 0;
                        const rowCost = Number(rowItem.cost) || 0;
                        const rowDiscount = Number(rowItem.discount) || 0;
                        const rowTotal = Number(
                          (rowQty * rowCost * (1 - rowDiscount / 100)).toFixed(2)
                        );

                        return (
                          <div className="purchase-product-item-row" key={key}>
                            <Form.Item
                              {...restField}
                              name={[name, "product_id"]}
                              rules={[{ required: true, message: "Select product" }]}
                            >
                              <Select
                                showSearch
                                loading={loading}
                                optionFilterProp="label"
                                placeholder="Select product"
                                options={products.map((product) => ({
                                  label: product.name,
                                  value: Number(product.id),
                                }))}
                              />
                            </Form.Item>

                            <Form.Item
                              {...restField}
                              name={[name, "qty"]}
                              rules={[{ required: true, message: "Required" }]}
                            >
                              <InputNumber
                                min={1}
                                precision={0}
                                style={{ width: "100%" }}
                              />
                            </Form.Item>

                            <Form.Item
                              {...restField}
                              name={[name, "cost"]}
                              rules={[{ required: true, message: "Required" }]}
                            >
                              <InputNumber
                                min={0}
                                precision={2}
                                prefix="$"
                                style={{ width: "100%" }}
                              />
                            </Form.Item>

                            <Form.Item {...restField} name={[name, "discount"]}>
                              <InputNumber
                                min={0}
                                max={100}
                                precision={2}
                                suffix="%"
                                style={{ width: "100%" }}
                              />
                            </Form.Item>

                            <Form.Item {...restField} name={[name, "retail_price"]}>
                              <InputNumber
                                min={0}
                                precision={2}
                                prefix="$"
                                style={{ width: "100%" }}
                              />
                            </Form.Item>

                            <span className="purchase-product-row-total">
                              {formatAmount(rowTotal)}
                            </span>

                            <Form.Item {...restField} name={[name, "remark"]}>
                              <Input placeholder="Note..." />
                            </Form.Item>

                            <div style={{ display: "flex", justifyContent: "center" }}>
                              <Button
                                className="purchase-product-row-delete"
                                icon={<MdDeleteOutline />}
                                aria-label="Remove product row"
                                disabled={fields.length === 1}
                                onClick={() => actions.remove(name)}
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    <Button
                      type="dashed"
                      block
                      className="purchase-product-add-button"
                      icon={<MdAdd />}
                      onClick={() =>
                        actions.add({
                          product_id: null,
                          qty: 1,
                          cost: 0,
                          discount: 0,
                          retail_price: 0,
                          remark: "",
                          status: form.getFieldValue("status") || "Peding",
                        })
                      }
                    >
                      Add Product
                    </Button>
                  </>
                )}
              </Form.List>

              <div className="purchase-product-totals" aria-live="polite">
                <div className="purchase-product-total-box">
                  <span className="purchase-product-total-icon is-blue" aria-hidden="true">
                    <MdInventory2 />
                  </span>
                  <div>
                    <span className="purchase-product-total-label">Product Amount</span>
                    <strong className="purchase-product-total-value">
                      {formatAmount(productAmount)}
                    </strong>
                  </div>
                </div>

                <div className="purchase-product-total-box">
                  <span className="purchase-product-total-icon is-purple" aria-hidden="true">
                    <MdLocalShipping />
                  </span>
                  <div>
                    <span className="purchase-product-total-label">Shipping Cost</span>
                    <strong className="purchase-product-total-value">
                      {formatAmount(shippingAmount)}
                    </strong>
                  </div>
                </div>

                <div className="purchase-product-total-box is-grand">
                  <div>
                    <span className="purchase-product-total-label">Grand Total</span>
                    <strong className="purchase-product-total-value">
                      {formatAmount(totalAmount)}
                    </strong>
                  </div>
                </div>
              </div>
            </section>
          </div>
        </div>
      </Form>
    </MainPage>
  );
}

export default PurchaseProductPage;
