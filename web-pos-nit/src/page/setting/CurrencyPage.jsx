import { useEffect, useRef, useState } from "react";
import {
  Button,
  Form,
  Input,
  InputNumber,
  message,
  Modal,
  Space,
  Table,
  Tag,
} from "antd";
import { CheckOutlined, DownOutlined, FilterOutlined } from "@ant-design/icons";
import {
  MdAdd,
  MdCheckCircleOutline,
  MdDelete,
  MdEdit,
  MdErrorOutline,
  MdFormatListBulleted,
} from "react-icons/md";
import MainPage from "../../component/layout/MainPage";
import PageListHeading from "../../component/layout/PageListHeading";
import StatusSelectField from "../../component/common/StatusSelectField";
import { configStore } from "../../store/configStore";
import { request } from "../../util/helper";
import "./CurrencyPage.css";

const fetchCurrencies = async () => {
  const res = await request("currency", "get");
  if (res === false || res?.error) {
    message.error(res?.error || "Could not load currencies.");
    return null;
  }
  if (!Array.isArray(res?.list)) {
    message.error("The currency list response is invalid.");
    return null;
  }
  return res.list;
};

function CurrencyPage() {
  const [form] = Form.useForm();
  const setConfig = configStore((state) => state.setConfig);
  const [currencies, setCurrencies] = useState([]);
  const [loading, setLoading] = useState(false);
  const [visible, setVisible] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [searchText, setSearchText] = useState("");
  const [selectedStatus, setSelectedStatus] = useState(null);
  const [statusPickerOpen, setStatusPickerOpen] = useState(false);
  const statusPickerRef = useRef(null);
  const [appliedFilters, setAppliedFilters] = useState({
    searchText: "",
    status: null,
  });

  useEffect(() => {
    if (!statusPickerOpen) return undefined;
    const handleOutside = (event) => {
      if (statusPickerRef.current && !statusPickerRef.current.contains(event.target)) {
        setStatusPickerOpen(false);
      }
    };
    const handleEscape = (event) => {
      if (event.key === "Escape") setStatusPickerOpen(false);
    };
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleEscape);
    };
  }, [statusPickerOpen]);

  useEffect(() => {
    let active = true;

    const loadPage = async () => {
      setLoading(true);
      const [currencyList, configResponse] = await Promise.all([
        fetchCurrencies(),
        request("config", "get"),
      ]);
      if (!active) return;
      if (currencyList) setCurrencies(currencyList);
      if (configResponse && !configResponse.error) setConfig(configResponse);
      setLoading(false);
    };

    loadPage();
    return () => {
      active = false;
    };
  }, [setConfig]);

  useEffect(() => {
    if (!visible) return;
    if (editingId === null) {
      form.setFieldsValue({
        name: "",
        code: "",
        symbol: "",
        exchange_rate: 1,
        status: 1,
      });
      return;
    }
    const currency = currencies.find((item) => item.id === editingId);
    if (currency) {
      form.setFieldsValue({
        name: currency.name ?? "",
        code: currency.code ?? "",
        symbol: currency.symbol ?? "",
        exchange_rate: Number(currency.exchange_rate ?? 1),
        status: Number(currency.status) === 0 ? 0 : 1,
      });
    }
  }, [visible, editingId, currencies, form]);

  const closeModal = () => {
    form.resetFields();
    setEditingId(null);
    setVisible(false);
  };

  const openNewModal = () => {
    setEditingId(null);
    setVisible(true);
  };

  const editCurrency = (currency) => {
    if (!currency?.id) {
      message.error("Could not edit currency: missing currency ID.");
      return;
    }
    setEditingId(currency.id);
    setVisible(true);
  };

  const saveCurrency = async (values) => {
    const isEditing = editingId !== null;
    const name = values.name?.trim();
    const code = values.code?.trim().toUpperCase();
    const symbol = values.symbol?.trim();

    if (!name) {
      message.error("Please enter a currency name.");
      return;
    }
    if (!code) {
      message.error("Please enter a currency code.");
      return;
    }
    if (!symbol) {
      message.error("Please enter a currency symbol.");
      return;
    }
    if (isEditing && !editingId) {
      message.error("Could not update currency: missing currency ID.");
      return;
    }

    setLoading(true);
    try {
      const res = await request("currency", isEditing ? "put" : "post", {
        Id: editingId,
        name,
        code,
        symbol,
        exchange_rate: values.exchange_rate ?? 1,
        status: values.status ?? 1,
      });
      if (!res || res === false || res.error) {
        message.error(res?.error || "Could not save currency.");
        return;
      }

      const currencyList = await fetchCurrencies();
      if (currencyList) setCurrencies(currencyList);
      closeModal();
      message.success(
        isEditing
          ? "Currency updated successfully."
          : "Currency created successfully."
      );
    } finally {
      setLoading(false);
    }
  };

  const deleteCurrency = (currency) => {
    if (!currency?.id) {
      message.error("Could not delete currency: missing currency ID.");
      return;
    }

    Modal.confirm({
      title: "Delete currency?",
      content: `Are you sure you want to delete "${currency.name}"?`,
      okText: "Delete",
      cancelText: "Cancel",
      okButtonProps: { danger: true },
      onOk: async () => {
        const res = await request("currency", "delete", {
          Id: currency.id,
        });
        if (!res || res === false || res.error) {
          message.error(res?.error || "Could not delete currency.");
          return;
        }

        const currencyList = await fetchCurrencies();
        if (currencyList) setCurrencies(currencyList);
        message.success("Currency deleted successfully.");
      },
    });
  };

  const applyFilters = () => {
    setAppliedFilters({
      searchText,
      status: selectedStatus,
    });
  };

  const activeCurrencyCount = currencies.filter((item) => Number(item.status) === 1).length;
  const inactiveCurrencyCount = currencies.length - activeCurrencyCount;

  const statusFilterOptions = [
    {
      value: null,
      label: "All Statuses",
      triggerLabel: "Status: All",
      pill: `${currencies.length} ${currencies.length === 1 ? "Currency" : "Currencies"}`,
      tone: "all",
      icon: MdFormatListBulleted,
    },
    {
      value: 1,
      label: "Active",
      triggerLabel: "Status: Active",
      pill: `${activeCurrencyCount} Active`,
      tone: "active",
      icon: MdCheckCircleOutline,
    },
    {
      value: 0,
      label: "Inactive",
      triggerLabel: "Status: Inactive",
      pill: `${inactiveCurrencyCount} Inactive`,
      tone: "inactive",
      icon: MdErrorOutline,
    },
  ];

  const selectedStatusOption =
    statusFilterOptions.find((option) => option.value === selectedStatus) ||
    statusFilterOptions[0];

  const searchTerm = appliedFilters.searchText.trim().toLowerCase();
  const filteredCurrencies = currencies.filter((currency) => {
    const matchesSearch =
      !searchTerm ||
      [currency.name, currency.code, currency.symbol]
        .some((value) =>
          String(value ?? "").toLowerCase().includes(searchTerm)
        );
    const matchesStatus =
      appliedFilters.status === null ||
      String(currency.status) === String(appliedFilters.status);

    return matchesSearch && matchesStatus;
  });

  return (
    <MainPage>
      <div className="page-sticky-toolbar page-list-toolbar">
        <PageListHeading
          title="Currency"
          count={currencies.length}
          singular="Currency"
          plural="Currencies"
        />
        <div className="page-list-toolbar-controls">
          <Space size={10} wrap>
            <Input.Search
              allowClear
              placeholder="Search currencies"
              value={searchText}
              onChange={(event) => setSearchText(event.target.value)}
              onSearch={applyFilters}
              style={{ width: 260 }}
            />
            <div className="currency-status-filter-wrap" ref={statusPickerRef}>
              <button
                type="button"
                className={`currency-status-trigger ${statusPickerOpen ? "is-open" : ""}`}
                aria-haspopup="listbox"
                aria-expanded={statusPickerOpen}
                aria-label="Filter by status"
                onClick={() => setStatusPickerOpen((open) => !open)}
              >
                <span>{selectedStatusOption.triggerLabel}</span>
                <DownOutlined
                  className={`currency-status-arrow ${statusPickerOpen ? "is-open" : ""}`}
                />
              </button>

              {statusPickerOpen && (
                <div className="currency-status-dropdown" role="dialog" aria-label="Filter by status">
                  <div className="currency-status-kicker">FILTER BY STATUS</div>
                  <div className="currency-status-list" role="listbox">
                    {statusFilterOptions.map((item) => {
                      const Icon = item.icon;
                      const active = selectedStatus === item.value;
                      return (
                        <button
                          type="button"
                          role="option"
                          aria-selected={active}
                          key={String(item.value)}
                          className={`currency-status-option ${active ? "is-active" : ""}`}
                          onClick={() => {
                            setSelectedStatus(item.value);
                            setAppliedFilters((prev) => ({ ...prev, status: item.value }));
                            setStatusPickerOpen(false);
                          }}
                        >
                          <span className={`currency-status-ico tone-${item.tone}`}>
                            <Icon aria-hidden="true" />
                          </span>
                          <span className="currency-status-name">{item.label}</span>
                          <span className={`currency-status-pill tone-${item.tone}`}>{item.pill}</span>
                          <span className="currency-status-check" aria-hidden="true">
                            {active && <CheckOutlined />}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
            <Button className="currency-filter-button" type="primary" icon={<FilterOutlined />} onClick={applyFilters}>
              Filter
            </Button>
          </Space>
          <Button className="currency-primary-button" type="primary" icon={<MdAdd />} onClick={openNewModal}>
            New
          </Button>
        </div>
      </div>

      <Modal
        title={editingId === null ? "New Currency" : "Edit Currency"}
        open={visible}
        onCancel={closeModal}
        footer={null}
        forceRender
      >
        <Form form={form} layout="vertical" preserve={false} onFinish={saveCurrency}>
          <Form.Item
            name="name"
            label="Currency Name"
            rules={[{ required: true, message: "Please enter a currency name." }]}
          >
            <Input placeholder="e.g. US Dollar" maxLength={100} />
          </Form.Item>
          <Form.Item
            name="code"
            label="Currency Code"
            rules={[{ required: true, message: "Please enter a currency code." }]}
          >
            <Input placeholder="e.g. USD" maxLength={10} style={{ textTransform: "uppercase" }} />
          </Form.Item>
          <Form.Item
            name="symbol"
            label="Currency Symbol"
            rules={[{ required: true, message: "Please enter a currency symbol." }]}
          >
            <Input placeholder="e.g. $" maxLength={10} />
          </Form.Item>
          <Form.Item
            name="exchange_rate"
            label="Exchange Rate"
            rules={[{ required: true, message: "Please enter an exchange rate." }]}
          >
            <InputNumber
              min={0.000001}
              step={0.01}
              precision={6}
              style={{ width: "100%" }}
              placeholder="1.000000"
            />
          </Form.Item>
          <Form.Item name="status" label="Status">
            <StatusSelectField />
          </Form.Item>
          <Form.Item>
            <Space>
              <Button onClick={closeModal}>Cancel</Button>
              <Button className="currency-primary-button" type="primary" htmlType="submit" loading={loading}>
                {editingId === null ? "Save" : "Update"}
              </Button>
            </Space>
          </Form.Item>
        </Form>
      </Modal>

      <Table
        className="currency-table"
        dataSource={filteredCurrencies}
        loading={loading}
        rowKey="id"
        bordered
        pagination={{ pageSize: 10, showSizeChanger: false }}
        columns={[
          {
            key: "no",
            title: "No",
            width: 70,
            align: "center",
            render: (_, __, index) => index + 1,
          },
          { key: "name", title: "Name", dataIndex: "name" },
          { key: "code", title: "Code", dataIndex: "code", width: 100, align: "center" },
          { key: "symbol", title: "Symbol", dataIndex: "symbol", width: 100, align: "center" },
          {
            key: "exchange_rate",
            title: "Exchange Rate",
            dataIndex: "exchange_rate",
            width: 140,
            align: "right",
            render: (value) => Number(value ?? 1).toLocaleString(undefined, {
              minimumFractionDigits: 2,
              maximumFractionDigits: 6,
            }),
          },
          {
            key: "status",
            title: "Status",
            dataIndex: "status",
            align: "center",
            width: 110,
            render: (status) =>
              Number(status) === 1 ? (
                <Tag className="currency-status-active">Active</Tag>
              ) : (
                <Tag className="currency-status-inactive">Inactive</Tag>
              ),
          },
          {
            key: "action",
            title: "Action",
            align: "center",
            width: 120,
            render: (_, currency) => (
              <Space>
                <Button
                  className="currency-edit-button"
                  type="primary"
                  icon={<MdEdit />}
                  aria-label={`Edit ${currency.name}`}
                  onClick={() => editCurrency(currency)}
                />
                <Button
                  type="primary"
                  danger
                  icon={<MdDelete />}
                  aria-label={`Delete ${currency.name}`}
                  onClick={() => deleteCurrency(currency)}
                />
              </Space>
            ),
          },
        ]}
      />
    </MainPage>
  );
}

export default CurrencyPage;