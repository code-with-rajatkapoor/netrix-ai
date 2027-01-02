import axios from 'axios';
import type {
  Network,
  CentralityMetrics,
  AttackPathRequest,
  AttackPathResponse,
  DashboardStats,
  RiskHistoryResponse,
  RiskScoreResponse,
  SimulationControl,
  SimulationCompareResponse,
  AIExplainRequest,
  AIExplainResponse,
  ReportResponse,
  AuthUser,
  AISettings,
  AISettingsUpdate,
  ThemePreference,
  DarkModeResponse,
  DarkModeUpdate,
} from '../types';

export const AUTH_TOKEN_KEY = 'netrix_token';

function resolveApiBaseUrl(): string {
  const raw = (import.meta.env.VITE_API_BASE_URL || '/api').trim().replace(/\/+$/, '');
  if (!raw) return '/api';
  return raw.endsWith('/api') ? raw : `${raw}/api`;
}

const api = axios.create({
  baseURL: resolveApiBaseUrl(),
  headers: {
    'Content-Type': 'application/json',
  },
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error?.response?.status === 401) {
      localStorage.removeItem(AUTH_TOKEN_KEY);
      window.dispatchEvent(new CustomEvent('netrix:session-expired'));
    }
    return Promise.reject(error);
  }
);

api.interceptors.request.use((config) => {
  const token = localStorage.getItem(AUTH_TOKEN_KEY);
  if (token) {
    config.headers = {
      ...(config.headers || {}),
      Authorization: `Bearer ${token}`,
    } as typeof config.headers;
  }
  return config;
});

export interface LoginResponse {
  access_token: string;
  token_type: string;
}

export const authApi = {
  register: (email: string, password: string, fullName: string) =>
    api.post<AuthUser>('/auth/register', {
      email,
      password,
      full_name: fullName,
    }),

  login: (email: string, password: string) =>
    api.post<LoginResponse>(
      '/auth/login',
      new URLSearchParams({ username: email, password }),
      {
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
        },
      },
    ),

  me: () => api.get<AuthUser>('/auth/me'),

  demo: () => api.post<LoginResponse>('/auth/demo'),
};

export const settingsApi = {
  getAI: () => api.get<AISettings>('/settings/ai'),

  updateAI: (payload: AISettingsUpdate) =>
    api.put<AISettings>('/settings/ai', payload),

  testAI: () => api.post<{ ok: boolean; provider: string; model?: string; message: string }>('/settings/ai/test'),

  getRiskWeights: () => api.get<Record<string, number>>('/settings/risk-weights'),

  updateRiskWeights: (weights: Record<string, number>) =>
    api.put<Record<string, number>>('/settings/risk-weights', weights),

  resetRiskWeights: () => api.post<Record<string, number>>('/settings/risk-weights/reset'),

  getTheme: () => api.get<{ theme_preference: ThemePreference }>('/settings/theme'),

  updateTheme: (payload: { theme_preference: ThemePreference }) =>
    api.put<{ theme_preference: ThemePreference }>('/settings/theme', payload),

  getDarkMode: () => api.get<DarkModeResponse>('/settings/dark-mode'),

  updateDarkMode: (payload: DarkModeUpdate) =>
    api.put<DarkModeResponse>('/settings/dark-mode', payload),
};

export const networkApi = {
  getHealth: () => api.get('/health'),

  getDashboard: (networkId?: string) =>
    api.get<DashboardStats>('/dashboard', { params: { network_id: networkId } }),

  getNetwork: (networkId?: string) =>
    api.get<Network>('/network', { params: { network_id: networkId } }),

  loadDemo: () =>
    api.post<Network>('/network/load-demo'),

  listSamples: () => api.get<Array<{ id: string; name: string; description: string; node_count: number; edge_count: number }>>('/network/samples'),

  loadSample: (sampleId: string) =>
    api.post<Network>(`/network/samples/${sampleId}`),

  importPreview: (formData: FormData) =>
    api.post<{ valid: boolean; errors: string[]; warnings: string[]; summary?: { node_count: number; edge_count: number; overall_risk_score: number }; network?: Network }>('/network/import/preview', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    }),

  importNetwork: (formData: FormData) =>
    api.post<Network>('/network/import', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    }),

  deleteNetwork: (networkId: string) => api.delete(`/network/${networkId}`),

  exportReport: (networkId: string) =>
    api.get<{ network: Network; stats: any; critical_assets: any[]; attack_paths: any[]; path_entry: any; path_target: any; risk_history: any[]; recommendations: string[]; risk_weights: Record<string, number>; generated_at: number }>(`/reports/export`, { params: { network_id: networkId } }),

  getMetrics: (networkId: string) =>
    api.get<CentralityMetrics>(`/network/${networkId}/metrics`),

  getHistory: (networkId: string = 'demo', limit: number = 100) =>
    api.get<RiskHistoryResponse>(`/network/${networkId}/history`, { params: { limit } }),

  calculateCentrality: (networkId: string) =>
    api.post<CentralityMetrics>('/analysis/centrality', null, { params: { network_id: networkId } }),

  analyzeAttackPath: (request: AttackPathRequest, networkId: string = 'demo') =>
    api.post<AttackPathResponse>('/analysis/attack-path', request, { params: { network_id: networkId } }),

  calculateRisk: (nodeId: string, customWeights?: Record<string, number>, networkId: string = 'demo') =>
    api.post<RiskScoreResponse>('/analysis/risk', { node_id: nodeId, custom_weights: customWeights }, { params: { network_id: networkId } }),

  getResilience: (networkId: string) =>
    api.get(`/analysis/resilience`, { params: { network_id: networkId } }),

  applySimulationControl: (control: SimulationControl, networkId: string = 'demo') =>
    api.post<Network>('/simulation/apply-control', control, { params: { network_id: networkId } }),

  compareSimulation: (originalNetworkId: string, controls: SimulationControl[]) =>
    api.post<SimulationCompareResponse>('/simulation/compare', { original_network_id: originalNetworkId, controls }),

  aiExplain: (request: AIExplainRequest) =>
    api.post<AIExplainResponse>('/ai/explain', request),

  generateReport: (networkId: string = 'demo') =>
    api.post<ReportResponse>('/reports/generate', null, { params: { network_id: networkId } }),
};

export default api;
