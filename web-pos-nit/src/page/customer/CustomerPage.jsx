import { useEffect, useMemo, useState } from "react";
import {
  Button,
  Col,
  Form,
  Input,
  InputNumber,
  message,
  Modal,
  Row,
  Select,
  Space,
  Table,
  Tag,
} from "antd";
import {
  MdAdd,
  MdDelete,
  MdEdit,
  MdFilterList,
  MdPeople,
  MdPersonAdd,
  MdSearch,
  MdStar,
  MdTrendingDown,
  MdTrendingUp,
} from "react-icons/md";
import MainPage from "../../component/layout/MainPage";
import { configStore } from "../../store/configStore";
import { isGmailAddress, request } from "../../util/helper";
import "./CustomerPage.css";

const CUSTOMER_PAGE_SIZE = 7;

const toDateKey = (date) => [
  date.getFullYear(),
  String(date.getMonth() + 1).padStart(2, "0"),
  String(date.getDate()).padStart(2, "0"),
].join("-");

const parseDateKey = (value) => {
  const [year, month, day] = value.split("-").map(Number);
  return new Date(year, month - 1, day);
};

const shiftDate = (value, days) => {
  const date = parseDateKey(value);
  date.setDate(date.getDate() + days);
  return toDateKey(date);
};

const getDateKey = (value) => {
  const match = String(value ?? "").match(/^(\d{4}-\d{2}-\d{2})/);
  if (match) return match[1];
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "" : toDateKey(date);
};

const getToday = () => toDateKey(new Date());

const getWeekStart = (dateKey) => {
  const date = parseDateKey(dateKey);
  const daysSinceMonday = (date.getDay() + 6) % 7;
  date.setDate(date.getDate() - daysSinceMonday);
  return toDateKey(date);
};

const getPercentChange = (current, previous) =>
  previous > 0 ? ((current - previous) / previous) * 100 : null;

const getInitials = (value) => {
  const parts = String(value || "").trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "?";
  return (parts.length > 1
    ? `${parts[0][0]}${parts[parts.length - 1][0]}`
    : parts[0].slice(0, 2)
  ).toUpperCase();
};

const fetchCustomers = async () => {
  const res = await request("customer", "get");
  if (res === false || res?.error) {
    message.error(res?.error || "Could not load customers.");
    return null;
  }
  if (!Array.isArray(res?.list)) {
    message.error("The customer list response is invalid.");
    return null;
  }
  return res.list;
};

const fetchBuyerOrders = async () => {
  const today = getToday();
  const response = await request("order", "GET", {
    start_date: shiftDate(today, -59),
    end_date: today,
  });
  if (!response || response.error || !Array.isArray(response.list)) {
    message.error(response?.error || "Could not load active buyer statistics.");
    return null;
  }
  return response.list;
};

const customerTypeOptions = ["VIP", "RICE", "NORMAL"].map((type) => ({
  value: type,
  label: type,
}));

