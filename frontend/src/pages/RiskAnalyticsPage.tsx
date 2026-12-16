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
import type { DashboardStats, CentralityMetrics, Node, Network, RiskCategory } from '../types';

interface RiskAnalyticsProps {
  networkId: string;
  network: Network | null;
}

export default function RiskAnalyticsPage({ networkId, network }: RiskAnalyticsProps) {
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [centrality, setCentrality] = useState<any>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [selectedMetric, setSelectedMetric] = useState<'degree' | 'betweenness' | 'closeness' | 'eigenvector'>('degree');

  useEffect(() => {
    const fetchData = async () => {
      try {
        setIsLoading(true);
        const [statsRes, centRes] = await Promise.all([
          networkApi.getDashboard(networkId),
          networkApi.getMetrics(networkId),
        ]);
        setStats(statsRes.data);
        setCentrality(centRes.data);
      } catch (err) {
        console.error('Failed to load analytics:', err);
      } finally {
        setIsLoading(false);
      }
    };
    fetchData();
  }, [networkId]);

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

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h2 className="text-2xl font-bold">Risk Analytics</h2>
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

      {/* Top Risk Nodes */}
      <div className="bg-card border border-border rounded-xl p-5">
        <h3 className="text-lg font-semibold mb-4">Top 15 Nodes by {selectedMetric.charAt(0).toUpperCase() + selectedMetric.slice(1)} Centrality</h3>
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

      {/* Risk vs Centrality Scatter */}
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
          </div>
        </div>
      </div>

      {/* Centrality Correlation Heatmap */}
      <div className="bg-card border border-border rounded-xl p-5">
        <h3 className="text-lg font-semibold mb-4">Centrality Metrics Correlation</h3>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-muted-foreground border-b border-border">
                <th className="pb-2 px-3">Node</th>
                <th className="pb-2 px-3">Type</th>
                <th className="pb-2 px-3 text-right">Degree</th>
                <th className="pb-2 px-3 text-right">Betweenness</th>
                <th className="pb-2 px-3 text-right">Closeness</th>
                <th className="pb-2 px-3 text-right">Eigenvector</th>
                <th className="pb-2 px-3 text-right">Risk Score</th>
                <th className="pb-2 px-3">Risk Category</th>
              </tr>
            </thead>
            <tbody>
              {centralityData.slice(0, 20).map((node, i) => (
                <tr key={node.name} className={cn('border-b border-border/50', i % 2 === 0 && 'bg-muted/30')}>
                  <td className="py-2 px-3 font-medium truncate max-w-[150px]">{node.name}</td>
                  <td className="py-2 px-3 text-muted-foreground">{node.type}</td>
                  <td className="py-2 px-3 text-right font-mono">{node.degree.toFixed(4)}</td>
                  <td className="py-2 px-3 text-right font-mono">{node.betweenness.toFixed(4)}</td>
                  <td className="py-2 px-3 text-right font-mono">{node.closeness.toFixed(4)}</td>
                  <td className="py-2 px-3 text-right font-mono">{node.eigenvector.toFixed(4)}</td>
                  <td className="py-2 px-3 text-right font-bold">{node.riskScore.toFixed(1)}</td>
                  <td className="py-2 px-3">
                    <span className={cn('risk-badge text-xs', RISK_CATEGORY_BG[node.riskCategory as RiskCategory], RISK_CATEGORY_TEXT[node.riskCategory as RiskCategory])}>
                      {RISK_CATEGORY_LABELS[node.riskCategory as RiskCategory]}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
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
    </div>
  );
}