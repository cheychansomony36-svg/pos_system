import { useCallback, useEffect, useState } from 'react';
import {
  AppstoreOutlined,
  BarChartOutlined,
  BoxPlotOutlined,
  ClusterOutlined,
  ControlOutlined,
  OrderedListOutlined,
  SwapOutlined,
  DashboardOutlined,
  DollarOutlined,
  DollarCircleOutlined,
  FileTextOutlined,
  GlobalOutlined,
  KeyOutlined,
  LogoutOutlined,
  PieChartOutlined,
  SettingOutlined,
  BranchesOutlined,
  SafetyCertificateOutlined,
  ShoppingCartOutlined,
  ShoppingOutlined,
  TagsOutlined,
  TeamOutlined,
  TrophyOutlined,
  TruckOutlined,
  UserAddOutlined,
  UserOutlined,
  WalletOutlined,
} from '@ant-design/icons';
import {
  Badge,
  Button,
  Dropdown,
  Empty,
  Layout,
  List,
  Menu,
  message,
  Popover,
  Result,
  Spin,
  theme,
  Typography,
} from 'antd';
import { Outlet, useLocation, useNavigate } from 'react-router-dom';
import "./MainLayout.css"
import Logo from "../../assets/logo-nit.png"
import Logo1 from "../../assets/logo-shop.png"
import { IoIosNotifications } from "react-icons/io";
import { MdOutlineMarkEmailUnread } from "react-icons/md";
import { getProfile, setAccessToken, setProfile } from '../../store/profile.store';
import { request } from '../../util/helper';
import {
  defaultGeneralSettings,
  getGeneralSettings,
} from '../../store/generalSettings.store';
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

const coreItems = [
  {
    key: 'dashboard',
    icon: preloadIcon(DashboardOutlined, "dashboard"),
    children: null,
    label: preloadLabel("Dashboard", "dashboard"),
  },
   {
    key: 'pos',
     icon: preloadIcon(ShoppingCartOutlined, "pos"),
    children: null,
    label: preloadLabel("POS", "pos"),
  },
  {
    key: 'customer',
    icon: preloadIcon(TeamOutlined, "customer"),
    children: null,
    label: preloadLabel("Customer", "customer"),
  },
  {
    key: 'order',
    icon: preloadIcon(FileTextOutlined, "order"),
    label: preloadLabel("Order", "order"),
    children: null,
  },
];

const managementItems = [
   {
    key: 'product-group',
    icon: <BoxPlotOutlined />,
    label: "Product",
    children: [  
      {
        key: 'product',
        icon: preloadIcon(OrderedListOutlined, "product"),
        children: null,
        label: preloadLabel("Product List", "product"),
      },
       {
        key: 'category',
          icon: preloadIcon(TagsOutlined, "category"),
        children: null,
        label: preloadLabel("Categories", "category"),
      },  
      {
        key: 'product/package',
        icon: preloadIcon(ClusterOutlined, "product_package"),
        children: null,
        label: preloadLabel("Product Packages", "product_package"),
      },
      {
        key: 'product/stock',
        icon: preloadIcon(BarChartOutlined, "stock_management"),
        children: null,
        label: preloadLabel("Stock Management", "stock_management"),
      },
      {
        key: 'product/stock-adjustment',
        icon: preloadIcon(ControlOutlined, "stock_adjustment"),
        children: null,
        label: preloadLabel("Stock Adjustment", "stock_adjustment"),
      },
      {
        key: 'product/stock-transfer',
        icon: preloadIcon(SwapOutlined, "stock_transfer"),
        children: null,
        label: preloadLabel("Stock Transfer", "stock_transfer"),
      },
    ]
  }, 

  {
    key: 'purchase-group',
    icon: <ShoppingOutlined />,
    label: "Purchase",
    children: [
      {
        key: 'supplier',
        icon: preloadIcon(TruckOutlined, "supplier"),
        children: null,
        label: preloadLabel("Supplier", "supplier"),
      },  
      {
        key: 'purchase',
        icon: preloadIcon(FileTextOutlined, "purchase"),
        children: null,
        label: preloadLabel("List Purchase", "purchase"),
      }, 
      {
        key: 'purchase_product',
        icon: preloadIcon(ShoppingCartOutlined, "purchase_product"),
        children: null,
        label: preloadLabel("Purchase Product", "purchase_product"),
      },   
      {
        key: 'purchase_return',
        icon: preloadIcon(FileTextOutlined, "purchase_return"),
        children: null,
        label: preloadLabel("Purchase Return", "purchase_return"),
      },
    ]
  },

  {
    key: 'expanse-group',
    icon: <WalletOutlined />,
    label: "Expense",
    children: [
      {
        key: 'expanse_type',
        icon: preloadIcon(TagsOutlined, "expanse_type"),
        children: null,
        label: preloadLabel("Expense Type", "expanse_type"),
      },    
      {
        key: 'expanse',
        icon: preloadIcon(WalletOutlined, "expanse"),
        children: null,
        label: preloadLabel("Expense", "expanse"),
      }, 
    ]
  },

  {
    key: 'employee-group',
    icon: <TeamOutlined />,
    label: preloadLabel("Employee", "employee"),
    children: [
      {
        key: 'employee',
        icon: <UserOutlined />,
        children: null,
        label: preloadLabel("Employee", "employee"),
      },    
      {
        key: 'payroll',
        icon: <DollarOutlined />,
        children: null,
        label: preloadLabel("Payroll", "payroll"),
      }, 
    ]
  },
];

