import { useCallback, useEffect, useState } from 'react';
import {
  AppstoreOutlined,
  BarChartOutlined,
  BellOutlined,
  BoxPlotOutlined,
  ClusterOutlined,
  ControlOutlined,
  DownOutlined,
  DoubleLeftOutlined,
  DoubleRightOutlined,
  OrderedListOutlined,
  SwapOutlined,
  DollarOutlined,
  DollarCircleOutlined,
  CalendarOutlined,
  ClockCircleOutlined,
  FileTextOutlined,
  GlobalOutlined,
  HomeOutlined,
  LockOutlined,
  LogoutOutlined,
  MailOutlined,
  MenuOutlined,
  MoonOutlined,
  PieChartOutlined,
  PhoneOutlined,
  PlusOutlined,
  SearchOutlined,
  SettingOutlined,
  SyncOutlined,
  BranchesOutlined,
  SafetyCertificateOutlined,
  ShopOutlined,
  ShoppingCartOutlined,
  ShoppingOutlined,
  TagsOutlined,
  TeamOutlined,
  TrophyOutlined,
  TruckOutlined,
  UserAddOutlined,
  WalletOutlined,
} from '@ant-design/icons';
import {
  Badge,
  Button,
  Dropdown,
  Empty,
  Input,
  Layout,
  Listy,
  Menu,
  message,
  Modal,
  Popover,
  Result,
  Spin,
  Typography,
} from 'antd';
import { Outlet, useLocation, useNavigate } from 'react-router-dom';
import "./MainLayout.css"
import Logo from "../../assets/logo-nit.png"
import { getProfile, setAccessToken, setProfile } from '../../store/profile.store';
import { request } from '../../util/helper';
import {
  defaultGeneralSettings,
  getGeneralSettings,
} from '../../store/generalSettings.store';
import { useSystemSettingsStore } from '../../store/systemSettings.store';
import { preloadPage } from '../../pageLoaders';

const { Content, Sider } = Layout;
const { Text } = Typography;

const formatNotificationDate = (value) => {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "" : date.toLocaleString();
};

const preloadLabel = (label, pageKey) => (
  <span
    onMouseEnter={() => preloadPage(pageKey)}
    onFocus={() => preloadPage(pageKey)}
  >
    {label}
  </span>
);

const preloadIcon = (Icon, pageKey) => (
  <Icon
    onMouseEnter={() => preloadPage(pageKey)}
    onFocus={() => preloadPage(pageKey)}
  />
);

const preloadMaterialIcon = (name, pageKey) => (
  <span
    className="material-symbols-outlined"
    onMouseEnter={() => preloadPage(pageKey)}
    onFocus={() => preloadPage(pageKey)}
  >
    {name}
  </span>
);

const coreItems = [
  {
    key: 'dashboard',
    icon: preloadMaterialIcon("grid_view", "dashboard"),
    children: null,
    label: preloadLabel("Dashboard", "dashboard"),
    className: 'admin-menu-dashboard',
  },
   {
    key: 'pos',
     icon: preloadMaterialIcon("shopping_bag", "pos"),
    children: null,
    label: preloadLabel("Point of Sale", "pos"),
      className: 'admin-menu-core-icon',
  },
   {
     key: 'ecommerce',
     icon: preloadMaterialIcon("language", "ecommerce"),
     children: null,
     label: preloadLabel("E-Commerce", "ecommerce"),
     className: 'admin-menu-core-icon',
   },
   {
     key: 'crm',
     icon: preloadMaterialIcon("group", "crm"),
     children: null,
     label: preloadLabel("CRM", "crm"),
     className: 'admin-menu-core-icon',
   },
   {
     key: 'warranty',
     icon: preloadMaterialIcon("verified_user", "warranty"),
     children: null,
     label: preloadLabel("Warranty & Serial", "warranty"),
     className: 'admin-menu-core-icon',
   },
  {
    key: 'customer',
    icon: preloadMaterialIcon("group", "customer"),
    children: null,
    label: preloadLabel("Customer", "customer"),
    className: 'admin-menu-core-icon',
  },
  {
    key: 'order',
    icon: preloadMaterialIcon("receipt_long", "order"),
    label: preloadLabel("Order", "order"),
    children: null,
    className: 'admin-menu-core-icon',
  },
];

const managementItems = [
   {
    key: 'product-group',
    icon: preloadMaterialIcon("inventory_2", "product"),
    label: "Product",
     className: 'admin-menu-parent-icon',
    children: [  
      {
        key: 'product',
        icon: preloadMaterialIcon("inventory_2", "product"),
        children: null,
        label: preloadLabel("Product List", "product"),
      },
       {
        key: 'category',
          icon: preloadMaterialIcon("category", "category"),
        children: null,
        label: preloadLabel("Categories", "category"),
      },  
      {
        key: 'product/package',
        icon: preloadMaterialIcon("inventory_2", "product_package"),
        children: null,
        label: preloadLabel("Product Packages", "product_package"),
      },
      {
        key: 'product/stock',
        icon: preloadMaterialIcon("inventory", "stock_management"),
        children: null,
        label: preloadLabel("Stock Management", "stock_management"),
      },
      {
        key: 'product/stock-adjustment',
        icon: preloadMaterialIcon("tune", "stock_adjustment"),
        children: null,
        label: preloadLabel("Stock Adjustment", "stock_adjustment"),
      },
      {
        key: 'product/stock-transfer',
        icon: preloadMaterialIcon("swap_horiz", "stock_transfer"),
        children: null,
        label: preloadLabel("Stock Transfer", "stock_transfer"),
      },
    ]
  }, 

  {
    key: 'purchase-group',
    icon: preloadMaterialIcon("shopping_bag", "purchase"),
    label: "Purchase",
    className: 'admin-menu-parent-icon',
    children: [
      {
        key: 'supplier',
        icon: preloadMaterialIcon("local_shipping", "supplier"),
        children: null,
        label: preloadLabel("Supplier", "supplier"),
      },  
      {
        key: 'purchase',
        icon: preloadMaterialIcon("receipt_long", "purchase"),
        children: null,
        label: preloadLabel("List Purchase", "purchase"),
      }, 
      {
        key: 'purchase_product',
        icon: preloadMaterialIcon("shopping_bag", "purchase_product"),
        children: null,
        label: preloadLabel("Purchase Product", "purchase_product"),
      },   
      {
        key: 'purchase_return',
        icon: preloadMaterialIcon("undo", "purchase_return"),
        children: null,
        label: preloadLabel("Purchase Return", "purchase_return"),
      },
    ]
  },

  {
    key: 'expanse-group',
    icon: preloadMaterialIcon("account_balance_wallet", "expanse"),
    label: "Expense",
    className: 'admin-menu-parent-icon',
    children: [
      {
        key: 'expanse_type',
        icon: preloadMaterialIcon("category", "expanse_type"),
        children: null,
        label: preloadLabel("Expense Type", "expanse_type"),
      },    
      {
        key: 'expanse',
        icon: preloadMaterialIcon("account_balance_wallet", "expanse"),
        children: null,
        label: preloadLabel("Expense", "expanse"),
      }, 
    ]
  },

  {
    key: 'employee-group',
    icon: preloadMaterialIcon("badge", "employee"),
    label: preloadLabel("Employee", "employee"),
    className: 'admin-menu-parent-icon',
    children: [
      {
        key: 'employee',
        icon: preloadMaterialIcon("person", "employee"),
        children: null,
        label: preloadLabel("Employee", "employee"),
      },    
      {
        key: 'payroll',
        icon: preloadMaterialIcon("payments", "payroll"),
        children: null,
        label: preloadLabel("Payroll", "payroll"),
      }, 
    ]
  },
];

