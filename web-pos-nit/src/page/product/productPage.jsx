import { useEffect, useMemo, useRef, useState } from "react";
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
import { CheckOutlined, DownloadOutlined, DownOutlined, SearchOutlined } from "@ant-design/icons";
import * as XLSX from "xlsx";
import { saveAs } from "file-saver";
import { jsPDF } from "jspdf";
import { autoTable } from "jspdf-autotable";
import {
  MdAdd,
  MdApps,
  MdCable,
  MdCategory,
  MdClose,
  MdCloudUpload,
  MdDelete,
  MdDescription,
  MdDesktopWindows,
  MdEdit,
  MdFilterList,
  MdGamepad,
  MdHeadphones,
  MdInventory2,
  MdKeyboard,
  MdLabelOutline,
  MdLaptopMac,
  MdMemory,
  MdMonetizationOn,
  MdMonitor,
  MdMouse,
  MdPhotoCamera,
  MdPictureAsPdf,
  MdPrint,
  MdQrCodeScanner,
  MdRouter,
  MdSdStorage,
  MdSmartphone,
  MdSpeaker,
  MdStorage,
  MdStorefront,
  MdTableChart,
  MdTableView,
  MdTabletMac,
  MdUsb,
  MdVerifiedUser,
  MdViewInAr,
  MdVisibility,
  MdWarehouse,
  MdWarningAmber,
  MdWatch,
} from "react-icons/md";
import MainPage from "../../component/layout/MainPage";
import { configStore } from "../../store/configStore";
import { request } from "../../util/helper";
import "./productPage.css";

const CATEGORY_VISUAL_RULES = [
  [/external|hdd|hard\s*drive/i, MdStorage, "#3b82f6", "#2563eb", "#dbeafe", "#1d4ed8"],
  [/ssd|nvme|m\.2/i, MdSdStorage, "#fbbf24", "#d97706", "#fef3c7", "#b45309"],
  [/printer|print|scanner/i, MdPrint, "#a855f7", "#7c3aed", "#f3e8ff", "#7e22ce"],
  [/mouse/i, MdMouse, "#f43f5e", "#db2777", "#ffe4e6", "#be123c"],
  [/keyboard/i, MdKeyboard, "#06b6d4", "#0891b2", "#cffafe", "#0e7490"],
  [/monitor|display|screen/i, MdMonitor, "#6366f1", "#4f46e5", "#e0e7ff", "#4338ca"],
  [/laptop|notebook|macbook/i, MdLaptopMac, "#10b981", "#059669", "#dcfce7", "#047857"],
  [/computer|desktop|pc/i, MdDesktopWindows, "#f97316", "#ea580c", "#ffedd5", "#c2410c"],
  [/ram|memory|cpu|processor/i, MdMemory, "#ef4444", "#dc2626", "#fee2e2", "#b91c1c"],
  [/phone|mobile/i, MdSmartphone, "#0ea5e9", "#0284c7", "#e0f2fe", "#0369a1"],
  [/tablet|ipad/i, MdTabletMac, "#a855f7", "#9333ea", "#f3e8ff", "#7e22ce"],
  [/headphone|earphone|audio|headset/i, MdHeadphones, "#f43f5e", "#e11d48", "#ffe4e6", "#be123c"],
  [/speaker/i, MdSpeaker, "#eab308", "#ca8a04", "#fef9c3", "#a16207"],
  [/camera|webcam/i, MdPhotoCamera, "#14b8a6", "#0d9488", "#ccfbf1", "#0f766e"],
  [/router|network|wifi/i, MdRouter, "#6366f1", "#4338ca", "#e0e7ff", "#4338ca"],
  [/usb|flash/i, MdUsb, "#22c55e", "#16a34a", "#dcfce7", "#15803d"],
  [/cable|adapter|charger/i, MdCable, "#84cc16", "#65a30d", "#ecfccb", "#4d7c0f"],
  [/watch/i, MdWatch, "#d946ef", "#c026d3", "#fae8ff", "#a21caf"],
  [/game|gaming|console/i, MdGamepad, "#8b5cf6", "#7c3aed", "#ede9fe", "#6d28d9"],
];

