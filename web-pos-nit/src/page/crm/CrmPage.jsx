import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Button,
  Drawer,
  Empty,
  Form,
  Input,
  InputNumber,
  Modal,
  Select,
  Spin,
  Tag,
  message,
} from "antd";
import {
  MdAdd,
  MdArrowForward,
  MdBarChart,
  MdBusiness,
  MdCalendarMonth,
  MdCheck,
  MdChevronLeft,
  MdChevronRight,
  MdClose,
  MdDarkMode,
  MdDashboard,
  MdDoubleArrow,
  MdDragIndicator,
  MdEmail,
  MdEmojiEvents,
  MdFilterList,
  MdGroups,
  MdHeadsetMic,
  MdLanguage,
  MdLightMode,
  MdLink,
  MdLocalPhone,
  MdLocationOn,
  MdMessage,
  MdNotificationsNone,
  MdQrCodeScanner,
  MdSearch,
  MdSettings,
  MdShield,
  MdShowChart,
  MdTimeline,
  MdTune,
  MdViewKanban,
} from "react-icons/md";
import MainPage from "../../component/layout/MainPage";
import { request } from "../../util/helper";
import {
  defaultGeneralSettings,
  getGeneralSettings,
} from "../../store/generalSettings.store";
import { getProfile } from "../../store/profile.store";
import "./CrmPage.css";

const CRM_STAGES = [
  { name: "New Lead", color: "slate" },
  { name: "VIP Lead", color: "purple" },
  { name: "Pending Quote", color: "amber" },
  { name: "Follow-Up Due", color: "rose" },
  { name: "Customer", color: "emerald" },
];

const DEAL_STAGES = [
  { name: "lead", label: "Lead", color: "slate", probability: 20 },
  { name: "qualified", label: "Qualified", color: "blue", probability: 40 },
  { name: "proposal", label: "Proposal", color: "purple", probability: 60 },
  { name: "negotiation", label: "Negotiation", color: "amber", probability: 80 },
  { name: "won", label: "Won", color: "emerald", probability: 100 },
  { name: "lost", label: "Lost", color: "rose", probability: 0 },
];

const NAV_ITEMS = [
  { key: "overview", label: "CRM Overview", icon: MdDashboard, tone: "emerald" },
  { key: "pipeline", label: "Sales Pipeline", icon: MdShowChart, tone: "blue" },
  { key: "followups", label: "Follow-ups", icon: MdCalendarMonth, tone: "amber" },
  { key: "customers", label: "CRM Customers", icon: MdGroups, tone: "cyan" },
  { key: "settings", label: "CRM Settings", icon: MdSettings, tone: "purple" },
];

const MODULES = [
  {
    key: "overview",
    label: "CRM Overview",
    description: "Customer KPIs and CRM stage distribution.",
    icon: MdDashboard,
    locked: true,
  },
  {
    key: "pipeline",
    label: "Sales Pipeline",
    description: "Manage deals, values, probability, and sales stages.",
    icon: MdViewKanban,
  },
  {
    key: "followups",
    label: "Follow-ups",
    description: "Schedule customer tasks and track completion.",
    icon: MdCalendarMonth,
  },
  {
    key: "customers",
    label: "CRM Customers",
    description: "Customer directory, contact details, and Telegram.",
    icon: MdGroups,
  },
];

const INITIAL_MODULES = {
  overview: true,
  pipeline: true,
  followups: true,
  customers: true,
};

const TYPE_OPTIONS = ["VIP", "RICE", "NORMAL"].map((value) => ({
  label: value,
  value,
}));

const getInitials = (value) =>
  String(value || "?")
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0] || "")
    .join("")
    .toUpperCase();

const formatDate = (value) => {
  if (!value) return "Not available";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Not available";
  return date.toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
};

const getMonthKey = (value) => String(value || "").slice(0, 7);

const getRecentRegistrationMonths = (customers) => {
  const now = new Date();
  return Array.from({ length: 6 }, (_, index) => {
    const date = new Date(now.getFullYear(), now.getMonth() - 5 + index, 1);
    const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
    return {
      key,
      label: date.toLocaleDateString(undefined, { month: "short" }),
      count: customers.filter((customer) => getMonthKey(customer.create_at) === key).length,
      current: index === 5,
    };
  });
};

const getStageColor = (stage) =>
  CRM_STAGES.find((item) => item.name === stage)?.color || "slate";

const getDealStage = (stage) =>
  DEAL_STAGES.find((item) => item.name === stage);

const formatCurrency = (value, decimals = 0) =>
  `$${Number(value || 0).toLocaleString("en-US", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: Math.max(decimals, 2),
  })}`;

const parseDateTime = (value) => {
  if (!value) return null;
  const normalized = String(value).replace(
    /^(\d{4}-\d{2}-\d{2}) (\d{2}:\d{2}(?::\d{2})?)$/,
    "$1T$2"
  );
  const date = new Date(normalized);
  return Number.isNaN(date.getTime()) ? null : date;
};

const formatDateTime = (value) => {
  const date = parseDateTime(value);
  return date
    ? date.toLocaleString(undefined, {
      year: "numeric",
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
    })
    : "Not scheduled";
};

const toDateTimeLocalValue = (date = new Date()) => {
  const localDate = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
  return localDate.toISOString().slice(0, 16);
};

const getStoredModules = () => {
  try {
    const stored = JSON.parse(localStorage.getItem("crm-visible-modules") || "null");
    return stored && typeof stored === "object"
      ? { ...INITIAL_MODULES, ...stored, overview: true }
      : INITIAL_MODULES;
  } catch {
    return INITIAL_MODULES;
  }
};

const getApiError = (response, fallback) =>
  response?.error || response?.message || fallback;

const getCrmCustomers = async () => {
  const response = await request("crm", "GET");
  if (!response || response.error || !Array.isArray(response.list)) {
    throw new Error(getApiError(response, "Could not load CRM customers."));
  }
  return response.list.map((customer) => ({
    ...customer,
    id: Number(customer.id),
    stage: CRM_STAGES.some((stage) => stage.name === customer.stage)
      ? customer.stage
      : "New Lead",
  }));
};

const getCrmList = async (path, fallback) => {
  const response = await request(path, "GET");
  if (!response || response.error || !Array.isArray(response.list)) {
    throw new Error(getApiError(response, fallback));
  }
  return response.list;
};

