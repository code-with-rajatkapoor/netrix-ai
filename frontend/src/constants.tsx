import { type NodeType, type RiskCategory } from './types';
import { Server, Database, Shield, Router, Cloud, User, Zap } from 'lucide-react';

export const RISK_CATEGORY_LABELS: Record<RiskCategory, string> = {
  low: 'Low',
  medium: 'Medium',
  high: 'High',
  critical: 'Critical',
};

export const riskColors: Record<RiskCategory, string> = {
  critical: '#ef4444',
  high: '#f59e0b',
  medium: '#3b82f6',
  low: '#22c55e',
};

export const nodeTypeIcons: Record<NodeType, React.ReactNode> = {
  workstation: <Server className="w-4 h-4" />,
  server: <Server className="w-4 h-4" />,
  database: <Database className="w-4 h-4" />,
  firewall: <Shield className="w-4 h-4" />,
  router: <Router className="w-4 h-4" />,
  cloud_service: <Cloud className="w-4 h-4" />,
  user_account: <User className="w-4 h-4" />,
  critical_infrastructure: <Zap className="w-4 h-4" />,
};