import { create } from "zustand";

export const configStore = create((set) => ({
  baseUrl: "/api/",
  version: "1.0.0",
  token: "",
  config: {
    category: [],
    brand: [],
    role: [],
    supplier: [],
    purchase_status: [],
    currency: [],
  },
  setBaseUrl: (baseUrl) => set({ baseUrl }),
  setVersion: (version) => set({ version }),
  setToken: (token) => set({ token }),
  setConfig: (config) =>
    set({
      config: {
        category: Array.isArray(config?.category) ? config.category : [],
        brand: Array.isArray(config?.brand) ? config.brand : [],
        role: Array.isArray(config?.role) ? config.role : [],
        supplier: Array.isArray(config?.supplier) ? config.supplier : [],
        purchase_status: Array.isArray(config?.purchase_status)
          ? config.purchase_status
          : [],
        currency: Array.isArray(config?.currency)
          ? config.currency
          : [],
      },
    }),
}));