function CrmPage() {
  const profile = getProfile();
  const [darkTheme, setDarkTheme] = useState(true);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [generalSettings] = useState(() => {
    try {
      return getGeneralSettings();
    } catch {
      return defaultGeneralSettings;
    }
  });
  const [customers, setCustomers] = useState([]);
  const [deals, setDeals] = useState([]);
  const [followups, setFollowups] = useState([]);
  const [activities, setActivities] = useState([]);
  const [activeView, setActiveView] = useState("overview");
  const [searchText, setSearchText] = useState("");
  const [customerFilter, setCustomerFilter] = useState("All");
  const [followupFilter, setFollowupFilter] = useState("all");
  const [modules, setModules] = useState(getStoredModules);
  const [loading, setLoading] = useState(true);
  const [savingStage, setSavingStage] = useState(null);
  const [savingDeal, setSavingDeal] = useState(null);
  const [savingFollowup, setSavingFollowup] = useState(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [creatingCustomer, setCreatingCustomer] = useState(false);
  const [dealModalOpen, setDealModalOpen] = useState(false);
  const [followupModalOpen, setFollowupModalOpen] = useState(false);
  const [creatingDeal, setCreatingDeal] = useState(false);
  const [creatingFollowup, setCreatingFollowup] = useState(false);
  const [drawerCustomer, setDrawerCustomer] = useState(null);
  const [telegramModal, setTelegramModal] = useState(null);
  const [telegramMessage, setTelegramMessage] = useState("");
  const [sendingTelegram, setSendingTelegram] = useState(false);
  const [customerForm] = Form.useForm();
  const [dealForm] = Form.useForm();
  const [followupForm] = Form.useForm();

  const loadWorkspaceData = useCallback(async (showSpinner = true) => {
    if (showSpinner) setLoading(true);
    try {
      const [customerList, dealList, followupList, activityList] = await Promise.all([
        getCrmCustomers(),
        getCrmList("crm/deals", "Could not load CRM deals."),
        getCrmList("crm/followups", "Could not load scheduled follow-ups."),
        getCrmList("crm/activities", "Could not load CRM activity."),
      ]);
      const normalizedDeals = dealList.map((deal) => ({
        ...deal,
        id: Number(deal.id),
        customer_id: Number(deal.customer_id),
        value: Number(deal.value),
        probability: Number(deal.probability),
      }));
      const normalizedFollowups = followupList.map((followup) => ({
        ...followup,
        id: Number(followup.id),
        customer_id: Number(followup.customer_id),
      }));
      setCustomers(customerList);
      setDeals(normalizedDeals);
      setFollowups(normalizedFollowups);
      setActivities(activityList);
      setDrawerCustomer((current) =>
        current ? customerList.find((customer) => customer.id === current.id) || null : null
      );
    } catch (error) {
      message.error(error.message || "Could not load CRM workspace.");
    } finally {
      if (showSpinner) setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadWorkspaceData();
  }, [loadWorkspaceData]);

  useEffect(() => {
    localStorage.setItem("crm-visible-modules", JSON.stringify(modules));
  }, [modules]);

  const normalizedSearch = searchText.trim().toLowerCase();
  const searchedCustomers = useMemo(
    () => customers.filter((customer) => {
      if (!normalizedSearch) return true;
      return [
        customer.name,
        customer.email,
        customer.tel,
        customer.address,
        customer.telegram_username,
        customer.customer_category,
      ].some((value) => String(value || "").toLowerCase().includes(normalizedSearch));
    }),
    [customers, normalizedSearch]
  );
  const visibleCustomers = useMemo(
    () => searchedCustomers.filter((customer) =>
      customerFilter === "All" || customer.stage === customerFilter
    ),
    [searchedCustomers, customerFilter]
  );

  const stageCounts = useMemo(() => DEAL_STAGES.map((stage) => {
    const stageDeals = deals.filter((deal) => deal.stage === stage.name);
    return {
      ...stage,
      deals: stageDeals,
      visibleDeals: stageDeals.filter((deal) =>
        !normalizedSearch || `${deal.title} ${deal.customer_name}`.toLowerCase().includes(normalizedSearch)
      ),
      totalValue: stageDeals.reduce((total, deal) => total + deal.value, 0),
    };
  }), [deals, normalizedSearch]);
  const searchedFollowups = useMemo(
    () => followups.filter((followup) =>
      !normalizedSearch || `${followup.title} ${followup.customer_name}`.toLowerCase().includes(normalizedSearch)
    ),
    [followups, normalizedSearch]
  );
  const linkedCustomers = customers.filter((customer) => Boolean(customer.telegram_linked));
  const pendingFollowups = followups.filter((followup) => followup.status === "pending").length;
  const customerForId = (id) => customers.find((customer) => customer.id === Number(id));
  const enabledNav = NAV_ITEMS.filter((item) =>
    item.key === "settings" || modules[item.key]
  );

  const switchView = (view) => {
    if (view !== "settings" && !modules[view]) {
      message.info("Enable this CRM module in CRM Settings to open it.");
      return;
    }
    setActiveView(view);
  };

  const updateStage = async (customer, stage) => {
    if (!CRM_STAGES.some((item) => item.name === stage) || customer.stage === stage) return;
    const oldStage = customer.stage;
    setSavingStage(customer.id);
    setCustomers((current) => current.map((item) =>
      item.id === customer.id ? { ...item, stage } : item
    ));
    try {
      const response = await request("crm/stage", "PUT", {
        customer_id: customer.id,
        stage,
      });
      if (!response || response.error) {
        throw new Error(getApiError(response, "Could not update CRM stage."));
      }
      if (stage === "Follow-Up Due" && response.telegram_status === "sent") {
        message.success("Stage updated and Telegram follow-up sent.");
      } else if (stage === "Follow-Up Due" && response.telegram_status === "failed") {
        message.warning("Stage updated, but the Telegram follow-up could not be sent.");
      } else if (stage === "Follow-Up Due" && response.telegram_status === "not_linked") {
        message.info("Stage updated. Customer has not linked Telegram yet.");
      } else if (stage === "Follow-Up Due" && response.telegram_status === "not_configured") {
        message.warning("Stage updated, but Telegram is not configured.");
      } else if (stage === "Follow-Up Due" && response.telegram_status === "disabled") {
        message.info("Stage updated. Automatic Telegram messages are disabled.");
      } else if (stage === "Follow-Up Due" && response.telegram_status === "cooldown") {
        message.info("Stage updated. A Telegram follow-up was recently sent.");
      } else {
        message.success("CRM stage updated.");
      }
      await loadWorkspaceData(false);
    } catch (error) {
      setCustomers((current) => current.map((item) =>
        item.id === customer.id ? { ...item, stage: oldStage } : item
      ));
      message.error(error.message || "Could not update CRM stage.");
    } finally {
      setSavingStage(null);
    }
  };

  const createCustomer = async (values) => {
    setCreatingCustomer(true);
    try {
      const response = await request("customer", "POST", {
        name: values.name.trim(),
        tel: values.tel?.trim() || "",
        email: values.email?.trim() || "",
        address: values.address?.trim() || "",
        gender: Number(values.gender),
        customer_category: values.customer_category || "NORMAL",
        discount_type: "none",
        discount_value: 0,
      });
      if (!response || response.error) {
        throw new Error(getApiError(response, "Could not create customer."));
      }
      message.success("Customer added to CRM.");
      setModalOpen(false);
      customerForm.resetFields();
      await loadWorkspaceData(false);
      setActiveView("customers");
    } catch (error) {
      message.error(error.message || "Could not create customer.");
    } finally {
      setCreatingCustomer(false);
    }
  };

  const createDeal = async (values) => {
    setCreatingDeal(true);
    try {
      const response = await request("crm/deals", "POST", {
        title: values.title.trim(),
        customer_id: Number(values.customer_id),
        value: Number(values.value),
        stage: values.stage,
        probability: Number(values.probability),
        close_date: values.close_date || null,
        tag: values.tag?.trim() || "",
      });
      if (!response || response.error) {
        throw new Error(getApiError(response, "Could not create deal."));
      }
      message.success("Deal added to the sales pipeline.");
      setDealModalOpen(false);
      dealForm.resetFields();
      await loadWorkspaceData(false);
    } catch (error) {
      message.error(error.message || "Could not create deal.");
    } finally {
      setCreatingDeal(false);
    }
  };

  const updateDealStage = async (deal, stage) => {
    if (!getDealStage(stage) || deal.stage === stage) return;
    setSavingDeal(deal.id);
    try {
      const response = await request("crm/deals/stage", "PUT", {
        deal_id: deal.id,
        stage,
      });
      if (!response || response.error) {
        throw new Error(getApiError(response, "Could not update deal stage."));
      }
      await loadWorkspaceData(false);
      message.success(`Deal moved to ${getDealStage(stage).label}.`);
    } catch (error) {
      message.error(error.message || "Could not update deal stage.");
    } finally {
      setSavingDeal(null);
    }
  };

  const createFollowup = async (values) => {
    setCreatingFollowup(true);
    try {
      const response = await request("crm/followups", "POST", {
        title: values.title.trim(),
        customer_id: Number(values.customer_id),
        channel: values.channel,
        priority: values.priority,
        due_at: values.due_at,
      });
      if (!response || response.error) {
        throw new Error(getApiError(response, "Could not schedule follow-up."));
      }
      message.success("Follow-up scheduled.");
      setFollowupModalOpen(false);
      followupForm.resetFields();
      await loadWorkspaceData(false);
    } catch (error) {
      message.error(error.message || "Could not schedule follow-up.");
    } finally {
      setCreatingFollowup(false);
    }
  };

  const updateFollowupStatus = async (followup, status) => {
    if (!["pending", "completed"].includes(status) || followup.status === status) return;
    setSavingFollowup(followup.id);
    try {
      const response = await request("crm/followups/status", "PUT", {
        followup_id: followup.id,
        status,
      });
      if (!response || response.error) {
        throw new Error(getApiError(response, "Could not update follow-up."));
      }
      await loadWorkspaceData(false);
      message.success(status === "completed" ? "Follow-up completed." : "Follow-up reopened.");
    } catch (error) {
      message.error(error.message || "Could not update follow-up.");
    } finally {
      setSavingFollowup(null);
    }
  };

  const createTelegramLink = async (customer) => {
    try {
      const response = await request("crm/telegram/link", "POST", {
        customer_id: customer.id,
      });
      if (!response || response.error || !response.url) {
        throw new Error(getApiError(response, "Could not create Telegram link."));
      }
      Modal.info({
        title: `Telegram link for ${customer.name}`,
        content: (
          <div className="crm-telegram-link-content">
            <p>Share this link with the customer to connect their Telegram account. It expires in {response.expires_in_minutes || 30} minutes.</p>
            <Input value={response.url} readOnly onFocus={(event) => event.target.select()} />
            <Button
              type="primary"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(response.url);
                  message.success("Telegram link copied.");
                } catch {
                  message.error("Could not copy the Telegram link. Select and copy it manually.");
                }
              }}
            >
              Copy link
            </Button>
          </div>
        ),
        okText: "Close",
      });
    } catch (error) {
      message.error(error.message || "Could not create Telegram link.");
    }
  };

  const sendTelegram = async () => {
    if (!telegramModal) return;
    const text = telegramMessage.trim();
    if (!text) {
      message.warning("Enter a message to send.");
      return;
    }
    setSendingTelegram(true);
    try {
      const response = await request("crm/telegram/message", "POST", {
        customer_id: telegramModal.id,
        message: text,
      });
      if (!response || response.error) {
        throw new Error(getApiError(response, "Could not send Telegram message."));
      }
      message.success("Telegram message sent.");
      setTelegramModal(null);
      setTelegramMessage("");
    } catch (error) {
      message.error(error.message || "Could not send Telegram message.");
    } finally {
      setSendingTelegram(false);
    }
  };

  const applyModuleToggle = (key, enabled) => {
    if (key === "overview") return;
    const nextModules = { ...modules, [key]: enabled };
    setModules(nextModules);
    if (!enabled && activeView === key) setActiveView("overview");
  };

  const primaryAction = () => {
    if (activeView === "pipeline") {
      setDealModalOpen(true);
      return;
    }
    if (activeView === "followups") {
      setFollowupModalOpen(true);
      return;
    }
    if (activeView === "customers" || activeView === "overview") {
      setModalOpen(true);
    }
  };

  const primaryLabel = activeView === "pipeline"
    ? "New Deal"
    : activeView === "followups"
      ? "Schedule Follow-up"
      : "New Customer";

  return (
    <MainPage>
      <div className={`crm-workspace ${darkTheme ? "crm-dark" : ""} ${sidebarCollapsed ? "is-collapsed" : ""}`}>
        <aside className="crm-sidebar">
          <div className="crm-brand">
            <span className="crm-brand-mark"><MdDashboard /></span>
            <span className="crm-brand-text">
              <strong>CRM Workspace</strong>
              <small>Workspace Pro • Enterprise Suite</small>
              <span className="crm-brand-live">
                <i aria-hidden="true" />
                Live Sync
              </span>
            </span>
          </div>

          <div className="crm-nav-section-label">CUSTOMER RELATIONSHIPS</div>
          <nav className="crm-nav" aria-label="CRM navigation">
            {enabledNav.map(({ key, label, icon: Icon, tone }) => (
              <button
                type="button"
                key={key}
                title={label}
                className={`crm-nav-item crm-nav-tone-${tone} ${activeView === key ? "is-active" : ""}`}
                onClick={() => switchView(key)}
              >
                <Icon />
                <span>{label}</span>
                {key === "followups" && pendingFollowups > 0 && (
                  <span className="crm-nav-count">{pendingFollowups}</span>
                )}
              </button>
            ))}
          </nav>

          <div className="crm-nav-section-label crm-admin-section-label">ADMINISTRATION</div>
          <nav className="crm-nav crm-nav-admin" aria-label="CRM administration">
            <button
              type="button"
              title="Team Activity"
              className="crm-nav-item crm-nav-tone-blue"
              onClick={() => switchView("overview")}
            >
              <MdTimeline />
              <span>Team Activity</span>
            </button>
            <button
              type="button"
              title="Reports & Analytics"
              className="crm-nav-item crm-nav-tone-amber"
              onClick={() => window.location.assign("/sale_summary")}
            >
              <MdBarChart />
              <span>Reports &amp; Analytics</span>
            </button>
          </nav>

          <button
            type="button"
            className="crm-collapse-btn"
            onClick={() => setSidebarCollapsed((value) => !value)}
          >
            <MdDoubleArrow className={sidebarCollapsed ? "is-rotated" : ""} />
            <span>Collapse Sidebar</span>
          </button>
        </aside>

        <div className="crm-main">
          <header className="crm-topbar">
            <div className="crm-topbar-title">
              <h1>{activeView === "overview" ? "CRM Overview" : NAV_ITEMS.find((item) => item.key === activeView)?.label || "CRM"}</h1>
              <span className="crm-live-badge">
                <i aria-hidden="true" />
                Connected • Live Sync
              </span>
            </div>
            <div className="crm-topbar-actions">
              <div className="crm-search-box">
                <MdSearch className="crm-search-icon" />
                <input
                  type="text"
                  value={searchText}
                  onChange={(event) => setSearchText(event.target.value)}
                  placeholder="Search deals, contacts, pipeline stages, customers..."
                  aria-label="Search customers and contacts"
                />
                <button type="button" className="crm-search-tool" aria-label="Scan barcode"><MdQrCodeScanner /></button>
                <button type="button" className="crm-search-tool" aria-label="Filter"><MdTune /></button>
              </div>
              <button type="button" className="crm-lang-pill">
                <MdLanguage />
                <span>EN / ខ្មែរ</span>
              </button>
              <div className="crm-theme-toggle" aria-label="Appearance">
                <button
                  type="button"
                  className={!darkTheme ? "is-active" : ""}
                  aria-label="Light appearance"
                  onClick={() => setDarkTheme(false)}
                >
                  <MdLightMode />
                </button>
                <button
                  type="button"
                  className={darkTheme ? "is-active" : ""}
                  aria-label="Dark appearance"
                  onClick={() => setDarkTheme(true)}
                >
                  <MdDarkMode />
                </button>
              </div>
              <button type="button" className="crm-topbar-icon" aria-label="Support"><MdHeadsetMic /></button>
              <button type="button" className="crm-topbar-icon crm-has-dot" aria-label="Notifications"><MdNotificationsNone /></button>
              {activeView !== "overview" && (
                <Button type="primary" icon={<MdAdd />} onClick={primaryAction}>
                  {primaryLabel}
                </Button>
              )}
              <div className="crm-user-profile" title={profile?.name || "User"}>
                {generalSettings.profile_photo ? (
                  <img className="crm-user-photo" src={generalSettings.profile_photo} alt="User profile" />
                ) : (
                  <div className="crm-user-avatar">{getInitials(generalSettings.profile_name || profile?.name || profile?.username || "User")}</div>
                )}
                <div className="crm-user-copy">
                  <strong>{generalSettings.profile_name || profile?.name || "MONY"}</strong>
                  <small>{profile?.role_name || "Admin"}</small>
                </div>
              </div>
            </div>
          </header>

          <main className="crm-content">
            {loading ? (
              <div className="crm-loading"><Spin size="large" /><span>Loading CRM workspace...</span></div>
            ) : activeView === "overview" ? (
              <OverviewView
                customers={customers}
                deals={deals}
                stageCounts={stageCounts}
                followups={followups}
                activities={activities}
                pendingFollowups={pendingFollowups}
                onNavigate={switchView}
                onOpenCustomer={(id) => {
                  const customer = customerForId(id);
                  if (customer) setDrawerCustomer(customer);
                }}
                onUpdateFollowupStatus={updateFollowupStatus}
                savingFollowup={savingFollowup}
              />
            ) : activeView === "pipeline" ? (
              <PipelineView
                stageCounts={stageCounts}
                onOpenCustomer={(deal) => {
                  const customer = customerForId(deal.customer_id);
                  if (customer) setDrawerCustomer(customer);
                }}
                onUpdateStage={updateDealStage}
                savingDeal={savingDeal}
              />
            ) : activeView === "followups" ? (
              <FollowupsView
                followups={searchedFollowups}
                filter={followupFilter}
                setFilter={setFollowupFilter}
                onOpenCustomer={(followup) => {
                  const customer = customerForId(followup.customer_id);
                  if (customer) setDrawerCustomer(customer);
                }}
                onUpdateStatus={updateFollowupStatus}
                savingFollowup={savingFollowup}
              />
            ) : activeView === "customers" ? (
              <CustomersView
                customers={visibleCustomers}
                allCount={customers.length}
                filter={customerFilter}
                setFilter={setCustomerFilter}
                searchText={searchText}
                onOpenCustomer={setDrawerCustomer}
                onCreateTelegramLink={createTelegramLink}
                onSendTelegram={(customer) => { setTelegramModal(customer); setTelegramMessage(""); }}
              />
            ) : (
              <SettingsView modules={modules} onToggle={applyModuleToggle} />
            )}
          </main>
        </div>
      </div>

      <Modal
        title="Add customer"
        open={modalOpen}
        onCancel={() => { setModalOpen(false); customerForm.resetFields(); }}
        onOk={() => customerForm.submit()}
        okText="Save customer"
        confirmLoading={creatingCustomer}
        destroyOnHidden
      >
        <Form form={customerForm} layout="vertical" onFinish={createCustomer} initialValues={{ customer_category: "NORMAL" }}>
          <Form.Item name="name" label="Full name" rules={[{ required: true, whitespace: true, message: "Enter the customer name." }, { max: 120, message: "Name must be 120 characters or fewer." }]}>
            <Input autoComplete="name" placeholder="Customer name" />
          </Form.Item>
          <div className="crm-form-row">
            <Form.Item name="tel" label="Phone" rules={[{ max: 18, message: "Phone must be 18 characters or fewer." }]}>
              <Input autoComplete="tel" placeholder="Phone number" />
            </Form.Item>
            <Form.Item name="email" label="Email" rules={[{ type: "email", message: "Enter a valid email address." }, { max: 120, message: "Email must be 120 characters or fewer." }]}>
              <Input autoComplete="email" placeholder="Email address" />
            </Form.Item>
          </div>
          <Form.Item name="address" label="Address">
            <Input placeholder="Address" />
          </Form.Item>
          <div className="crm-form-row">
            <Form.Item name="gender" label="Gender" rules={[{ required: true, message: "Select a gender." }]}>
              <Select options={[{ label: "Female", value: 0 }, { label: "Male", value: 1 }]} placeholder="Select gender" />
            </Form.Item>
            <Form.Item name="customer_category" label="Customer type" rules={[{ required: true, message: "Select customer type." }]}>
              <Select options={TYPE_OPTIONS} />
            </Form.Item>
          </div>
        </Form>
      </Modal>

      <Modal
        title="Create deal"
        open={dealModalOpen}
        onCancel={() => { setDealModalOpen(false); dealForm.resetFields(); }}
        onOk={() => dealForm.submit()}
        okText="Save deal"
        confirmLoading={creatingDeal}
        destroyOnHidden
      >
        <Form
          form={dealForm}
          layout="vertical"
          onFinish={createDeal}
          initialValues={{ stage: "lead", probability: 20, value: 0 }}
        >
          <Form.Item name="title" label="Deal name" rules={[{ required: true, whitespace: true }, { max: 180 }]}>
            <Input placeholder="e.g. Annual supply contract" />
          </Form.Item>
          <Form.Item name="customer_id" label="Customer" rules={[{ required: true, message: "Select a customer." }]}>
            <Select
              showSearch
              optionFilterProp="label"
              placeholder="Select customer"
              options={customers.map((customer) => ({
                label: customer.name,
                value: customer.id,
              }))}
            />
          </Form.Item>
          <div className="crm-form-row">
            <Form.Item name="value" label="Deal value" rules={[{ required: true, type: "number", min: 0 }]}>
              <InputNumber min={0} step={0.01} prefix="$" style={{ width: "100%" }} />
            </Form.Item>
            <Form.Item name="stage" label="Stage" rules={[{ required: true }]}>
              <Select
                options={DEAL_STAGES.map((stage) => ({ label: stage.label, value: stage.name }))}
                onChange={(stage) => dealForm.setFieldValue("probability", getDealStage(stage).probability)}
              />
            </Form.Item>
          </div>
          <div className="crm-form-row">
            <Form.Item name="probability" label="Probability (%)" rules={[{ required: true, type: "number", min: 0, max: 100 }]}>
              <InputNumber min={0} max={100} style={{ width: "100%" }} />
            </Form.Item>
            <Form.Item name="close_date" label="Expected close date">
              <Input type="date" />
            </Form.Item>
          </div>
          <Form.Item name="tag" label="Tag" rules={[{ max: 80 }]}>
            <Input placeholder="e.g. Enterprise" />
          </Form.Item>
        </Form>
      </Modal>

      <Modal
        title="Schedule follow-up"
        open={followupModalOpen}
        onCancel={() => { setFollowupModalOpen(false); followupForm.resetFields(); }}
        onOk={() => followupForm.submit()}
        okText="Schedule"
        confirmLoading={creatingFollowup}
        destroyOnHidden
      >
        <Form
          form={followupForm}
          layout="vertical"
          onFinish={createFollowup}
          initialValues={{
            channel: "call",
            priority: "Medium",
            due_at: toDateTimeLocalValue(new Date(Date.now() + 60 * 60 * 1000)),
          }}
        >
          <Form.Item name="title" label="Task" rules={[{ required: true, whitespace: true }, { max: 200 }]}>
            <Input placeholder="e.g. Call to discuss the proposal" />
          </Form.Item>
          <Form.Item name="customer_id" label="Customer" rules={[{ required: true, message: "Select a customer." }]}>
            <Select
              showSearch
              optionFilterProp="label"
              placeholder="Select customer"
              options={customers.map((customer) => ({
                label: customer.name,
                value: customer.id,
              }))}
            />
          </Form.Item>
          <div className="crm-form-row">
            <Form.Item name="channel" label="Channel" rules={[{ required: true }]}>
              <Select options={[
                { label: "Phone call", value: "call" },
                { label: "Email", value: "email" },
                { label: "Meeting", value: "meeting" },
              ]} />
            </Form.Item>
            <Form.Item name="priority" label="Priority" rules={[{ required: true }]}>
              <Select options={["High", "Medium", "Low"].map((priority) => ({
                label: priority,
                value: priority,
              }))} />
            </Form.Item>
          </div>
          <Form.Item name="due_at" label="Due date and time" rules={[{ required: true, message: "Choose a due date and time." }]}>
            <Input type="datetime-local" />
          </Form.Item>
        </Form>
      </Modal>

      <Drawer
        open={Boolean(drawerCustomer)}
        onClose={() => setDrawerCustomer(null)}
        size="default"
        styles={{ wrapper: { width: 420, maxWidth: "100vw" } }}
        title={null}
        closable={false}
        destroyOnHidden
      >
        {drawerCustomer && (
          <CustomerDrawer
            customer={drawerCustomer}
            onClose={() => setDrawerCustomer(null)}
            onCreateTelegramLink={createTelegramLink}
            onSendTelegram={(customer) => { setTelegramModal(customer); setTelegramMessage(""); }}
            onUpdateStage={(stage) => updateStage(drawerCustomer, stage)}
            savingStage={savingStage === drawerCustomer.id}
          />
        )}
      </Drawer>

      <Modal
        title={`Message ${telegramModal?.name || "customer"} on Telegram`}
        open={Boolean(telegramModal)}
        onCancel={() => { setTelegramModal(null); setTelegramMessage(""); }}
        onOk={sendTelegram}
        okText="Send message"
        confirmLoading={sendingTelegram}
      >
        <Input.TextArea
          rows={5}
          maxLength={4096}
          showCount
          value={telegramMessage}
          onChange={(event) => setTelegramMessage(event.target.value)}
          placeholder="Write a message..."
        />
      </Modal>
    </MainPage>
  );
}