const systemItems = [
  {
    key: 'report-group',
    icon: preloadMaterialIcon("bar_chart", "sale_summary"),
    label: "Report",
    className: 'admin-menu-parent-icon',
    children: [
      { key: 'sale_summary', icon: preloadMaterialIcon("bar_chart", "sale_summary"), children: null, label: preloadLabel("Sale Summary", "sale_summary") },
      { key: 'expense_summary', icon: preloadMaterialIcon("account_balance_wallet", "expense_summary"), children: null, label: preloadLabel("Expense Summary", "expense_summary") },
      { key: 'purchase_summary', icon: preloadMaterialIcon("receipt_long", "purchase_summary"), children: null, label: preloadLabel("Purchase Summary", "purchase_summary") },
      { key: 'profit_loss', icon: preloadMaterialIcon("monitoring", "profit_loss"), children: null, label: preloadLabel("Profit & Loss", "profit_loss") },
      { key: 'new_customer_summary', icon: preloadMaterialIcon("person_add", "new_customer_summary"), children: null, label: preloadLabel("New Customer", "new_customer_summary") },
      { key: 'top_sale', icon: preloadMaterialIcon("trophy", "top_sale_summary"), children: null, label: preloadLabel("Top Sale", "top_sale_summary") },
      { key: 'stock_report', icon: preloadMaterialIcon("bar_chart", "stock_report"), children: null, label: preloadLabel("Stock Report", "stock_report") },
    ],
  },
  {
    key: 'user-group',
    icon: preloadMaterialIcon("group", "user"),
    label: preloadLabel("User", "user"),
    className: 'admin-menu-parent-icon',
    children: [
      { key: 'user', icon: preloadMaterialIcon("person", "user"), children: null, label: preloadLabel("User", "user") },
      { key: 'role', icon: preloadMaterialIcon("verified_user", "role"), children: null, label: preloadLabel("Role", "role") },
      { key: 'role_permission', icon: preloadMaterialIcon("admin_panel_settings", "role_permission"), children: null, label: preloadLabel("Role Permission", "role_permission") },
    ],
  },
  {
    key: 'setting',
    icon: preloadMaterialIcon("settings", "general_setting"),
    label: "Setting",
    className: 'admin-menu-parent-icon',
    children: [
      { key: 'general_setting', icon: preloadMaterialIcon("settings", "general_setting"), children: null, label: preloadLabel("General Settings", "general_setting") },
      { key: 'currency', icon: preloadMaterialIcon("payments", "currency"), children: null, label: "Currency" },
      { key: 'branch_management', icon: preloadMaterialIcon("account_tree", "branch_management"), children: null, label: preloadLabel("Branch Management", "branch_management") },
      { key: 'language', icon: preloadMaterialIcon("language", "language"), children: null, label: preloadLabel("Language", "language") },
    ],
  },
];

const coreOperationsItems = [
  ...['dashboard', 'pos', 'ecommerce', 'crm', 'warranty', 'customer', 'order'].map((key) =>
    coreItems.find((item) => item.key === key)
  ),
];

const items = [
  {
    key: 'core-operations-section',
    type: 'group',
    className: 'admin-menu-section admin-menu-section-overview',
    label: 'OVERVIEW',
    children: coreOperationsItems,
  },
  {
    key: 'system-section',
    type: 'group',
    className: 'admin-menu-section admin-menu-section-sales',
    label: 'SALES',
    children: managementItems,
  },
  {
    key: 'additional-section',
    type: 'group',
    className: 'admin-menu-section admin-menu-section-purchasing',
    label: 'PURCHASING & STOCK',
    children: systemItems,
  },
];

const menuIconTones = {
  dashboard: 'blue',
  pos: 'green',
  ecommerce: 'blue',
  crm: 'teal',
  warranty: 'purple',
  customer: 'teal',
  order: 'orange',
  'product-group': 'green',
  product: 'green',
  category: 'teal',
  'product/package': 'orange',
  'product/stock': 'green',
  'product/stock-adjustment': 'orange',
  'product/stock-transfer': 'blue',
  'purchase-group': 'blue',
  supplier: 'orange',
  purchase: 'blue',
  purchase_product: 'green',
  purchase_return: 'purple',
  'expanse-group': 'orange',
  expanse_type: 'orange',
  expanse: 'orange',
  'employee-group': 'teal',
  employee: 'teal',
  payroll: 'green',
  'report-group': 'purple',
  sale_summary: 'green',
  expense_summary: 'orange',
  purchase_summary: 'blue',
  profit_loss: 'green',
  new_customer_summary: 'teal',
  top_sale: 'orange',
  stock_report: 'blue',
  'user-group': 'purple',
  user: 'teal',
  role: 'purple',
  role_permission: 'blue',
  setting: 'purple',
  general_setting: 'blue',
  currency: 'green',
  branch_management: 'teal',
  language: 'blue',
};

const addMenuIconTones = (menuItems) =>
  menuItems.map((item) => ({
    ...item,
    className: [
      item.className,
      menuIconTones[item.key] && `admin-menu-tone-${menuIconTones[item.key]}`,
      item.type === 'group' && 'admin-menu-section',
    ]
      .filter(Boolean)
      .join(' '),
    ...(Array.isArray(item.children)
      ? { children: addMenuIconTones(item.children) }
      : {}),
  }));

