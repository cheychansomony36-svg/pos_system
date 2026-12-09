import { useEffect, useState } from "react";
import {
  Button,
  Form,
  Input,
  InputNumber,
  message,
  Modal,
  Popover,
  Row,
  Select,
  Space,
  Table,
  Tag,
  Upload,
  Col,
} from "antd";
import { MdAdd, MdDelete, MdEdit } from "react-icons/md";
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
  return Number.isFinite(price) && price >= 0 ? `$${price.toFixed(2)}` : "-";
};

const formatDiscount = (value) => {
  if (value === null || value === undefined || value === "") return "-";
  const discount = Number(value);
  if (!Number.isFinite(discount) || discount < 0) return "-";
  return `${discount > 0 ? "-" : ""}${discount.toFixed(2)}%`;
};

function ProductPage() {
  const [form] = Form.useForm();
  const config = configStore((state) => state.config);
  const baseUrl = configStore((state) => state.baseUrl);
  const setConfig = configStore((state) => state.setConfig);
  const [list, setList] = useState([]);
  const [loading, setLoading] = useState(true);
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
        if (products) setList(products);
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
  };

  return (
    <MainPage>
      <div className="page-sticky-toolbar product-page-header">
        <div className="product-page-heading">
          <h1 className="product-page-title">Product</h1>
          <p className="product-page-summary">
            Total: {list.length} {list.length === 1 ? "Product" : "Products"}
          </p>
        </div>
        <div className="product-page-controls">
          <Input.Search
            allowClear
            placeholder="Search"
            value={searchText}
            onChange={(event) => setSearchText(event.target.value)}
            onSearch={applyFilters}
            className="product-page-search"
          />
          <Select
            allowClear
            placeholder="Category"
            value={selectedCategoryId}
            onChange={(id) => setSelectedCategoryId(id ?? null)}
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
            placeholder="Brand"
            value={selectedBrand}
            onChange={(brand) => setSelectedBrand(brand ?? null)}
            className="product-page-filter"
            classNames={{ popup: { root: "product-page-select-dropdown" } }}
            options={(config.brand || []).map((item) => ({
              label: item.name,
              value: item.name,
            }))}
          />
          <Button className="product-primary-button" type="primary" onClick={applyFilters}>
            Filter
          </Button>
        </div>
        <Button className="product-primary-button product-page-new" type="primary" icon={<MdAdd />} onClick={openNewModal}>
          New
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
            <Button className="product-primary-button" type="primary" htmlType="submit" loading={loading}>
              {editingId ? "Update" : "Save"}
            </Button>
          </Space>
        </Form>
      </Modal>

      <Table
        className="product-table"
        dataSource={filteredProducts}
        loading={loading}
        rowKey="id"
        scroll={{ x: 700 }}
        bordered
        columns={[
          // {
          //   key: "no",
          //   title: "No",
          //   width: 70,
          //   align: "center",
          //   render: (_, __, index) => index + 1,
          // },
          { key: "name",
            title: "Name",
            dataIndex: "name" },
          { key: "barcode",
            title: "Barcode", 
            dataIndex: "barcode" },
          {
            key: "description",
            title: "Description",
            dataIndex: "Description",
            render: (description) => description || "-",
          },
          {
            key: "warranty",
            title: "Warranty",
            dataIndex: "warranty",
            render: (warranty) => warranty?.trim() || "-",
          },
          {
            key: "category_name",
            title: "Category",
            dataIndex: "category_name",
          },
          {
            key: "brand",
            title: "Brand",
            dataIndex: "brand",
          },
           {
            key: "qty",
            title: "Quantity",
            dataIndex: "qty",
             render: (qty) => {
               const quantity = Number(qty ?? 0);
               return quantity <= 5 ? (
                 <Tag className="product-low-stock">Low: {quantity}</Tag>
               ) : (
                 <span>{quantity}</span>
               );
             },
          },
          {
            key: "price",
            title: "Price",
            dataIndex: "price",
            render: formatPrice,
          },
          {
            key: "discount",
            title: "Discount",
            dataIndex: "discount",
            render: formatDiscount,
          },
          {
            key: "status",
            title: "Status",
            dataIndex: "status",
            render: (status) =>
              status === 1 ? (
                <Tag color="green">Active</Tag>
              ) : (
                <Tag color="red">InActive</Tag>
              ),
          },
           {
            key: "image",
            title: "Image",
            dataIndex: "image",
             render: (value, product) => {
               if (!value) {
                 return <div className="product-thumbnail-empty" />;
               }

               const price = Number(product.price);
               const discount = Number(product.discount);
               const hasValidPrice = Number.isFinite(price) && price >= 0;
               const hasValidDiscount =
                 Number.isFinite(discount) && discount >= 0;
               const hasDiscount =
                 hasValidPrice &&
                 hasValidDiscount &&
                 discount > 0 &&
                 discount <= 100;
               const finalPrice = hasDiscount
                 ? price - (price * discount / 100)
                 : price;

               const preview = (
                 <div className="product-image-preview">
                   <div className="product-image-preview-frame">
                     <img
                       src={getImageUrl(value)}
                       alt={product.name || "Product"}
                     />
                   </div>
                   <div className="product-image-preview-details">
                     <strong>{product.name || "Unnamed product"}</strong>
                     {product.barcode && <span>Barcode: {product.barcode}</span>}
                     <span>
                       {hasDiscount ? (
                         <>
                           <del>${price.toFixed(2)}</del>{" "}
                           <b>${finalPrice.toFixed(2)}</b>
                         </>
                       ) : hasValidPrice ? (
                         <b>${price.toFixed(2)}</b>
                       ) : (
                         <span>Price unavailable</span>
                       )}
                     </span>
                   </div>
                 </div>
               );

               return (
                 <Popover
                   placement="right"
                   overlayClassName="product-image-popover"
                   mouseEnterDelay={0.15}
                   mouseLeaveDelay={0.1}
                   content={preview}
                 >
                   <button
                     type="button"
                     className="product-thumbnail"
                     aria-label={`Preview ${product.name || "product"} image`}
                   >
                     <img src={getImageUrl(value)} alt="" />
                   </button>
                 </Popover>
               );
             }
          },
          {
            key: "action",
            title: "Action",
            align: "center",
            width: 110,
            render: (_, product) => (
              <Space>
                <Button
                  className="product-edit-button"
                  type="primary"
                  icon={<MdEdit />}
                  onClick={() => editProduct(product)}
                />
                <Button
                  type="primary"
                  danger
                  icon={<MdDelete />}
                  onClick={() => deleteProduct(product)}
                />
              </Space>
            ),
          },
        ]}
      />
    </MainPage>
  );
}

export default ProductPage;