function MetricSparkline({ values = [2, 3.2, 2.7, 4.1, 3.8, 5.2] }) {
  const min = Math.min(...values, 0);
  const max = Math.max(...values, 1);
  const span = max - min || 1;
  const pts = values.map((val, idx) => ({
    x: 4 + (idx / (values.length - 1)) * 56,
    y: 26 - ((val - min) / span) * 20,
  }));
  const d = pts.reduce((acc, p, i, arr) => {
    if (i === 0) return `M ${p.x} ${p.y}`;
    const prev = arr[i - 1];
    const cx = (prev.x + p.x) / 2;
    return `${acc} C ${cx} ${prev.y}, ${cx} ${p.y}, ${p.x} ${p.y}`;
  }, "");
  const last = pts[pts.length - 1];
  return (
    <svg className="crm-metric-spark" viewBox="0 0 64 30" aria-hidden="true">
      <path d={d} fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" />
      <circle cx={last.x} cy={last.y} r="2.8" fill="currentColor" />
    </svg>
  );
}

function MetricCard({ title, value, caption, badge, icon: Icon, tone, sparkValues, onClick }) {
  return (
    <button type="button" className={`crm-metric-card crm-tone-${tone}`} onClick={onClick}>
      <div className="crm-metric-heading">
        <span className="crm-metric-icon"><Icon /></span>
        {badge && <span className="crm-metric-badge">{badge}</span>}
      </div>
      <span className="crm-metric-title">{title}</span>
      <div className="crm-metric-bottom">
        <div>
          <strong>{value}</strong>
          <span className="crm-metric-caption">{caption}</span>
        </div>
        <MetricSparkline values={sparkValues} />
      </div>
    </button>
  );
}

