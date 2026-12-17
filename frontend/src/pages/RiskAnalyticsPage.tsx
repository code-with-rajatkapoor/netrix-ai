import React, { useEffect, useState } from 'react';
import { 
  BarChart, 
  Bar, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  ResponsiveContainer,
  LineChart,
  Line,
  PieChart,
  Pie,
  Cell,
  ScatterChart,
  Scatter,
} from 'recharts';
import { networkApi } from '../api/client';
import { cn, formatRiskScore, RISK_CATEGORY_LABELS, RISK_CATEGORY_BG, RISK_CATEGORY_TEXT, NODE_TYPE_LABELS } from '../utils/helpers';
import type { DashboardStats, CentralityMetrics, Node, Edge as ApiEdge, Network, RiskCategory, SimulationCompareResponse } from '../types';
import { Shield, AlertTriangle, Target, Zap, RefreshCw, TrendingUp, ArrowRight } from 'lucide-react';

interface RiskAnalyticsProps {
  networkId: string;
  network: Network | null;
}

interface HistoricalRiskPoint {
  timestamp: number;
  overall_risk_score: number;
  network_security_health: number;
  critical_risk_assets: number;
  high_risk_assets: number;
}

export default function RiskAnalyticsPage({ networkId, network }: RiskAnalyticsProps) {
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [centrality, setCentrality] = useState<any>(null);
  const [resilience, setResilience] = useState<any>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [selectedMetric, setSelectedMetric] = useState<'degree' | 'betweenness' | 'closeness' | 'eigenvector'>('degree');
  const [comparisonResult, setComparisonResult] = useState<SimulationCompareResponse | null>(null);
  const [isComparing, setIsComparing] = useState(false);
  const [historicalData, setHistoricalData] = useState<HistoricalRiskPoint[]>([]);

  // Load historical data from localStorage
  useEffect(() => {
    try {
      const stored = localStorage.getItem(`netrix-historical-${networkId}`);
      if (stored) {
        const parsed = JSON.parse(stored);
        if (Array.isArray(parsed)) {
          setHistoricalData(parsed.slice(-50));
        }
      }
    } catch {
      // Ignore parse errors
    }
  }, [networkId]);

  useEffect(() => {
    const fetchData = async () => {
      try {
        setIsLoading(true);
        const [statsRes, centRes, resRes] = await Promise.all([
          networkApi.getDashboard(networkId),
          networkApi.getMetrics(networkId),
          networkApi.getResilience(networkId),
        ]);
        setStats(statsRes.data);
        setCentrality(centRes.data);
        setResilience(resRes.data);
      } catch (err) {
        console.error('Failed to load analytics:', err);
      } finally {
        setIsLoading(false);
      }
    };
    fetchData();
  }, [networkId]);

  const runComparison = async (controls: any[]) => {
    if (!network) return;
    setIsComparing(true);
    try {
      const response = await networkApi.compareSimulation(networkId, controls);
      setComparisonResult(response.data);
    } catch (err) {
      console.error('Comparison failed:', err);
      alert('Failed to run comparison');
    } finally {
      setIsComparing(false);
    }
  };

  if (isLoading) {
    return <div className="flex-1 flex items-center justify-center">Loading analytics...</div>;
  }

  if (!stats || !centrality) {
    return <div className="text-center py-12 text-muted-foreground">Failed to load analytics data</div>;
  }

  const nodes = network?.nodes || [];
  const riskCategories = ['critical', 'high', 'medium', 'low'] as const;
  const riskColors = ['#ef4444', '#f59e0b', '#3b82f6', '#22c55e'];

  interface CentralityDataItem {
    name: string;
    type: string;
    riskScore: number;
    riskCategory: RiskCategory;
    degree: number;
    betweenness: number;
    closeness: number;
    eigenvector: number;
  }

  // Prepare centrality data for charts
  const centralityData: CentralityDataItem[] = (nodes as Node[]).map((node: Node) => ({
    name: node.name,
    type: NODE_TYPE_LABELS[node.node_type as keyof typeof NODE_TYPE_LABELS] || node.node_type,
    riskScore: node.risk_score,
    riskCategory: node.risk_category,
    degree: centrality.degree_centrality[node.id] || 0,
    betweenness: centrality.betweenness_centrality[node.id] || 0,
    closeness: centrality.closeness_centrality[node.id] || 0,
    eigenvector: centrality.eigenvector_centrality[node.id] || 0,
  })).sort((a: CentralityDataItem, b: CentralityDataItem) => b[selectedMetric] - a[selectedMetric]).slice(0, 15);

  const riskDistributionData = riskCategories.map(cat => ({
    name: RISK_CATEGORY_LABELS[cat],
    value: stats.risk_distribution[cat] || 0,
    color: riskColors[riskCategories.indexOf(cat)],
  })).filter(d => d.value > 0);

  // Prepare historical trend data
  const trendData = historicalData.map((point, index) => ({
    ...point,
    time: new Date(point.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    index,
  }));

  // Risk score interpretation
  const getRiskInterpretation = (score: number) => {
    if (score >= 75) return { label: 'Critical', color: 'text-red-500', bg: 'bg-red-500/10', desc: 'Immediate action required' };
    if (score >= 50) return { label: 'High', color: 'text-amber-500', bg: 'bg-amber-500/10', desc: 'Priority remediation needed' };
    if (score >= 25) return { label: 'Medium', color: 'text-blue-500', bg: 'bg-blue-500/10', desc: 'Monitor and plan fixes' };
    return { label: 'Low', color: 'text-green-500', bg: 'bg-green-500/10', desc: 'Acceptable risk level' };
  };

  const riskInterpretation = stats ? getRiskInterpretation(stats.overall_risk_score) : null;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold">Risk Analytics</h2>
          <p className="text-muted-foreground mt-1">
            Deep dive into network risk posture, centrality metrics, and resilience analysis
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => window.location.reload()}
            className="px-3 py-1.5 bg-primary text-primary-foreground rounded-lg hover:bg-primary/90 transition-colors flex items-center gap-2 text-sm"
          >
            <RefreshCw className="w-4 h-4" />
            Refresh Data
          </button>
        </div>
      </div>

      {/* Key Metrics Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-card border border-border rounded-xl p-5">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-lg bg-red-500/10">
              <AlertTriangle className="w-5 h-5 text-red-500" />
            </div>
            <div>
              <p className="text-sm font-medium text-muted-foreground">Overall Risk Score</p>
              <p className="text-3xl font-bold {riskInterpretation?.color}">{formatRiskScore(stats.overall_risk_score)}</p>
            </div>
          </div>
          <p className="text-xs text-muted-foreground mt-2">{riskInterpretation?.desc}</p>
        </div>
        <div className="bg-card border border-border rounded-xl p-5">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-lg bg-green-500/10">
              <Shield className="w-5 h-5 text-green-500" />
            </div>
            <div>
              <p className="text-sm font-medium text-muted-foreground">Network Health</p>
              <p className="text-3xl font-bold text-green-500">{stats.network_security_health.toFixed(1)}%</p>
            </div>
          </div>
          <p className="text-xs text-muted-foreground mt-2">Higher is better</p>
        </div>
        <div className="bg-card border border-border rounded-xl p-5">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-lg bg-amber-500/10">
              <Target className="w-5 h-5 text-amber-500" />
            </div>
            <div>
              <p className="text-sm font-medium text-muted-foreground">High Risk Assets</p>
              <p className="text-3xl font-bold text-amber-500">{stats.high_risk_assets}</p>
            </div>
          </div>
          <p className="text-xs text-muted-foreground mt-2">Require priority attention</p>
        </div>
        <div className="bg-card border border-border rounded-xl p-5">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-lg bg-red-500/10">
              <Zap className="w-5 h-5 text-red-500" />
            </div>
            <div>
              <p className="text-sm font-medium text-muted-foreground">Critical Risk Assets</p>
              <p className="text-3xl font-bold text-red-500">{stats.critical_risk_assets}</p>
            </div>
          </div>
          <p className="text-xs text-muted-foreground mt-2">Immediate action required</p>
        </div>
      </div>

      {/* Centrality Metrics Tab + Controls */}
      <div className="bg-card border border-border rounded-xl p-5">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-lg font-semibold">Centrality Metrics Analysis</h3>
          <div className="flex gap-2">
            {(['degree', 'betweenness', 'closeness', 'eigenvector'] as const).map(metric => (
              <button
                key={metric}
                onClick={() => setSelectedMetric(metric)}
                className={cn(
                  'px-3 py-1.5 rounded-lg text-sm font-medium transition-colors',
                  selectedMetric === metric
                    ? 'bg-primary text-primary-foreground'
                    : 'text-muted-foreground hover:bg-accent'
                )}
              >
                {metric.charAt(0).toUpperCase() + metric.slice(1)}
              </button>
            ))}
          </div>
        </div>

        {/* Top 15 Nodes by Selected Centrality */}
        <div className="h-80">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={centralityData} layout="vertical">
              <CartesianGrid strokeDasharray="3 3" className="stroke-muted" />
              <XAxis type="number" tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 11 }} />
              <YAxis 
                dataKey="name" 
                type="category" 
                width={180}
                tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 11 }}
              />
              <Tooltip 
                formatter={(value: number) => [value.toFixed(4), 'Centrality']}
                contentStyle={{ backgroundColor: 'hsl(var(--card))', border: '1px solid hsl(var(--border))', borderRadius: '8px' }}
              />
              <Bar 
                dataKey={selectedMetric} 
                fill="hsl(var(--primary))" 
                radius={[0, 4, 4, 0]}
                barSize={30}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Risk vs Centrality Scatter + Risk Distribution */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-card border border-border rounded-xl p-5">
          <h3 className="text-lg font-semibold mb-4">Risk Score vs {selectedMetric.charAt(0).toUpperCase() + selectedMetric.slice(1)} Centrality</h3>
          <div className="h-80">
            <ResponsiveContainer width="100%" height="100%">
              <ScatterChart>
                <CartesianGrid strokeDasharray="3 3" className="stroke-muted" />
                <XAxis 
                  type="number" 
                  dataKey={selectedMetric}
                  name={selectedMetric.charAt(0).toUpperCase() + selectedMetric.slice(1)}
                  tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 11 }}
                />
                <YAxis 
                  type="number" 
                  dataKey="riskScore"
                  name="Risk Score"
                  tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 11 }}
                />
                <Tooltip 
                  content={({ active, payload }) => {
                    if (active && payload && payload.length) {
                      const node = payload[0].payload;
                      return (
                        <div className="bg-card border border-border rounded p-3">
                          <p className="font-semibold">{node.name}</p>
                          <p className="text-sm text-muted-foreground">{node.type}</p>
                          <p>Risk: {node.riskScore.toFixed(1)}</p>
                          <p>{selectedMetric}: {node[selectedMetric].toFixed(4)}</p>
                        </div>
                      );
                    }
                    return null;
                  }}
                />
                <Scatter 
                  name="Nodes" 
                  data={centralityData.map((d: CentralityDataItem) => ({
                    x: d[selectedMetric],
                    y: d.riskScore,
                    name: d.name,
                    type: d.type,
                    riskCategory: d.riskCategory,
                  }))}
                  fill="hsl(var(--primary))"
                >
                  {centralityData.map((d: CentralityDataItem, i: number) => (
                    <Cell key={i} fill={riskColors[riskCategories.indexOf(d.riskCategory)]} />
                  ))}
                </Scatter>
              </ScatterChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-card border border-border rounded-xl p-5">
          <h3 className="text-lg font-semibold mb-4">Risk Distribution</h3>
          <div className="h-80">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={riskDistributionData}
                  cx="50%"
                  cy="50%"
                  innerRadius={60}
                  outerRadius={100}
                  paddingAngle={2}
                  dataKey="value"
                  nameKey="name"
                  label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`}
                  labelLine={false}
                >
                  {riskDistributionData.map((_, index) => (
                    <Cell key={`cell-${index}`} fill={riskColors[index % riskColors.length]} />
                  ))}
                </Pie>
                <Tooltip formatter={(value: number) => [value, 'Assets']} />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="flex flex-wrap gap-4 mt-4 justify-center">
            {riskDistributionData.map((item, index) => (
              <div key={item.name} className="flex items-center gap-2">
                <div className="w-3 h-3 rounded" style={{ backgroundColor: item.color }} />
                <span className="text-sm">{item.name}: {item.value}</span>
              </div>
            ))}
            {riskDistributionData.length === 0 && (
              <div className="text-center text-sm text-muted-foreground w-full">
                All assets are Low risk
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Resilience Analysis */}
      {resilience && (
        <div className="bg-card border border-border rounded-xl p-5">
          <h3 className="text-lg font-semibold mb-4 flex items-center gap-2">
            <Zap className="w-5 h-5 text-amber-500" />
            Network Resilience Analysis
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <div className="p-4 bg-muted/50 rounded-lg">
              <p className="text-sm text-muted-foreground">Connected Components</p>
              <p className="text-2xl font-bold">{resilience.components}</p>
            </div>
            <div className="p-4 bg-muted/50 rounded-lg">
              <p className="text-sm text-muted-foreground">Bridges (Critical Links)</p>
              <p className="text-2xl font-bold text-red-500">{resilience.bridges?.length || 0}</p>
            </div>
            <div className="p-4 bg-muted/50 rounded-lg">
              <p className="text-sm text-muted-foreground">Articulation Points</p>
              <p className="text-2xl font-bold text-amber-500">{resilience.articulation_points?.length || 0}</p>
            </div>
            <div className="p-4 bg-muted/50 rounded-lg">
              <p className="text-sm text-muted-foreground">Single Points of Failure</p>
              <p className="text-2xl font-bold text-red-500">{resilience.single_points_of_failure?.length || 0}</p>
            </div>
          </div>
          
          {(resilience.bridges?.length || 0) > 0 && (
            <div className="mt-4">
              <h4 className="font-medium mb-2">Critical Bridges</h4>
              <div className="space-y-1 max-h-40 overflow-y-auto">
                {resilience.bridges.slice(0, 10).map((bridge: any, i: number) => (
                  <div key={i} className="p-2 bg-red-500/5 border border-red-500/20 rounded text-sm">
                    <span className="font-mono">{bridge.source_name}</span> ↔ <span className="font-mono">{bridge.target_name}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {(resilience.articulation_points?.length || 0) > 0 && (
            <div className="mt-4">
              <h4 className="font-medium mb-2">Articulation Points</h4>
              <div className="flex flex-wrap gap-2">
                {resilience.articulation_points.slice(0, 10).map((ap: any, i: number) => (
                  <span key={i} className="px-2 py-1 bg-amber-500/10 border border-amber-500/20 rounded text-sm font-mono">
                    {ap.name}
                  </span>
                ))}
              </div>
            </div>
          )}

          {(resilience.single_points_of_failure?.length || 0) > 0 && (
            <div className="mt-4">
              <h4 className="font-medium mb-2">Single Points of Failure</h4>
              <div className="space-y-1 max-h-40 overflow-y-auto">
                {resilience.single_points_of_failure.slice(0, 10).map((spof: any, i: number) => (
                  <div key={i} className="p-2 bg-red-500/5 border border-red-500/20 rounded text-sm">
                    <span className="font-mono">{spof.name}</span> creates {spof.components_created} components
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Historical Risk Trend */}
      {trendData.length > 1 && (
        <div className="bg-card border border-border rounded-xl p-5">
          <h3 className="text-lg font-semibold mb-4 flex items-center gap-2">
            <TrendingUp className="w-5 h-5 text-green-500" />
            Historical Risk Trend (Auto-refreshed)
          </h3>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={trendData} margin={{ top: 10, right: 30, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" className="stroke-muted" />
                <XAxis 
                  dataKey="time" 
                  tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 10 }}
                  tickLine={false}
                  axisLine={false}
                  interval={Math.max(1, Math.floor(trendData.length / 8))}
                />
                <YAxis 
                  tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 11 }}
                  tickLine={false}
                  axisLine={false}
                  domain={[0, 'dataMax + 10']}
                />
                <Tooltip 
                  contentStyle={{ 
                    backgroundColor: 'hsl(var(--card))', 
                    border: '1px solid hsl(var(--border))', 
                    borderRadius: '8px' 
                  }}
                  formatter={(value: number, name: string) => {
                    if (name === 'overall_risk_score') return [value.toFixed(1), 'Risk Score'];
                    if (name === 'network_security_health') return [value.toFixed(1) + '%', 'Health'];
                    return [value, name];
                  }}
                />
                <Line 
                  type="monotone" 
                  dataKey="overall_risk_score" 
                  stroke="#ef4444" 
                  strokeWidth={2}
                  dot={false}
                  activeDot={{ r: 6 }}
                />
                <Line 
                  type="monotone" 
                  dataKey="network_security_health" 
                  stroke="#22c55e" 
                  strokeWidth={2}
                  dot={false}
                  activeDot={{ r: 6 }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-4 pt-4 border-t border-border flex items-center justify-between">
            <div className="flex items-center gap-4 text-sm">
              <div className="flex items-center gap-1.5">
                <div className="w-3 h-3 rounded" style={{ backgroundColor: '#ef4444' }} />
                <span className="text-muted-foreground">Risk Score (Lower Better)</span>
              </div>
              <div className="flex items-center gap-1.5">
                <div className="w-3 h-3 rounded" style={{ backgroundColor: '#22c55e' }} />
                <span className="text-muted-foreground">Health % (Higher Better)</span>
              </div>
            </div>
            <span className="text-xs text-muted-foreground">
              {trendData.length} data points • 30s interval
            </span>
          </div>
        </div>
      )}

      {/* Before/After Comparison Simulation */}
      <div className="bg-card border border-border rounded-xl p-5">
        <h3 className="text-lg font-semibold mb-4 flex items-center gap-2">
          <ArrowRight className="w-5 h-5" />
          Defensive Simulation Comparison
        </h3>
        <p className="text-sm text-muted-foreground mb-4">
          Simulate defensive controls and compare before/after risk posture. Select controls below and run comparison.
        </p>

        {comparisonResult && (
          <div className="space-y-6">
            <div className="p-4 bg-green-50 dark:bg-green-900/20 border border-green-200 dark:border-green-800 rounded-lg">
              <h4 className="font-semibold text-green-800 dark:text-green-200 flex items-center gap-2 mb-3">
                <Shield className="w-5 h-5" />
                Simulation Complete - Risk Reduced by {comparisonResult.improvement.risk_reduction_percent.toFixed(1)}%
              </h4>
              <p className="text-sm text-green-700 dark:text-green-300">
                The applied defensive controls successfully reduced the overall network risk exposure.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <MetricComparison
                label="Overall Risk Score"
                before={comparisonResult.before.overall_risk_score}
                after={comparisonResult.after.overall_risk_score}
                unit=""
                lowerIsBetter
              />
              <MetricComparison
                label="Critical Risk Nodes"
                before={comparisonResult.before.critical_risk_nodes}
                after={comparisonResult.after.critical_risk_nodes}
                unit=""
                lowerIsBetter
              />
              <MetricComparison
                label="High Risk Nodes"
                before={comparisonResult.before.high_risk_nodes}
                after={comparisonResult.after.high_risk_nodes}
                unit=""
                lowerIsBetter
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <MetricComparison
                label="Total Connections"
                before={comparisonResult.before.total_edges}
                after={comparisonResult.after.total_edges}
                unit=""
                lowerIsBetter
              />
              <MetricComparison
                label="Average Node Risk"
                before={comparisonResult.before.average_risk_score}
                after={comparisonResult.after.average_risk_score}
                unit=""
                lowerIsBetter
              />
            </div>

            <div className="p-4 bg-muted/30 rounded-lg">
              <h4 className="font-medium mb-3">Detailed Changes</h4>
              <ul className="text-sm space-y-1">
                <li className="flex items-center gap-2 text-green-700 dark:text-green-300">
                  <Shield className="w-4 h-4 flex-shrink-0" />
                  Risk score reduced by {comparisonResult.improvement.risk_reduction.toFixed(2)} points ({comparisonResult.improvement.risk_reduction_percent.toFixed(1)}%)
                </li>
                {comparisonResult.improvement.critical_nodes_removed > 0 && (
                  <li className="flex items-center gap-2 text-green-700 dark:text-green-300">
                    <Shield className="w-4 h-4 flex-shrink-0" />
                    {comparisonResult.improvement.critical_nodes_removed} critical-risk node(s) eliminated
                  </li>
                )}
                {comparisonResult.improvement.high_nodes_reduced > 0 && (
                  <li className="flex items-center gap-2 text-green-700 dark:text-green-300">
                    <Shield className="w-4 h-4 flex-shrink-0" />
                    {comparisonResult.improvement.high_nodes_reduced} high-risk node(s) reduced
                  </li>
                )}
                {comparisonResult.improvement.edges_removed > 0 && (
                  <li className="flex items-center gap-2 text-blue-700 dark:text-blue-300">
                    <Target className="w-4 h-4 flex-shrink-0" />
                    {comparisonResult.improvement.edges_removed} connection(s) removed through isolation
                  </li>
                )}
              </ul>
            </div>
          </div>
        )}

        {!comparisonResult && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <SimulationControlButton 
                label="Isolate Node" 
                description="Remove all connections to/from a high-risk node"
                controlType="isolate_node"
                targetType="node"
                onAdd={(nodeId) => runComparison([{ control_type: 'isolate_node', target_node_id: nodeId }])}
                isComparing={isComparing}
                nodes={nodes}
              />
              <SimulationControlButton 
                label="Reduce Permissions" 
                description="Lower privilege exposure and trust levels"
                controlType="reduce_permissions"
                targetType="node"
                onAdd={(nodeId) => runComparison([{ control_type: 'reduce_permissions', target_node_id: nodeId }])}
                isComparing={isComparing}
                nodes={nodes}
              />
              <SimulationControlButton 
                label="Restrict Connection" 
                description="Remove a specific connection"
                controlType="restrict_connection"
                targetType="edge"
                onAdd={(edgeId) => runComparison([{ control_type: 'restrict_connection', target_edge_id: edgeId }])}
                isComparing={isComparing}
                edges={network?.edges || []}
              />
              <SimulationControlButton 
                label="Add Firewall" 
                description="Add firewall boundary on a connection"
                controlType="add_firewall"
                targetType="edge"
                onAdd={(edgeId) => runComparison([{ control_type: 'add_firewall', target_edge_id: edgeId }])}
                isComparing={isComparing}
                edges={network?.edges || []}
              />
              <SimulationControlButton 
                label="Strengthen Config" 
                description="Harden node security configuration"
                controlType="strengthen_config"
                targetType="node"
                onAdd={(nodeId) => runComparison([{ control_type: 'strengthen_config', target_node_id: nodeId }])}
                isComparing={isComparing}
                nodes={nodes}
              />
            </div>
            {isComparing && (
              <div className="text-center py-4">
                <div className="inline-flex items-center gap-2 text-primary">
                  <svg className="animate-spin h-5 w-5" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                  </svg>
                  Running comparison...
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Key Insights */}
      <div className="bg-card border border-border rounded-xl p-5">
        <h3 className="text-lg font-semibold mb-4">Key Insights</h3>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="p-4 bg-muted/50 rounded-lg">
            <p className="text-sm text-muted-foreground mb-1">Highest Betweenness (Bottleneck)</p>
            <p className="font-semibold">{centralityData.find(d => d.betweenness === Math.max(...centralityData.map(x => x.betweenness)))?.name || 'N/A'}</p>
            <p className="text-sm text-muted-foreground">Controls critical paths between network segments</p>
          </div>
          <div className="p-4 bg-muted/50 rounded-lg">
            <p className="text-sm text-muted-foreground mb-1">Highest Degree (Most Connected)</p>
            <p className="font-semibold">{centralityData.find(d => d.degree === Math.max(...centralityData.map(x => x.degree)))?.name || 'N/A'}</p>
            <p className="text-sm text-muted-foreground">Largest attack surface, priority for hardening</p>
          </div>
          <div className="p-4 bg-muted/50 rounded-lg">
            <p className="text-sm text-muted-foreground mb-1">Highest Risk + Centrality</p>
            <p className="font-semibold">{centralityData.find(d => d.riskScore === Math.max(...centralityData.map(x => x.riskScore)))?.name || 'N/A'}</p>
            <p className="text-sm text-muted-foreground">Highest priority for immediate attention</p>
          </div>
        </div>
      </div>

      {/* Risk Score vs Health Explanation */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="bg-card border border-border rounded-xl p-5">
          <div className="flex items-center gap-3 mb-3">
            <div className="p-2 rounded-lg bg-red-500/10">
              <AlertTriangle className="w-5 h-5 text-red-500" />
            </div>
            <h3 className="font-semibold">Overall Risk Score</h3>
          </div>
          <p className="text-sm text-muted-foreground mb-3">
            <strong>Lower is better.</strong> Weighted mathematical score (0-100) representing aggregate risk across all network assets.
          </p>
          <div className="space-y-2 text-sm">
            <div className="flex items-center justify-between p-2 bg-red-500/10 rounded">
              <span>75-100</span>
              <span className="text-red-500 font-medium">Critical</span>
            </div>
            <div className="flex items-center justify-between p-2 bg-amber-500/10 rounded">
              <span>50-74</span>
              <span className="text-amber-500 font-medium">High</span>
            </div>
            <div className="flex items-center justify-between p-2 bg-blue-500/10 rounded">
              <span>25-49</span>
              <span className="text-blue-500 font-medium">Medium</span>
            </div>
            <div className="flex items-center justify-between p-2 bg-green-500/10 rounded">
              <span>0-24</span>
              <span className="text-green-500 font-medium">Low</span>
            </div>
          </div>
          <p className="text-xs text-muted-foreground mt-3">
            Formula: 30% Vulnerability + 25% Criticality + 20% Accessibility + 15% Privilege + 10% Impact
          </p>
        </div>

        <div className="bg-card border border-border rounded-xl p-5">
          <div className="flex items-center gap-3 mb-3">
            <div className="p-2 rounded-lg bg-green-500/10">
              <Shield className="w-5 h-5 text-green-500" />
            </div>
            <h3 className="font-semibold">Network Security Health</h3>
          </div>
          <p className="text-sm text-muted-foreground mb-3">
            <strong>Higher is better.</strong> Inverse of risk (100 - Overall Risk Score). Represents overall defensive posture strength.
          </p>
          <div className="space-y-2 text-sm">
            <div className="flex items-center justify-between p-2 bg-green-500/10 rounded">
              <span>80-100%</span>
              <span className="text-green-500 font-medium">Excellent</span>
            </div>
            <div className="flex items-center justify-between p-2 bg-blue-500/10 rounded">
              <span>60-79%</span>
              <span className="text-blue-500 font-medium">Good</span>
            </div>
            <div className="flex items-center justify-between p-2 bg-amber-500/10 rounded">
              <span>40-59%</span>
              <span className="text-amber-500 font-medium">Fair</span>
            </div>
            <div className="flex items-center justify-between p-2 bg-red-500/10 rounded">
              <span>0-39%</span>
              <span className="text-red-500 font-medium">Poor</span>
            </div>
          </div>
          <p className="text-xs text-muted-foreground mt-3">
            Health = 100 - Risk Score. Both move together but interpretation is opposite.
          </p>
        </div>
      </div>
    </div>
  );
}

interface SimulationControlButtonProps {
  label: string;
  description: string;
  controlType: string;
  targetType: 'node' | 'edge';
  onAdd: (id: string) => void;
  isComparing: boolean;
  nodes?: Node[];
  edges?: ApiEdge[];
}

function SimulationControlButton({ label, description, controlType, targetType, onAdd, isComparing, nodes, edges }: SimulationControlButtonProps) {
  const [selectedId, setSelectedId] = useState<string>('');
  
  const items = targetType === 'node' ? (nodes || []) : (edges || []);
  const options = items.map(item => {
    if (targetType === 'node') {
      const node = item as Node;
      return { value: node.id, label: `${node.name} (${node.node_type})` };
    } else {
      const edge = item as ApiEdge;
      return { value: edge.id, label: `${edge.source_id.slice(0,8)} → ${edge.target_id.slice(0,8)} (${edge.connection_type})` };
    }
  });

  return (
    <div className="p-3 border border-border rounded-lg hover:bg-accent transition-colors">
      <div className="font-medium">{label}</div>
      <div className="text-xs text-muted-foreground mb-2">{description}</div>
      <select
        value={selectedId}
        onChange={e => setSelectedId(e.target.value)}
        className="w-full px-2 py-1 bg-background border border-border rounded text-sm mb-2"
      >
        <option value="">Select {targetType}...</option>
        {options.map(opt => (
          <option key={opt.value} value={opt.value}>{opt.label}</option>
        ))}
      </select>
      <button
        onClick={() => { if (selectedId) onAdd(selectedId); }}
        disabled={!selectedId || isComparing}
        className="w-full px-2 py-1.5 bg-primary text-primary-foreground rounded text-sm hover:bg-primary/90 disabled:opacity-50"
      >
        Simulate
      </button>
    </div>
  );
}

interface MetricComparisonProps {
  label: string;
  before: number;
  after: number;
  unit: string;
  lowerIsBetter: boolean;
}

function MetricComparison({ label, before, after, unit, lowerIsBetter }: MetricComparisonProps) {
  const change = after - before;
  const isImprovement = lowerIsBetter ? change < 0 : change > 0;
  const changePercent = before !== 0 ? ((change / before) * 100).toFixed(1) : '0';

  return (
    <div className="p-4 bg-card border border-border rounded-lg">
      <p className="text-sm text-muted-foreground mb-1">{label}</p>
      <div className="flex items-baseline gap-4">
        <div className="text-2xl font-bold">{after.toFixed(1)}{unit}</div>
        <div className={cn(
          'text-sm font-medium px-2 py-0.5 rounded',
          isImprovement ? 'bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-300' :
          change !== 0 ? 'bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-300' :
          'bg-muted text-muted-foreground'
        )}>
          {isImprovement ? '↓' : change !== 0 ? '↑' : '→'} {Math.abs(change).toFixed(1)} ({changePercent}%)
        </div>
      </div>
      <p className="text-xs text-muted-foreground mt-1">Was {before.toFixed(1)}{unit}</p>
    </div>
  );
}