import { create } from "zustand";
import { request } from "../util/helper";

export const defaultSystemSettings = {
  pos_enabled: true,
  ecommerce_enabled: true,
  crm_enabled: true,
  telegram_auto_enabled: false,
};

const normalizeSettings = (settings) => ({
  pos_enabled: settings?.pos_enabled !== false,
  ecommerce_enabled: settings?.ecommerce_enabled !== false,
  crm_enabled: settings?.crm_enabled !== false,
  telegram_auto_enabled: settings?.telegram_auto_enabled === true,
});

export const useSystemSettingsStore = create((set, get) => ({
  settings: { ...defaultSystemSettings },
  loaded: false,
  loading: false,
  error: null,
  telegramConfigured: false,
  telegramBotUsername: "",
  load: async (force = false) => {
    if (!force && (get().loaded || get().loading)) return;
    set({ loading: true, error: null });
    const response = await request("system-settings", "get");
    if (!response || response === false || response.error) {
      const error = new Error(response?.error || "Could not load shared system settings.");
      set({ loading: false, loaded: false, error });
      throw error;
    }

    set({
      settings: normalizeSettings(response.settings),
      loaded: true,
      loading: false,
      error: null,
      telegramConfigured: response.telegram_configured === true,
      telegramBotUsername: String(response.telegram_bot_username || ""),
    });
  },
  save: async (settings) => {
    const response = await request("system-settings", "put", settings);
    if (!response || response === false || response.error) {
      throw new Error(response?.error || "Could not save shared system settings.");
    }

    set({
      settings: normalizeSettings(response.settings),
      loaded: true,
      error: null,
    });
    return response.settings;
  },
}));
