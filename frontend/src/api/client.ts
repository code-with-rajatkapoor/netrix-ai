import axios from 'axios';
import type {
  Network,
  CentralityMetrics,
  AttackPathRequest,
  AttackPathResponse,
  DashboardStats,
  RiskScoreResponse,
  SimulationControl,
  SimulationCompareResponse,
  AIExplainRequest,
  AIExplainResponse,
  ReportResponse,
} from '../types';

const api = axios.create({
  baseURL: '/api',
  headers: {
    'Content-Type': 'application/json',
  },
});

export const networkApi = {
  getHealth: () => api.get('/health'),
  
  getDashboard: (networkId?: string) => 
    api.get<DashboardStats>('/dashboard', { params: { network_id: networkId } }),
  
  getNetwork: (networkId?: string) => 
    api.get<Network>('/network', { params: { network_id: networkId } }),
  
  loadDemo: () => 
    api.post<Network>('/network/load-demo'),
  
  getMetrics: (networkId: string) => 
    api.get<CentralityMetrics>(`/network/${networkId}/metrics`),
  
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