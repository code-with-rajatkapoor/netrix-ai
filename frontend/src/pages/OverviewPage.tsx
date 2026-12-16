import React, { useEffect, useState } from 'react';
import { 
  Server, 
  GitBranch, 
  AlertTriangle, 
  TrendingUp,
  Target,
  Activity,
  Shield,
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
} from 'recharts';
import { networkApi } from '../api/client';
import { cn, formatNumber, formatRiskScore, getRiskCategory, RISK_CATEGORY_LABELS, RISK_CATEGORY_COLORS, RISK_CATEGORY_BG, RISK_CATEGORY_TEXT } from '../utils/helpers';
import type { DashboardStats, Node } from '../types';

const RISK_COLORS = ['#ef4444', '#f59e0b', '#3b82f6', '#22c55e'];
const RISK_LABELS = ['Critical', 'High', 'Medium', 'Low'];

interface StatCardProps {
  title: string;
  value: string | number;
  icon: React.ReactNode;
  trend?: string;
  trendUp?: boolean;
  color: string;
  bgColor: string;
}

function StatCard({ title, value, icon, trend, trendUp, color, bgColor }: StatCardProps) {
  return (
    <div className="bg-card border border-border rounded-xl p-5">
      <div className="flex items-start justify-between">
        <div>
          <p className="text-sm font-medium text-muted-foreground">{title}</p>
          <p className="text-3xl font-bold mt-1 text-foreground">{value}</p>
          {trend && (
            <p className={cn('text-sm mt-1 flex items-center gap-1', trendUp ? 'text-green-600' : 'text-red-600')}>
              {trend}
            </p>
          )}
        </div>
        <div className={cn('p-3 rounded-xl', bgColor)}>
          {icon}
        </div>
      </div>
    </div>
  );
}

