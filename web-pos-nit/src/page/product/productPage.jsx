import { useEffect, useMemo, useState } from "react";
import {
  Button,
  Col,
  Form,
  Input,
  InputNumber,
  message,
  Modal,
  Pagination,
  Popover,
  Row,
  Select,
  Space,
  Upload,
} from "antd";
import { SearchOutlined } from "@ant-design/icons";
import * as XLSX from "xlsx";
import { saveAs } from "file-saver";
import { jsPDF } from "jspdf";
import { autoTable } from "jspdf-autotable";
import {
  MdAdd,
  MdDelete,
  MdEdit,
  MdFilterList,
  MdInventory2,
  MdMonetizationOn,
  MdPictureAsPdf,
  MdTableChart,
  MdVisibility,
  MdWarehouse,
  MdWarningAmber,
} from "react-icons/md";
import MainPage from "../../component/layout/MainPage";
import { configStore } from "../../store/configStore";
import { request } from "../../util/helper";
import "./productPage.css";

const fetchProducts = async () => {
  const res = await request("product", "get");
  if (res === false || res?.error) {
    message.error(res?.error || "Could not load products.");
    return null;
  }
  return Array.isArray(res?.list) ? res.list : null;
};

const formatPrice = (value) => {
  if (value === null || value === undefined || value === "") return "-";
  const price = Number(value);
  return Number.isFinite(price) && price >= 0
    ? `$${price.toLocaleString("en-US", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      })}`
    : "-";
};

const formatDiscount = (value) => {
  if (value === null || value === undefined || value === "") return "-";
  const discount = Number(value);
  if (!Number.isFinite(discount) || discount < 0) return "-";
  return `${discount > 0 ? "-" : ""}${discount.toFixed(2)}%`;
};