const systemItems = [
  {
    key: 'report-group',
    icon: <BarChartOutlined />,
    label: "Report",
    children: [
      { key: 'sale_summary', icon: <PieChartOutlined />, children: null, label: preloadLabel("Sale Summary", "sale_summary") },
      { key: 'expense_summary', icon: <DollarCircleOutlined />, children: null, label: preloadLabel("Expense Summary", "expense_summary") },
      { key: 'purchase_summary', icon: <FileTextOutlined />, children: null, label: preloadLabel("Purchase Summary", "purchase_summary") },
      { key: 'profit_loss', icon: preloadIcon(DollarCircleOutlined, "profit_loss"), children: null, label: preloadLabel("Profit & Loss", "profit_loss") },
      { key: 'new_customer_summary', icon: <UserAddOutlined />, children: null, label: preloadLabel("New Customer", "new_customer_summary") },
      { key: 'top_sale', icon: preloadIcon(TrophyOutlined, "top_sale_summary"), children: null, label: preloadLabel("Top Sale", "top_sale_summary") },
      { key: 'stock_report', icon: preloadIcon(BarChartOutlined, "stock_report"), children: null, label: preloadLabel("Stock Report", "stock_report") },
    ],
  },
  {
    key: 'user-group',
    icon: <UserOutlined />,
    label: preloadLabel("User", "user"),
    children: [
      { key: 'user', icon: preloadIcon(UserOutlined, "user"), children: null, label: preloadLabel("User", "user") },
      { key: 'role', icon: preloadIcon(SafetyCertificateOutlined, "role"), children: null, label: preloadLabel("Role", "role") },
      { key: 'role_permission', icon: preloadIcon(SafetyCertificateOutlined, "role_permission"), children: null, label: preloadLabel("Role Permission", "role_permission") },
    ],
  },
  {
    key: 'setting',
    icon: <SettingOutlined />,
    label: "Setting",
    children: [
      { key: 'general_setting', icon: <SettingOutlined />, children: null, label: preloadLabel("General Settings", "general_setting") },
      { key: 'currency', icon: <DollarOutlined />, children: null, label: "Currency" },
      { key: 'branch_management', icon: preloadIcon(BranchesOutlined, "branch_management"), children: null, label: preloadLabel("Branch Management", "branch_management") },
      { key: 'language', icon: <GlobalOutlined />, children: null, label: preloadLabel("Language", "language") },
    ],
  },
];

const items = [
  {
    type: 'group',
    key: 'core-group',
    label: 'CORE OPERATIONS',
    children: coreItems,
  },
  {
    type: 'group',
    key: 'management-group',
    label: 'MANAGEMENT',
    children: managementItems,
  },
  {
    type: 'group',
    key: 'system-group',
    label: 'SYSTEM & REPORTS',
    children: systemItems,
  },
];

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
};

