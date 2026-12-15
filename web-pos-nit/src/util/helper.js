import axios from "axios";
import { configStore } from "../store/configStore";
import {
  getAccessToken,
  setAccessToken,
  setProfile,
} from "../store/profile.store";
import { setServerStatus } from "../store/server.store";

export const isGmailAddress = (value) =>
  /^[^\s@]+@gmail\.com$/i.test(value);

export const request = (url = "", method = "GET", data = {}) => {
  const access_token = getAccessToken() || "";
  const baseUrl = configStore.getState().baseUrl;
  const isFormData = typeof FormData !== "undefined" && data instanceof FormData;
  const headers = {
    ...(isFormData ? {} : { "Content-Type": "application/json" }),
  };

  if (access_token) {
    headers.Authorization = `Bearer ${access_token}`;
  }
  
  const query = new URLSearchParams();
  if (method.toLowerCase() === "get" && data && typeof data === "object") {
    Object.entries(data).forEach(([key, value]) => {
      if (value !== "" && value !== null && value !== undefined) {
        query.append(key, String(value));
      }
    });
  }
  const queryString = query.toString();
  return axios({
    url: `${baseUrl}${url}${queryString ? `?${queryString}` : ""}`,
    method: method,
    data: data,
    headers,
  })
    .then((res) => {
      setServerStatus("");
      return res.data;
    })
    .catch((error) => {
      const status = error.response?.status;
      if (status === 401 || status === 431) {
        setAccessToken("");
        setProfile("");
        setServerStatus("");
        window.dispatchEvent(new Event("auth_unauthorized"));
      } else if (status !== undefined) {
        setServerStatus(String(status));
      } else if (error.code === "ERR_NETWORK") {
        setServerStatus("ERR_NETWORK");
      }
      console.error("API request failed:", error);
      return error.response?.data || false;
    });
};