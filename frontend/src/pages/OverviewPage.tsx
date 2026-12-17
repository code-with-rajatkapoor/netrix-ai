import React, { useEffect, useState, useCallback, useRef } from 'react';
import {
  Server,
  GitBranch,
  AlertTriangle,
  Shield,
  Target,
  Activity,
  TrendingUp,
  RefreshCw,
  ExternalLink,
  Clock,
  ChevronRight,
  Database,
  BarChart2,
  LineChart,
  Zap,
} from 'lucide-react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  LineChart as RechartsLineChart,
  Line,
  Legend,
} from 'recharts';
import { networkApi } from '../api/client';
import {
  cn,
  formatNumber,
  formatRiskScore,
  RISK_CATEGORY_LABELS,
  RISK_CATEGORY_BG,
  RISK_CATEGORY_TEXT,
  NODE_TYPE_LABELS,
  NODE_TYPE_COLORS,
} from '../utils/helpers';
import { useRiskHistory } from '../hooks/useRiskHistory';
import type { DashboardStats, Node, AttackPath } from '../types';

const RISK_CHART_COLORS = {
  critical: '#ef4444',
  high: '#f59e0b',
  medium: '#3b82f6',
  low: '#22c55e',
};

const RISK_CHART_ORDER: Array<keyof typeof RISK_CHART_COLORS> = ['critical', 'high', 'medium', 'low'];

const TOOLTIP_STYLE: React.CSSProperties = {
  backgroundColor: 'hsl(var(--card))',
  border: '1px solid hsl(var(--border))',
  borderRadius: '10px',
  padding: '10px 12px',
  boxShadow: '0 10px 30px rgba(0, 0, 0, 0.35)',
  fontSize: '12px',
  color: 'hsl(var(--foreground))',
};

interface StatCardProps {
  title: string;
  value: string | number;
  icon: React.ReactNode;
  color: string;
  bgColor: string;
  subtitle?: string;
  trend?: string;
  trendUp?: boolean;
}

function StatCard({ title, value, icon, color, bgColor, subtitle, trend, trendUp }: StatCardProps) {
  return (
    <div className="bg-card border border-border rounded-xl p-5 transition-all hover:shadow-lg hover:shadow-primary/5">
      <div className="flex items-start justify-between">
        <div className="min-w-0">
          <p className="text-sm font-medium text-muted-foreground truncate">{title}</p>
          <p className="text-3xl font-bold mt-1 text-foreground truncate">{value}</p>
          {subtitle && <p className="text-xs text-muted-foreground mt-1">{subtitle}</p>}
          {trend && (
            <p className={cn('text-xs mt-1 flex items-center gap-1', trendUp ? 'text-green-500' : 'text-red-500')}>
              {trend}
            </p>
          )}
        </div>
        <div className={cn('p-3 rounded-xl flex-shrink-0', bgColor)}>
          {icon}
        </div>
      </div>
    </div>
  );
}

function SkeletonCard({ style }: { style?: React.CSSProperties }) {
  return (
    <div className="bg-card border border-border rounded-xl p-5 animate-pulse" style={style}>
      <div className="h-4 bg-muted rounded w-1/4 mb-2" />
      <div className="h-8 bg-muted rounded w-1/2" />
      <div className="h-4 bg-muted rounded w-1/3 mt-2" />
    </div>
  );
}