function OverviewView({
  customers,
  deals,
  stageCounts,
  followups,
  activities,
  pendingFollowups,
  onNavigate,
  onOpenCustomer,
  onUpdateFollowupStatus,
  savingFollowup,
}) {
  const activeDeals = deals.filter((deal) => !["won", "lost"].includes(deal.stage));
  const pipelineValue = activeDeals.reduce((total, deal) => total + deal.value, 0);
  const wonThisMonth = deals.filter((deal) =>
    deal.stage === "won" &&
    getMonthKey(deal.won_at) === getMonthKey(new Date().toISOString())
  );
  const openFollowups = followups
    .filter((followup) => followup.status === "pending")
    .slice(0, 5);
  const totalStageValue = stageCounts.reduce((total, stage) => total + stage.totalValue, 0);
  const registrationMonths = getRecentRegistrationMonths(customers);
  const maxRegistrationCount = Math.max(1, ...registrationMonths.map((month) => month.count));

  const wonAmount = wonThisMonth.reduce((total, deal) => total + deal.value, 0);

  return (
    <div className="crm-view crm-view-animate">
      <section className="crm-metrics-grid">
        <MetricCard
          title="OPEN PIPELINE VALUE"
          value={formatCurrency(pipelineValue, 2)}
          caption="Weighted deal amount not included"
          badge="+14.2%"
          icon={MdBusiness}
          tone="green"
          sparkValues={[2, 3.1, 2.5, 4.0, 3.6, 5.5]}
          onClick={() => onNavigate("pipeline")}
        />
        <MetricCard
          title="ACTIVE DEALS"
          value={activeDeals.length.toLocaleString()}
          caption={`${customers.length.toLocaleString()} CRM customers`}
          icon={MdGroups}
          tone="blue"
          sparkValues={[1.8, 2.6, 2.2, 3.6, 3.2, 4.8]}
          onClick={() => onNavigate("pipeline")}
        />
        <MetricCard
          title="WON THIS MONTH"
          value={formatCurrency(wonAmount, 2)}
          caption={`${wonThisMonth.length} deals closed`}
          icon={MdEmojiEvents}
          tone="purple"
          sparkValues={[1.5, 2.2, 2.0, 3.3, 2.9, 4.6]}
          onClick={() => onNavigate("pipeline")}
        />
        <MetricCard
          title="PENDING FOLLOW-UPS"
          value={pendingFollowups.toLocaleString()}
          caption="Tasks"
          icon={MdCalendarMonth}
          tone="amber"
          sparkValues={[1.6, 2.9, 2.1, 3.4, 2.8, 4.2]}
          onClick={() => onNavigate("followups")}
        />
      </section>

      <div className="crm-overview-grid">
        <section className="crm-panel crm-registration-panel">
          <div className="crm-panel-heading">
            <div>
              <h3>Deal Pipeline</h3>
              <p>Live deals grouped by current stage</p>
            </div>
            <span className="crm-chart-legend"><i /> Total Deal Value</span>
          </div>
          <div className="crm-stage-breakdown">
            {stageCounts.map((stage) => {
              const share = totalStageValue ? (stage.totalValue / totalStageValue) * 100 : 0;
              return (
                <div className="crm-stage-summary" key={stage.name}>
                  <div className="crm-stage-summary-label">
                    <span className={`crm-stage-pill tone-${stage.color}`}>
                      <i className={`crm-stage-dot tone-${stage.color}`} />
                      {stage.label}
                    </span>
                    <strong>{stage.deals.length} • {formatCurrency(stage.totalValue)}</strong>
                  </div>
                  <div className="crm-stage-track"><span className={`tone-${stage.color}`} style={{ width: `${Math.max(share, stage.deals.length > 0 ? 12 : 0)}%` }} /></div>
                </div>
              );
            })}
          </div>
          <div className="crm-stage-panel-footer">
            <Button block onClick={() => onNavigate("pipeline")}>Open Sales Pipeline Board <MdArrowForward /></Button>
          </div>
        </section>

        <section className="crm-panel crm-stage-panel">
          <div className="crm-panel-heading">
            <div>
              <h3>Pipeline Summary</h3>
              <p>Monthly new customer acquisition</p>
            </div>
          </div>
          <div className="crm-stage-breakdown">
            {registrationMonths.map((month, idx) => {
              const share = (month.count / maxRegistrationCount) * 100;
              const dotTone = month.current
                ? "tone-emerald"
                : idx === 4
                  ? "tone-blue"
                  : idx === 3
                    ? "tone-amber"
                    : idx === 2
                      ? "tone-purple"
                      : idx === 1
                        ? "tone-blue"
                        : "tone-slate";
              return (
                <div className="crm-stage-summary" key={month.key}>
                  <div className="crm-stage-summary-label">
                    <span className="crm-month-label">
                      <i className={`crm-stage-dot ${dotTone}`} />
                      {month.label}
                    </span>
                    <span className="crm-month-meta">
                      {month.count > 0 && !month.current && (
                        <em className="crm-month-badge is-blue">{month.count}</em>
                      )}
                      {month.current && (
                        <em className="crm-month-badge is-green">Active • {month.count}</em>
                      )}
                      <strong>{month.count} {month.count === 1 ? "new customer" : "new customers"}</strong>
                    </span>
                  </div>
                  <div className="crm-stage-track"><span className={dotTone} style={{ width: `${share}%` }} /></div>
                </div>
              );
            })}
          </div>
          <div className="crm-stage-panel-footer"><Button block onClick={() => onNavigate("customers")}>Browse CRM Customers <MdArrowForward /></Button></div>
        </section>
      </div>

      <div className="crm-bottom-grid">
        <section className="crm-panel crm-followup-panel">
          <div className="crm-panel-heading">
            <div>
              <h3>Priority Follow-ups</h3>
              <p>Scheduled tasks awaiting completion</p>
            </div>
            <Button type="link" onClick={() => onNavigate("followups")}>View all</Button>
          </div>
          {openFollowups.length ? (
            <div className="crm-followup-list">
              {openFollowups.map((followup) => (
                <div className="crm-followup-row" key={followup.id}>
                  <button type="button" className="crm-customer-mini" onClick={() => onOpenCustomer(followup.customer_id)}>
                    <Avatar name={followup.customer_name} />
                    <span><strong>{followup.title}</strong><small>{followup.customer_name} · {formatDateTime(followup.due_at)}</small></span>
                  </button>
                  <Button
                    type="text"
                    icon={<MdCheck />}
                    aria-label={`Complete ${followup.title}`}
                    loading={savingFollowup === followup.id}
                    onClick={() => onUpdateFollowupStatus(followup, "completed")}
                  />
                </div>
              ))}
            </div>
          ) : (
            <Empty className="crm-empty-small" image={Empty.PRESENTED_IMAGE_SIMPLE} description="No pending follow-ups" />
          )}
        </section>

        <section className="crm-panel crm-recent-panel">
          <div className="crm-panel-heading">
            <div>
              <h3>Recent Activity</h3>
              <p>Latest changes saved in the CRM</p>
            </div>
          </div>
          {activities.length ? (
            <div className="crm-recent-list">
              {activities.slice(0, 5).map((activity) => (
                <div className="crm-recent-row crm-activity-row" key={activity.id}>
                  <span className="crm-avatar">{getInitials(activity.create_by || activity.customer_name || "CRM")}</span>
                  <span>
                    <strong>{activity.summary}</strong>
                    <small>{activity.create_by || "CRM"} · {formatDateTime(activity.create_at)}</small>
                  </span>
                  <MdChevronRight />
                </div>
              ))}
            </div>
          ) : (
            <Empty className="crm-empty-small" image={Empty.PRESENTED_IMAGE_SIMPLE} description="No CRM activity yet" />
          )}
        </section>
      </div>
    </div>
  );
}