function CustomerSparkline({ values, color }) {
  const series = values.length ? values : [0, 0];
  const min = Math.min(...series, 0);
  const max = Math.max(...series, 0);
  const span = max - min || 1;
  const path = series.map((value, index) => {
    const x = series.length === 1 ? 2 : 2 + (index / (series.length - 1)) * 64;
    const y = 27 - ((value - min) / span) * 21;
    return `${index ? "L" : "M"}${x},${y}`;
  }).join(" ");
  return (
    <svg className="customer-metric-sparkline" viewBox="0 0 68 32" aria-hidden="true">
      <path d={path} fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

function CustomerMetricCard({ title, value, detail, note, change, icon: Icon, tone, values }) {
  const changeText = change === null
    ? note
    : `${change >= 0 ? "+" : ""}${change.toFixed(1)}% ${note}`;
  const ChangeIcon = change >= 0 ? MdTrendingUp : MdTrendingDown;
  return (
    <article className={`customer-metric-card customer-metric-${tone}`}>
      <div className="customer-metric-heading">
        <span>{title}</span>
        <span className="customer-metric-icon"><Icon /></span>
      </div>
      <div className="customer-metric-main">
        <strong>{value}</strong>
        {detail && <span className="customer-metric-detail">{detail}</span>}
        <CustomerSparkline values={values} color={`var(--customer-${tone})`} />
      </div>
      <span className={`customer-metric-note ${change === null ? "" : change >= 0 ? "is-positive" : "is-negative"}`}>
        {change !== null && <ChangeIcon />}
        {changeText}
      </span>
    </article>
  );
}

function CustomerPage() {
  const [form] = Form.useForm();
  const discountType = Form.useWatch("discount_type", form);
  const setConfig = configStore((state) => state.setConfig);
  const [customers, setCustomers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [visible, setVisible] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [searchText, setSearchText] = useState("");
  const [appliedSearchText, setAppliedSearchText] = useState("");
  const [customerType, setCustomerType] = useState(null);
  const [appliedCustomerType, setAppliedCustomerType] = useState(null);
  const [discountFilter, setDiscountFilter] = useState(null);
  const [appliedDiscountFilter, setAppliedDiscountFilter] = useState(null);
  const [currentPage, setCurrentPage] = useState(1);
  const [buyerOrders, setBuyerOrders] = useState([]);
  const [buyerMetricsAvailable, setBuyerMetricsAvailable] = useState(false);

  useEffect(() => {
    let active = true;
    Promise.all([
      fetchCustomers(),
      request("config", "get"),
      fetchBuyerOrders(),
    ]).then(([list, configResponse, orderList]) => {
      if (!active) return;
      if (list) setCustomers(list);
      if (configResponse && !configResponse.error) {
        setConfig(configResponse);
      }
      if (orderList) {
        setBuyerOrders(orderList);
        setBuyerMetricsAvailable(true);
      }
      setLoading(false);
    }).catch((error) => {
      if (!active) return;
      message.error(error?.message || "Could not load customer data.");
      setLoading(false);
    });

    return () => {
      active = false;
    };
  }, [setConfig]);

  const closeModal = () => {
    form.resetFields();
    setEditingId(null);
    setVisible(false);
  };

  const openNewModal = () => {
    form.resetFields();
    form.setFieldsValue({ discount_type: "none", discount_value: 0 });
    setEditingId(null);
    setVisible(true);
  };

  const editCustomer = (customer) => {
    form.setFieldsValue({
      name: customer.name,
      tel: customer.tel,
      email: customer.email,
      address: customer.address,
      gender: customer.gender ?? undefined,
      customer_category:
        String(customer.customer_category ?? "").trim().toUpperCase() || undefined,
      discount_type: customer.discount_type ?? "none",
      discount_value: Number(customer.discount_value) || 0,
      category_id: customer.category_id ?? null,
    });
    setEditingId(customer.id);
    setVisible(true);
  };

  const saveCustomer = async (values) => {
    const isEditing = editingId !== null;
    const payload = {
      Id: editingId,
      name: values.name?.trim(),
      tel: values.tel?.trim() || "",
      email: values.email?.trim() || "",
      address: values.address?.trim() || "",
      gender: values.gender,
      customer_category: String(values.customer_category ?? "").trim().toUpperCase(),
      discount_type: values.discount_type ?? "none",
      discount_value: values.discount_type === "none" ? 0 : (values.discount_value ?? 0),
      category_id: values.category_id ?? null,
    };

    setLoading(true);
    try {
      const res = await request(
        "customer",
        isEditing ? "put" : "post",
        payload
      );
      if (!res || res === false || res.error) {
        message.error(res?.error || "Could not save customer.");
        return;
      }

      const list = await fetchCustomers();
      if (list) setCustomers(list);
      closeModal();
      message.success(
        isEditing
          ? "Customer updated successfully."
          : "Customer created successfully."
      );
    } finally {
      setLoading(false);
    }
  };

  const deleteCustomer = (customer) => {
    Modal.confirm({
      title: "Delete customer?",
      content: `Are you sure you want to delete "${customer.name}"?`,
      okText: "Delete",
      cancelText: "Cancel",
      okButtonProps: { danger: true },
      onOk: async () => {
        const res = await request("customer", "delete", { Id: customer.id });
        if (!res || res === false || res.error) {
          message.error(res?.error || "Could not delete customer.");
          return;
        }

        const list = await fetchCustomers();
        if (list) setCustomers(list);
        message.success("Customer deleted successfully.");
      },
    });
  };

  const applyFilter = () => {
    setAppliedSearchText(searchText);
    setAppliedCustomerType(customerType);
    setAppliedDiscountFilter(discountFilter);
    setCurrentPage(1);
  };

  const resetFilters = () => {
    setSearchText("");
    setAppliedSearchText("");
    setCustomerType(null);
    setAppliedCustomerType(null);
    setDiscountFilter(null);
    setAppliedDiscountFilter(null);
    setCurrentPage(1);
  };

  const filteredCustomers = useMemo(() => {
    const searchTerm = appliedSearchText.trim().toLowerCase();
    return customers.filter((customer) => {
      const hasDiscount =
        ["percentage", "fixed"].includes(String(customer.discount_type || "none").toLowerCase()) &&
        Number(customer.discount_value) > 0;
      const matchesSearch = [
        customer.name,
        customer.tel,
        customer.email,
        customer.address,
      ].some((value) => String(value ?? "").toLowerCase().includes(searchTerm));
      const matchesType =
        !appliedCustomerType ||
        String(customer.customer_category || "").toUpperCase() === appliedCustomerType;
      const matchesDiscount =
        !appliedDiscountFilter ||
        (appliedDiscountFilter === "discounted" ? hasDiscount : !hasDiscount);
      return matchesSearch && matchesType && matchesDiscount;
    });
  }, [customers, appliedSearchText, appliedCustomerType, appliedDiscountFilter]);

  const customerStats = useMemo(() => {
    const today = getToday();
    const monthStart = `${today.slice(0, 7)}-01`;
    const previousMonthEnd = shiftDate(monthStart, -1);
    const currentBuyerStart = shiftDate(today, -29);
    const previousBuyerEnd = shiftDate(currentBuyerStart, -1);
    const previousBuyerStart = shiftDate(today, -59);
    const customerIds = new Set(filteredCustomers.map((customer) => String(customer.id)));
    const currentBuyerIds = new Set();
    const previousBuyerIds = new Set();

    buyerOrders.forEach((order) => {
      if (order.customer_id === null || order.customer_id === undefined) return;
      const orderDate = getDateKey(order.create_at);
      const customerId = String(order.customer_id);
      if (!customerIds.has(customerId)) return;
      if (orderDate >= currentBuyerStart && orderDate <= today) {
        currentBuyerIds.add(customerId);
      } else if (orderDate >= previousBuyerStart && orderDate <= previousBuyerEnd) {
        previousBuyerIds.add(customerId);
      }
    });

    const registrations = filteredCustomers.map((customer) => ({
      customer,
      date: getDateKey(customer.create_at),
    }));
    const previousTotal = registrations.filter(
      ({ date }) => date && date <= previousMonthEnd
    ).length;
    const newThisWeek = registrations.filter(
      ({ date }) => date && date >= getWeekStart(today) && date <= today
    ).length;
    const vipCustomers = registrations.filter(
      ({ customer }) => String(customer.customer_category || "").toUpperCase() === "VIP"
    );
    const activeCustomerRecords = filteredCustomers.filter(
      (customer) => currentBuyerIds.has(String(customer.id))
    );
    const activeSegments = [...new Set(activeCustomerRecords.map((customer) => {
      const type = String(customer.customer_category || "").toUpperCase();
      if (type === "NORMAL" || !type) return "Retail";
      return type;
    }))];

    const weeklyStats = Array.from({ length: 6 }, (_, index) => {
      const weeksAgo = 5 - index;
      const endDate = shiftDate(today, -(weeksAgo * 7));
      const startDate = shiftDate(endDate, -6);
      const buyers = new Set();
      buyerOrders.forEach((order) => {
        const orderDate = getDateKey(order.create_at);
        const customerId = String(order.customer_id ?? "");
        if (
          customerIds.has(customerId) &&
          orderDate >= startDate &&
          orderDate <= endDate
        ) {
          buyers.add(customerId);
        }
      });
      return {
        endDate,
        newCustomers: registrations.filter(
          ({ date }) => date && date >= startDate && date <= endDate
        ).length,
        totalCustomers: registrations.filter(({ date }) => date && date <= endDate).length,
        activeBuyers: buyers.size,
        vipCustomers: registrations.filter(
          ({ customer, date }) =>
            date &&
            date <= endDate &&
            String(customer.customer_category || "").toUpperCase() === "VIP"
        ).length,
      };
    });

    return {
      totalCustomers: filteredCustomers.length,
      totalChange: getPercentChange(filteredCustomers.length, previousTotal),
      activeBuyers: currentBuyerIds.size,
      activeBuyerChange: getPercentChange(currentBuyerIds.size, previousBuyerIds.size),
      activeBuyerDetail: activeSegments.length ? activeSegments.join(" / ") : "Last 30 days",
      vipCustomers: vipCustomers.length,
      vipShare: filteredCustomers.length
        ? (vipCustomers.length / filteredCustomers.length) * 100
        : 0,
      newThisWeek,
      totalSpark: weeklyStats.map((item) => item.totalCustomers),
      activeSpark: weeklyStats.map((item) => item.activeBuyers),
      vipSpark: weeklyStats.map((item) => item.vipCustomers),
      newSpark: weeklyStats.map((item) => item.newCustomers),
    };
  }, [filteredCustomers, buyerOrders]);

  return (
    <MainPage>
      <div className="customer-page">
        <header className="customer-page-heading">
          <div className="customer-page-breadcrumb">Home <span>/</span> Customer</div>
          <div className="customer-page-title-row">
            <h1>Customer</h1>
            <span>Total: {customers.length} Customers</span>
          </div>
        </header>

        <section className="customer-metrics" aria-label="Customer overview">
          <CustomerMetricCard
            title="Total Customers"
            value={customerStats.totalCustomers}
            note="this month"
            change={customerStats.totalChange}
            icon={MdPeople}
            tone="green"
            values={customerStats.totalSpark}
          />
          <CustomerMetricCard
            title="Active Buyers"
            value={buyerMetricsAvailable ? customerStats.activeBuyers : "—"}
            detail={customerStats.activeBuyerDetail}
            note="vs. previous 30 days"
            change={buyerMetricsAvailable ? customerStats.activeBuyerChange : null}
            icon={MdTrendingUp}
            tone="blue"
            values={customerStats.activeSpark}
          />
          <CustomerMetricCard
            title="VIP Tier"
            value={customerStats.vipCustomers}
            detail="customers"
            note={`${customerStats.vipShare.toFixed(0)}% of total`}
            change={null}
            icon={MdStar}
            tone="purple"
            values={customerStats.vipSpark}
          />
          <CustomerMetricCard
            title="New Registrations"
            value={customerStats.newThisWeek}
            detail="new"
            note="This week"
            change={null}
            icon={MdPersonAdd}
            tone="teal"
            values={customerStats.newSpark}
          />
        </section>

        <section className="customer-filter-panel" aria-label="Customer filters">
          <div className="customer-filter-controls">
            <Input
              allowClear
              aria-label="Search customers"
              placeholder="Search customers by name, phone, or email..."
              prefix={<MdSearch />}
              value={searchText}
              onChange={(event) => setSearchText(event.target.value)}
              onPressEnter={applyFilter}
            />
            <Select
              aria-label="Filter by customer type"
              value={customerType ?? ""}
              onChange={(value) => setCustomerType(value || null)}
              options={[
                { label: "Type: All Types", value: "" },
                ...customerTypeOptions,
              ]}
            />
            <Select
              aria-label="Filter by discount"
              value={discountFilter ?? ""}
              onChange={(value) => setDiscountFilter(value || null)}
              options={[
                { label: "Discount: All Discounts", value: "" },
                { label: "Has Discount", value: "discounted" },
                { label: "No Discount", value: "none" },
              ]}
            />
            <Button onClick={resetFilters}>Reset</Button>
            <Button
              className="customer-primary-button"
              type="primary"
              icon={<MdFilterList />}
              onClick={applyFilter}
            >
              Filter
            </Button>
          </div>
          <Button
            className="customer-primary-button customer-new-button"
            type="primary"
            icon={<MdAdd />}
            onClick={openNewModal}
          >
            New Customer
          </Button>
        </section>

        <Modal
        title={editingId === null ? "New Customer" : "Edit Customer"}
        open={visible}
        onCancel={closeModal}
        footer={null}
        width={720}
        forceRender
      >
        <Form form={form} layout="vertical" onFinish={saveCustomer}>
          <Row gutter={16}>
            <Col xs={24} md={12}>
              <Form.Item
                name="name"
                label="Name"
                rules={[{ required: true, message: "Please enter a customer name." }]}
              >
                <Input placeholder="Customer name" maxLength={120} />
              </Form.Item>
            </Col>
            <Col xs={24} md={12}>
              <Form.Item name="tel" label="Tel">
                <Input placeholder="Telephone number" maxLength={18} />
              </Form.Item>
            </Col>
            <Col xs={24} md={12}>
              <Form.Item
                name="email"
                label="Email"
                rules={[
                  { type: "email", message: "Please enter a valid Gmail address." },
                  {
                    validator: (_, value) =>
                      !value || isGmailAddress(value)
                        ? Promise.resolve()
                        : Promise.reject(new Error("Email must end with @gmail.com.")),
                  },
                ]}
              >
                <Input placeholder="customer@gmail.com" maxLength={120} />
              </Form.Item>
            </Col>
            <Col xs={24} md={12}>
              <Form.Item
                name="gender"
                label="Gender"
                rules={[{ required: true, message: "Please select a gender." }]}
              >
                <Select options={[{ value: 1, label: "Male" }, { value: 0, label: "Female" }]} />
              </Form.Item>
            </Col>
            <Col xs={24} md={12}>
              <Form.Item name="customer_category" label="Type">
                <Select
                  allowClear
                  placeholder="Select type"
                  options={customerTypeOptions}
                />
              </Form.Item>
            </Col>
            <Col xs={24} md={12}>
              <Form.Item
                name="discount_type"
                label="Discount Type"
                initialValue="none"
                rules={[{ required: true, message: "Please select a discount type." }]}
              >
                <Select
                  options={[
                    { value: "none", label: "No Discount" },
                    { value: "percentage", label: "Percentage" },
                    { value: "fixed", label: "Fixed Amount" },
                  ]}
                />
              </Form.Item>
            </Col>
            <Col xs={24} md={12}>
              <Form.Item
                name="discount_value"
                label={discountType === "fixed" ? "Fixed Discount Amount" : "Discount (%)"}
                dependencies={["discount_type"]}
                rules={[
                  {
                    validator: (_, value) => {
                      if (discountType === "none") return Promise.resolve();
                      if (value === undefined || value === null || Number(value) < 0) {
                        return Promise.reject(new Error("Please enter a valid discount."));
                      }
                      if (discountType === "percentage" && Number(value) > 100) {
                        return Promise.reject(new Error("Percentage must be between 0 and 100."));
                      }
                      return Promise.resolve();
                    },
                  },
                ]}
              >
                <Space.Compact style={{ width: "100%" }}>
                  <InputNumber
                    min={0}
                    max={discountType === "percentage" ? 100 : undefined}
                    precision={2}
                    disabled={discountType === "none"}
                    style={{ width: "calc(100% - 44px)" }}
                  />
                  <Input
                    value={
                      discountType === "fixed"
                        ? "$"
                        : discountType === "percentage"
                          ? "%"
                          : ""
                    }
                    readOnly
                    disabled={discountType === "none"}
                    style={{ width: 44, textAlign: "center" }}
                  />
                </Space.Compact>
              </Form.Item>
            </Col>
            <Col span={24}>
              <Form.Item name="address" label="Address">
                <Input.TextArea placeholder="Customer address" rows={3} />
              </Form.Item>
            </Col>
          </Row>
          <Form.Item>
            <Space>
              <Button onClick={closeModal}>Cancel</Button>
              <Button className="customer-primary-button" type="primary" htmlType="submit" loading={loading}>
                {editingId === null ? "Save" : "Update"}
              </Button>
            </Space>
          </Form.Item>
        </Form>
      </Modal>


        <section className="customer-table-panel">
          <Table
            className="customer-table"
            dataSource={filteredCustomers}
            loading={loading}
            rowKey="id"
            scroll={{ x: 1120 }}
            pagination={{
              current: currentPage,
              pageSize: CUSTOMER_PAGE_SIZE,
              total: filteredCustomers.length,
              showSizeChanger: false,
              showQuickJumper: false,
              showTotal: (total, [start, end]) =>
                `Showing ${start}–${end} of ${total} customers`,
              onChange: setCurrentPage,
            }}
            columns={[
              {
                key: "no",
                title: "No.",
                width: 58,
                align: "center",
                render: (_, __, index) => (currentPage - 1) * CUSTOMER_PAGE_SIZE + index + 1,
              },
              {
                key: "name",
                title: "Customer Name",
                dataIndex: "name",
                sorter: (first, second) => String(first.name || "").localeCompare(String(second.name || "")),
                render: (name) => (
                  <div className="customer-name-cell">
                    <span className="customer-avatar">{getInitials(name)}</span>
                    <strong>{name || "—"}</strong>
                  </div>
                ),
              },
              {
                key: "gender",
                title: "Gender",
                dataIndex: "gender",
                sorter: (first, second) => Number(first.gender ?? -1) - Number(second.gender ?? -1),
                render: (value) =>
                  value === null || value === undefined
                    ? "Unknown"
                    : Number(value) === 1
                      ? "Male"
                      : "Female",
              },
              {
                key: "tel",
                title: "Phone Number",
                dataIndex: "tel",
                sorter: (first, second) => String(first.tel || "").localeCompare(String(second.tel || "")),
                render: (value) => value || "—",
              },
              {
                key: "email",
                title: "Email Address",
                dataIndex: "email",
                sorter: (first, second) => String(first.email || "").localeCompare(String(second.email || "")),
                render: (value) => value || "—",
              },
              {
                key: "address",
                title: "Address",
                dataIndex: "address",
                sorter: (first, second) => String(first.address || "").localeCompare(String(second.address || "")),
                render: (value) => value || "—",
              },
              {
                key: "type",
                title: "Customer Type",
                dataIndex: "customer_category",
                sorter: (first, second) => String(first.customer_category || "").localeCompare(String(second.customer_category || "")),
                render: (value) =>
                  value
                    ? <Tag className={`customer-type-badge customer-type-${String(value).toLowerCase()}`}>{String(value).toUpperCase()}</Tag>
                    : "—",
              },
              {
                key: "discount",
                title: "Discount",
                align: "center",
                sorter: (first, second) =>
                  (Number(first.discount_value) || 0) - (Number(second.discount_value) || 0),
                render: (_, customer) => {
                  const type = String(customer.discount_type ?? "none").toLowerCase();
                  const value = Number(customer.discount_value) || 0;
                  if (type === "percentage" && value > 0) {
                    return <Tag className="customer-discount-badge is-discount">{value.toFixed(2)}%</Tag>;
                  }
                  if (type === "fixed" && value > 0) {
                    return <Tag className="customer-discount-badge is-discount">${value.toFixed(2)}</Tag>;
                  }
                  return <Tag className="customer-discount-badge">No Discount</Tag>;
                },
              },
              {
                key: "action",
                title: "Actions",
                align: "center",
                width: 105,
                render: (_, customer) => (
                  <Space size={7}>
                    <Button
                      className="customer-edit-button"
                      type="primary"
                      icon={<MdEdit />}
                      aria-label={`Edit ${customer.name}`}
                      onClick={() => editCustomer(customer)}
                    />
                    <Button
                      className="customer-delete-button"
                      danger
                      icon={<MdDelete />}
                      aria-label={`Delete ${customer.name}`}
                      onClick={() => deleteCustomer(customer)}
                    />
                  </Space>
                ),
              },
            ]}
          />
        </section>
      </div>
    </MainPage>
  );
}

export default CustomerPage;
