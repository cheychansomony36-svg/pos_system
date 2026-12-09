const STORAGE_KEY = "general_settings";

export const defaultGeneralSettings = {
  store_name: "",
  phone: "",
  email: "",
  address: "",
  receipt_header: "",
  receipt_footer: "Thank you for your purchase!",
  store_logo: "",
  profile_name: "",
  profile_photo: "",
};

export const getGeneralSettings = () => {
  const storedSettings = window.localStorage.getItem(STORAGE_KEY);
  if (!storedSettings) return { ...defaultGeneralSettings };

  const parsedSettings = JSON.parse(storedSettings);
  if (!parsedSettings || typeof parsedSettings !== "object" || Array.isArray(parsedSettings)) {
    throw new Error("Saved general settings must be an object.");
  }

  return Object.fromEntries(
    Object.keys(defaultGeneralSettings).map((key) => [
      key,
      typeof parsedSettings[key] === "string"
        ? parsedSettings[key]
        : defaultGeneralSettings[key],
    ])
  );
};

export const saveGeneralSettings = (settings) => {
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  window.dispatchEvent(new Event("general_settings_updated"));
};