const normalizeRouteKey = (route) => {
  const value = String(route || "").split("?")[0].replace(/^\/+/, "").trim();
  return value === "" ? "dashboard" : value;
};

const normalizePathname = (pathname) => {
  const value = String(pathname || "").toLowerCase().replace(/\/+$/, "");
  return value || "/";
};

const menuPermissionAliases = {
  expanse: "expense",
  expanse_type: "expense_type",
  ecommerce: "order",
  crm: "customer",
  warranty: "customer",
};

const menuModuleSettings = {
  pos: "pos_enabled",
  ecommerce: "ecommerce_enabled",
  crm: "crm_enabled",
};

const routePermissionKeys = {
  "/": "dashboard",
  "/pos": "pos",
  "/ecommerce": "order",
  "/ecommerce/new": "order",
  "/crm": "customer",
  "/warranty": "customer",
  "/customer": "customer",
  "/order": "order",
  "/sale_summary": "sale_summary",
  "/expense_summary": "expense_summary",
  "/purchase_summary": "purchase_summary",
  "/profit_loss": "profit_loss",
  "/new_customer_summary": "new_customer_summary",
  "/top_sale": "top_sale",
  "/employee": "employee",
  "/payroll": "payroll",
  "/product": "product",
  "/product/product": "product",
  "/product/category": "category",
  "/category": "category",
  "/product/package": "product/package",
  "/product/stock": "product/stock",
  "/product/stock-adjustment": "product/stock-adjustment",
  "/product/stock-transfer": "product/stock-transfer",
  "/user": "user",
  "/role": "role",
  "/role_permission": "role_permission",
  "/supplier": "supplier",
  "/purchase": "purchase",
  "/purchase_product": "purchase_product",
  "/purchase_return": "purchase_return",
  "/expanse": "expense",
  "/expanse_type": "expense_type",
  "/currency": "currency",
  "/language": "language",
  "/general_setting": "general_setting",
  "/branch_management": "branch_management",
  "/stock_report": "stock_report",
  "/purchase/stock": "stock_report",
};

const moduleSettingsByPath = {
  "/pos": { setting: "pos_enabled", label: "POS" },
  "/ecommerce": { setting: "ecommerce_enabled", label: "E-Commerce" },
  "/ecommerce/new": { setting: "ecommerce_enabled", label: "E-Commerce" },
  "/crm": { setting: "crm_enabled", label: "CRM Pipeline" },
};

const filterMenuItemsByPermissions = (menuItems, profile) => {
  if (Number(profile?.role_id) === 1) {
    return menuItems;
  }

  const permissionRoutes = new Set(
    (Array.isArray(profile?.permissions) ? profile.permissions : [])
      .filter((permission) => Number(permission.is_menu_web) === 1)
      .map((permission) => normalizeRouteKey(permission.web_route_key))
  );

  const filterItem = (item) => {
    if (item.type === "group") {
      const children = (item.children || [])
        .map(filterItem)
        .filter(Boolean);
      return children.length ? { ...item, children } : null;
    }
    if (Array.isArray(item.children) && item.children.length) {
      const children = item.children.map(filterItem).filter(Boolean);
      return children.length ? { ...item, children } : null;
    }
    const routeKey = menuPermissionAliases[item.key] || item.key;
    return permissionRoutes.has(normalizeRouteKey(routeKey)) ? item : null;
  };

  return menuItems.map(filterItem).filter(Boolean);
};

const filterMenuItemsByModuleSettings = (menuItems, settings, settingsLoaded) =>
  menuItems
    .map((item) => {
      const setting = menuModuleSettings[item.key];
      if (setting && (!settingsLoaded || !settings[setting])) return null;
      if (!Array.isArray(item.children) || !item.children.length) return item;
      const children = filterMenuItemsByModuleSettings(
        item.children,
        settings,
        settingsLoaded
      );
      return children.length ? { ...item, children } : null;
    })
    .filter(Boolean);