export default function OverviewPage({ networkId, onNetworkLoad }: { networkId: string; onNetworkLoad?: () => void }) {
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const fetchStats = async () => {
      try {
        setIsLoading(true);
        const response = await networkApi.getDashboard(networkId);
        setStats(response.data);
        setError(null);
        onNetworkLoad?.();
      } catch (err) {
        setError('Failed to load dashboard data');
        console.error(err);
      } finally {
        setIsLoading(false);
      }
    };

    fetchStats();
  }, [networkId, onNetworkLoad]);

  if (isLoading) {
    return (
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {[1, 2, 3, 4].map(i => (
          <div key={i} className="bg-card border border-border rounded-xl p-5 animate-pulse">
            <div className="h-4 bg-muted rounded w-1/4 mb-2" />
            <div className="h-8 bg-muted rounded w-1/2" />
          </div>
        ))}
      </div>
    );
  }

  if (error || !stats) {
    return (
      <div className="text-center py-12">
        <AlertTriangle className="w-12 h-12 text-muted-foreground mx-auto mb-4" />
        <p className="text-muted-foreground">Failed to load dashboard data</p>
      </div>
    );
  }

  const riskData = [
    { name: 'Critical', value: stats.risk_distribution.critical || 0, color: '#ef4444' },
    { name: 'High', value: stats.risk_distribution.high || 0, color: '#f59e0b' },
    { name: 'Medium', value: stats.risk_distribution.medium || 0, color: '#3b82f6' },
    { name: 'Low', value: stats.risk_distribution.low || 0, color: '#22c55e' },
  ].filter(d => d.value > 0);

  const categoryData = Object.entries(stats.node_category_distribution)
    .filter(([, v]) => v > 0)
    .map(([name, value]) => ({ name: name.replace('_', ' ').replace(/\b\w/g, l => l.toUpperCase()), value }));

  return (
    <div className="space-y-6">
      {/* Stats Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          title="Total Assets"
          value={formatNumber(stats.total_assets)}
          icon={<Server className="w-8 h-8 text-blue-500" />}
          color="text-blue-500"
          bgColor="bg-blue-500/10"
        />
        <StatCard
          title="Total Connections"
          value={formatNumber(stats.total_connections)}
          icon={<GitBranch className="w-8 h-8 text-purple-500" />}
          color="text-purple-500"
          bgColor="bg-purple-500/10"
        />
        <StatCard
          title="Critical Risk Assets"
          value={formatNumber(stats.critical_risk_assets)}
          icon={<AlertTriangle className="w-8 h-8 text-red-500" />}
          color="text-red-500"
          bgColor="bg-red-500/10"
          trend={`${stats.critical_risk_assets > 0 ? '⚠' : '✓'} Attention needed`}
          trendUp={stats.critical_risk_assets === 0}
        />
        <StatCard
          title="Network Health"
          value={`${stats.network_security_health.toFixed(1)}%`}
          icon={<Shield className="w-8 h-8 text-green-500" />}
          trend={`${stats.network_security_health >= 70 ? 'Good' : stats.network_security_health >= 40 ? 'Fair' : 'Poor'}`}
          trendUp={stats.network_security_health >= 70}
          color="text-green-500"
          bgColor="bg-green-500/10"
        />
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Risk Distribution */}
        <div className="bg-card border border-border rounded-xl p-5">
          <h3 className="text-lg font-semibold mb-4">Risk Distribution</h3>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={riskData.length > 0 ? riskData : [{ name: 'No Data', value: 1 }]}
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
                  {riskData.map((_, index) => (
                    <Cell key={`cell-${index}`} fill={RISK_COLORS[index % RISK_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip 
                  formatter={(value: number) => [value, 'Assets']}
                  contentStyle={{ backgroundColor: 'hsl(var(--card))', border: '1px solid hsl(var(--border))', borderRadius: '8px' }}
                />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="flex flex-wrap gap-4 mt-4 justify-center">
            {riskData.map((item, index) => (
              <div key={item.name} className="flex items-center gap-2">
                <div className="w-3 h-3 rounded" style={{ backgroundColor: item.color }} />
                <span className="text-sm">{item.name}: {item.value}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Node Category Distribution */}
        <div className="bg-card border border-border rounded-xl p-5">
          <h3 className="text-lg font-semibold mb-4">Asset Categories</h3>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={categoryData.length > 0 ? categoryData : [{ name: 'No Data', value: 1 }]}>
                <CartesianGrid strokeDasharray="3 3" className="stroke-muted" />
                <XAxis 
                  dataKey="name" 
                  tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 11 }}
                  tickLine={false}
                  axisLine={false}
                />
                <YAxis 
                  tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 11 }}
                  tickLine={false}
                  axisLine={false}
                />
                <Tooltip 
                  contentStyle={{ backgroundColor: 'hsl(var(--card))', border: '1px solid hsl(var(--border))', borderRadius: '8px' }}
                />
                <Bar 
                  dataKey="value" 
                  fill="hsl(var(--primary))" 
                  radius={[4, 4, 0, 0]}
                  barSize={40}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Key Insights */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="bg-card border border-border rounded-xl p-5">
          <div className="flex items-center gap-3 mb-3">
            <div className="p-2 rounded-lg bg-red-500/10">
              <Target className="w-5 h-5 text-red-500" />
            </div>
            <h3 className="font-semibold">Most Critical Asset</h3>
          </div>
          {stats.most_critical_node ? (
            <div>
              <p className="text-lg font-bold">{stats.most_critical_node.name}</p>
              <p className="text-sm text-muted-foreground">{stats.most_critical_node.type.replace('_', ' ')}</p>
              <div className="flex items-center gap-2 mt-2">
                <span className={cn('px-2 py-1 rounded text-xs font-medium', RISK_CATEGORY_BG[stats.most_critical_node.risk_category], RISK_CATEGORY_TEXT[stats.most_critical_node.risk_category])}>
                  {RISK_CATEGORY_LABELS[stats.most_critical_node.risk_category]} Risk
                </span>
                <span className="text-sm text-muted-foreground">Score: {formatRiskScore(stats.most_critical_node.risk_score)}</span>
              </div>
            </div>
          ) : (
            <p className="text-muted-foreground">No critical assets identified</p>
          )}
        </div>

        <div className="bg-card border border-border rounded-xl p-5">
          <div className="flex items-center gap-3 mb-3">
            <div className="p-2 rounded-lg bg-blue-500/10">
              <Activity className="w-5 h-5 text-blue-500" />
            </div>
            <h3 className="font-semibold">Potential Attack Paths</h3>
          </div>
          <p className="text-3xl font-bold">{stats.potential_attack_paths}</p>
          <p className="text-sm text-muted-foreground mt-1">Run simulation to calculate paths</p>
        </div>

        <div className="bg-card border border-border rounded-xl p-5">
          <div className="flex items-center gap-3 mb-3">
            <div className="p-2 rounded-lg bg-purple-500/10">
              <TrendingUp className="w-5 h-5 text-purple-500" />
            </div>
            <h3 className="font-semibold">Overall Risk Score</h3>
          </div>
          <p className="text-3xl font-bold">{formatRiskScore(stats.overall_risk_score)}</p>
          <div className="mt-2 h-2 bg-muted rounded-full overflow-hidden">
            <div 
              className="h-full bg-gradient-to-r from-green-500 via-amber-500 to-red-500 transition-all duration-500"
              style={{ width: `${Math.min(stats.overall_risk_score, 100)}%` }}
            />
          </div>
          <p className="text-xs text-muted-foreground mt-1">
            {stats.overall_risk_score >= 75 ? 'Critical' : stats.overall_risk_score >= 50 ? 'High' : stats.overall_risk_score >= 25 ? 'Medium' : 'Low'} risk level
          </p>
        </div>
      </div>
    </div>
  );
}