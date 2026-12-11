import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Alert,
  Button,
  Input,
  message as antMessage,
  Modal,
  Select,
  Space,
  Table,
  Tag,
  Typography,
} from "antd";
import { LinkOutlined, MessageOutlined, ReloadOutlined } from "@ant-design/icons";
import MainPage from "../../component/layout/MainPage";
import { useSystemSettingsStore } from "../../store/systemSettings.store";
import { request } from "../../util/helper";

const stages = [
  "New Lead",
  "VIP Lead",
  "Pending Quote",
  "Follow-Up Due",
  "Customer",
];

function CrmPage() {
  const [customers, setCustomers] = useState([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [activeCustomer, setActiveCustomer] = useState(null);
  const [telegramLink, setTelegramLink] = useState("");
  const [linkLoading, setLinkLoading] = useState(false);
  const [messageText, setMessageText] = useState("");
  const [messageOpen, setMessageOpen] = useState(false);
  const [messageLoading, setMessageLoading] = useState(false);
  const telegramConfigured = useSystemSettingsStore(
    (state) => state.telegramConfigured
  );

  const fetchCustomers = useCallback(() => request("crm", "get"), []);

  const loadCustomers = async () => {
    setLoading(true);
    const response = await fetchCustomers();
    if (!response || response === false || response.error) {
      antMessage.error(response?.error || "Could not load CRM customers.");
      setLoading(false);
      return;
    }
    if (!Array.isArray(response.list)) {
      antMessage.error("The CRM customer response is invalid.");
      setLoading(false);
      return;
    }
    setCustomers(response.list);
    setLoading(false);
  };

  useEffect(() => {
    let active = true;
    fetchCustomers().then((response) => {
      if (!active) return;
      if (!response || response === false || response.error) {
        antMessage.error(response?.error || "Could not load CRM customers.");
      } else if (!Array.isArray(response.list)) {
        antMessage.error("The CRM customer response is invalid.");
      } else {
        setCustomers(response.list);
      }
      setLoading(false);
    });

    return () => {
      active = false;
    };
  }, [fetchCustomers]);

  const filteredCustomers = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return customers;
    return customers.filter((customer) =>
      [customer.name, customer.tel, customer.email, customer.telegram_username]
        .some((value) => String(value ?? "").toLowerCase().includes(query))
    );
  }, [customers, search]);

  const updateStage = async (customer, stage) => {
    const response = await request("crm/stage", "put", {
      customer_id: customer.id,
      stage,
    });
    if (!response || response === false || response.error) {
      antMessage.error(response?.error || "Could not update the CRM stage.");
      return;
    }
    setCustomers((current) =>
      current.map((item) =>
        Number(item.id) === Number(customer.id) ? { ...item, stage } : item
      )
    );
    if (response.telegram_status === "sent") {
      antMessage.success("CRM stage updated and Telegram follow-up sent.");
    } else if (response.telegram_status === "not_linked") {
      antMessage.info("CRM stage updated. Link this customer to Telegram to send follow-ups.");
    } else if (response.telegram_status === "cooldown") {
      antMessage.info("CRM stage updated. Telegram follow-up is paused by the customer cooldown.");
    } else if (response.telegram_status === "failed") {
      antMessage.warning("CRM stage updated, but Telegram could not send the follow-up.");
    } else {
      antMessage.success("CRM stage updated.");
    }
  };

  const createTelegramLink = async (customer) => {
    setActiveCustomer(customer);
    setTelegramLink("");
    setLinkLoading(true);
    const response = await request("crm/telegram/link", "post", {
      customer_id: customer.id,
    });
    setLinkLoading(false);
    if (!response || response === false || response.error) {
      antMessage.error(response?.error || "Could not create a Telegram link.");
      setActiveCustomer(null);
      return;
    }
    setTelegramLink(response.url);
  };

  const openMessageModal = (customer) => {
    setActiveCustomer(customer);
    setMessageText(`Hello ${customer.name}, this is C|S Computer Shop. How can we help you?`);
    setMessageOpen(true);
  };

  const sendMessage = async () => {
    if (!activeCustomer) return;
    setMessageLoading(true);
    const response = await request("crm/telegram/message", "post", {
      customer_id: activeCustomer.id,
      message: messageText,
    });
    setMessageLoading(false);
    if (!response || response === false || response.error) {
      antMessage.error(response?.error || "Could not send the Telegram message.");
      return;
    }
    antMessage.success("Telegram message sent.");
    setMessageOpen(false);
    setActiveCustomer(null);
  };

  const copyTelegramLink = async () => {
    try {
      await navigator.clipboard.writeText(telegramLink);
      antMessage.success("Telegram link copied.");
    } catch (error) {
      console.error("Could not copy the Telegram link:", error);
      antMessage.error("Could not copy the link. Select and copy it manually.");
    }
  };

  const columns = [
    { title: "Customer", dataIndex: "name", key: "name" },
    { title: "Phone", dataIndex: "tel", key: "tel", render: (value) => value || "—" },
    { title: "Email", dataIndex: "email", key: "email", render: (value) => value || "—" },
    {
      title: "Pipeline stage",
      dataIndex: "stage",
      key: "stage",
      render: (stage, customer) => (
        <Select
          value={stage}
          options={stages.map((value) => ({ value, label: value }))}
          onChange={(value) => updateStage(customer, value)}
          style={{ minWidth: 150 }}
          aria-label={`CRM stage for ${customer.name}`}
        />
      ),
    },
    {
      title: "Telegram",
      key: "telegram",
      render: (_, customer) => customer.telegram_linked ? (
        <Space orientation="vertical" size={0}>
          <Tag color="green">Linked</Tag>
          <Typography.Text type="secondary">
            {customer.telegram_username ? `@${customer.telegram_username}` : "Bot account"}
          </Typography.Text>
        </Space>
      ) : <Tag>Not linked</Tag>,
    },
    {
      title: "Actions",
      key: "actions",
      render: (_, customer) => (
        <Space wrap>
          <Button
            size="small"
            icon={<LinkOutlined />}
            onClick={() => createTelegramLink(customer)}
            loading={linkLoading && activeCustomer?.id === customer.id}
            disabled={!telegramConfigured || linkLoading}
          >
            Link bot
          </Button>
          <Button
            size="small"
            icon={<MessageOutlined />}
            disabled={!telegramConfigured || !customer.telegram_linked}
            onClick={() => openMessageModal(customer)}
          >
            Message
          </Button>
        </Space>
      ),
    },
  ];

  return (
    <MainPage>
      <div className="page-heading">
        <div>
          <Typography.Title level={3}>CRM Customer Pipeline</Typography.Title>
          <Typography.Paragraph type="secondary">
            Track customer follow-up stages and link customers to your Telegram bot before messaging them.
          </Typography.Paragraph>
        </div>
        <Space wrap>
          <Input.Search
            allowClear
            placeholder="Search name, phone, email"
            onChange={(event) => setSearch(event.target.value)}
            style={{ width: 240 }}
          />
          <Button
            icon={<ReloadOutlined />}
            onClick={() => {
              setLoading(true);
              loadCustomers();
            }}
            loading={loading}
          >
            Refresh
          </Button>
        </Space>
      </div>
      {!telegramConfigured && (
        <Alert
          className="general-setting-alert"
          type="info"
          showIcon
          title="Telegram bot is not configured"
          description="Set the bot credentials in api-pos-nit/.env and restart the API before creating customer links or sending messages."
        />
      )}
      <Table
        rowKey="id"
        loading={loading}
        columns={columns}
        dataSource={filteredCustomers}
        scroll={{ x: 980 }}
      />

      <Modal
        title={`Link Telegram — ${activeCustomer?.name || ""}`}
        open={Boolean(telegramLink)}
        onCancel={() => {
          setTelegramLink("");
          setActiveCustomer(null);
        }}
        footer={[
          <Button key="close" onClick={() => {
            setTelegramLink("");
            setActiveCustomer(null);
          }}>
            Close
          </Button>,
          <Button key="copy" type="primary" onClick={copyTelegramLink}>
            Copy link
          </Button>,
        ]}
      >
        <Typography.Paragraph>
          Send this one-time link to the customer. It expires in 30 minutes. The customer must open it and press Start in Telegram to link their account.
        </Typography.Paragraph>
        <Input.TextArea value={telegramLink} readOnly autoSize={{ minRows: 2, maxRows: 4 }} />
      </Modal>

      <Modal
        title={`Telegram message — ${activeCustomer?.name || ""}`}
        open={messageOpen}
        confirmLoading={messageLoading}
        okText="Send message"
        onOk={sendMessage}
        onCancel={() => {
          setMessageOpen(false);
          setActiveCustomer(null);
        }}
      >
        <Input.TextArea
          value={messageText}
          onChange={(event) => setMessageText(event.target.value)}
          maxLength={4096}
          showCount
          rows={4}
        />
      </Modal>
    </MainPage>
  );
}

export default CrmPage;
