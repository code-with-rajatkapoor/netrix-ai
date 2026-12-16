import { type NodeType, type RiskCategory } from '../types';

export const NODE_TYPE_LABELS: Record<NodeType, string> = {
  workstation: 'Workstation',
  server: 'Server',
  database: 'Database',
  firewall: 'Firewall',
  router: 'Router',
  cloud_service: 'Cloud Service',
  user_account: 'User Account',
  critical_infrastructure: 'Critical Infrastructure',
};

export const NODE_TYPE_COLORS: Record<NodeType, string> = {
  workstation: 'bg-blue-500',
  server: 'bg-purple-500',
  database: 'bg-orange-500',
  firewall: 'bg-red-500',
  router: 'bg-cyan-500',
  cloud_service: 'bg-indigo-500',
  user_account: 'bg-pink-500',
  critical_infrastructure: 'bg-yellow-500',
};

export const RISK_CATEGORY_LABELS: Record<RiskCategory, string> = {
  low: 'Low',
  medium: 'Medium',
  high: 'High',
  critical: 'Critical',
};

export const RISK_CATEGORY_COLORS: Record<RiskCategory, string> = {
  low: 'bg-green-500',
  medium: 'bg-blue-500',
  high: 'bg-amber-500',
  critical: 'bg-red-500',
};

export const RISK_CATEGORY_BG: Record<RiskCategory, string> = {
  low: 'bg-green-100 dark:bg-green-900/30',
  medium: 'bg-blue-100 dark:bg-blue-900/30',
  high: 'bg-amber-100 dark:bg-amber-900/30',
  critical: 'bg-red-100 dark:bg-red-900/30',
};

export const RISK_CATEGORY_TEXT: Record<RiskCategory, string> = {
  low: 'text-green-800 dark:text-green-300',
  medium: 'text-blue-800 dark:text-blue-300',
  high: 'text-amber-800 dark:text-amber-300',
  critical: 'text-red-800 dark:text-red-300',
};

export function formatNumber(num: number): string {
  if (num >= 1000000) return (num / 1000000).toFixed(1) + 'M';
  if (num >= 1000) return (num / 1000).toFixed(1) + 'K';
  return num.toString();
}

export function formatRiskScore(score: number): string {
  return score.toFixed(1);
}

export function getRiskCategory(score: number): RiskCategory {
  if (score >= 75) return 'critical';
  if (score >= 50) return 'high';
  if (score >= 25) return 'medium';
  return 'low';
}

export function cn(...classes: (string | boolean | undefined | null)[]): string {
  return classes.filter(Boolean).join(' ');
}