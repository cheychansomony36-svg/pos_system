import { useEffect, useState } from "react";
import {
  Avatar,
  Alert,
  Button,
  Card,
  Col,
  Form,
  Input,
  message,
  Row,
  Space,
  Switch,
  Typography,
  Upload,
} from "antd";
import {
  DeleteOutlined,
  PictureOutlined,
  SaveOutlined,
  ShopOutlined,
  ShoppingOutlined,
  UploadOutlined,
  UserOutlined,
} from "@ant-design/icons";
import { Link } from "react-router-dom";
import MainPage from "../../component/layout/MainPage";
import { getProfile } from "../../store/profile.store";
import {
  defaultGeneralSettings,
  getGeneralSettings,
  saveGeneralSettings as persistGeneralSettings,
} from "../../store/generalSettings.store";
import {
  useSystemSettingsStore,
} from "../../store/systemSettings.store";
import "./GeneralSetting.css";

const MAX_IMAGE_SIZE = 1024 * 1024;
const ACCEPTED_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];

function GeneralSetting() {
  const [form] = Form.useForm();
  const [saving, setSaving] = useState(false);
  const [savingSystemSettings, setSavingSystemSettings] = useState(false);
  const systemSettings = useSystemSettingsStore((state) => state.settings);
  const systemSettingsLoaded = useSystemSettingsStore((state) => state.loaded);
  const systemSettingsLoading = useSystemSettingsStore((state) => state.loading);
  const systemSettingsError = useSystemSettingsStore((state) => state.error);
  const telegramConfigured = useSystemSettingsStore((state) => state.telegramConfigured);
  const loadSystemSettings = useSystemSettingsStore((state) => state.load);
  const saveSharedSystemSettings = useSystemSettingsStore((state) => state.save);
  const [systemSettingsDraft, setSystemSettingsDraft] = useState(null);
  const [settingsLoad, setSettingsLoad] = useState(() => {
    try {
      const values = getGeneralSettings();
      return {
        values: {
          ...values,
          profile_name: values.profile_name || getProfile()?.name || "",
        },
        error: null,
      };
    } catch (error) {
      console.error("Could not load general settings:", error);
      return { values: { ...defaultGeneralSettings }, error };
    }
  });
  const [storeLogo, setStoreLogo] = useState(settingsLoad.values.store_logo);
  const [profilePhoto, setProfilePhoto] = useState(settingsLoad.values.profile_photo);

  useEffect(() => {
    loadSystemSettings().catch((error) => {
      console.error("Could not load shared system settings:", error);
      message.error(error.message);
    });
  }, [loadSystemSettings]);

  useEffect(() => {
    if (settingsLoad.error) {
      message.error("Could not load saved settings. Default values are shown.");
    }
  }, [settingsLoad.error]);

  const readImage = (file, setImage) => {
    if (!ACCEPTED_IMAGE_TYPES.includes(file.type)) {
      message.error("Choose a PNG, JPG, or WebP image.");
      return Upload.LIST_IGNORE;
    }
    if (file.size > MAX_IMAGE_SIZE) {
      message.error("Image must be 1 MB or smaller.");
      return Upload.LIST_IGNORE;
    }

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") setImage(reader.result);
    };
    reader.onerror = () => {
      console.error("Could not read the selected image:", reader.error);
      message.error("Could not read the selected image.");
    };
    reader.readAsDataURL(file);
    return false;
  };

  const saveSettings = async (values) => {
    const settings = Object.fromEntries(
      Object.keys(defaultGeneralSettings).map((key) => [
        key,
        ["store_logo", "profile_photo"].includes(key)
          ? (key === "store_logo" ? storeLogo : profilePhoto)
          : values[key]?.trim() ?? defaultGeneralSettings[key],
      ])
    );

    setSaving(true);
    try {
      persistGeneralSettings(settings);
      setSettingsLoad({ values: settings, error: null });
      message.success("General settings saved successfully.");
    } catch (error) {
      console.error("Could not save general settings:", error);
      message.error("Could not save general settings on this device.");
    } finally {
      setSaving(false);
    }
  };

  const saveModuleSettings = async () => {
    setSavingSystemSettings(true);
    try {
      await saveSharedSystemSettings(systemSettingsDraft || systemSettings);
      setSystemSettingsDraft(null);
      message.success("Shared module settings saved successfully.");
    } catch (error) {
      console.error("Could not save shared system settings:", error);
      message.error(error.message);
    } finally {
      setSavingSystemSettings(false);
    }
  };

  return (
    <MainPage>
      <section className="general-setting-page">
        <div className="general-setting-heading">
          <span className="general-setting-icon">
            <ShopOutlined />
          </span>
          <div>
            <Typography.Title level={3}>General Settings</Typography.Title>
            <Typography.Paragraph>
              Manage your store information and receipt details.
            </Typography.Paragraph>
          </div>
        </div>

        <Form
          form={form}
          layout="vertical"
          initialValues={settingsLoad.values}
          onFinish={saveSettings}
        >
          <Card
            className="general-setting-card"
            title={
              <Space>
                <PictureOutlined />
                <span>Logo and profile</span>
              </Space>
            }
          >
            <Row gutter={[24, 16]}>
              <Col xs={24} md={12}>
                <div className="general-setting-image-control">
                  <div className="general-setting-image-preview general-setting-logo-preview">
                    {storeLogo ? (
                      <img src={storeLogo} alt="Store logo preview" />
                    ) : (
                      <ShopOutlined />
                    )}
                  </div>
                  <div className="general-setting-image-details">
                    <Typography.Text strong>Store logo</Typography.Text>
                    <Typography.Text type="secondary">
                      PNG, JPG, or WebP. Maximum 1 MB.
                    </Typography.Text>
                    <Space wrap>
                      <Upload
                        accept="image/png,image/jpeg,image/webp"
                        showUploadList={false}
                        beforeUpload={(file) => readImage(file, setStoreLogo)}
                      >
                        <Button icon={<UploadOutlined />}>Upload logo</Button>
                      </Upload>
                      {storeLogo && (
                        <Button
                          type="text"
                          danger
                          icon={<DeleteOutlined />}
                          onClick={() => setStoreLogo("")}
                        >
                          Remove
                        </Button>
                      )}
                    </Space>
                  </div>
                </div>
              </Col>
              <Col xs={24} md={12}>
                <div className="general-setting-image-control">
                  <Avatar
                    className="general-setting-profile-preview"
                    size={76}
                    src={profilePhoto || undefined}
                    icon={<UserOutlined />}
                  />
                  <div className="general-setting-image-details">
                    <Typography.Text strong>Profile photo</Typography.Text>
                    <Typography.Text type="secondary">
                      Edit the name and photo shown in the top navigation.
                    </Typography.Text>
                    <Space wrap>
                      <Upload
                        accept="image/png,image/jpeg,image/webp"
                        showUploadList={false}
                        beforeUpload={(file) => readImage(file, setProfilePhoto)}
                      >
                        <Button icon={<UploadOutlined />}>Upload photo</Button>
                      </Upload>
                      {profilePhoto && (
                        <Button
                          type="text"
                          danger
                          icon={<DeleteOutlined />}
                          onClick={() => setProfilePhoto("")}
                        >
                          Remove
                        </Button>
                      )}
                    </Space>
                  </div>
                </div>
                <Form.Item
                  className="general-setting-profile-name"
                  name="profile_name"
                  label="Profile name"
                  rules={[
                    { required: true, message: "Please enter a profile name." },
                    { max: 100, message: "Profile name must be 100 characters or fewer." },
                  ]}
                >
                  <Input maxLength={100} placeholder="Enter your profile name" />
                </Form.Item>
              </Col>
            </Row>
          </Card>

          <Card
            className="general-setting-card"
            title={
              <Space>
                <ShopOutlined />
                <span>Workspace modules — POS + E-Commerce + CRM</span>
              </Space>
            }
          >
            <Space orientation="vertical" size="large" style={{ width: "100%" }}>
              {systemSettingsError && (
                <Alert
                  type="error"
                  showIcon
                  title="Could not load shared system settings"
                  description={systemSettingsError.message}
                  action={
                    <Button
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
              )}
              <div>
                <Space align="start" style={{ width: "100%", justifyContent: "space-between" }}>
                  <div>
                    <Typography.Text strong>POS terminal</Typography.Text>
                    <Typography.Paragraph type="secondary" style={{ marginBottom: 0 }}>
                      When disabled, the POS page and checkout are blocked. E-Commerce and CRM can be controlled separately; role permissions still apply when a module is on.
                    </Typography.Paragraph>
                  </div>
                  <Switch
                    checked={(systemSettingsDraft || systemSettings).pos_enabled}
                    onChange={(checked) =>
                      setSystemSettingsDraft((current) => ({
                        ...(current || systemSettings),
                        pos_enabled: checked,
                      }))
                    }
                    disabled={!systemSettingsLoaded || systemSettingsLoading}
                    checkedChildren="On"
                    unCheckedChildren="Off"
                    aria-label="Enable POS terminal"
                  />
                </Space>
              </div>

              <div>
                <Space align="start" style={{ width: "100%", justifyContent: "space-between" }}>
                  <div>
                    <div className="general-setting-module-title">
                      <Typography.Text strong>E-Commerce</Typography.Text>
                      <Link className="general-setting-module-link" to="/ecommerce/new">
                        Open E-Commerce
                      </Link>
                    </div>
                    <Typography.Paragraph type="secondary" style={{ marginBottom: 0 }}>
                      When disabled, E-Commerce pages, order lookup, and checkout are blocked; existing orders are kept. Role permissions still apply when on.
                    </Typography.Paragraph>
                  </div>
                  <Switch
                    checked={(systemSettingsDraft || systemSettings).ecommerce_enabled}
                    onChange={(checked) =>
                      setSystemSettingsDraft((current) => ({
                        ...(current || systemSettings),
                        ecommerce_enabled: checked,
                      }))
                    }
                    disabled={!systemSettingsLoaded || systemSettingsLoading}
                    checkedChildren="On"
                    unCheckedChildren="Off"
                    aria-label="Enable E-Commerce"
                  />
                </Space>
              </div>

              <div>
                <Space align="start" style={{ width: "100%", justifyContent: "space-between" }}>
                  <div>
                    <Typography.Text strong>CRM Pipeline</Typography.Text>
                    <Typography.Paragraph type="secondary" style={{ marginBottom: 0 }}>
                      When disabled, CRM pages and actions are blocked; customer and pipeline data are kept. Role permissions still apply when on.
                    </Typography.Paragraph>
                  </div>
                  <Switch
                    checked={(systemSettingsDraft || systemSettings).crm_enabled}
                    onChange={(checked) =>
                      setSystemSettingsDraft((current) => ({
                        ...(current || systemSettings),
                        crm_enabled: checked,
                      }))
                    }
                    disabled={!systemSettingsLoaded || systemSettingsLoading}
                    checkedChildren="On"
                    unCheckedChildren="Off"
                    aria-label="Enable CRM Pipeline"
                  />
                </Space>
              </div>

              <div>
                <Space align="start" style={{ width: "100%", justifyContent: "space-between" }}>
                  <div>
                    <Typography.Text strong>Telegram automation messages</Typography.Text>
                    <Typography.Paragraph type="secondary" style={{ marginBottom: 0 }}>
                      Send messages for new E-Commerce orders, unpaid E-Commerce orders after 15 minutes, and CRM leads moved to Follow-Up Due. Customers must link their Telegram account first; automatic messages have a 15-minute customer cooldown.
                    </Typography.Paragraph>
                  </div>
                  <Switch
                    checked={
                      (systemSettingsDraft || systemSettings).telegram_auto_enabled
                    }
                    onChange={(checked) =>
                      setSystemSettingsDraft((current) => ({
                        ...(current || systemSettings),
                        telegram_auto_enabled: checked,
                      }))
                    }
                    disabled={
                      !systemSettingsLoaded ||
                      systemSettingsLoading ||
                      (!telegramConfigured &&
                        !(systemSettingsDraft || systemSettings).telegram_auto_enabled)
                    }
                    checkedChildren="On"
                    unCheckedChildren="Off"
                    aria-label="Enable automatic Telegram messages"
                  />
                </Space>
                {!telegramConfigured && (
                  <Alert
                    className="general-setting-alert"
                    type="info"
                    showIcon
                    title="Telegram bot is not configured"
                    description="Set TELEGRAM_BOT_TOKEN, TELEGRAM_BOT_USERNAME, and TELEGRAM_WEBHOOK_SECRET in api-pos-nit/.env, then restart the API."
                  />
                )}
              </div>

              <div className="general-setting-actions">
                <Typography.Text type="secondary">
                  POS, E-Commerce, CRM, and Telegram settings are stored centrally and shared across devices.
                </Typography.Text>
                <Button
                  type="primary"
                  onClick={saveModuleSettings}
                  loading={savingSystemSettings}
                  disabled={!systemSettingsLoaded || systemSettingsLoading}
                >
                  Save module settings
                </Button>
              </div>
            </Space>
          </Card>

          <Card
            className="general-setting-card"
            title={
              <Space>
                <ShopOutlined />
                <span>Store information</span>
              </Space>
            }
          >
            <Row gutter={[20, 0]}>
              <Col xs={24} md={12}>
                <Form.Item
                  name="store_name"
                  label="Store name"
                  rules={[
                    { required: true, message: "Please enter your store name." },
                    { max: 120, message: "Store name must be 120 characters or fewer." },
                  ]}
                >
                  <Input maxLength={120} placeholder="Enter your store name" />
                </Form.Item>
              </Col>
              <Col xs={24} md={12}>
                <Form.Item
                  name="phone"
                  label="Phone number"
                  rules={[
                    { max: 30, message: "Phone number must be 30 characters or fewer." },
                  ]}
                >
                  <Input maxLength={30} placeholder="Enter a contact number" />
                </Form.Item>
              </Col>
              <Col xs={24} md={12}>
                <Form.Item
                  name="email"
                  label="Email"
                  rules={[
                    { type: "email", message: "Please enter a valid email address." },
                    { max: 160, message: "Email must be 160 characters or fewer." },
                  ]}
                >
                  <Input maxLength={160} placeholder="name@example.com" />
                </Form.Item>
              </Col>
              <Col xs={24} md={12}>
                <Form.Item name="address" label="Address">
                  <Input.TextArea
                    maxLength={300}
                    rows={2}
                    showCount
                    placeholder="Enter your store address"
                  />
                </Form.Item>
              </Col>
            </Row>
          </Card>

          <Card
            className="general-setting-card"
            title={
              <Space>
                <ShoppingOutlined />
                <span>Receipt details</span>
              </Space>
            }
          >
            <Row gutter={[20, 0]}>
              <Col xs={24}>
                <Form.Item
                  name="receipt_header"
                  label="Receipt header"
                  extra="Optional text displayed above the receipt details."
                  rules={[
                    { max: 200, message: "Receipt header must be 200 characters or fewer." },
                  ]}
                >
                  <Input.TextArea
                    maxLength={200}
                    rows={2}
                    showCount
                    placeholder="Add a short message for your customers"
                  />
                </Form.Item>
              </Col>
              <Col xs={24}>
                <Form.Item
                  name="receipt_footer"
                  label="Receipt footer"
                  rules={[
                    { max: 200, message: "Receipt footer must be 200 characters or fewer." },
                  ]}
                >
                  <Input.TextArea
                    maxLength={200}
                    rows={2}
                    showCount
                    placeholder="Thank you for your purchase!"
                  />
                </Form.Item>
              </Col>
            </Row>
          </Card>

          <div className="general-setting-actions">
            <Typography.Text type="secondary">
              Store and receipt details are saved in this browser. Module settings above are shared across devices.
            </Typography.Text>
            <Button
              className="general-setting-save"
              type="primary"
              icon={<SaveOutlined />}
              htmlType="submit"
              loading={saving}
            >
              Save changes
            </Button>
          </div>
        </Form>
      </section>
    </MainPage>
  );
}

export default GeneralSetting;