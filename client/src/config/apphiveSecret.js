import apphiveShortLogo from '../assets/light_mode_Short_logo.png';

export const APPHIVE_PRESET_AUTH = {
  id: import.meta.env.VITE_APPHIVE_ID || 'apphive@local',
  password: import.meta.env.VITE_APPHIVE_PASSWORD || 'Apphive@2026',
};

export const DEFAULT_APPHIVE_LOGO = apphiveShortLogo;

export const DEFAULT_IMS_CONFIG = {
  brandName: 'Apphive IMS Local',
  logoDataUrl: '',
  loginBgDataUrl: '',
  primaryColor: '#0f172a',
  maxSalesUsers: 5,
  salesUsers: [],
};

const CONFIG_KEY = 'apphive_ims_local_config_v1';
const SESSION_KEY = 'apphive_ims_session_v1';

export function loadImsConfig() {
  try {
    const raw = localStorage.getItem(CONFIG_KEY);
    if (!raw) return DEFAULT_IMS_CONFIG;
    return { ...DEFAULT_IMS_CONFIG, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_IMS_CONFIG;
  }
}

export function saveImsConfig(config) {
  localStorage.setItem(CONFIG_KEY, JSON.stringify(config));
}

export function loadLoginSession() {
  try {
    const raw = sessionStorage.getItem(SESSION_KEY) || localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed?.role === 'admin' || parsed?.role === 'sales') return parsed;
    return null;
  } catch {
    return null;
  }
}

export function saveLoginSession(session, remember = true) {
  const value = JSON.stringify(session);
  sessionStorage.setItem(SESSION_KEY, value);
  if (remember) {
    localStorage.setItem(SESSION_KEY, value);
  } else {
    localStorage.removeItem(SESSION_KEY);
  }
}

export function clearLoginSession() {
  sessionStorage.removeItem(SESSION_KEY);
  localStorage.removeItem(SESSION_KEY);
}