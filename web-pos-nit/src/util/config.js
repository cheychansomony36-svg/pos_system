import { configStore } from "../store/configStore";

export const Config = {
  get baseUrl() {
    return configStore.getState().baseUrl;
  },
  get version() {
    return configStore.getState().version;
  },
  get token() {
    return configStore.getState().token;
  },
  image_path : "http:/localhost:81/fullstack/image_pos"
};