import { Alert, Form, Button, Input } from "antd";
import { request } from "../../util/helper";
import { setAccessToken, setProfile } from "../../store/profile.store";
import { useNavigate } from "react-router-dom";
import { useState } from "react";

function LoginPage() {
  const [form] = Form.useForm();
  const navigate = useNavigate();
  const [loginError, setLoginError] = useState("");

  const onLogin = async (values) => {
    setLoginError("");
    const params = {
      username: values.username,
      password: values.password,
    };
    const res = await request("auth/login", "post", params);
    if (res && !res.error) {
      setAccessToken(res.access_token);
      setProfile(JSON.stringify({
        ...res.profile,
        permissions: Array.isArray(res.permision) ? res.permision : [],
      }));
      navigate("/");
    } else {
      setLoginError(res?.error || "Sign in failed. Please try again.");
    }
  };

  return (
    <section className="login-card" aria-labelledby="login-title">
      <h1 className="login-title" id="login-title">Sign in</h1>
      <p className="login-subtitle">Business Management Platform</p>
      {loginError && (
        <Alert
          className="login-error"
          title={loginError}
          type="error"
          showIcon
          role="alert"
        />
      )}
      <Form
        layout="vertical"
        form={form}
        onFinish={onLogin}
        onValuesChange={() => setLoginError("")}
      >
        <Form.Item
          name="username"
          label="Email"
          rules={[{ required: true, message: "Please enter your username." }]}
        >
          <Input placeholder="Email" />
        </Form.Item>

        <Form.Item
          name="password"
          label="Password"
          rules={[{ required: true, message: "Please enter your password." }]}
        >
          <Input.Password placeholder="Password" />
        </Form.Item>

        <Form.Item>
          <Button
            className="login-submit"
            type="primary"
            htmlType="submit"
            block
          >
            Sign in to dashboard
          </Button>
        </Form.Item>
      </Form>
    </section>
  );
}

export default LoginPage;