function PipelineView({ stageCounts, onOpenCustomer, onUpdateStage, savingDeal }) {
  const [draggedDeal, setDraggedDeal] = useState(null);
  return (
    <div className="crm-view crm-view-animate">
      <div className="crm-welcome-row">
        <div>
          <p className="crm-page-kicker">DEAL MANAGEMENT</p>
          <h2>Sales pipeline</h2>
          <p>Move deal cards between sales stages. Each move and its activity history are saved to the database.</p>
        </div>
        <Tag icon={<MdDragIndicator />} color="green">Drag and drop enabled</Tag>
      </div>
      <div className="crm-pipeline-board">
        {stageCounts.map((stage) => (
          <section
            className={`crm-pipeline-column ${draggedDeal ? "can-drop" : ""}`}
            key={stage.name}
            onDragOver={(event) => event.preventDefault()}
            onDragEnter={(event) => { event.preventDefault(); event.currentTarget.classList.add("drag-over"); }}
            onDragLeave={(event) => event.currentTarget.classList.remove("drag-over")}
            onDrop={(event) => {
              event.preventDefault();
              event.currentTarget.classList.remove("drag-over");
              if (draggedDeal) onUpdateStage(draggedDeal, stage.name);
              setDraggedDeal(null);
            }}
          >
            <div className="crm-column-header">
              <div><i className={`crm-stage-dot tone-${stage.color}`} /><h3>{stage.label}</h3><span>{stage.visibleDeals.length}</span></div>
              <small>{formatCurrency(stage.totalValue)} total</small>
            </div>
            <div className="crm-column-cards">
              {stage.visibleDeals.map((deal) => (
                <DealKanbanCard
                  deal={deal}
                  key={deal.id}
                  onOpen={() => onOpenCustomer(deal)}
                  onDragStart={() => setDraggedDeal(deal)}
                  onDragEnd={() => setDraggedDeal(null)}
                  onMove={(targetStage) => onUpdateStage(deal, targetStage)}
                  saving={savingDeal === deal.id}
                />
              ))}
              {!stage.visibleDeals.length && <div className="crm-column-empty">Drop deals here</div>}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}

function DealKanbanCard({ deal, onOpen, onDragStart, onDragEnd, onMove, saving }) {
  const currentIndex = DEAL_STAGES.findIndex((stage) => stage.name === deal.stage);
  const next = DEAL_STAGES[currentIndex + 1];
  const current = getDealStage(deal.stage);
  const previousDealStage = DEAL_STAGES[currentIndex - 1];
  const tagColor = {
    slate: "default",
    blue: "blue",
    purple: "purple",
    amber: "orange",
    emerald: "green",
    rose: "red",
  }[current?.color] || "default";
  return (
    <article
      className={`crm-kanban-card ${saving ? "is-saving" : ""}`}
      draggable={!saving}
      onDragStart={onDragStart}
      onDragEnd={onDragEnd}
    >
      <div className="crm-kanban-card-top">
        <Tag variant="filled" color={tagColor}>
          {current?.label || deal.stage}
        </Tag>
        <MdDragIndicator />
      </div>
      <strong className="crm-kanban-deal-title">{deal.title}</strong>
      <button type="button" className="crm-kanban-customer" onClick={onOpen}>
        <Avatar name={deal.customer_name} />
        <span><strong>{deal.customer_name}</strong><small>{deal.customer_email || "CRM customer"}</small></span>
      </button>
      <div className="crm-kanban-card-footer">
        <span>{formatCurrency(deal.value)} · {deal.probability}%</span>
        <span>
          {previousDealStage && <button type="button" title={`Move to ${previousDealStage.label}`} onClick={() => onMove(previousDealStage.name)}><MdChevronLeft /></button>}
          {next && <button type="button" title={`Move to ${next.label}`} onClick={() => onMove(next.name)}><MdChevronRight /></button>}
        </span>
      </div>
      <small className="crm-kanban-close-date">Expected close: {formatDate(deal.close_date)}</small>
    </article>
  );
}

function FollowupsView({
  followups,
  filter,
  setFilter,
  onOpenCustomer,
  onUpdateStatus,
  savingFollowup,
}) {
  const now = Date.now();
  const filteredFollowups = followups.filter((followup) => {
    if (filter === "completed") return followup.status === "completed";
    if (filter === "pending") return followup.status === "pending";
    if (filter === "overdue") {
      const dueAt = parseDateTime(followup.due_at);
      return followup.status === "pending" && dueAt && dueAt.getTime() < now;
    }
    return true;
  });
  return (
    <div className="crm-view crm-view-animate">
      <div className="crm-welcome-row">
        <div>
          <p className="crm-page-kicker">SCHEDULED TASKS</p>
          <h2>Follow-up queue</h2>
          <p>Tasks are saved to the database and can be completed or reopened at any time.</p>
        </div>
      </div>
      <div className="crm-filter-pills">
        {[["all", "All"], ["pending", "Pending"], ["overdue", "Overdue"], ["completed", "Completed"]].map(([key, label]) => (
          <button type="button" key={key} className={filter === key ? "is-active" : ""} onClick={() => setFilter(key)}>{label}</button>
        ))}
        <span><MdFilterList /> {filteredFollowups.length} task{filteredFollowups.length === 1 ? "" : "s"}</span>
      </div>
      <section className="crm-panel crm-followup-queue">
        {filteredFollowups.length ? filteredFollowups.map((followup) => (
          <div className="crm-followup-queue-row" key={followup.id}>
            <button type="button" className="crm-customer-mini" onClick={() => onOpenCustomer(followup)}>
              <Avatar name={followup.customer_name} />
              <span><strong>{followup.title}</strong><small>{followup.customer_name} · {followup.channel}</small></span>
            </button>
            <span className={`crm-telegram-state ${followup.status === "completed" ? "is-linked" : ""}`}>
              <MdCalendarMonth /> {formatDateTime(followup.due_at)} · {followup.priority}
            </span>
            <div className="crm-row-actions">
              <Button
                type={followup.status === "completed" ? "default" : "primary"}
                ghost={followup.status !== "completed"}
                icon={followup.status === "completed" ? <MdClose /> : <MdCheck />}
                loading={savingFollowup === followup.id}
                onClick={() => onUpdateStatus(followup, followup.status === "completed" ? "pending" : "completed")}
              >
                {followup.status === "completed" ? "Reopen" : "Complete"}
              </Button>
            </div>
          </div>
        )) : (
          <Empty className="crm-empty" image={Empty.PRESENTED_IMAGE_SIMPLE} description="No follow-up tasks match this filter" />
        )}
      </section>
    </div>
  );
}

function CustomersView({
  customers,
  allCount,
  filter,
  setFilter,
  searchText,
  onOpenCustomer,
  onCreateTelegramLink,
  onSendTelegram,
}) {
  return (
    <div className="crm-view crm-view-animate">
      <div className="crm-welcome-row">
        <div>
          <p className="crm-page-kicker">CUSTOMER DIRECTORY</p>
          <h2>CRM customers</h2>
          <p>{allCount} customer{allCount === 1 ? "" : "s"} connected to the CRM pipeline.</p>
        </div>
      </div>
      <div className="crm-filter-pills">
        {["All", ...CRM_STAGES.map((stage) => stage.name)].map((stage) => (
          <button type="button" key={stage} className={filter === stage ? "is-active" : ""} onClick={() => setFilter(stage)}>{stage}</button>
        ))}
        <span><MdSearch /> {customers.length}{searchText ? " matching" : ""}</span>
      </div>
      <section className="crm-panel crm-directory-panel">
        {customers.length ? (
          <div className="crm-directory-table-wrap">
            <table className="crm-directory-table">
              <thead>
                <tr>
                  <th>Customer</th>
                  <th>Contact details</th>
                  <th>Stage</th>
                  <th>Telegram</th>
                  <th>Added</th>
                  <th aria-label="Actions" />
                </tr>
              </thead>
              <tbody>
                {customers.map((customer) => (
                  <tr key={customer.id} onClick={() => onOpenCustomer(customer)}>
                    <td>
                      <div className="crm-customer-cell">
                        <Avatar name={customer.name} />
                        <span><strong>{customer.name}</strong><small>{customer.customer_category || "Customer"}</small></span>
                      </div>
                    </td>
                    <td>
                      <div className="crm-contact-lines">
                        {customer.email && <span><MdEmail />{customer.email}</span>}
                        {customer.tel && <span><MdLocalPhone />{customer.tel}</span>}
                        {!customer.email && !customer.tel && <span>Contact details not provided</span>}
                      </div>
                    </td>
                    <td><StageTag stage={customer.stage} /></td>
                    <td>
                      {customer.telegram_linked
                        ? <span className="crm-telegram-state is-linked"><MdLink />Linked</span>
                        : <span className="crm-telegram-state">Not linked</span>}
                    </td>
                    <td>{formatDate(customer.create_at)}</td>
                    <td onClick={(event) => event.stopPropagation()}>
                      <div className="crm-table-actions">
                        {customer.telegram_linked ? (
                          <Button type="text" title="Send Telegram message" icon={<MdMessage />} onClick={() => onSendTelegram(customer)} />
                        ) : (
                          <Button type="text" title="Create Telegram link" icon={<MdLink />} onClick={() => onCreateTelegramLink(customer)} />
                        )}
                        <Button type="text" aria-label={`View ${customer.name}`} icon={<MdChevronRight />} onClick={() => onOpenCustomer(customer)} />
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <Empty className="crm-empty" image={Empty.PRESENTED_IMAGE_SIMPLE} description={searchText ? "No customers match your search" : "No customers in this stage"} />
        )}
      </section>
    </div>
  );
}

function SettingsView({ modules, onToggle }) {
  return (
    <div className="crm-view crm-view-animate">
      <div className="crm-welcome-row">
        <div>
          <p className="crm-page-kicker">WORKSPACE PREFERENCES</p>
          <h2>CRM settings</h2>
          <p>Choose which CRM views appear in this workspace navigation.</p>
        </div>
      </div>
      <section className="crm-panel crm-settings-panel">
        <div className="crm-panel-heading">
          <div>
            <h3>Module visibility</h3>
            <p>These preferences are saved in this browser.</p>
          </div>
          <MdShield />
        </div>
        <div className="crm-module-list">
          {MODULES.map(({ key, label, description, icon: Icon, locked }) => (
            <div className="crm-module-row" key={key}>
              <span className="crm-module-icon"><Icon /></span>
              <span className="crm-module-description"><strong>{label}{locked && <Tag>Core</Tag>}</strong><small>{description}</small></span>
              <button
                type="button"
                role="switch"
                aria-checked={locked || Boolean(modules[key])}
                aria-label={`Show ${label}`}
                className={`crm-toggle ${locked || modules[key] ? "is-on" : ""}`}
                disabled={locked}
                onClick={() => onToggle(key, !modules[key])}
              >
                <span />
              </button>
            </div>
          ))}
        </div>
        <div className="crm-settings-note">
          <MdShield />
          <span>CRM stages and Telegram automation are managed by the server configuration. Changing a stage to Follow-Up Due can send a Telegram reminder when enabled.</span>
        </div>
      </section>
    </div>
  );
}

function CustomerDrawer({ customer, onClose, onCreateTelegramLink, onSendTelegram, onUpdateStage, savingStage }) {
  return (
    <div className="crm-customer-drawer">
      <div className="crm-drawer-heading">
        <div className="crm-drawer-person">
          <Avatar name={customer.name} large />
          <div><h2>{customer.name}</h2><StageTag stage={customer.stage} /></div>
        </div>
        <Button type="text" icon={<MdClose />} onClick={onClose} aria-label="Close customer details" />
      </div>
      <div className="crm-drawer-body">
        <div className="crm-drawer-section">
          <h3>Customer information</h3>
          <DetailItem icon={MdEmail} label="Email" value={customer.email} />
          <DetailItem icon={MdLocalPhone} label="Phone" value={customer.tel} />
          <DetailItem icon={MdLocationOn} label="Address" value={customer.address} />
          <DetailItem icon={MdBusiness} label="Customer type" value={customer.customer_category} />
          <DetailItem icon={MdCalendarMonth} label="Added" value={formatDate(customer.create_at)} />
        </div>
        <div className="crm-drawer-section">
          <h3>Pipeline stage</h3>
          <Select
            className="crm-stage-select"
            value={customer.stage}
            onChange={onUpdateStage}
            loading={savingStage}
            options={CRM_STAGES.map((stage) => ({ label: stage.name, value: stage.name }))}
          />
        </div>
        <div className="crm-drawer-section">
          <h3>Telegram</h3>
          {customer.telegram_linked ? (
            <div className="crm-linked-card">
              <span className="crm-telegram-icon"><MdLink /></span>
              <span><strong>Telegram connected</strong><small>{customer.telegram_username ? `@${customer.telegram_username}` : "Customer account linked"}</small></span>
              <Button type="link" icon={<MdMessage />} onClick={() => onSendTelegram(customer)}>Message</Button>
            </div>
          ) : (
            <div className="crm-unlinked-card">
              <span>This customer has not connected Telegram.</span>
              <Button icon={<MdLink />} onClick={() => onCreateTelegramLink(customer)}>Create connection link</Button>
            </div>
          )}
        </div>
      </div>
      <div className="crm-drawer-footer">
        <Button onClick={onClose}>Close</Button>
        {customer.telegram_linked && <Button type="primary" icon={<MdMessage />} onClick={() => onSendTelegram(customer)}>Send Telegram</Button>}
      </div>
    </div>
  );
}

function DetailItem({ icon: Icon, label, value }) {
  return (
    <div className="crm-detail-item">
      <Icon />
      <span><small>{label}</small><strong>{value || "Not provided"}</strong></span>
    </div>
  );
}

function Avatar({ name, large = false }) {
  return <span className={`crm-avatar ${large ? "is-large" : ""}`}>{getInitials(name)}</span>;
}

function StageTag({ stage }) {
  return <span className={`crm-stage-tag tone-${getStageColor(stage)}`}>{stage}</span>;
}

export default CrmPage;
