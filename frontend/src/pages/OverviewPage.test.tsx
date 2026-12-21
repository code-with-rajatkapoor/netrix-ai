import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import OverviewPage from './OverviewPage';

vi.mock('../api/client', () => ({
  networkApi: {
    getDashboard: vi.fn(),
    getNetwork: vi.fn(),
    analyzeAttackPath: vi.fn(),
  },
}));

import { networkApi } from '../api/client';

const mockDashboard: any = {
  total_assets: 21,
  total_connections: 32,
  critical_risk_assets: 6,
  high_risk_assets: 0,
  overall_risk_score: 41.41,
  potential_attack_paths: 0,
  most_critical_node: null,
  risk_distribution: { low: 10, medium: 5, high: 6, critical: 0 },
  node_category_distribution: { workstation: 5, server: 4, database: 2 },
  network_security_health: 58.6,
};

const mockNetwork: any = {
  id: 'demo',
  name: 'Enterprise Demo Network',
  description: 'Demo',
  is_demo: true,
  total_assets: 2,
  total_connections: 0,
  critical_risk_assets: 1,
  high_risk_assets: 1,
  overall_risk_score: 77.5,
  nodes: [
    { id: 'n1', name: 'Admin-Root', node_type: 'user_account', ip_address: '', security_status: 'secure', criticality: 95, vulnerability_severity: 60, privilege_exposure: 90, impact: 100, risk_score: 85, risk_category: 'critical', centrality_scores: {}, connected_node_ids: [], metadata: {} },
    { id: 'n2', name: 'DB-Prod-01', node_type: 'database', ip_address: '', security_status: 'secure', criticality: 90, vulnerability_severity: 55, privilege_exposure: 70, impact: 95, risk_score: 70, risk_category: 'high', centrality_scores: {}, connected_node_ids: [], metadata: {} },
  ],
  edges: [],
};

const mockAttackPathResponse: any = {
  paths: [],
  entry_node_id: 'n1',
  target_node_id: 'n2',
  total_paths_found: 0,
  assumptions: [],
  defensive_recommendations: [],
};

const mockAxiosResponse = (data: any) => ({
  data,
  status: 200,
  statusText: 'OK',
  headers: {},
  config: { headers: {} },
});

describe('OverviewPage', () => {
  beforeEach(() => {
    vi.mocked(networkApi.getDashboard).mockResolvedValue(mockAxiosResponse(mockDashboard) as any);
    vi.mocked(networkApi.getNetwork).mockResolvedValue(mockAxiosResponse(mockNetwork) as any);
    vi.mocked(networkApi.analyzeAttackPath).mockResolvedValue(mockAxiosResponse(mockAttackPathResponse) as any);
  });

  it('renders dashboard stats', async () => {
    render(<OverviewPage networkId="demo" />);

    expect(await screen.findByText('Security Dashboard')).toBeInTheDocument();
    const assetCounts = await screen.findAllByText('21');
    expect(assetCounts.length).toBeGreaterThanOrEqual(1);
    expect(await screen.findByText('32')).toBeInTheDocument();
  });

  it('shows risk score', async () => {
    render(<OverviewPage networkId="demo" />);

    expect(await screen.findByText('41.4')).toBeInTheDocument();
  });

  it('shows network health percentage', async () => {
    render(<OverviewPage networkId="demo" />);

    expect(await screen.findByText('58.6%')).toBeInTheDocument();
  });

  it('handles API error gracefully', async () => {
    vi.mocked(networkApi.getDashboard).mockRejectedValue(new Error('Network error'));
    vi.mocked(networkApi.getNetwork).mockRejectedValue(new Error('Network error'));

    render(<OverviewPage networkId="demo" />);

    expect(await screen.findByText('Failed to Load Dashboard')).toBeInTheDocument();
  });
});