const routePermissionKeys = {
  "/": "dashboard",
  "/pos": "pos",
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

const MainLayout = () => {
  const profile = getProfile();
  const allowedMenuItems = filterMenuItemsByPermissions(items, profile);
  const navigate = useNavigate();
  const location = useLocation();
  const requiredPermission = routePermissionKeys[normalizePathname(location.pathname)];
  const grantedRoutePermissions = new Set(
    (Array.isArray(profile?.permissions) ? profile.permissions : [])
      .filter((permission) => Number(permission.is_menu_web) === 1)
      .map((permission) => normalizeRouteKey(permission.web_route_key))
  );
  const canAccessRoute =
    Number(profile?.role_id) === 1 ||
    requiredPermission === undefined ||
    grantedRoutePermissions.has(normalizeRouteKey(requiredPermission));
  const [collapsed, setCollapsed] = useState(true);
  const [generalSettings, setGeneralSettings] = useState(defaultGeneralSettings);
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [notificationLoading, setNotificationLoading] = useState(false);
  const [notificationOpen, setNotificationOpen] = useState(false);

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
        <List
          className="notification-list"
          dataSource={notifications}
          rowKey="id"
          renderItem={(item) => (
            <List.Item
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
            </List.Item>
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

  const {
    token: { colorBgContainer, borderRadiusLG },
  } = theme.useToken();
  const selectedKey = location.pathname === '/'
    ? 'dashboard'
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
      key: 'profile',
      icon: <UserOutlined />,
      label: 'Profile',
      className: 'user-dropdown-profile',
    },
    {
      key: 'change-password',
      icon: <KeyOutlined />,
      label: 'Change Password',
      className: 'user-dropdown-password',
    },
    { type: 'divider' },
    {
      key: 'logout',
      icon: <LogoutOutlined />,
      danger: true,
      label: 'Logout',
      className: 'user-dropdown-logout',
    },
  ];

  return (
    <Layout className="admin-layout">
      <Sider
        className="admin-sider"
        width={270}
        collapsedWidth={80}
        collapsible
        collapsed={collapsed}
        onCollapse={value => setCollapsed(value)}
      >
        <div className="admin-sider-brand">
          <img
            className="admin-sider-brand-mark"
            src={generalSettings.store_logo || Logo1}
            alt={`${generalSettings.store_name || "Computer Shop"} logo`}
          />
          <span className="admin-sider-brand-name">
            {generalSettings.store_name || "COMPUTER SHOP"}
          </span>
        </div>
        <Menu
          theme="dark"
          mode="inline"
          items={allowedMenuItems}
          tooltip={{
            placement: 'right',
            color: '#0F5132',
            rootClassName: 'admin-menu-tooltip',
            autoAdjustOverflow: true,
          }}
          triggerSubMenuAction="click"
          subMenuOpenDelay={0.03}
          subMenuCloseDelay={0.1}
          selectedKeys={[selectedKey]}
          defaultOpenKeys={collapsed ? [] : [
            ...(location.pathname.startsWith('/product/')
              ? ['product-group']
              : []),
            ...(location.pathname === '/purchase' ||
            location.pathname === '/purchase_product' ||
            location.pathname === '/purchase_return'
              ? ['purchase-group']
              : []),
            ...([
              '/sale_summary',
              '/expense_summary',
              '/purchase_summary',
              '/profit_loss',
              '/new_customer_summary',
              '/top_sale',
              '/stock_report',
            ].includes(location.pathname)
              ? ['report-group']
              : []),
            ...(['/user', '/role', '/role_permission'].includes(location.pathname)
              ? ['user-group']
              : []),
            ...(['/general_setting', '/currency', '/branch_management', '/language'].includes(location.pathname)
              ? ['setting']
              : []),
          ]}
          onClick={({ key }) => navigate(key === 'dashboard' ? '/' : `/${key}`)}
        />
      </Sider>
      <Layout className="admin-main-layout">
        <div className='admin-header'>
          <div className='admin-brand'>
            <div className='admin-brand-copy'>
              <div className='txt-brand-name'>C|S</div>
            </div>
          </div>
          <div className='admin-user'>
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
               <Badge count={unreadCount} overflowCount={99} size="small">
                 <Button
                   className="topbar-icon-button"
                   type="text"
                   aria-label="Notifications"
                   icon={<IoIosNotifications className='icon-notify' />}
                 />
               </Badge>
             </Popover>
             <Button
               className="topbar-icon-button"
               type="text"
               aria-label="Internal messages"
               icon={<MdOutlineMarkEmailUnread className='icon-email' />}
               onClick={() => message.info("Internal messages are being prepared.")}
             />
             <div>
             </div>
            <div className='admin-user-copy'>
               <div className='admin-user-details'>
                 <div className='txt-username'>
                   {generalSettings.profile_name || profile?.name}
                 </div>
                 <div>{profile?.role_name}</div>
               </div>
               <Dropdown
                 menu={{
                   className: 'admin-user-dropdown',
                   items: itemsDropdown,
                   onClick: ({ key }) => {
                     if (key === "logout") {
                       onLogout();
                     } else if (key === "profile") {
                      message.info("Profile page is not available yet.");
                     } else if (key === "change-password") {
                      message.info("Change password is not available yet.");
                     }
                   },
                 }}
               >
                 <img
                   className='img-user'
                   src={generalSettings.profile_photo || Logo}
                   alt="User profile"
                 />
               </Dropdown>
            </div>
          </div>
        </div>
        <Content className="admin-content" style={{ margin: '10px' }}>
          
          <div 
            className='admin-body'
            style={{
              background: colorBgContainer,
              borderRadius: borderRadiusLG,
            }}
          >
            {canAccessRoute ? (
              <Outlet />
            ) : (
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
            )}
          </div>
        </Content>

      </Layout>
    </Layout>
  );
};
export default MainLayout;