const getCategoryVisual = (name) => {
  const label = String(name ?? "").trim();
  const match = CATEGORY_VISUAL_RULES.find(([pattern]) => pattern.test(label));
  const [, IconComponent, c1, c2, pillBg, pillColor] = match || [
    null,
    MdCategory,
    "#14b8a6",
    "#0d9488",
    "#ccfbf1",
    "#0f766e",
  ];
  return {
    icon: <IconComponent aria-hidden="true" />,
    iconBg: `linear-gradient(135deg, ${c1} 0%, ${c2} 100%)`,
    pillBg,
    pillColor,
  };
};

const BRAND_TONES = [
  { match: /apple/i, bg: "#18181b", pillBg: "#f1f5f9", pillColor: "#0f172a", short: "AP" },
  { match: /dell/i, bg: "#007db8", pillBg: "#e0f2fe", pillColor: "#0369a1", short: "DL" },
  { match: /acer/i, bg: "#65a30d", pillBg: "#ecfccb", pillColor: "#3f6212", short: "AC" },
  { match: /samsung/i, bg: "#1d4ed8", pillBg: "#dbeafe", pillColor: "#1d4ed8", short: "SM" },
  { match: /\bhp\b/i, bg: "#0284c7", pillBg: "#e0f2fe", pillColor: "#0369a1", short: "HP" },
  { match: /lenovo/i, bg: "#dc2626", pillBg: "#fee2e2", pillColor: "#b91c1c", short: "LN" },
  { match: /asus/i, bg: "#1e3a8a", pillBg: "#e0e7ff", pillColor: "#3730a3", short: "AS" },
  { match: /microsoft/i, bg: "#0ea5e9", pillBg: "#e0f2fe", pillColor: "#0369a1", short: "MS" },
];

