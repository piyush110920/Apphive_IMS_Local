export const APPHIVE_PRESET_AUTH = {
  id: import.meta.env.VITE_APPHIVE_ID || 'apphive@local',
  password: import.meta.env.VITE_APPHIVE_PASSWORD || 'Apphive@2026',
};

export const DEFAULT_IMS_CONFIG = {
  brandName: 'Apphive IMS Local',
  logoDataUrl: '',
  primaryColor: '#0f172a',
  maxSalesUsers: 5,
  salesUsers: [],
};

const STORAGE_KEY = 'apphive_ims_local_config_v1';

export function loadImsConfig() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_IMS_CONFIG;
    return { ...DEFAULT_IMS_CONFIG, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_IMS_CONFIG;
  }
}

export function saveImsConfig(config) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(config));
}