const MainLayout = () => {
  const profile = getProfile();
  const navigate = useNavigate();
  const location = useLocation();
  const systemSettings = useSystemSettingsStore((state) => state.settings);
  const systemSettingsLoaded = useSystemSettingsStore((state) => state.loaded);
  const systemSettingsError = useSystemSettingsStore((state) => state.error);
  const loadSystemSettings = useSystemSettingsStore((state) => state.load);
  const allowedMenuItems = filterMenuItemsByModuleSettings(
    filterMenuItemsByPermissions(items, profile),
    systemSettings,
    systemSettingsLoaded
  );
  const requiredPermission = routePermissionKeys[normalizePathname(location.pathname)];
  const activeModule = moduleSettingsByPath[normalizePathname(location.pathname)];
  const grantedRoutePermissions = new Set(
    (Array.isArray(profile?.permissions) ? profile.permissions : [])
      .filter((permission) => Number(permission.is_menu_web) === 1)
      .map((permission) => normalizeRouteKey(permission.web_route_key))
  );
  const canAccessRoute =
    Number(profile?.role_id) === 1 ||
    requiredPermission === undefined ||
    grantedRoutePermissions.has(normalizeRouteKey(requiredPermission));
  const [collapsed, setCollapsed] = useState(
    () => window.localStorage.getItem("admin_sidebar_collapsed") === "true"
  );
  const [collapsedSections, setCollapsedSections] = useState({});
  const [openMenuKeys, setOpenMenuKeys] = useState([]);
  const [generalSettings, setGeneralSettings] = useState(defaultGeneralSettings);
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [notificationLoading, setNotificationLoading] = useState(false);
  const [notificationOpen, setNotificationOpen] = useState(false);
  const [productCount, setProductCount] = useState(0);
  const [workspaceSwitcherOpen, setWorkspaceSwitcherOpen] = useState(false);

  useEffect(() => {
    window.localStorage.setItem("admin_sidebar_collapsed", String(collapsed));
  }, [collapsed]);

  useEffect(() => {
    const handleProductCount = (event) => setProductCount(Number(event.detail) || 0);
    window.addEventListener("product_inventory_count_updated", handleProductCount);
    return () => window.removeEventListener("product_inventory_count_updated", handleProductCount);
  }, []);

  const loadNotifications = useCallback(async () => {
    setNotificationLoading(true);
    const response = await request("notifications", "get");
    setNotificationLoading(false);

    if (!response || response === false || response.error) {
      if (response?.error) {
        console.error("Could not load notifications:", response.error);
      }
      return;
    }

    setNotifications(Array.isArray(response.list) ? response.list : []);
    setUnreadCount(Number(response.unread_count) || 0);
  }, []);

  useEffect(() => {
    if (!profile) {
      return undefined;
    }
    loadNotifications();
    const intervalId = window.setInterval(loadNotifications, 60000);
    return () => window.clearInterval(intervalId);
  }, [loadNotifications, profile?.id]);

  const markNotificationRead = async (notification) => {
    const response = await request("notifications/read", "put", {
      id: notification.id,
    });
    if (!response || response === false || response.error) {
      message.error(response?.error || "Could not mark notification as read.");
      return;
    }

    setNotifications((current) =>
      current.map((item) =>
        Number(item.id) === Number(notification.id)
          ? { ...item, is_read: 1 }
          : item
      )
    );
    setUnreadCount((current) =>
      notification.is_read ? current : Math.max(0, current - 1)
    );
    setNotificationOpen(false);

    if (
      typeof notification.link === "string" &&
      notification.link.startsWith("/") &&
      !notification.link.startsWith("//")
    ) {
      navigate(notification.link);
    }
  };

  const markAllNotificationsRead = async () => {
    const response = await request("notifications/read-all", "put");
    if (!response || response === false || response.error) {
      message.error(response?.error || "Could not mark notifications as read.");
      return;
    }

    setNotifications((current) => current.map((item) => ({ ...item, is_read: 1 })));
    setUnreadCount(0);
  };

  const notificationContent = (
    <div className="notification-popover">
      <div className="notification-popover-heading">
        <Text strong>Notifications</Text>
        <Button
          type="link"
          size="small"
          disabled={unreadCount === 0}
          onClick={markAllNotificationsRead}
        >
          Mark all read
        </Button>
      </div>
      {notificationLoading ? (
        <div className="notification-loading"><Spin size="small" /></div>
      ) : notifications.length ? (
        <Listy
          className="notification-list"
          dataSource={notifications}
          rowKey="id"
          renderItem={(item) => (
            <Listy.Item
              className={`notification-item ${Number(item.is_read) ? "" : "notification-item-unread"}`}
              onClick={() => markNotificationRead(item)}
            >
              <div>
                <Text strong={!Number(item.is_read)}>{item.title}</Text>
                <div className="notification-item-message">{item.message}</div>
                <Text type="secondary" className="notification-item-date">
                  {formatNotificationDate(item.created_at)}
                </Text>
              </div>
            </Listy.Item>
          )}
        />
      ) : (
        <Empty
          image={Empty.PRESENTED_IMAGE_SIMPLE}
          description="No notifications"
        />
      )}
    </div>
  );

  useEffect(() => {
    if (!profile) {
      navigate("/login");
      return;
    }

    const handleUnauthorized = () => navigate("/login", { replace: true });
    window.addEventListener("auth_unauthorized", handleUnauthorized);
    return () => window.removeEventListener("auth_unauthorized", handleUnauthorized);
  }, [navigate, profile]);

  useEffect(() => {
    if (!profile) return undefined;
    loadSystemSettings().catch((error) => {
      console.error("Could not load shared system settings:", error);
      message.error(error.message);
    });
    return undefined;
  }, [loadSystemSettings, profile?.id]);

  useEffect(() => {
    const refreshGeneralSettings = () => {
      try {
        setGeneralSettings(getGeneralSettings());
      } catch (error) {
        console.error("Could not load general settings for the header:", error);
      }
    };
    const handleStorage = (event) => {
      if (event.key === "general_settings" || event.key === null) {
        refreshGeneralSettings();
      }
    };

    refreshGeneralSettings();
    window.addEventListener("general_settings_updated", refreshGeneralSettings);
    window.addEventListener("storage", handleStorage);
    return () => {
      window.removeEventListener("general_settings_updated", refreshGeneralSettings);
      window.removeEventListener("storage", handleStorage);
    };
  }, []);

  const pageTitle = location.pathname === "/"
    ? "Dashboard"
    : (location.pathname.split("/").filter(Boolean).pop() || "Dashboard")
      .replace(/[-_]/g, " ")
      .replace(/\b\w/g, (letter) => letter.toUpperCase());
  const isProductPage = ["/product", "/product/product"].includes(location.pathname);
  const isCategoryPage = location.pathname === "/category";
  const isProductPackagePage = location.pathname === "/product/package";
  const isStockPage = location.pathname === "/product/stock";
  const isStockAdjustmentPage = location.pathname === "/product/stock-adjustment";
  const isStockTransferPage = location.pathname === "/product/stock-transfer";
  const isWarrantyPage = location.pathname === "/warranty";
  const isPurchaseReturnPage = location.pathname === "/purchase_return";
  const isExpanseTypePage = location.pathname === "/expanse_type";
  const isExpansePage = location.pathname === "/expanse";
  const isEmployeePage = location.pathname === "/employee";
  const isPayrollPage = location.pathname === "/payroll";
  useEffect(() => {
    if (collapsed) return;
    if (
      isProductPage ||
      isCategoryPage ||
      isProductPackagePage ||
      isStockPage ||
      isStockAdjustmentPage ||
      isStockTransferPage
    ) {
      setOpenMenuKeys((current) =>
        current.includes("product-group")
          ? current
          : [...current, "product-group"]
      );
    }
  }, [
    collapsed,
    isProductPage,
    isCategoryPage,
    isProductPackagePage,
    isStockPage,
    isStockAdjustmentPage,
    isStockTransferPage,
  ]);
  const formattedDate = new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(new Date());
  const selectedKey = location.pathname === '/'
    ? 'dashboard'
    : location.pathname.startsWith('/ecommerce')
      ? 'ecommerce'
      : location.pathname === '/crm'
        ? 'crm'
        : location.pathname.slice(1);
  const onLogout = () => {
    setProfile("");
    setAccessToken("");
    navigate("/login");
  };

  if (!profile) {
    return null;
  }

  const itemsDropdown = [
    {
      key: 'account-email',
      label: profile?.email || profile?.username || profile?.name || "Account",
      disabled: true,
      className: 'user-dropdown-email',
    },
    {
      key: 'change-password',
      icon: <LockOutlined />,
      label: 'Change my password',
      className: 'user-dropdown-password',
    },
    {
      key: 'settings',
      icon: <SettingOutlined />,
      label: 'Settings',
      className: 'user-dropdown-settings',
    },
    {
      key: 'check-updates',
      icon: <SyncOutlined />,
      label: 'Check for updates',
      className: 'user-dropdown-updates',
    },
    { type: 'divider' },
    {
      key: 'logout',
      icon: <LogoutOutlined />,
      label: 'Sign out',
      className: 'user-dropdown-logout',
    },
  ];

  return (
    <Layout className={`admin-layout${location.pathname === "/ecommerce" ? " admin-layout-ecommerce" : ""}${location.pathname === "/crm" ? " admin-layout-crm" : ""}`}>
      {!collapsed && (
        <button
          type="button"
          className="admin-mobile-nav-backdrop"
          aria-label="Close navigation"
          onClick={() => setCollapsed(true)}
        />
      )}
      <Sider
      //For Edit Size sidebar width, change the width value below
        className="admin-sider"
        width={248}
        collapsedWidth={76}
        collapsed={collapsed}
        breakpoint="lg"
        onBreakpoint={(broken) => {
          if (broken) setCollapsed(true);
        }}
        trigger={null}
      >
        <div className="admin-sider-brand">
          {generalSettings.store_logo ? (
            <img
              className="admin-sider-brand-mark"
              src={generalSettings.store_logo}
              alt={`${generalSettings.store_name || "NOKOR TECH"} logo`}
            />
          ) : (
            <span className="admin-sider-brand-mark admin-sider-brand-letter" aria-hidden="true">
              <svg viewBox="0 0 36 36" className="admin-sider-brand-svg">
                <polygon points="10.5,13.5 13.5,11.7 13.5,22.0 10.5,20.3" fill="#ffffff" />
                <polygon points="13.5,11.7 16.5,13.5 16.5,17.0 13.5,15.2" fill="rgba(255,255,255,0.68)" />
                <polygon points="16.5,10.2 19.5,8.4 19.5,18.7 16.5,17.0" fill="#ffffff" />
                <polygon points="19.5,8.4 22.5,10.2 22.5,13.7 19.5,11.9" fill="rgba(255,255,255,0.68)" />
                <polygon points="22.5,6.9 25.5,5.1 25.5,15.4 22.5,13.7" fill="#ffffff" />
                <text
                  x="18"
                  y="28.0"
                  textAnchor="middle"
                  fill="#ffffff"
                  fontSize="4.6"
                  fontWeight="700"
                  letterSpacing="0.55"
                  fontFamily="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif"
                >
                  NACHAK
                </text>
                <rect x="11" y="30.2" width="14" height="0.85" rx="0.4" fill="rgba(255,255,255,0.75)" />
              </svg>
            </span>
          )}
          <span className="admin-sider-brand-copy">
            <span className="admin-sider-brand-name">
              <span>{generalSettings.store_name || "NACHAK TECH"}</span>
              <span className="admin-sider-brand-sub">
                POS &amp; ERP
                <i className="admin-sider-brand-dot" aria-hidden="true" />
              </span>
            </span>
          </span>
        </div>
        <div className="admin-sider-workspace">NACHAK TECH</div>
        <Menu
          theme="light"
          mode="inline"
          items={addMenuIconTones(allowedMenuItems).map((section) => {
            if (section.type !== 'group') return section;
            const isSectionCollapsed = Boolean(collapsedSections[section.key]);
            return {
              ...section,
              label: (
                <button
                  type="button"
                  className={`admin-menu-section-toggle${isSectionCollapsed ? ' is-collapsed' : ''}`}
                  onClick={(event) => {
                    event.stopPropagation();
                    setCollapsedSections((prev) => ({
                      ...prev,
                      [section.key]: !prev[section.key],
                    }));
                  }}
                >
                  <span>{section.label}</span>
                  <DownOutlined className="admin-menu-section-arrow" />
                </button>
              ),
              children: !collapsed && isSectionCollapsed ? [] : section.children,
            };
          })}
          tooltip={{
            placement: 'right',
            color: '#1F2933',
            rootClassName: 'admin-menu-tooltip',
            autoAdjustOverflow: true,
          }}
          triggerSubMenuAction="click"
          subMenuOpenDelay={0.03}
          subMenuCloseDelay={0.1}
          selectedKeys={[selectedKey]}
          openKeys={collapsed ? [] : openMenuKeys}
          onOpenChange={(keys) => {
            if (!collapsed) setOpenMenuKeys(keys);
          }}
          onClick={({ key }) => {
            if (key === "ecommerce") {
              window.open("/ecommerce", "_blank", "noopener,noreferrer");
              return;
            }
            if (key === "crm") {
              window.open("/crm", "_blank", "noopener,noreferrer");
              return;
            }
            navigate(key === "dashboard" ? "/" : `/${key}`);
            if (window.matchMedia("(max-width: 991px)").matches) {
              setCollapsed(true);
            }
          }}
        />
        <div className="admin-sider-footer">
          <Button
            type="text"
            className={`admin-sider-footer-button admin-sider-collapse-button${collapsed ? ' is-collapsed' : ''}`}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            onClick={() => {
              if (collapsed && openMenuKeys.length === 0) {
                setOpenMenuKeys([]);
              }
              setCollapsed((value) => !value);
            }}
            icon={<DoubleLeftOutlined className="admin-sider-collapse-icon" />}
          >
            <span className="admin-sider-collapse-label">Collapse</span>
          </Button>
        </div>
      </Sider>
      <Layout className="admin-main-layout">
        <header className={`admin-header${location.pathname === "/" ? " admin-header-dashboard" : ""}${isProductPage ? " admin-header-product" : ""}${isCategoryPage ? " admin-header-category" : ""}${isProductPackagePage ? " admin-header-product-package" : ""}${isStockPage ? " admin-header-stock" : ""}${isStockAdjustmentPage ? " admin-header-stock-adjustment" : ""}${isStockTransferPage ? " admin-header-stock-transfer" : ""}${isWarrantyPage ? " admin-header-warranty" : ""}${isPurchaseReturnPage ? " admin-header-purchase-return" : ""}${isExpanseTypePage ? " admin-header-expanse-type" : ""}${isExpansePage ? " admin-header-expanse" : ""}${isEmployeePage ? " admin-header-employee" : ""}${isPayrollPage ? " admin-header-payroll" : ""}`}>
          <div className="admin-header-context">
            <Button
              type="text"
              className="admin-mobile-nav-button"
              aria-label="Open navigation"
              icon={<MenuOutlined />}
              onClick={() => setCollapsed(false)}
            />
            {isStockTransferPage ? (
              <div className="admin-product-page-context admin-stock-page-context">
                <div>
                  <Typography.Text type="secondary">
                    Inventory <span className="admin-breadcrumb-divider">/</span> Stock Transfer Hub
                  </Typography.Text>
                  <div className="admin-transfer-title-row">
                    <Typography.Title level={4}>Stock Transfer Hub</Typography.Title>
                    <span className="admin-transfer-live-badge">
                      <span className="admin-transfer-live-dot" aria-hidden="true" />
                      <span className="admin-transfer-live-sync">Real-time Sync</span>
                      <span className="admin-transfer-live-sep">•</span>
                      <span className="admin-transfer-live-active">Active System</span>
                    </span>
                  </div>
                </div>
              </div>
            ) : isStockAdjustmentPage ? (
              <div className="admin-product-page-context admin-stock-page-context">
                <div>
                  <Typography.Text type="secondary">
                    Home <span className="admin-breadcrumb-divider">/</span> Stock Adjustment
                  </Typography.Text>
                  <Typography.Title level={4}>Stock Adjustment &amp; History</Typography.Title>
                </div>
              </div>
            ) : isStockPage ? (
              <div className="admin-product-page-context admin-stock-page-context">
                <div>
                  <Typography.Text type="secondary">
                    Home <span className="admin-breadcrumb-divider">/</span> Stock
                  </Typography.Text>
                  <Typography.Title level={4}>Stock Management</Typography.Title>
                </div>
              </div>
            ) : isProductPage ? (
              <div className="admin-product-page-context">
                <span className="admin-product-page-icon"><BoxPlotOutlined /></span>
                <div>
                  <Typography.Text type="secondary">
                    Home <span className="admin-breadcrumb-divider">/</span> Product
                  </Typography.Text>
                  <Typography.Title level={4}>Product Inventory</Typography.Title>
                </div>
                <span className="admin-product-count">
                  Total: {productCount.toLocaleString()} {productCount === 1 ? "Product" : "Products"} <i /> Active Stock
                </span>
              </div>
            ) : isCategoryPage ? (
              <div className="admin-product-page-context">
                <span className="admin-product-page-icon"><AppstoreOutlined /></span>
                <div>
                  <Typography.Text type="secondary">
                    Home <span className="admin-breadcrumb-divider">/</span> Categories
                  </Typography.Text>
                  <Typography.Title level={4}>Category Management</Typography.Title>
                </div>
              </div>
            ) : isPayrollPage ? (
              <div className="admin-warranty-page-context">
                <Typography.Text type="secondary">
                  Home <span className="admin-breadcrumb-divider">/</span> Payroll
                </Typography.Text>
                <div className="admin-transfer-title-row">
                  <Typography.Title level={4}>Payroll Management</Typography.Title>
                  <span className="admin-transfer-live-badge">
                    <span className="admin-transfer-live-dot" aria-hidden="true" />
                    <span className="admin-transfer-live-sync">Payroll</span>
                    <span className="admin-transfer-live-sep">•</span>
                    <span className="admin-transfer-live-active">Active System</span>
                  </span>
                </div>
              </div>
            ) : isEmployeePage ? (
              <div className="admin-warranty-page-context">
                <Typography.Text type="secondary">
                  Home <span className="admin-breadcrumb-divider">/</span> Employee
                </Typography.Text>
                <div className="admin-transfer-title-row">
                  <Typography.Title level={4}>Employee Directory</Typography.Title>
                  <span className="admin-transfer-live-badge">
                    <span className="admin-transfer-live-dot" aria-hidden="true" />
                    <span className="admin-transfer-live-sync">Staff Hub</span>
                    <span className="admin-transfer-live-sep">•</span>
                    <span className="admin-transfer-live-active">Active System</span>
                  </span>
                </div>
              </div>
            ) : isPurchaseReturnPage ? (
              <div className="admin-warranty-page-context">
                <Typography.Text type="secondary">
                  Home <span className="admin-breadcrumb-divider">/</span> Purchase Return
                </Typography.Text>
                <div className="admin-transfer-title-row">
                  <Typography.Title level={4}>Purchase Return</Typography.Title>
                  <span className="admin-transfer-live-badge">
                    <span className="admin-transfer-live-dot" aria-hidden="true" />
                    <span className="admin-transfer-live-sync">Returns</span>
                    <span className="admin-transfer-live-sep">•</span>
                    <span className="admin-transfer-live-active">Active System</span>
                  </span>
                </div>
              </div>
            ) : isExpansePage ? (
              <div className="admin-warranty-page-context">
                <Typography.Text type="secondary">
                  Home <span className="admin-breadcrumb-divider">/</span> Expense
                </Typography.Text>
                <div className="admin-transfer-title-row">
                  <Typography.Title level={4}>Expense Management</Typography.Title>
                  <span className="admin-transfer-live-badge">
                    <span className="admin-transfer-live-dot" aria-hidden="true" />
                    <span className="admin-transfer-live-sync">Expense Hub</span>
                    <span className="admin-transfer-live-sep">•</span>
                    <span className="admin-transfer-live-active">Active System</span>
                  </span>
                </div>
              </div>
            ) : isExpanseTypePage ? (
              <div className="admin-warranty-page-context">
                <Typography.Text type="secondary">
                  Home <span className="admin-breadcrumb-divider">/</span> Expanse Type
                </Typography.Text>
                <div className="admin-transfer-title-row">
                  <Typography.Title level={4}>Expense Type Management</Typography.Title>
                  <span className="admin-transfer-live-badge">
                    <span className="admin-transfer-live-dot" aria-hidden="true" />
                    <span className="admin-transfer-live-sync">Directory</span>
                    <span className="admin-transfer-live-sep">•</span>
                    <span className="admin-transfer-live-active">Active System</span>
                  </span>
                </div>
              </div>
            ) : isWarrantyPage ? (
              <div className="admin-warranty-page-context">
                <div className="admin-warranty-title-row">
                  <Typography.Title level={4}>Warranty &amp; Serial Tracking</Typography.Title>
                  <span className="admin-warranty-live-badge">Live Tracker • Active System</span>
                </div>
                <Typography.Text type="secondary">
                  Home <span className="admin-breadcrumb-divider">/</span> Inventory <span className="admin-breadcrumb-divider">/</span> Warranty
                </Typography.Text>
              </div>
            ) : isProductPackagePage ? (
              <div className="admin-product-page-context">
                <span className="admin-product-page-icon"><BoxPlotOutlined /></span>
                <div>
                  <Typography.Text type="secondary">
                    Home <span className="admin-breadcrumb-divider">/</span> Packages
                  </Typography.Text>
                  <div className="admin-package-title-row">
                    <Typography.Title level={4}>Product Packages</Typography.Title>
                    <span className="admin-package-live-badge">
                      <span className="admin-package-live-catalog">Live Catalog</span>
                      <span className="admin-package-live-sep">•</span>
                      <span className="admin-package-live-conn">Connected</span>
                    </span>
                  </div>
                </div>
              </div>
            ) : (
              <>
                <button
                  className="admin-business-switcher"
                  type="button"
                  onClick={() => setWorkspaceSwitcherOpen(true)}
                  aria-haspopup="dialog"
                  aria-expanded={workspaceSwitcherOpen}
                >
                  <span className="admin-business-icon">
                    {generalSettings.store_logo ? (
                      <img src={generalSettings.store_logo} alt="" />
                    ) : (
                      <ShopOutlined />
                    )}
                  </span>
                  <span>{generalSettings.store_name || "POS & ERP"}</span>
                  <DownOutlined />
                </button>
                {location.pathname !== "/" && (
              <div className="admin-page-context">
                <Typography.Title level={4}>{pageTitle}</Typography.Title>
                <Typography.Text type="secondary">
                  Home <span className="admin-breadcrumb-divider">/</span> {pageTitle}
                </Typography.Text>
              </div>
                )}
              </>
            )}
          </div>
          {isPayrollPage && (
            <Input
              allowClear
              className="admin-stock-transfer-global-search"
              prefix={<SearchOutlined />}
              placeholder="Search payroll by employee name, ID, or month..."
              aria-label="Search payroll"
              onChange={(event) => {
                window.dispatchEvent(
                  new CustomEvent("payroll_global_search", {
                    detail: event.target.value,
                  })
                );
              }}
            />
          )}
          {isEmployeePage && (
            <Input
              allowClear
              className="admin-stock-transfer-global-search"
              prefix={<SearchOutlined />}
              placeholder="Search by name, ID, email, or phone..."
              aria-label="Search employees"
              onChange={(event) => {
                window.dispatchEvent(
                  new CustomEvent("employee_global_search", {
                    detail: event.target.value,
                  })
                );
              }}
            />
          )}
          {isPurchaseReturnPage && (
            <Input
              allowClear
              className="admin-stock-transfer-global-search"
              prefix={<SearchOutlined />}
              placeholder="Search return reference, PO, supplier..."
              aria-label="Search purchase returns"
              onChange={(event) => {
                window.dispatchEvent(
                  new CustomEvent("purchase_return_global_search", {
                    detail: event.target.value,
                  })
                );
              }}
            />
          )}
          {isExpansePage && (
            <Input
              allowClear
              className="admin-stock-transfer-global-search"
              prefix={<SearchOutlined />}
              placeholder="Search expenses by name, reference no., type..."
              aria-label="Search expenses"
              onChange={(event) => {
                window.dispatchEvent(
                  new CustomEvent("expanse_global_search", {
                    detail: event.target.value,
                  })
                );
              }}
            />
          )}
          {isExpanseTypePage && (
            <Input
              allowClear
              className="admin-stock-transfer-global-search"
              prefix={<SearchOutlined />}
              placeholder="Search expense types, categories..."
              aria-label="Search expense types"
              onChange={(event) => {
                window.dispatchEvent(
                  new CustomEvent("expanse_type_global_search", {
                    detail: event.target.value,
                  })
                );
              }}
            />
          )}
          {isStockPage && (
            <Input
              allowClear
              className="admin-stock-global-search"
              prefix={<SearchOutlined />}
              placeholder="Search products..."
              aria-label="Search stock products"
              onChange={(event) => {
                window.dispatchEvent(
                  new CustomEvent("stock_global_search", {
                    detail: event.target.value,
                  })
                );
              }}
            />
          )}
          {isStockTransferPage && (
            <Input
              allowClear
              className="admin-stock-transfer-global-search"
              prefix={<SearchOutlined />}
              placeholder="Search transfers, routes, products..."
              aria-label="Search stock transfers"
              onChange={(event) => {
                window.dispatchEvent(
                  new CustomEvent("stock_transfer_global_search", {
                    detail: event.target.value,
                  })
                );
              }}
            />
          )}
          {isProductPackagePage && (
            <Input
              allowClear
              className="admin-package-global-search"
              prefix={<SearchOutlined />}
              placeholder="Search global packages, items..."
              aria-label="Search product packages"
              onChange={(event) => {
                window.dispatchEvent(
                  new CustomEvent("product_package_global_search", {
                    detail: event.target.value,
                  })
                );
              }}
            />
          )}
          <div className="admin-header-actions">
            <button className="admin-utility-button" type="button" onClick={() => navigate("/sale_summary")}>
              <BarChartOutlined />
              <span>Business Analysis</span>
              <DownOutlined />
            </button>
            <button className="admin-utility-button" type="button">
              <DollarOutlined />
              <span>USD</span>
              <DownOutlined />
            </button>
            <button className="admin-utility-button" type="button">
              <GlobalOutlined />
              <span>English</span>
              <DownOutlined />
            </button>
            <Button
              className="topbar-icon-button topbar-theme-button"
              type="text"
              aria-label="Toggle appearance"
              icon={<MoonOutlined />}
              onClick={() => message.info("Appearance settings are coming soon.")}
            />
            {location.pathname !== "/" && (
              <Button
                className="topbar-icon-button"
                type="text"
                aria-label="Call support"
                icon={<PhoneOutlined />}
                onClick={() => message.info("Support is available from your account settings.")}
              />
            )}
            <Popover
              trigger="click"
              placement="bottomRight"
              content={notificationContent}
              open={notificationOpen}
              onOpenChange={(open) => {
                setNotificationOpen(open);
                if (open) loadNotifications();
              }}
            >
              <Badge
                className="topbar-notification-badge"
                count={unreadCount}
                overflowCount={99}
                size="small"
              >
                <Button
                  className="topbar-icon-button"
                  type="text"
                  aria-label="Notifications"
                  icon={<BellOutlined />}
                />
              </Badge>
            </Popover>
            <Dropdown
              menu={{
                className: 'admin-user-dropdown',
                items: itemsDropdown,
                onClick: ({ key }) => {
                  if (key === "logout") {
                    onLogout();
                  } else if (key === "change-password") {
                    message.info("Change password is not available yet.");
                  } else if (key === "settings") {
                    navigate("/general_setting");
                  } else if (key === "check-updates") {
                    message.info("Update checking is not available in this build.");
                  }
                },
              }}
              trigger={["click"]}
              placement="bottomRight"
            >
              <button className="admin-profile-trigger" type="button">
                <img
                  className='img-user'
                  src={generalSettings.profile_photo || Logo}
                  alt="User profile"
                />
                <span className="admin-user-copy">
                  <span className='admin-user-details'>
                    <span className='txt-username'>
                      {generalSettings.profile_name || profile?.name}
                    </span>
                    <span className="admin-user-role">{profile?.role_name}</span>
                  </span>
                </span>
                <DownOutlined className="admin-profile-chevron" />
              </button>
            </Dropdown>
          </div>
        </header>
        <Content className="admin-content">
          <div className={`admin-body${location.pathname === "/" ? " admin-body-dashboard" : ""}${isProductPage ? " admin-body-product" : ""}${isCategoryPage ? " admin-body-category" : ""}${isProductPackagePage ? " admin-body-product-package" : ""}${isStockPage ? " admin-body-stock" : ""}${isStockAdjustmentPage ? " admin-body-stock-adjustment" : ""}${isStockTransferPage ? " admin-body-stock-transfer" : ""}${isWarrantyPage ? " admin-body-warranty" : ""}${isPurchaseReturnPage ? " admin-body-purchase-return" : ""}${isExpanseTypePage ? " admin-body-expanse-type" : ""}${isExpansePage ? " admin-body-expanse" : ""}${isEmployeePage ? " admin-body-employee" : ""}${isPayrollPage ? " admin-body-payroll" : ""}`}>
            {!canAccessRoute ? (
              <Result
                status="403"
                title="403"
                subTitle="You do not have permission to access this page."
                extra={
                  <Button type="primary" onClick={() => navigate("/")}>
                    Back to Dashboard
                  </Button>
                }
              />
            ) : activeModule && systemSettingsError ? (
              <Result
                status="error"
                title={`Could not load ${activeModule.label} settings`}
                subTitle="The shared module setting is unavailable. Access is blocked until it can be verified."
                extra={
                  <Button
                    type="primary"
                    onClick={() =>
                      loadSystemSettings(true).catch((error) => {
                        console.error("Could not reload shared system settings:", error);
                        message.error(error.message);
                      })
                    }
                  >
                    Retry
                  </Button>
                }
              />
            ) : activeModule && !systemSettingsLoaded ? (
              <Spin size="large" />
            ) : activeModule && !systemSettings[activeModule.setting] ? (
              <Result
                status="403"
                title={`${activeModule.label} is disabled`}
                subTitle="This module has been turned off in shared system settings. Existing data has been kept."
                extra={[
                  <Button key="home" type="primary" onClick={() => navigate("/")}>
                    Go to Dashboard
                  </Button>,
                  <Button key="settings" onClick={() => navigate("/general_setting")}>
                    Open Settings
                  </Button>,
                ]}
              />
            ) : (
              <Outlet />
            )}
          </div>
        </Content>

        <Modal
          open={workspaceSwitcherOpen}
          onCancel={() => setWorkspaceSwitcherOpen(false)}
          footer={null}
          width={600}
          centered
          closable
          className="workspace-switcher-modal"
          title={null}
          destroyOnHidden
        >
          <div className="workspace-switcher-heading">
            <span className="workspace-switcher-heading-icon">
              <AppstoreOutlined />
            </span>
            <div>
              <h3>Switch workspace</h3>
              <p>Jump into your favorite workspace and get things done.</p>
            </div>
          </div>

          <div className="workspace-switcher-grid">
            <button
              type="button"
              className="workspace-option workspace-option-pos"
              onClick={() => {
                setWorkspaceSwitcherOpen(false);
                navigate("/");
              }}
            >
              <span className="workspace-option-icon"><ShopOutlined /></span>
              <span>POS &amp; ERP</span>
              <small>Sales · Inventory · Finance</small>
            </button>
            <button
              type="button"
              className="workspace-option workspace-option-crm"
              onClick={() => {
                setWorkspaceSwitcherOpen(false);
                window.open("/crm", "_blank", "noopener,noreferrer");
              }}
            >
              <span className="workspace-option-icon"><ClusterOutlined /></span>
              <span>CRM</span>
              <small>Customers · Sales · Growth</small>
            </button>
            <button
              type="button"
              className="workspace-option workspace-option-hrm"
              onClick={() => {
                setWorkspaceSwitcherOpen(false);
                navigate("/payroll");
              }}
            >
              <span className="workspace-option-icon"><TeamOutlined /></span>
              <span>HRM</span>
              <small>People · Payroll · Culture</small>
            </button>
            <button
              type="button"
              className="workspace-option workspace-option-project"
              onClick={() => {
                setWorkspaceSwitcherOpen(false);
                navigate("/general_setting");
              }}
            >
              <span className="workspace-option-icon">
                <AppstoreOutlined />
                <span className="workspace-option-lock"><LockOutlined /></span>
              </span>
              <span>Projects &amp;<br />Teams</span>
              <small>Plan · Collaborate · Manage</small>
            </button>
            <button
              type="button"
              className="workspace-option workspace-option-intranet"
              onClick={() => {
                setWorkspaceSwitcherOpen(false);
                navigate("/");
              }}
            >
              <span className="workspace-option-icon"><HomeOutlined /></span>
              <span>Intranet</span>
              <small>News · Docs · Community</small>
            </button>
          </div>

          <div className="workspace-recent">
            <div className="workspace-recent-heading">
              <span><ClockCircleOutlined /> Recently used</span>
              <button type="button" onClick={() => navigate("/general_setting")}>
                Manage workspaces <span aria-hidden="true">→</span>
              </button>
            </div>
            <div className="workspace-recent-grid">
              <button type="button" onClick={() => { setWorkspaceSwitcherOpen(false); navigate("/"); }}>
                <span className="workspace-recent-icon workspace-recent-pos"><ShopOutlined /></span>
                <span><strong>POS &amp; ERP</strong><small>Last used 29m ago</small></span>
              </button>
              <button type="button" onClick={() => { setWorkspaceSwitcherOpen(false); window.open("/crm", "_blank", "noopener,noreferrer"); }}>
                <span className="workspace-recent-icon workspace-recent-crm"><ClusterOutlined /></span>
                <span><strong>CRM</strong><small>Last used 30m ago</small></span>
              </button>
              <button type="button" onClick={() => { setWorkspaceSwitcherOpen(false); navigate("/payroll"); }}>
                <span className="workspace-recent-icon workspace-recent-hrm"><TeamOutlined /></span>
                <span><strong>HRM</strong><small>Last used 32m ago</small></span>
              </button>
            </div>
          </div>
        </Modal>

      </Layout>
    </Layout>
  );
};
export default MainLayout;