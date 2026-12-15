import { useEffect, useState } from "react";
import { Button, Result } from "antd";
import { useNavigate } from "react-router-dom";
import { getServerStatus, setServerStatus } from "../../store/server.store";
const info = {
    "404" : {
        status : "404",
        message : "404-Route Not Found",
        sub : "404-Route Not Found. Please comfirm your current route that request to server"
    },
    "403" : {
        status : "403",
        message : "403-Forbidden",
        sub : "Sorry, you are not authorized to access this page."
    },
    "500" :{
        status : "500",
        message : "500-Internal Error Server",
        sub : "Please contact adminestrator",
    },
     "ERR_NETWORK" :{
        status : "error",
        message : "Can not connect to Server",
        sub : "Please contact adminestrator",
    },
};

export default function MainPage({ children }) {
  const navigate = useNavigate();
  const [server_status, setServerStatusState] = useState(getServerStatus());

  useEffect(() => {
    const updateStatus = () => setServerStatusState(getServerStatus());
    window.addEventListener("server_status_change", updateStatus);
    return () => window.removeEventListener("server_status_change", updateStatus);
  }, []);

  const statusInfo = info[server_status];
  if (statusInfo) {
    return (
      <Result
        status={statusInfo.status}
        title={statusInfo.message}
        subTitle={statusInfo.sub}
        extra={<Button type="primary" onClick={() => {
          setServerStatus("");
          navigate("/");
        }}>Back Home</Button>}
      />
    );
  }

  return (
    <div>
      {children}
    </div>
  );
}