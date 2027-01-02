export type NodeType = 
  | 'workstation'
  | 'server'
  | 'database'
  | 'firewall'
  | 'router'
  | 'cloud_service'
  | 'user_account'
  | 'critical_infrastructure';

export type SecurityStatus = 
  | 'secure'
  | 'low_risk'
  | 'medium_risk'
  | 'high_risk'
  | 'critical_risk'
  | 'compromised';

export type RiskCategory = 'low' | 'medium' | 'high' | 'critical';

export type ConnectionType = 
  | 'network'
  | 'trust'
  | 'admin'
  | 'data'
  | 'management'
  | 'vpn'
  | 'cloud';

export interface Node {
  id: string;
  name: string;
  node_type: NodeType;
  ip_address?: string;
  security_status: SecurityStatus;
  criticality: number;
  vulnerability_severity: number;
  privilege_exposure: number;
  impact: number;
  metadata: Record<string, any>;
  risk_score: number;
  risk_category: RiskCategory;
  centrality_scores: Record<string, number>;
  connected_node_ids: string[];
}

export interface Edge {
  id: string;
  source_id: string;
  target_id: string;
  connection_type: ConnectionType;
  trust_level: number;
  access_permissions: string[];
  weight: number;
  metadata: Record<string, any>;
}

export interface Network {
  id: string;
  name: string;
  description: string;
  nodes: Node[];
  edges: Edge[];
  total_assets: number;
  total_connections: number;
  critical_risk_assets: number;
  high_risk_assets: number;
  overall_risk_score: number;
  most_critical_node_id?: string;
  is_demo: boolean;
  created_at: number;
  updated_at: number;
}

export interface CentralityMetrics {
  degree_centrality: Record<string, number>;
  betweenness_centrality: Record<string, number>;
  closeness_centrality: Record<string, number>;
  eigenvector_centrality: Record<string, number>;
}

export interface AttackPathRequest {
  entry_node_id: string;
  target_node_id: string;
  max_paths?: number;
}

export interface AttackPathNode {
  id: string;
  name: string;
  type: string;
  risk_score: number;
  risk_category: RiskCategory;
}

export interface AttackPathEdge {
  source: string;
  target: string;
  connection_type: string;
  trust_level: number;
  weight: number;
}

export interface AttackPath {
  nodes: AttackPathNode[];
  edges: AttackPathEdge[];
  length: number;
  cost: number;
  risk_score: number;
}

export interface AttackPathResponse {
  paths: AttackPath[];
  entry_node_id: string;
  target_node_id: string;
  total_paths_found: number;
  assumptions: string[];
  defensive_recommendations: string[];
}

export interface DashboardStats {
  total_assets: number;
  total_connections: number;
  critical_risk_assets: number;
  high_risk_assets: number;
  overall_risk_score: number;
  potential_attack_paths: number;
  most_critical_node: {
    id: string;
    name: string;
    type: string;
    risk_score: number;
    risk_category: RiskCategory;
  } | null;
  risk_distribution: Record<string, number>;
  node_category_distribution: Record<string, number>;
  network_security_health: number;
}

export interface RiskScoreResponse {
  node_id: string;
  risk_score: number;
  risk_category: RiskCategory;
  components: Record<string, number>;
  explanation: string;
}

export interface SimulationControl {
  control_type: string;
  target_node_id?: string;
  target_edge_id?: string;
  parameters: Record<string, any>;
}

export interface SimulationNodeChange {
  id: string;
  name: string;
  type: string;
  before_risk_score: number;
  after_risk_score: number;
  before_risk_category: RiskCategory;
  after_risk_category: RiskCategory;
  delta: number;
}

export interface SimulationCompareResponse {
  before: {
    total_nodes: number;
    total_edges: number;
    critical_risk_nodes: number;
    high_risk_nodes: number;
    average_risk_score: number;
    overall_risk_score: number;
  };
  after: {
    total_nodes: number;
    total_edges: number;
    critical_risk_nodes: number;
    high_risk_nodes: number;
    average_risk_score: number;
    overall_risk_score: number;
  };
  improvement: {
    risk_reduction: number;
    critical_nodes_removed: number;
    high_nodes_reduced: number;
    edges_removed: number;
    risk_reduction_percent: number;
  };
  node_changes?: SimulationNodeChange[];
}

export interface RiskSnapshotPoint {
  timestamp: number;
  overall_risk_score: number;
  network_security_health: number;
  critical_risk_assets: number;
  high_risk_assets: number;
  total_assets: number;
  total_connections: number;
}

export interface RiskHistoryResponse {
  network_id: string;
  snapshots: RiskSnapshotPoint[];
}

export interface AIExplainRequest {
  query: string;
  context: Record<string, any>;
  network_id?: string;
}

export interface AIExplainResponse {
  explanation: string;
  sources: string[];
  confidence: number;
}

export interface ReportResponse {
  report: string;
  network_id: string;
  generated_at: number;
}

export type UserRole = 'admin' | 'analyst' | 'viewer';

export type ThemePreference = 'light' | 'dark' | 'system';

export interface AuthUser {
  id: string;
  email: string;
  full_name: string;
  role: UserRole;
  is_active: boolean;
  created_at: string;
}

export type AIProviderName = 'mock' | 'gemini' | 'ollama';

export interface AISettings {
  provider: AIProviderName;
  gemini_api_key_set: boolean;
  gemini_model: string;
  ollama_base_url: string;
  ollama_model: string;
}

export interface AISettingsUpdate {
  provider: AIProviderName;
  gemini_api_key?: string;
  gemini_model?: string;
  ollama_base_url?: string;
  ollama_model?: string;
  clear_gemini_api_key?: boolean;
}

export interface DarkModeResponse {
  enabled: boolean;
}

export interface DarkModeUpdate {
  enabled: boolean;
}