function ProductSparkline({ values }) {
  const series = values.length > 1 ? values : [0, ...values, 1];
  const min = Math.min(...series, 0);
  const max = Math.max(...series, 1);
  const span = max - min || 1;
  const path = series
    .map((value, index) => {
      const x = 3 + (index / (series.length - 1)) * 66;
      const y = 25 - ((value - min) / span) * 19;
      return `${index ? "L" : "M"}${x},${y}`;
    })
    .join(" ");

  return (
    <svg className="product-overview-sparkline" viewBox="0 0 72 30" aria-hidden="true">
      <path
        d={path}
        fill="none"
        stroke="rgba(255,255,255,0.9)"
        strokeWidth="2.1"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function ProductPage() {
  const [form] = Form.useForm();
  const config = configStore((state) => state.config);
  const baseUrl = configStore((state) => state.baseUrl);
  const setConfig = configStore((state) => state.setConfig);

  const [list, setList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(12);
  const [searchText, setSearchText] = useState("");
  const [selectedCategoryId, setSelectedCategoryId] = useState(null);
  const [selectedBrand, setSelectedBrand] = useState(null);
  const [appliedFilters, setAppliedFilters] = useState({
    searchText: "",
    categoryId: null,
    brand: null,
  });

  const [visible, setVisible] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [viewingProduct, setViewingProduct] = useState(null);

  useEffect(() => {
    let active = true;

    Promise.all([fetchProducts(), request("config", "get")]).then(
      ([products, configResponse]) => {
        if (!active) return;
        if (products) setList(products);
        setLoading(false);
        if (configResponse && !configResponse.error) {
          setConfig(configResponse);
        }
      }
    );

    return () => {
      active = false;
    };
  }, [setConfig]);

  useEffect(() => {
    window.dispatchEvent(
      new CustomEvent("product_inventory_count_updated", { detail: list.length })
    );
  }, [list.length]);

  const closeModal = () => {
    form.resetFields();
    setEditingId(null);
    setVisible(false);
  };

  const openNewModal = async () => {
    form.resetFields();
    setEditingId(null);
    form.setFieldsValue({
      status: 1,
      qty: 0,
      price: 0,
      discount: 0,
      brand: "",
      barcode: "",
    });
    setVisible(true);

    const response = await request("new_barcode", "get");
    if (response && !response.error && response.barcode) {
      form.setFieldValue("barcode", response.barcode);
    } else {
      message.error(response?.error || "Could not generate barcode.");
    }
  };

  const getImageUrl = (image) =>
    /^https?:\/\//i.test(image)
      ? image
      : `${baseUrl.replace(/\/api\/?$/, "")}${image}`;

  const editProduct = (product) => {
    setEditingId(product.id);
    form.setFieldsValue({
      category_id: product.category_id,
      barcode: product.barcode || "",
      name: product.name,
      brand: product.brand || "",
      Description: product.Description,
      warranty: product.warranty || "",
      qty: product.qty,
      price: product.price,
      discount: product.discount,
      status: product.status,
      main_image: product.image
        ? [
            {
              uid: `main-${product.id}`,
              name: product.image.split("/").pop(),
              status: "done",
              url: getImageUrl(product.image),
            },
          ]
        : [],
      additional_images: (product.images || []).map((image, index) => ({
        uid: `additional-${product.id}-${index}`,
        name: image.split("/").pop(),
        status: "done",
        url: getImageUrl(image),
        storedUrl: image,
      })),
    });
    setVisible(true);
  };

  const saveProduct = async (values) => {
    const isEditing = editingId !== null;
    setLoading(true);
    const payload = new FormData();
    const fields = {
      Id: editingId,
      category_id: values.category_id,
      name: values.name?.trim(),
      brand: values.brand?.trim(),
      Description: values.Description?.trim() || "",
      warranty: values.warranty?.trim() || "",
      qty: values.qty ?? 0,
      price: values.price ?? 0,
      discount: values.discount ?? 0,
      status: values.status ?? 1,
    };
    Object.entries(fields).forEach(([key, value]) => {
      if (value !== null && value !== undefined) {
        payload.append(key, String(value));
      }
    });
    const mainImage = values.main_image?.[0]?.originFileObj;
    if (mainImage) payload.append("main_image", mainImage);
    if (isEditing && !mainImage && !values.main_image?.length) {
      payload.append("remove_main_image", "1");
    }
    if (isEditing) {
      payload.append("update_additional_images", "1");
    }
    (values.additional_images || []).forEach((file) => {
      if (!file.originFileObj && (file.storedUrl || file.url)) {
        payload.append("existing_additional_images", file.storedUrl || file.url);
      }
    });
    (values.additional_images || []).forEach((file) => {
      if (file.originFileObj) {
        payload.append("additional_images", file.originFileObj);
      }
    });

    const res = await request("product", isEditing ? "put" : "post", payload);
    if (!res || res === false || res.error) {
      message.error(res?.error || "Could not save product.");
      setLoading(false);
      return;
    }

    const products = await fetchProducts();
    if (products) setList(products);
    closeModal();
    setLoading(false);
    message.success(
      isEditing ? "Product updated successfully." : "Product created successfully."
    );
  };

  const deleteProduct = (product) => {
    Modal.confirm({
      rootClassName: "product-delete-confirm",
      title: "Delete product?",
      content: (
        <>
          Are you sure you want to delete "<strong>{product.name}</strong>"?
        </>
      ),
      okText: "Delete",
      cancelText: "Cancel",
      okButtonProps: {
        danger: true,
        className: "product-delete-confirm-ok",
      },
      cancelButtonProps: { className: "product-delete-confirm-cancel" },
      onOk: async () => {
        const res = await request("product", "delete", { Id: product.id });
        if (!res || res === false || res.error) {
          message.error(res?.error || "Could not delete product.");
          return;
        }
        const products = await fetchProducts();
        if (products) {
          setList(products);
          setCurrentPage((page) =>
            Math.min(page, Math.max(1, Math.ceil(products.length / pageSize)))
          );
        }
        if (viewingProduct?.id === product.id) {
          setViewingProduct(null);
        }
        message.success("Product deleted successfully.");
      },
    });
  };

  const term = appliedFilters.searchText.trim().toLowerCase();
  const filteredProducts = list.filter((product) => {
    const matchesSearch =
      !term ||
      [
        product.name,
        product.barcode,
        product.brand,
        product.Description,
        product.category_name,
        product.status === 1 ? "Active" : "Inactive",
      ].some((value) => String(value ?? "").toLowerCase().includes(term));
    const matchesCategory =
      appliedFilters.categoryId === null ||
      Number(product.category_id) === appliedFilters.categoryId;
    const matchesBrand =
      !appliedFilters.brand ||
      String(product.brand ?? "").toLowerCase() ===
        appliedFilters.brand.toLowerCase();
    return matchesSearch && matchesCategory && matchesBrand;
  });

  const applyFilters = () => {
    setAppliedFilters({
      searchText,
      categoryId: selectedCategoryId,
      brand: selectedBrand,
    });
    setCurrentPage(1);
  };

  const exportToExcel = () => {
    if (!filteredProducts.length) {
      message.warning("No products to export.");
      return;
    }

    const data = filteredProducts.map((product, index) => ({
      "No.": index + 1,
      Name: product.name || "",
      Barcode: product.barcode || "",
      Category: product.category_name || "",
      Brand: product.brand || "",
      Quantity: Number(product.qty) || 0,
      Price: Number(product.price) || 0,
      "Discount (%)": Number(product.discount) || 0,
      Warranty: product.warranty || "",
      Status: product.status === 1 ? "Active" : "Inactive",
    }));
    const worksheet = XLSX.utils.json_to_sheet(data);
    worksheet["!cols"] = [
      { wch: 7 }, { wch: 28 }, { wch: 18 }, { wch: 20 }, { wch: 18 },
      { wch: 12 }, { wch: 14 }, { wch: 14 }, { wch: 18 }, { wch: 12 },
    ];
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "Products");
    const buffer = XLSX.write(workbook, { bookType: "xlsx", type: "array" });
    saveAs(
      new Blob([buffer], {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      }),
      "Products.xlsx"
    );
    message.success("Products Excel exported successfully.");
  };

  const exportToPdf = () => {
    if (!filteredProducts.length) {
      message.warning("No products to export.");
      return;
    }

    const doc = new jsPDF({ orientation: "landscape", unit: "pt", format: "a4" });
    doc.setFontSize(16);
    doc.text("Product Inventory", 40, 40);
    doc.setFontSize(9);
    doc.text(`Exported: ${new Date().toLocaleString()}`, 40, 56);
    autoTable(doc, {
      startY: 72,
      head: [[
        "No.", "Product", "Barcode", "Category", "Brand", "Qty",
        "Price", "Discount", "Warranty", "Status",
      ]],
      body: filteredProducts.map((product, index) => [
        index + 1,
        product.name || "—",
        product.barcode || "—",
        product.category_name || "—",
        product.brand || "—",
        Number(product.qty) || 0,
        formatPrice(product.price),
        formatDiscount(product.discount),
        product.warranty || "—",
        product.status === 1 ? "Active" : "Inactive",
      ]),
      styles: { fontSize: 8.5, cellPadding: 5, overflow: "linebreak" },
      headStyles: { fillColor: [16, 185, 129], textColor: 255 },
      alternateRowStyles: { fillColor: [248, 250, 252] },
      margin: { left: 40, right: 40 },
    });
    doc.save("Products.pdf");
    message.success("Products PDF exported successfully.");
  };

  const activeCount = list.filter((p) => Number(p.status) === 1).length;
  const lowStockCount = list.filter((product) => Number(product.qty ?? 0) <= 5).length;
  const totalQuantity = list.reduce((total, product) => total + (Number(product.qty) || 0), 0);
  const assetValue = list.reduce(
    (total, product) => total + (Number(product.price) || 0) * (Number(product.qty) || 0),
    0
  );

  const sparkMetrics = useMemo(() => {
    const sample = list.slice(0, 6).reverse();
    const countCurve = sample.map((_, idx) => idx + 1);
    const qtyCurve = sample.map((p) => Number(p.qty) || 0);
    const lowCurve = sample.map((p) => (Number(p.qty ?? 0) <= 5 ? 1 : 0));
    const valueCurve = sample.map(
      (p) => (Number(p.price) || 0) * Math.max(1, Number(p.qty) || 0)
    );
    return { countCurve, qtyCurve, lowCurve, valueCurve };
  }, [list]);

  const visibleProducts = filteredProducts.slice(
    (currentPage - 1) * pageSize,
    currentPage * pageSize
  );

  return (
    <MainPage loading={loading}>
      <div className="product-page-shell">
        <header className="product-page-header">
          <div className="product-page-title-group">
            <h1 className="product-page-title">Product Inventory</h1>
            <span className="product-hub-pill">
              Total: {list.length.toLocaleString()} Products •{" "}
              {activeCount === list.length ? "Active Stock" : `${activeCount} Active`}
            </span>
          </div>
        </header>

        <section className="product-overview" aria-label="Product inventory overview">
          <article className="product-overview-card product-overview-card--blue">
            <div className="product-overview-top">
              <span className="product-overview-label">Total Products</span>
              <span className="product-overview-icon">
                <MdInventory2 />
              </span>
            </div>
            <div className="product-overview-bottom">
              <div className="product-overview-values">
                <strong>{list.length.toLocaleString()}</strong>
                <small>In catalog</small>
              </div>
              <ProductSparkline values={sparkMetrics.countCurve} />
            </div>
          </article>

          <article className="product-overview-card product-overview-card--green">
            <div className="product-overview-top">
              <span className="product-overview-label">Stock Quantity</span>
              <span className="product-overview-icon">
                <MdWarehouse />
              </span>
            </div>
            <div className="product-overview-bottom">
              <div className="product-overview-values">
                <strong>{totalQuantity.toLocaleString()} Units</strong>
                <small>Total Inventory</small>
              </div>
              <ProductSparkline values={sparkMetrics.qtyCurve} />
            </div>
          </article>

          <article className="product-overview-card product-overview-card--amber">
            <div className="product-overview-top">
              <span className="product-overview-label">Low Stock Alerts</span>
              <span className="product-overview-icon">
                <MdWarningAmber />
              </span>
            </div>
            <div className="product-overview-bottom">
              <div className="product-overview-values">
                <strong>{lowStockCount} Products</strong>
                <small>Requires reorder</small>
              </div>
              <ProductSparkline values={sparkMetrics.lowCurve} />
            </div>
          </article>

          <article className="product-overview-card product-overview-card--purple">
            <div className="product-overview-top">
              <span className="product-overview-label">Total Asset Value</span>
              <span className="product-overview-icon">
                <MdMonetizationOn />
              </span>
            </div>
            <div className="product-overview-bottom">
              <div className="product-overview-values">
                <strong>{formatPrice(assetValue)}</strong>
                <small>Retail valuation</small>
              </div>
              <ProductSparkline values={sparkMetrics.valueCurve} />
            </div>
          </article>
        </section>

        <div className="product-filter-toolbar">
          <Input
            allowClear
            prefix={<SearchOutlined className="product-search-icon" />}
            placeholder="Search products by name, SKU, barcode, brand..."
            value={searchText}
            onChange={(event) => {
              const val = event.target.value;
              setSearchText(val);
              if (!val) {
                setAppliedFilters((prev) => ({ ...prev, searchText: "" }));
                setCurrentPage(1);
              }
            }}
            onPressEnter={applyFilters}
            className="product-page-search"
          />
          <Select
            allowClear
            placeholder="Category: All"
            value={selectedCategoryId}
            onChange={(id) => {
              const next = id ?? null;
              setSelectedCategoryId(next);
              setAppliedFilters((prev) => ({ ...prev, categoryId: next }));
              setCurrentPage(1);
            }}
            className="product-page-filter"
            classNames={{ popup: { root: "product-page-select-dropdown" } }}
            popupMatchSelectWidth={220}
            options={(config.category || []).map((item) => ({
              label: item.name,
              value: Number(item.id),
            }))}
          />
          <Select
            allowClear
            placeholder="Brand: All"
            value={selectedBrand}
            onChange={(brand) => {
              const next = brand ?? null;
              setSelectedBrand(next);
              setAppliedFilters((prev) => ({ ...prev, brand: next }));
              setCurrentPage(1);
            }}
            className="product-page-filter"
            classNames={{ popup: { root: "product-page-select-dropdown" } }}
            options={(config.brand || []).map((item) => ({
              label: item.name,
              value: item.name,
            }))}
          />
          <Button
            className="product-primary-button"
            type="primary"
            icon={<MdFilterList />}
            onClick={applyFilters}
          >
            Filter
          </Button>
          <Button
            className="product-export-button"
            icon={<MdTableChart className="product-excel-icon" />}
            onClick={exportToExcel}
          >
            Export Excel
          </Button>
          <Button
            className="product-export-button"
            icon={<MdPictureAsPdf className="product-pdf-icon" />}
            onClick={exportToPdf}
          >
            Export PDF
          </Button>
          <Button
            className="product-primary-button product-page-new"
            type="primary"
            icon={<MdAdd />}
            onClick={openNewModal}
          >
            Add New Product
          </Button>
        </div>

        <Modal
          open={visible}
          forceRender
          title={editingId ? "Edit Product" : "New Product"}
          footer={null}
          onCancel={closeModal}
          width={640}
        >
          <Form
            form={form}
            layout="vertical"
            onFinish={saveProduct}
            initialValues={{ status: 1, qty: 0, price: 0, discount: 0 }}
          >
            <Row gutter={16}>
              <Col xs={24} sm={12}>
                <Form.Item
                  name="name"
                  label="Product Name"
                  rules={[{ required: true, message: "Please enter a product name." }]}
                >
                  <Input placeholder="Product name" />
                </Form.Item>
              </Col>
              <Col xs={24} sm={12}>
                <Form.Item
                  name="category_id"
                  label="Category"
                  rules={[{ required: true, message: "Please select a category." }]}
                >
                  <Select
                    placeholder="Select category"
                    options={(config.category || []).map((item) => ({
                      label: item.name,
                      value: Number(item.id),
                    }))}
                  />
                </Form.Item>
              </Col>
              <Col xs={24} sm={12}>
                <Form.Item
                  name="brand"
                  label="Brand"
                  rules={[{ required: true, message: "Please select or enter a brand." }]}
                >
                  <Select
                    placeholder="Select brand"
                    options={(config.brand || []).map((item) => ({
                      label: item.name,
                      value: item.name,
                    }))}
                  />
                </Form.Item>
              </Col>
              <Col xs={24} sm={12}>
                <Form.Item name="barcode" label="Barcode">
                  <Input disabled placeholder="Generated when product is saved" />
                </Form.Item>
              </Col>
              <Col xs={24} sm={12}>
                <Form.Item name="price" label="Price">
                  <InputNumber
                    min={0}
                    precision={2}
                    placeholder="Price"
                    style={{ width: "100%" }}
                  />
                </Form.Item>
              </Col>
              <Col xs={24} sm={12}>
                <Form.Item name="qty" label="Quantity">
                  <InputNumber
                    min={0}
                    precision={0}
                    placeholder="Quantity"
                    style={{ width: "100%" }}
                  />
                </Form.Item>
              </Col>
              <Col xs={24} sm={12}>
                <Form.Item name="status" label="Status">
                  <Select
                    placeholder="Select status"
                    options={[
                      { label: "Active", value: 1 },
                      { label: "Inactive", value: 0 },
                    ]}
                  />
                </Form.Item>
              </Col>
              <Col xs={24} sm={12}>
                <Form.Item name="discount" label="Discount">
                  <InputNumber
                    min={0}
                    precision={2}
                    placeholder="Discount"
                    style={{ width: "100%" }}
                  />
                </Form.Item>
              </Col>
              <Col xs={24} sm={12}>
                <Form.Item name="Description" label="Description">
                  <Input.TextArea rows={2} placeholder="Description" />
                </Form.Item>
              </Col>
              <Col xs={24} sm={12}>
                <Form.Item name="warranty" label="Warranty">
                  <Input maxLength={255} placeholder="e.g. 1 Year" />
                </Form.Item>
              </Col>
              <Col span={24}>
                <Form.Item
                  name="main_image"
                  label="Image"
                  valuePropName="fileList"
                  getValueFromEvent={(event) => event?.fileList || []}
                >
                  <Upload
                    listType="picture-card"
                    maxCount={1}
                    accept="image/jpeg,image/png,image/webp,image/gif"
                    beforeUpload={(file) => {
                      if (file.size > 5 * 1024 * 1024) {
                        message.error("Image must be 5 MB or smaller.");
                        return Upload.LIST_IGNORE;
                      }
                      return false;
                    }}
                  >
                    <div>+ Upload</div>
                  </Upload>
                </Form.Item>
              </Col>
              <Col span={24}>
                <Form.Item
                  name="additional_images"
                  label="Image (Optional)"
                  valuePropName="fileList"
                  getValueFromEvent={(event) => event?.fileList || []}
                >
                  <Upload
                    listType="picture-card"
                    multiple
                    maxCount={5}
                    accept="image/jpeg,image/png,image/webp,image/gif"
                    beforeUpload={(file) => {
                      if (file.size > 5 * 1024 * 1024) {
                        message.error("Each image must be 5 MB or smaller.");
                        return Upload.LIST_IGNORE;
                      }
                      return false;
                    }}
                  >
                    <div>+ Upload</div>
                  </Upload>
                </Form.Item>
              </Col>
            </Row>

            <Space>
              <Button onClick={closeModal}>Cancel</Button>
              <Button
                className="product-primary-button"
                type="primary"
                htmlType="submit"
                loading={loading}
              >
                {editingId ? "Update" : "Save"}
              </Button>
            </Space>
          </Form>
        </Modal>

        <Modal
          open={Boolean(viewingProduct)}
          title="Product Details"
          onCancel={() => setViewingProduct(null)}
          footer={[
            <Button key="close" onClick={() => setViewingProduct(null)}>
              Close
            </Button>,
            viewingProduct && (
              <Button
                key="edit"
                className="product-primary-button"
                type="primary"
                onClick={() => {
                  const target = viewingProduct;
                  setViewingProduct(null);
                  editProduct(target);
                }}
              >
                Edit Product
              </Button>
            ),
          ]}
          width={580}
        >
          {viewingProduct && (() => {
            const vpPrice = Number(viewingProduct.price);
            const vpDiscount = Number(viewingProduct.discount);
            const vpHasDiscount =
              Number.isFinite(vpDiscount) && vpDiscount > 0 && vpDiscount <= 100;
            const vpFinalPrice = vpHasDiscount
              ? vpPrice - (vpPrice * vpDiscount) / 100
              : vpPrice;
            const vpImage = viewingProduct.image ? getImageUrl(viewingProduct.image) : null;

            return (
              <div>
                <div className="product-view-hero">
                  <div className="product-view-thumb">
                    {vpImage ? (
                      <img src={vpImage} alt={viewingProduct.name || "Product"} />
                    ) : (
                      <MdInventory2 size={34} color="#94a3b8" />
                    )}
                  </div>
                  <div>
                    <div className="product-sku-code" style={{ marginBottom: 4 }}>
                      {viewingProduct.barcode || `#${viewingProduct.id}`}
                    </div>
                    <h3 style={{ margin: "0 0 4px", fontSize: 18, fontWeight: 700, color: "#0f172a" }}>
                      {viewingProduct.name}
                    </h3>
                    <div style={{ color: "#64748b", fontSize: 13 }}>
                      {viewingProduct.category_name || "No Category"} •{" "}
                      {viewingProduct.brand || "No Brand"}
                    </div>
                  </div>
                </div>

                <div className="product-view-grid">
                  <div className="product-view-item">
                    <div className="product-view-item-label">Selling Price</div>
                    <div className="product-view-item-val" style={{ color: "#059669" }}>
                      {formatPrice(vpFinalPrice)}{" "}
                      {vpHasDiscount && (
                        <del style={{ color: "#94a3b8", fontSize: 12, marginLeft: 4 }}>
                          {formatPrice(vpPrice)}
                        </del>
                      )}
                    </div>
                  </div>
                  <div className="product-view-item">
                    <div className="product-view-item-label">Discount</div>
                    <div className="product-view-item-val">
                      {vpHasDiscount ? `${vpDiscount.toFixed(2)}%` : "None"}
                    </div>
                  </div>
                  <div className="product-view-item">
                    <div className="product-view-item-label">Stock Quantity</div>
                    <div className="product-view-item-val">
                      {Number(viewingProduct.qty ?? 0)} Units
                    </div>
                  </div>
                  <div className="product-view-item">
                    <div className="product-view-item-label">Warranty</div>
                    <div className="product-view-item-val">
                      {viewingProduct.warranty || "—"}
                    </div>
                  </div>
                  <div className="product-view-item">
                    <div className="product-view-item-label">Status</div>
                    <div className="product-view-item-val">
                      {viewingProduct.status === 1 ? "Active" : "Inactive"}
                    </div>
                  </div>
                  <div className="product-view-item">
                    <div className="product-view-item-label">Barcode / SKU</div>
                    <div className="product-view-item-val">
                      {viewingProduct.barcode || "—"}
                    </div>
                  </div>
                  <div className="product-view-item product-view-item--full">
                    <div className="product-view-item-label">Description</div>
                    <div className="product-view-item-val">
                      {viewingProduct.Description || "No description provided."}
                    </div>
                  </div>
                  {Array.isArray(viewingProduct.images) && viewingProduct.images.length > 0 && (
                    <div className="product-view-item product-view-item--full">
                      <div className="product-view-item-label">Additional Images</div>
                      <div className="product-view-gallery">
                        {viewingProduct.images.map((img, i) => (
                          <img key={i} src={getImageUrl(img)} alt={`Extra ${i + 1}`} />
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            );
          })()}
        </Modal>

        {loading ? (
          <div className="product-grid-loading" role="status">
            Loading products...
          </div>
        ) : visibleProducts.length ? (
          <>
            <section className="product-card-grid" aria-label="Products">
              {visibleProducts.map((product) => {
                const quantity = Number(product.qty ?? 0);
                const price = Number(product.price);
                const discount = Number(product.discount);
                const hasDiscount =
                  Number.isFinite(discount) && discount > 0 && discount <= 100;
                const finalPrice = hasDiscount
                  ? price - (price * discount) / 100
                  : price;
                const imageUrl = product.image ? getImageUrl(product.image) : null;
                const preview = imageUrl ? (
                  <div className="product-image-preview">
                    <div className="product-image-preview-frame">
                      <img src={imageUrl} alt={product.name || "Product"} />
                    </div>
                    <div className="product-image-preview-details">
                      <strong>{product.name || "Unnamed product"}</strong>
                      {product.barcode && <span>Barcode: {product.barcode}</span>}
                      <span>
                        {hasDiscount ? (
                          <>
                            <del>{formatPrice(price)}</del> <b>{formatPrice(finalPrice)}</b>
                          </>
                        ) : (
                          <b>{formatPrice(price)}</b>
                        )}
                      </span>
                    </div>
                  </div>
                ) : null;

                return (
                  <article className="product-card" key={product.id}>
                    <div className="product-card-main">
                      {imageUrl ? (
                        <Popover
                          placement="right"
                          overlayClassName="product-image-popover"
                          mouseEnterDelay={0.15}
                          mouseLeaveDelay={0.1}
                          content={preview}
                        >
                          <button
                            type="button"
                            className="product-card-image"
                            aria-label={`Preview ${product.name || "product"} image`}
                            onClick={() => setViewingProduct(product)}
                          >
                            <img src={imageUrl} alt="" />
                          </button>
                        </Popover>
                      ) : (
                        <div
                          className="product-card-image product-card-image--empty"
                          aria-hidden="true"
                        >
                          <MdInventory2 />
                        </div>
                      )}

                      <div className="product-card-details">
                        <div className="product-card-meta">
                          <span className="product-sku-code">
                            {product.barcode || `#${product.id}`}
                          </span>
                          <span
                            className={`product-stock-chip${quantity <= 5 ? " is-low" : ""}`}
                          >
                            {quantity <= 5 ? `Low: ${quantity}` : `Qty: ${quantity}`}
                          </span>
                        </div>
                        <h2 title={product.name}>{product.name || "Unnamed product"}</h2>
                        <p>
                          {product.brand || "No brand"}
                          {product.warranty ? ` • Warranty: ${product.warranty}` : ""}
                        </p>
                      </div>
                    </div>

                    <div className="product-card-categories">
                      <span>
                        Category: <b>{product.category_name || "—"}</b>
                      </span>
                      <span>
                        Brand: <b>{product.brand || "—"}</b>
                      </span>
                      <span
                        className={`product-status-chip${
                          product.status === 1 ? "" : " is-inactive"
                        }`}
                      >
                        {product.status === 1 ? "Active" : "Inactive"}
                      </span>
                    </div>

                    <div className="product-card-footer">
                      <div className="product-price">
                        {hasDiscount && <del>{formatPrice(price)}</del>}
                        <strong>{formatPrice(finalPrice)}</strong>
                      </div>
                      <Space size={6}>
                        <Button
                          aria-label={`View ${product.name}`}
                          className="product-card-action product-card-action--view"
                          icon={<MdVisibility />}
                          onClick={() => setViewingProduct(product)}
                        />
                        <Button
                          aria-label={`Edit ${product.name}`}
                          className="product-card-action product-card-action--edit"
                          icon={<MdEdit />}
                          onClick={() => editProduct(product)}
                        />
                        <Button
                          aria-label={`Delete ${product.name}`}
                          className="product-card-action product-card-action--delete"
                          icon={<MdDelete />}
                          onClick={() => deleteProduct(product)}
                        />
                      </Space>
                    </div>
                  </article>
                );
              })}
            </section>

            <div className="product-list-footer">
              <span>
                Showing {filteredProducts.length ? (currentPage - 1) * pageSize + 1 : 0}–
                {Math.min(currentPage * pageSize, filteredProducts.length)} of{" "}
                {filteredProducts.length} products • Grid View
              </span>
              <Pagination
                current={currentPage}
                pageSize={pageSize}
                total={filteredProducts.length}
                showSizeChanger
                pageSizeOptions={["6", "8", "12", "24"]}
                onChange={(page, size) => {
                  setCurrentPage(page);
                  if (size !== pageSize) {
                    setPageSize(size);
                    setCurrentPage(1);
                  }
                }}
              />
            </div>
          </>
        ) : (
          <div className="product-empty-state">
            <strong>No products found</strong>
            <span>Adjust your search or filters to see matching products.</span>
          </div>
        )}
      </div>
    </MainPage>
  );
}

export default ProductPage;