const getBrandVisual = (name) => {
  const label = String(name ?? "").trim();
  const matched = BRAND_TONES.find((b) => b.match.test(label));
  if (matched) return matched;
  const fallbackColors = [
    { bg: "#4f46e5", pillBg: "#e0e7ff", pillColor: "#4338ca" },
    { bg: "#0d9488", pillBg: "#ccfbf1", pillColor: "#0f766e" },
    { bg: "#ea580c", pillBg: "#ffedd5", pillColor: "#c2410c" },
    { bg: "#db2777", pillBg: "#fce7f3", pillColor: "#be185d" },
  ];
  let hash = 0;
  for (let i = 0; i < label.length; i += 1) {
    hash = (hash * 31 + label.charCodeAt(i)) >>> 0;
  }
  const palette = fallbackColors[hash % fallbackColors.length];
  const short = label
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0])
    .join("")
    .toUpperCase() || "BR";
  return { ...palette, short };
};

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
  const [categoryPickerOpen, setCategoryPickerOpen] = useState(false);
  const [brandPickerOpen, setBrandPickerOpen] = useState(false);
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const categoryPickerRef = useRef(null);
  const brandPickerRef = useRef(null);
  const exportMenuRef = useRef(null);

  useEffect(() => {
    if (!categoryPickerOpen && !brandPickerOpen && !exportMenuOpen) return undefined;
    const handleOutside = (event) => {
      if (categoryPickerRef.current && !categoryPickerRef.current.contains(event.target)) {
        setCategoryPickerOpen(false);
      }
      if (brandPickerRef.current && !brandPickerRef.current.contains(event.target)) {
        setBrandPickerOpen(false);
      }
      if (exportMenuRef.current && !exportMenuRef.current.contains(event.target)) {
        setExportMenuOpen(false);
      }
    };
    const handleEscape = (event) => {
      if (event.key === "Escape") {
        setCategoryPickerOpen(false);
        setBrandPickerOpen(false);
        setExportMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleEscape);
    };
  }, [categoryPickerOpen, brandPickerOpen, exportMenuOpen]);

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

  const categoryItems = useMemo(() => {
    const counts = new Map();
    list.forEach((product) => {
      const id = Number(product.category_id);
      if (!Number.isFinite(id)) return;
      counts.set(id, (counts.get(id) || 0) + 1);
    });
    return (config.category || []).map((item) => ({
      id: Number(item.id),
      name: item.name,
      count: counts.get(Number(item.id)) || 0,
      visual: getCategoryVisual(item.name),
    }));
  }, [config.category, list]);

  const brandItems = useMemo(() => {
    const counts = new Map();
    list.forEach((product) => {
      const name = String(product.brand ?? "").trim();
      if (!name) return;
      const key = name.toLowerCase();
      counts.set(key, (counts.get(key) || 0) + 1);
    });

    const seen = new Map();
    (config.brand || []).forEach((item) => {
      const name = String(item?.name ?? "").trim();
      if (!name) return;
      const key = name.toLowerCase();
      if (!seen.has(key)) {
        seen.set(key, {
          name,
          count: counts.get(key) || 0,
          visual: getBrandVisual(name),
        });
      }
    });
    counts.forEach((count, key) => {
      if (!seen.has(key)) {
        const matched = list.find((p) => String(p.brand ?? "").trim().toLowerCase() === key);
        const name = String(matched?.brand ?? key).trim();
        seen.set(key, { name, count, visual: getBrandVisual(name) });
      }
    });
    return [...seen.values()];
  }, [config.brand, list]);

  const selectedCategoryItem = useMemo(
    () => categoryItems.find((c) => c.id === selectedCategoryId) || null,
    [categoryItems, selectedCategoryId]
  );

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
          <div className="product-rich-filter-wrap" ref={categoryPickerRef}>
            <button
              type="button"
              className={`product-rich-trigger ${categoryPickerOpen ? "is-open" : ""}`}
              aria-haspopup="listbox"
              aria-expanded={categoryPickerOpen}
              aria-label="Filter by category"
              onClick={() => {
                setBrandPickerOpen(false);
                setCategoryPickerOpen((open) => !open);
              }}
            >
              <span>
                {selectedCategoryItem ? `Category: ${selectedCategoryItem.name}` : "Category: All"}
              </span>
              <DownOutlined
                className={`product-rich-arrow ${categoryPickerOpen ? "is-open" : ""}`}
              />
            </button>

            {categoryPickerOpen && (
              <div className="product-rich-dropdown" role="dialog" aria-label="Filter by category">
                <div className="product-rich-header">
                  <span>FILTER BY CATEGORY</span>
                  <small>
                    ({categoryItems.length}{" "}
                    {categoryItems.length === 1 ? "Category" : "Categories"})
                  </small>
                </div>
                <div className="product-rich-list" role="listbox">
                  {categoryItems.map((cat) => {
                    const active = selectedCategoryId === cat.id;
                    return (
                      <button
                        type="button"
                        role="option"
                        aria-selected={active}
                        key={cat.id}
                        className={`product-rich-option ${active ? "is-active" : ""}`}
                        onClick={() => {
                          const next = active ? null : cat.id;
                          setSelectedCategoryId(next);
                          setAppliedFilters((prev) => ({ ...prev, categoryId: next }));
                          setCurrentPage(1);
                          setCategoryPickerOpen(false);
                        }}
                      >
                        <span
                          className="product-rich-ico"
                          style={{ background: cat.visual.iconBg }}
                        >
                          {cat.visual.icon}
                        </span>
                        <span className="product-rich-name" title={cat.name}>
                          {cat.name}
                        </span>
                        <span
                          className="product-rich-pill"
                          style={{
                            backgroundColor: cat.visual.pillBg,
                            color: cat.visual.pillColor,
                          }}
                        >
                          {cat.count} {cat.count === 1 ? "item" : "items"}
                        </span>
                        {active && <CheckOutlined className="product-rich-check" />}
                      </button>
                    );
                  })}
                  <button
                    type="button"
                    role="option"
                    aria-selected={selectedCategoryId === null}
                    className={`product-rich-option ${selectedCategoryId === null ? "is-active" : ""}`}
                    onClick={() => {
                      setSelectedCategoryId(null);
                      setAppliedFilters((prev) => ({ ...prev, categoryId: null }));
                      setCurrentPage(1);
                      setCategoryPickerOpen(false);
                    }}
                  >
                    <span className="product-rich-ico is-all">
                      <MdApps aria-hidden="true" />
                    </span>
                    <span className="product-rich-name">All Categories</span>
                    <span className="product-rich-pill is-all">
                      {list.length} {list.length === 1 ? "item" : "items"}
                    </span>
                    {selectedCategoryId === null && (
                      <CheckOutlined className="product-rich-check" />
                    )}
                  </button>
                </div>
              </div>
            )}
          </div>

          <div className="product-rich-filter-wrap" ref={brandPickerRef}>
            <button
              type="button"
              className={`product-rich-trigger ${brandPickerOpen ? "is-open" : ""}`}
              aria-haspopup="listbox"
              aria-expanded={brandPickerOpen}
              aria-label="Filter by brand"
              onClick={() => {
                setCategoryPickerOpen(false);
                setBrandPickerOpen((open) => !open);
              }}
            >
              <span>{selectedBrand ? `Brand: ${selectedBrand}` : "Brand: All"}</span>
              <DownOutlined
                className={`product-rich-arrow ${brandPickerOpen ? "is-open" : ""}`}
              />
            </button>

            {brandPickerOpen && (
              <div className="product-rich-dropdown" role="dialog" aria-label="Filter by brand">
                <div className="product-rich-header">
                  <span>FILTER BY BRAND</span>
                  <small>
                    ({brandItems.length} {brandItems.length === 1 ? "Brand" : "Brands"})
                  </small>
                </div>
                <div className="product-rich-list" role="listbox">
                  {brandItems.map((brandItem) => {
                    const active =
                      selectedBrand &&
                      selectedBrand.toLowerCase() === brandItem.name.toLowerCase();
                    return (
                      <button
                        type="button"
                        role="option"
                        aria-selected={Boolean(active)}
                        key={brandItem.name}
                        className={`product-rich-option ${active ? "is-active" : ""}`}
                        onClick={() => {
                          const next = active ? null : brandItem.name;
                          setSelectedBrand(next);
                          setAppliedFilters((prev) => ({ ...prev, brand: next }));
                          setCurrentPage(1);
                          setBrandPickerOpen(false);
                        }}
                      >
                        <span
                          className="product-rich-ico product-rich-brand-ico"
                          style={{ background: brandItem.visual.bg }}
                        >
                          {brandItem.visual.short}
                        </span>
                        <span className="product-rich-name" title={brandItem.name}>
                          {brandItem.name}
                        </span>
                        <span
                          className="product-rich-pill"
                          style={{
                            backgroundColor: brandItem.visual.pillBg,
                            color: brandItem.visual.pillColor,
                          }}
                        >
                          {brandItem.count} {brandItem.count === 1 ? "item" : "items"}
                        </span>
                        {active && <CheckOutlined className="product-rich-check" />}
                      </button>
                    );
                  })}
                  <button
                    type="button"
                    role="option"
                    aria-selected={selectedBrand === null}
                    className={`product-rich-option ${selectedBrand === null ? "is-active" : ""}`}
                    onClick={() => {
                      setSelectedBrand(null);
                      setAppliedFilters((prev) => ({ ...prev, brand: null }));
                      setCurrentPage(1);
                      setBrandPickerOpen(false);
                    }}
                  >
                    <span className="product-rich-ico is-all">
                      <MdStorefront aria-hidden="true" />
                    </span>
                    <span className="product-rich-name">All Brands</span>
                    <span className="product-rich-pill is-all">
                      {list.length} {list.length === 1 ? "item" : "items"}
                    </span>
                    {selectedBrand === null && (
                      <CheckOutlined className="product-rich-check" />
                    )}
                  </button>
                </div>
              </div>
            )}
          </div>
          <Button
            className="product-primary-button"
            type="primary"
            icon={<MdFilterList />}
            onClick={applyFilters}
          >
            Filter
          </Button>
          <div className="product-export-wrap" ref={exportMenuRef}>
            <button
              type="button"
              className={`product-export-trigger ${exportMenuOpen ? "is-open" : ""}`}
              aria-haspopup="menu"
              aria-expanded={exportMenuOpen}
              onClick={() => {
                setCategoryPickerOpen(false);
                setBrandPickerOpen(false);
                setExportMenuOpen((open) => !open);
              }}
            >
              <DownloadOutlined style={{ fontSize: 15 }} aria-hidden="true" />
              <span>Export Data</span>
              <DownOutlined
                style={{ fontSize: 11 }}
                className={`product-export-chevron ${exportMenuOpen ? "is-open" : ""}`}
                aria-hidden="true"
              />
            </button>

            {exportMenuOpen && (
              <div className="product-export-menu" role="menu" aria-label="Export products">
                <button
                  type="button"
                  role="menuitem"
                  className="product-export-option"
                  onClick={() => {
                    setExportMenuOpen(false);
                    exportToExcel();
                  }}
                >
                  <span className="product-export-ico is-excel" aria-hidden="true">
                    <MdTableView />
                  </span>
                  <span className="product-export-option-text">
                    <strong>Export as Excel</strong>
                    <small>Spreadsheet format (.xlsx)</small>
                  </span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  className="product-export-option"
                  onClick={() => {
                    setExportMenuOpen(false);
                    exportToPdf();
                  }}
                >
                  <span className="product-export-ico is-pdf" aria-hidden="true">
                    <MdPictureAsPdf />
                  </span>
                  <span className="product-export-option-text">
                    <strong>Export as PDF</strong>
                    <small>Printable document (.pdf)</small>
                  </span>
                </button>
              </div>
            )}
          </div>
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
          title={null}
          footer={null}
          onCancel={closeModal}
          width={680}
          centered
          closeIcon={<MdClose />}
          className="product-form-modal"
        >
          <div className="product-modal-head">
            <div className="product-modal-badge">
              <MdViewInAr />
            </div>
            <div className="product-modal-title-wrap">
              <h3>{editingId ? "Edit Product" : "New Product"}</h3>
              <p>Add a new product to inventory, set pricing, stock levels, and upload images.</p>
            </div>
          </div>

          <Form
            form={form}
            layout="vertical"
            onFinish={saveProduct}
            initialValues={{ status: 1, qty: 0, price: 0, discount: 0 }}
            className="product-modal-form"
          >
            <Row gutter={[16, 4]}>
              <Col xs={24} sm={12}>
                <Form.Item
                  name="name"
                  label="Product Name"
                  rules={[{ required: true, message: "Please enter a product name." }]}
                >
                  <Input
                    prefix={<MdViewInAr className="product-input-ico" />}
                    placeholder='Enter product name (e.g., MacBook Pro 14" M3)'
                  />
                </Form.Item>
              </Col>
              <Col xs={24} sm={12}>
                <Form.Item
                  name="category_id"
                  label="Category"
                  rules={[{ required: true, message: "Please select a category." }]}
                >
                  <Select
                    prefix={<MdLabelOutline className="product-input-ico" />}
                    placeholder="Select Category (e.g., Laptops, Accessories)"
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
                    prefix={<MdStorefront className="product-input-ico" />}
                    placeholder="Select Brand (e.g., Apple, Dell, Lenovo)"
                    options={(config.brand || []).map((item) => ({
                      label: item.name,
                      value: item.name,
                    }))}
                  />
                </Form.Item>
              </Col>
              <Col xs={24} sm={12}>
                <Form.Item name="barcode" label="Barcode">
                  <Input
                    disabled
                    prefix={<MdQrCodeScanner className="product-input-ico" />}
                    placeholder="Auto-generated SKU (e.g., P027)"
                  />
                </Form.Item>
              </Col>
              <Col xs={24} sm={12}>
                <Form.Item
                  name="price"
                  label="Price ($)"
                  rules={[{ required: true, message: "Please enter product price." }]}
                >
                  <InputNumber
                    min={0}
                    precision={2}
                    prefix={<span className="product-currency-prefix">$</span>}
                    placeholder="0.00"
                    className="product-modal-number"
                  />
                </Form.Item>
              </Col>
              <Col xs={24} sm={12}>
                <Form.Item
                  name="qty"
                  label="Quantity"
                  rules={[{ required: true, message: "Please enter stock quantity." }]}
                >
                  <InputNumber
                    min={0}
                    precision={0}
                    prefix={<MdInventory2 className="product-input-ico" />}
                    placeholder="0"
                    className="product-modal-number"
                  />
                </Form.Item>
              </Col>
              <Col xs={24} sm={12}>
                <Form.Item name="status" label="Status">
                  <Select
                    placeholder="Select status"
                    options={[
                      {
                        value: 1,
                        label: (
                          <span className="product-status-opt">
                            <span className="product-status-dot is-active" /> Active
                          </span>
                        ),
                      },
                      {
                        value: 0,
                        label: (
                          <span className="product-status-opt">
                            <span className="product-status-dot is-inactive" /> Inactive
                          </span>
                        ),
                      },
                    ]}
                  />
                </Form.Item>
              </Col>
              <Col xs={24} sm={12}>
                <Form.Item name="discount" label="Discount (%)">
                  <InputNumber
                    min={0}
                    max={100}
                    precision={2}
                    suffix="%"
                    placeholder="0.00"
                    className="product-modal-number"
                  />
                </Form.Item>
              </Col>
              <Col xs={24} sm={12}>
                <Form.Item name="Description" label="Description">
                  <div className="product-textarea-wrap">
                    <MdDescription className="product-textarea-ico" />
                    <Input.TextArea
                      rows={3}
                      placeholder="Enter product specifications and details..."
                    />
                  </div>
                </Form.Item>
              </Col>
              <Col xs={24} sm={12}>
                <Form.Item name="warranty" label="Warranty">
                  <Input
                    maxLength={255}
                    prefix={<MdVerifiedUser className="product-input-ico" />}
                    placeholder="e.g., 1 Year Warranty"
                  />
                </Form.Item>
              </Col>

              <Col span={24}>
                <div className="product-images-heading">Product Images</div>
                <Row gutter={14}>
                  <Col xs={24} sm={12}>
                    <Form.Item
                      name="main_image"
                      valuePropName="fileList"
                      getValueFromEvent={(event) => event?.fileList || []}
                      className="product-upload-item"
                    >
                      <Upload
                        listType="picture-card"
                        maxCount={1}
                        accept="image/jpeg,image/png,image/webp,image/gif"
                        className="product-dropzone product-dropzone--primary"
                        beforeUpload={(file) => {
                          if (file.size > 5 * 1024 * 1024) {
                            message.error("Image must be 5 MB or smaller.");
                            return Upload.LIST_IGNORE;
                          }
                          return false;
                        }}
                      >
                        <div className="product-dropzone-inner">
                          <MdCloudUpload className="product-dropzone-ico" />
                          <strong>+ Upload Main Image</strong>
                          <span>Primary image</span>
                        </div>
                      </Upload>
                    </Form.Item>
                  </Col>
                  <Col xs={24} sm={12}>
                    <Form.Item
                      name="additional_images"
                      valuePropName="fileList"
                      getValueFromEvent={(event) => event?.fileList || []}
                      className="product-upload-item"
                    >
                      <Upload
                        listType="picture-card"
                        multiple
                        maxCount={5}
                        accept="image/jpeg,image/png,image/webp,image/gif"
                        className="product-dropzone product-dropzone--secondary"
                        beforeUpload={(file) => {
                          if (file.size > 5 * 1024 * 1024) {
                            message.error("Each image must be 5 MB or smaller.");
                            return Upload.LIST_IGNORE;
                          }
                          return false;
                        }}
                      >
                        <div className="product-dropzone-inner">
                          <MdCloudUpload className="product-dropzone-ico" />
                          <strong>+ Upload Additional Image</strong>
                          <span>Optional (up to 5)</span>
                        </div>
                      </Upload>
                    </Form.Item>
                  </Col>
                </Row>
              </Col>
            </Row>

            <div className="product-modal-footer">
              <Button className="product-modal-cancel" onClick={closeModal}>
                Cancel
              </Button>
              <Button
                className="product-modal-submit"
                type="primary"
                htmlType="submit"
                loading={loading}
                icon={<MdAdd />}
              >
                {editingId ? "Update Product" : "Add Product"}
              </Button>
            </div>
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