export default function OverviewPage({ networkId, onNetworkLoad }: { networkId: string; onNetworkLoad?: () => void }) {
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [historyRefreshKey, setHistoryRefreshKey] = useState(0);
  const { snapshots: historicalData, isLoading: historyLoading, error: historyError } = useRiskHistory(networkId, historyRefreshKey);
  const [attackPaths, setAttackPaths] = useState<AttackPath[]>([]);
  const [mostCriticalNode, setMostCriticalNode] = useState<Node | null>(null);
  const refreshIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const mountedRef = useRef(true);

  const fetchDashboard = useCallback(async (showLoading = true) => {
    if (showLoading) setIsLoading(true);
    else setIsRefreshing(true);
    setError(null);

    try {
      const [dashboardRes, networkRes] = await Promise.all([
        networkApi.getDashboard(networkId),
        networkApi.getNetwork(networkId),
      ]);

      if (!mountedRef.current) return;

      const dashboardData = dashboardRes.data;
      setStats(dashboardData);
      setLastUpdated(new Date());
      // Re-read stored snapshots after the dashboard calculation recorded one.
      setHistoryRefreshKey((key) => key + 1);

      // Find most critical node from network data
      const networkData = networkRes.data;
      if (networkData.nodes.length > 0) {
        const criticalNode = networkData.nodes.reduce((max, node) => 
          node.risk_score > max.risk_score ? node : max
        );
        setMostCriticalNode(criticalNode);
      }

      // Fetch attack paths for overview (using most critical as target, first workstation as entry)
      const workstations = networkData.nodes.filter(n => n.node_type === 'workstation');
      const criticalNodes = networkData.nodes.filter(n => n.risk_category === 'critical' || n.risk_category === 'high');
      if (workstations.length > 0 && criticalNodes.length > 0) {
        try {
          const pathRes = await networkApi.analyzeAttackPath({
            entry_node_id: workstations[0].id,
            target_node_id: criticalNodes[0].id,
            max_paths: 3,
          }, networkId);
          if (mountedRef.current) {
            setAttackPaths(pathRes.data.paths || []);
          }
        } catch {
          // Silently fail - attack paths are optional for overview
        }
      }

      setError(null);
      onNetworkLoad?.();
    } catch (err) {
      if (mountedRef.current) {
        setError('Failed to load dashboard data');
        console.error(err);
      }
    } finally {
      if (mountedRef.current) {
        setIsLoading(false);
        setIsRefreshing(false);
      }
    }
  }, [networkId, onNetworkLoad]);

  // Initial load
  useEffect(() => {
    fetchDashboard(true);
  }, [fetchDashboard]);

  // Auto-refresh every 30 seconds
  useEffect(() => {
    refreshIntervalRef.current = setInterval(() => {
      fetchDashboard(false);
    }, 30000);

    return () => {
      if (refreshIntervalRef.current) {
        clearInterval(refreshIntervalRef.current);
      }
    };
  }, [fetchDashboard]);

  // Cleanup on unmount
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (refreshIntervalRef.current) {
        clearInterval(refreshIntervalRef.current);
      }
    };
  }, []);

  const handleRefresh = () => fetchDashboard(false);

  // Format last updated time
  const formatLastUpdated = (date: Date | null) => {
    if (!date) return 'Never';
    const now = Date.now();
    const diff = now - date.getTime();
    if (diff < 60000) return 'Just now';
    if (diff < 3600000) return `${Math.floor(diff / 60000)}m ago`;
    return date.toLocaleTimeString();
  };

  // Prepare risk distribution data for donut chart
  const riskData = stats ? RISK_CHART_ORDER
    .map(key => ({
      name: RISK_CATEGORY_LABELS[key],
      value: stats.risk_distribution[key] || 0,
      color: RISK_CHART_COLORS[key],
      category: key,
    }))
    .filter(d => d.value > 0) : [];

  // Prepare node category data for horizontal bar chart
  const categoryData = stats 
    ? Object.entries(stats.node_category_distribution)
        .filter(([, v]) => v > 0)
        .map(([name, value]) => ({ 
          name: NODE_TYPE_LABELS[name as keyof typeof NODE_TYPE_LABELS] || name.replace('_', ' ').replace(/\b\w/g, l => l.toUpperCase()), 
          value 
        }))
        .sort((a, b) => b.value - a.value)
    : [];

  // Prepare historical trend data from genuine backend snapshots
  const trendData = historicalData.map((point, index) => ({
    ...point,
    time: new Date(point.timestamp * 1000).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    fullTime: new Date(point.timestamp * 1000).toLocaleString(),
    assets: point.total_assets,
    connections: point.total_connections,
    index,
  }));
  const latestSnapshot = trendData.length > 0 ? trendData[trendData.length - 1] : null;

  // Risk score interpretation
  const getRiskInterpretation = (score: number) => {
    if (score >= 75) return { label: 'Critical', color: 'text-red-500', bg: 'bg-red-500/10', desc: 'Immediate action required' };
    if (score >= 50) return { label: 'High', color: 'text-amber-500', bg: 'bg-amber-500/10', desc: 'Priority remediation needed' };
    if (score >= 25) return { label: 'Medium', color: 'text-blue-500', bg: 'bg-blue-500/10', desc: 'Monitor and plan fixes' };
    return { label: 'Low', color: 'text-green-500', bg: 'bg-green-500/10', desc: 'Acceptable risk level' };
  };

  // Health interpretation (higher is better)
  const getHealthInterpretation = (health: number) => {
    if (health >= 80) return { label: 'Excellent', color: 'text-green-500', desc: 'Strong security posture' };
    if (health >= 60) return { label: 'Good', color: 'text-blue-500', desc: 'Minor improvements needed' };
    if (health >= 40) return { label: 'Fair', color: 'text-amber-500', desc: 'Several gaps to address' };
    return { label: 'Poor', color: 'text-red-500', desc: 'Urgent attention required' };
  };

  const riskInterpretation = stats ? getRiskInterpretation(stats.overall_risk_score) : null;
  const healthInterpretation = stats ? getHealthInterpretation(stats.network_security_health) : null;

  if (isLoading) {
    return (
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold">Security Dashboard</h1>
            <p className="text-muted-foreground">Loading network intelligence...</p>
          </div>
          <div className="flex items-center gap-2">
            <div className="h-8 w-8 animate-spin border-2 border-primary border-t-transparent rounded-full" />
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
          {[1, 2, 3, 4, 5, 6].map(i => <SkeletonCard key={i} />)}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <SkeletonCard style={{ height: 300 }} />
          <SkeletonCard style={{ height: 300 }} />
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <SkeletonCard style={{ height: 300 }} />
          <SkeletonCard style={{ height: 300 }} />
        </div>
      </div>
    );
  }

  if (error || !stats) {
    return (
      <div className="text-center py-16">
        <AlertTriangle className="w-16 h-16 text-muted-foreground mx-auto mb-4" />
        <h2 className="text-xl font-semibold mb-2">Failed to Load Dashboard</h2>
        <p className="text-muted-foreground mb-6">{error || 'No data available'}</p>
        <button onClick={handleRefresh} className="px-4 py-2 bg-primary text-primary-foreground rounded-lg hover:bg-primary/90 transition-colors flex items-center gap-2 mx-auto">
          <RefreshCw className="w-4 h-4" />
          Retry
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6 min-h-[calc(100vh-10rem)]">
      {/* Header with Refresh & Timestamp */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Security Dashboard</h1>
          <p className="text-muted-foreground mt-1">
            {stats.total_assets} assets · {stats.total_connections} connections · 
            <span className={cn('font-medium', riskInterpretation?.color)}>{riskInterpretation?.label} Risk</span> · 
            <span className={cn('font-medium', healthInterpretation?.color)}>{healthInterpretation?.label} Health</span>
          </p>
        </div>
        <div className="flex items-center gap-3 flex-wrap">
          <div className="flex items-center gap-2 text-sm text-muted-foreground px-3 py-1.5 bg-muted/50 rounded-lg">
            <Clock className="w-4 h-4" />
            <span>Last updated: {formatLastUpdated(lastUpdated)}</span>
          </div>
          <button
            onClick={handleRefresh}
            disabled={isRefreshing}
            className={cn(
              'px-4 py-2 bg-primary text-primary-foreground rounded-lg hover:bg-primary/90 transition-colors flex items-center gap-2',
              isRefreshing && 'opacity-50 cursor-not-allowed'
            )}
          >
            <RefreshCw className={cn('w-4 h-4', isRefreshing && 'animate-spin')} />
            {isRefreshing ? 'Refreshing...' : 'Refresh'}
          </button>
        </div>
      </div>

      {/* 6 Stat Cards Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
        <StatCard
          title="Total Assets"
          value={formatNumber(stats.total_assets)}
          icon={<Server className="w-7 h-7 text-blue-500" />}
          color="text-blue-500"
          bgColor="bg-blue-500/10"
          subtitle={`${stats.critical_risk_assets} critical, ${stats.high_risk_assets} high risk`}
        />
        <StatCard
          title="Total Connections"
          value={formatNumber(stats.total_connections)}
          icon={<GitBranch className="w-7 h-7 text-purple-500" />}
          color="text-purple-500"
          bgColor="bg-purple-500/10"
        />
        <StatCard
          title="Critical Risk"
          value={formatNumber(stats.critical_risk_assets)}
          icon={<AlertTriangle className="w-7 h-7 text-red-500" />}
          color="text-red-500"
          bgColor="bg-red-500/10"
          trend={stats.critical_risk_assets > 0 ? '⚠ Immediate attention' : '✓ No critical assets'}
          trendUp={stats.critical_risk_assets === 0}
        />
        <StatCard
          title="High Risk"
          value={formatNumber(stats.high_risk_assets)}
          icon={<Target className="w-7 h-7 text-amber-500" />}
          color="text-amber-500"
          bgColor="bg-amber-500/10"
          trend={stats.high_risk_assets > 0 ? `${stats.high_risk_assets} assets need review` : '✓ No high-risk assets'}
          trendUp={stats.high_risk_assets === 0}
        />
        <StatCard
          title="Overall Risk Score"
          value={formatRiskScore(stats.overall_risk_score)}
          icon={<Activity className="w-7 h-7" style={{ color: riskInterpretation?.color }} />}
          color={riskInterpretation?.color || 'text-muted-foreground'}
          bgColor={riskInterpretation?.bg || 'bg-muted/10'}
          subtitle={riskInterpretation?.desc}
          trend={`Lower is better • ${riskInterpretation?.label}`}
        />
        <StatCard
          title="Network Security Health"
          value={`${stats.network_security_health.toFixed(1)}%`}
          icon={<Shield className="w-7 h-7" style={{ color: healthInterpretation?.color }} />}
          color={healthInterpretation?.color || 'text-green-500'}
          bgColor={healthInterpretation?.color ? `${healthInterpretation.color.replace('text-', 'bg-').replace('500', '500/10')}` : 'bg-green-500/10'}
          subtitle={healthInterpretation?.desc}
          trend={`Higher is better • ${healthInterpretation?.label}`}
          trendUp={healthInterpretation?.label === 'Excellent' || healthInterpretation?.label === 'Good'}
        />
      </div>

      {/* Most Critical Node Card + Risk Distribution Donut */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Most Critical Node Card - Full Width on Mobile, 2/3 on Desktop */}
        <div className="lg:col-span-2 xl:col-span-2">
          <div className="bg-card border border-border rounded-xl p-5">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-3">
                <div className="p-2 rounded-lg bg-red-500/10">
                  <Target className="w-5 h-5 text-red-500" />
                </div>
                <div>
                  <h3 className="font-semibold text-lg">Most Critical Asset</h3>
                  <p className="text-sm text-muted-foreground">Highest risk score in the network</p>
                </div>
              </div>
              {mostCriticalNode && (
                <button
                  onClick={() => {
                    // Navigate to Network Explorer with node selected
                    const url = `/explorer?node_id=${mostCriticalNode.id}`;
                    window.location.href = url;
                  }}
                  className="px-3 py-1.5 text-sm bg-primary text-primary-foreground rounded-lg hover:bg-primary/90 transition-colors flex items-center gap-1.5"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  View in Explorer
                </button>
              )}
            </div>

            {mostCriticalNode ? (
              <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                <div className="md:col-span-2 space-y-3">
                  <div>
                    <p className="text-2xl font-bold text-foreground">{mostCriticalNode.name}</p>
                    <div className="flex items-center gap-3 mt-1">
                      <span className={cn('px-2 py-1 rounded text-sm font-medium', NODE_TYPE_COLORS[mostCriticalNode.node_type as keyof typeof NODE_TYPE_COLORS] + '/20', NODE_TYPE_COLORS[mostCriticalNode.node_type as keyof typeof NODE_TYPE_COLORS].replace('bg-', 'text-'))}>
                        {NODE_TYPE_LABELS[mostCriticalNode.node_type]}
                      </span>
                      <span className={cn('px-3 py-1 rounded-full text-sm font-semibold', RISK_CATEGORY_BG[mostCriticalNode.risk_category], RISK_CATEGORY_TEXT[mostCriticalNode.risk_category])}>
                        {RISK_CATEGORY_LABELS[mostCriticalNode.risk_category]} Risk
                      </span>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-4 text-sm text-muted-foreground">
                    <span>IP: {mostCriticalNode.ip_address || 'N/A'}</span>
                    <span>Connections: {mostCriticalNode.connected_node_ids.length}</span>
                    <span>Criticality: {mostCriticalNode.criticality}/100</span>
                    <span>Vulnerability: {mostCriticalNode.vulnerability_severity}/100</span>
                  </div>
                </div>
                <div className="text-center md:col-span-1">
                  <div className="text-4xl font-bold text-foreground">{formatRiskScore(mostCriticalNode.risk_score)}</div>
                  <p className="text-sm text-muted-foreground">Risk Score (0-100)</p>
                  <div className="mt-3 h-2 bg-muted rounded-full overflow-hidden">
                    <div 
                      className="h-full bg-gradient-to-r from-green-500 via-amber-500 to-red-500 transition-all duration-500"
                      style={{ width: `${Math.min(mostCriticalNode.risk_score, 100)}%` }}
                    />
                  </div>
                </div>
                <div className="md:col-span-1 space-y-2">
                  <div className="p-3 bg-muted/50 rounded-lg">
                    <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Centrality Metrics</p>
                    <div className="grid grid-cols-2 gap-2 mt-2 text-sm">
                      <div className="text-center p-2 bg-card rounded">
                        <p className="text-xs text-muted-foreground">Degree</p>
                        <p className="font-mono font-semibold">{mostCriticalNode.centrality_scores?.degree?.toFixed(3) || '0'}</p>
                      </div>
                      <div className="text-center p-2 bg-card rounded">
                        <p className="text-xs text-muted-foreground">Betweenness</p>
                        <p className="font-mono font-semibold">{mostCriticalNode.centrality_scores?.betweenness?.toFixed(3) || '0'}</p>
                      </div>
                      <div className="text-center p-2 bg-card rounded">
                        <p className="text-xs text-muted-foreground">Closeness</p>
                        <p className="font-mono font-semibold">{mostCriticalNode.centrality_scores?.closeness?.toFixed(3) || '0'}</p>
                      </div>
                      <div className="text-center p-2 bg-card rounded">
                        <p className="text-xs text-muted-foreground">Eigenvector</p>
                        <p className="font-mono font-semibold">{mostCriticalNode.centrality_scores?.eigenvector?.toFixed(3) || '0'}</p>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              <div className="text-center py-8 text-muted-foreground">
                <Target className="w-12 h-12 mx-auto mb-3 opacity-50" />
                <p className="text-lg">No critical assets identified</p>
                <p className="text-sm mt-1">All assets are within acceptable risk thresholds</p>
              </div>
            )}
          </div>
        </div>

        {/* Risk Distribution Donut Chart */}
        <div className="lg:col-span-1 xl:col-span-1">
          <div className="bg-card border border-border rounded-xl p-5 h-full">
            <h3 className="text-lg font-semibold mb-4 flex items-center gap-2">
              <AlertTriangle className="w-5 h-5 text-red-500" />
              Risk Distribution
            </h3>
            <div className="h-60 relative">
              {riskData.length > 0 ? (
                <>
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart margin={{ top: 8, right: 8, bottom: 8, left: 8 }}>
                      <Pie
                        data={riskData}
                        cx="50%"
                        cy="50%"
                        innerRadius={58}
                        outerRadius={86}
                        paddingAngle={3}
                        dataKey="value"
                        nameKey="name"
                        stroke="none"
                      >
                        {riskData.map((_, index) => (
                          <Cell key={`cell-${index}`} fill={riskData[index].color} />
                        ))}
                      </Pie>
                      <Tooltip
                        contentStyle={TOOLTIP_STYLE}
                        itemStyle={{ color: 'hsl(var(--foreground))' }}
                        formatter={(value: number, name: string) => {
                          const total = riskData.reduce((sum, item) => sum + item.value, 0);
                          const percent = total > 0 ? ((value / total) * 100).toFixed(0) : '0';
                          return [`${value} asset${value === 1 ? '' : 's'} (${percent}%)`, name];
                        }}
                      />
                    </PieChart>
                  </ResponsiveContainer>
                  <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                    <span className="text-2xl font-bold">{stats.total_assets}</span>
                    <span className="text-[11px] text-muted-foreground">Assets</span>
                  </div>
                </>
              ) : (
                <div className="flex items-center justify-center h-full text-muted-foreground">
                  <p>No risk data available</p>
                </div>
              )}
            </div>
            <div className="flex flex-wrap gap-3 mt-4 justify-center">
              {riskData.map((item) => (
                <div key={item.name} className="flex items-center gap-2 px-2 py-1 bg-muted/50 rounded-full">
                  <div className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: item.color }} />
                  <span className="text-sm font-medium">{item.name}</span>
                  <span className="text-sm text-muted-foreground">{item.value}</span>
                </div>
              ))}
              {riskData.length === 0 && (
                <div className="text-center text-sm text-muted-foreground w-full">
                  All assets are Low risk
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Charts Row 2: Node Categories (Horizontal Bar) + Historical Trend (Line) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Node Categories Horizontal Bar Chart */}
        <div className="bg-card border border-border rounded-xl p-5">
          <h3 className="text-lg font-semibold mb-4 flex items-center gap-2">
            <Database className="w-5 h-5 text-blue-500" />
            Asset Categories
          </h3>
          <div className="h-72">
            {categoryData.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={categoryData} layout="vertical" margin={{ left: 8, right: 28, top: 8, bottom: 8 }} barCategoryGap={10}>
                  <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" horizontal={false} />
                  <XAxis 
                    type="number" 
                    allowDecimals={false}
                    tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 11 }}
                    tickLine={false}
                    axisLine={false}
                  />
                  <YAxis 
                    dataKey="name" 
                    type="category" 
                    width={128}
                    tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 11 }}
                    tickLine={false}
                    axisLine={false}
                  />
                  <Tooltip 
                    cursor={{ fill: 'hsl(var(--muted) / 0.35)' }}
                    contentStyle={TOOLTIP_STYLE}
                    labelStyle={{ color: 'hsl(var(--foreground))', fontWeight: 600, marginBottom: 4 }}
                    formatter={(value: number) => [`${value} asset${value === 1 ? '' : 's'}`, 'Count']}
                  />
                  <Bar 
                    dataKey="value" 
                    fill="hsl(var(--primary))" 
                    radius={[0, 4, 4, 0]}
                    barSize={22}
                  />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex items-center justify-center h-full text-muted-foreground">
                <p>No category data available</p>
              </div>
            )}
          </div>
          <div className="mt-4 pt-4 border-t border-border">
            <p className="text-sm text-muted-foreground">
              Total: {stats.total_assets} assets across {categoryData.length} categories
            </p>
          </div>
        </div>

        {/* Historical Risk Trend Line Chart */}
        <div className="bg-card border border-border rounded-xl p-5">
          <h3 className="text-lg font-semibold mb-4 flex items-center gap-2">
            <LineChart className="w-5 h-5 text-green-500" />
            Historical Risk Trend
          </h3>
          <div className="h-72">
            {historyLoading ? (
              <div className="flex items-center justify-center h-full text-muted-foreground">
                <div className="h-6 w-6 animate-spin border-2 border-primary border-t-transparent rounded-full" />
              </div>
            ) : historyError ? (
              <div className="flex items-center justify-center h-full text-muted-foreground px-6 text-center">
                <div>
                  <p className="font-medium">Historical snapshots unavailable</p>
                  <p className="text-sm mt-1">{historyError}</p>
                </div>
              </div>
            ) : trendData.length > 1 ? (
              <ResponsiveContainer width="100%" height="100%">
                <RechartsLineChart data={trendData} margin={{ top: 12, right: 24, left: 0, bottom: 4 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
                  <XAxis 
                    dataKey="time" 
                    tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 10 }}
                    tickLine={false}
                    axisLine={false}
                    minTickGap={24}
                    interval="preserveStartEnd"
                  />
                  <YAxis 
                    tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 11 }}
                    tickLine={false}
                    axisLine={false}
                    domain={[0, 100]}
                    width={34}
                  />
                  <Legend 
                    wrapperStyle={{ paddingTop: 14, fontSize: 12 }} 
                    formatter={(value) => {
                      if (value === 'overall_risk_score') return 'Risk Score (lower is better)';
                      if (value === 'network_security_health') return 'Health % (higher is better)';
                      return value;
                    }}
                  />
                  <Tooltip 
                    contentStyle={TOOLTIP_STYLE}
                    labelStyle={{ display: 'none' }}
                    formatter={(value: number, name: string) => {
                      if (name === 'overall_risk_score') return [value.toFixed(2), 'Risk Score'];
                      if (name === 'network_security_health') return [value.toFixed(1) + '%', 'Health'];
                      return [value, name];
                    }}
                  />
                  <Line 
                    type="monotone" 
                    dataKey="overall_risk_score" 
                    stroke="#ef4444" 
                    strokeWidth={2}
                    dot={{ r: 2.5, strokeWidth: 0, fill: '#ef4444' }}
                    activeDot={{ r: 5 }}
                  />
                  <Line 
                    type="monotone" 
                    dataKey="network_security_health" 
                    stroke="#22c55e" 
                    strokeWidth={2}
                    dot={{ r: 2.5, strokeWidth: 0, fill: '#22c55e' }}
                    activeDot={{ r: 5 }}
                  />
                </RechartsLineChart>
              </ResponsiveContainer>
            ) : trendData.length === 1 ? (
              <div className="flex items-center justify-center h-full text-muted-foreground px-6 text-center">
                <div>
                  <p className="font-medium">1 snapshot recorded</p>
                  <p className="text-sm mt-1">The trend appears after the next stored snapshot.</p>
                  {latestSnapshot && (
                    <p className="text-xs mt-2">
                      Last snapshot: risk {latestSnapshot.overall_risk_score.toFixed(2)} · health {latestSnapshot.network_security_health.toFixed(1)}%
                    </p>
                  )}
                  <p className="text-xs mt-2">Snapshots are stored by the backend when the dashboard is calculated.</p>
                </div>
              </div>
            ) : (
              <div className="flex items-center justify-center h-full text-muted-foreground px-6 text-center">
                <div>
                  <p className="font-medium">No historical snapshots yet</p>
                  <p className="text-sm mt-1">A snapshot is stored each time the dashboard is calculated with changed risk values or after 1 minute.</p>
                </div>
              </div>
            )}
          </div>
          <div className="mt-4 pt-4 border-t border-border flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-4 text-sm">
              <div className="flex items-center gap-1.5">
                <div className="w-3 h-3 rounded" style={{ backgroundColor: '#ef4444' }} />
                <span className="text-muted-foreground">Risk Score</span>
              </div>
              <div className="flex items-center gap-1.5">
                <div className="w-3 h-3 rounded" style={{ backgroundColor: '#22c55e' }} />
                <span className="text-muted-foreground">Health %</span>
              </div>
            </div>
            <span className="text-xs text-muted-foreground">
              {trendData.length} stored snapshot{trendData.length === 1 ? '' : 's'} from backend
            </span>
          </div>
        </div>
      </div>

      {/* Attack Path Overview */}
      <div className="bg-card border border-border rounded-xl p-5">
        <h3 className="text-lg font-semibold mb-4 flex items-center gap-2">
          <Zap className="w-5 h-5 text-amber-500" />
          Attack Path Overview
        </h3>
        
        {attackPaths.length > 0 ? (
          <div className="space-y-3">
            <p className="text-sm text-muted-foreground mb-2">
              Showing top {attackPaths.length} theoretical path(s) from entry point to critical asset. 
              <span className="font-medium text-amber-500">Lower cost = more concerning.</span>
            </p>
            <div className="space-y-2">
              {attackPaths.map((path, index) => (
                <div key={index} className="p-4 bg-muted/50 border border-border rounded-lg">
                  <div className="flex flex-wrap items-center justify-between gap-3 mb-2">
                    <div className="flex items-center gap-3">
                      <span className="px-2 py-1 bg-primary/10 text-primary text-xs font-mono rounded">
                        Path #{index + 1}
                      </span>
                      <span className={cn('px-2 py-1 rounded text-xs font-medium', 
                        path.cost < 10 ? 'bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-300' :
                        path.cost < 15 ? 'bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-300' :
                        'bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-300'
                      )}>
                        Cost: {path.cost.toFixed(1)}
                      </span>
                      <span className="px-2 py-1 bg-muted text-xs rounded">
                        {path.length} hops
                      </span>
                      <span className="px-2 py-1 bg-muted text-xs rounded">
                        Avg Risk: {path.risk_score.toFixed(1)}
                      </span>
                    </div>
                    <button
                      onClick={() => {
                        const url = `/simulator?entry=${path.nodes[0]?.id}&target=${path.nodes[path.nodes.length - 1]?.id}`;
                        window.location.href = url;
                      }}
                      className="px-3 py-1.5 text-xs bg-primary text-primary-foreground rounded hover:bg-primary/90 transition-colors flex items-center gap-1"
                    >
                      <ChevronRight className="w-3 h-3" />
                      Analyze
                    </button>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 text-sm">
                    {path.nodes.map((node, nodeIndex) => (
                      <React.Fragment key={nodeIndex}>
                        <span className={cn('px-2 py-1 rounded bg-card border', 
                          RISK_CATEGORY_BG[node.risk_category as keyof typeof RISK_CATEGORY_BG],
                          RISK_CATEGORY_TEXT[node.risk_category as keyof typeof RISK_CATEGORY_TEXT]
                        )}>
                          {node.name}
                        </span>
                        {nodeIndex < path.nodes.length - 1 && (
                          <span className="text-muted-foreground">→</span>
                        )}
                      </React.Fragment>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <div className="text-center py-8 text-muted-foreground">
            <Zap className="w-12 h-12 mx-auto mb-3 opacity-50" />
            <p className="text-lg">No attack paths calculated</p>
            <p className="text-sm mt-1">Run attack path analysis in the Simulator to see potential paths</p>
            <button
              onClick={() => window.location.href = '/simulator'}
              className="mt-4 px-4 py-2 bg-primary text-primary-foreground rounded-lg hover:bg-primary/90 transition-colors inline-flex items-center gap-2"
            >
              <Target className="w-4 h-4" />
              Go to Simulator
            </button>
          </div>
        )}
      </div>

      {/* Explanation Cards: Risk Score vs Health */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="bg-card border border-border rounded-xl p-5">
          <div className="flex items-center gap-3 mb-3">
            <div className="p-2 rounded-lg bg-red-500/10">
              <Activity className="w-5 h-5 text-red-500" />
            </div>
            <h3 className="font-semibold">Overall Risk Score</h3>
          </div>
          <p className="text-sm text-muted-foreground mb-3">
            <strong>Lower is better.</strong> This is a weighted mathematical score (0-100) representing the aggregate risk across all network assets.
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
            <strong>Higher is better.</strong> Inverse of risk (100 - Overall Risk Score). Represents the overall defensive posture strength.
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
