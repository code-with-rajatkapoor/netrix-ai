import React, { useEffect, useMemo, useState } from 'react';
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
  ReferenceLine,
  Legend,
} from 'recharts';
import { networkApi } from '../api/client';
import {
  cn,
  formatRiskScore,
  RISK_CATEGORY_LABELS,
  RISK_CATEGORY_BG,
  RISK_CATEGORY_TEXT,
  NODE_TYPE_LABELS,
} from '../utils/helpers';
import type {
  DashboardStats,
  CentralityMetrics,
  Node,
  Edge as ApiEdge,
  Network,
  RiskCategory,
  SimulationCompareResponse,
  SimulationControl,
} from '../types';
import {
  Shield,
  AlertTriangle,
  Target,
  Zap,
  RefreshCw,
  TrendingUp,
  ArrowRight,
  BarChart2,
  Lightbulb,
  Play,
  RotateCcw,
  CheckCircle2,
  X,
} from 'lucide-react';
import { useRiskHistory } from '../hooks/useRiskHistory';

interface RiskAnalyticsProps {
  networkId: string;
  network: Network | null;
}

type MetricKey = 'degree' | 'betweenness' | 'closeness' | 'eigenvector';

interface MetricConfig {
  key: MetricKey;
  label: string;
  shortLabel: string;
  description: string;
  field: keyof CentralityMetrics;
}

const METRICS: MetricConfig[] = [
  {
    key: 'degree',
    label: 'Degree Centrality',
    shortLabel: 'Degree',
    description: 'Share of other nodes directly connected to this node. High = large attack surface.',
    field: 'degree_centrality',
  },
  {
    key: 'betweenness',
    label: 'Betweenness Centrality',
    shortLabel: 'Betweenness',
    description: 'How often a node sits on the shortest path between other nodes. High = bottleneck.',
    field: 'betweenness_centrality',
  },
  {
    key: 'closeness',
    label: 'Closeness Centrality',
    shortLabel: 'Closeness',
    description: 'How close a node is to all other nodes. High = can reach the network quickly.',
    field: 'closeness_centrality',
  },
  {
    key: 'eigenvector',
    label: 'Eigenvector Centrality',
    shortLabel: 'Eigenvector',
    description: 'Influence based on connections to other well-connected nodes. High = connected to important assets.',
    field: 'eigenvector_centrality',
  },
];

const RISK_ORDER: RiskCategory[] = ['critical', 'high', 'medium', 'low'];
const RISK_HEX: Record<RiskCategory, string> = {
  critical: '#ef4444',
  high: '#f59e0b',
  medium: '#3b82f6',
  low: '#22c55e',
};

const TOOLTIP_STYLE: React.CSSProperties = {
  backgroundColor: 'hsl(var(--card))',
  border: '1px solid hsl(var(--border))',
  borderRadius: '10px',
  padding: '10px 12px',
  boxShadow: '0 10px 30px rgba(0, 0, 0, 0.35)',
  fontSize: '12px',
  color: 'hsl(var(--foreground))',
};

interface ResilienceBridge {
  source_id: string;
  target_id: string;
  source_name: string;
  target_name: string;
}

interface ResilienceArticulation {
  node_id: string;
  name: string;
}

interface ResilienceSpof {
  node_id: string;
  name: string;
  components_created: number;
}

interface ResilienceData {
  components: number;
  bridges: ResilienceBridge[];
  articulation_points: ResilienceArticulation[];
  single_points_of_failure: ResilienceSpof[];
}

interface RankedNode {
  id: string;
  name: string;
  type: string;
  riskScore: number;
  riskCategory: RiskCategory;
  degree: number;
  betweenness: number;
  closeness: number;
  eigenvector: number;
}

function getRiskInterpretation(score: number) {
  if (score >= 75) return { label: 'Critical', color: 'text-red-500', desc: 'Immediate action required' };
  if (score >= 50) return { label: 'High', color: 'text-amber-500', desc: 'Priority remediation needed' };
  if (score >= 25) return { label: 'Medium', color: 'text-blue-500', desc: 'Monitor and plan fixes' };
  return { label: 'Low', color: 'text-green-500', desc: 'Acceptable risk level' };
}

function pearson(points: Array<{ x: number; y: number }>): number | null {
  if (points.length < 2) return null;
  const n = points.length;
  const meanX = points.reduce((s, p) => s + p.x, 0) / n;
  const meanY = points.reduce((s, p) => s + p.y, 0) / n;
  let num = 0;
  let denX = 0;
  let denY = 0;
  points.forEach((p) => {
    const dx = p.x - meanX;
    const dy = p.y - meanY;
    num += dx * dy;
    denX += dx * dx;
    denY += dy * dy;
  });
  if (denX === 0 || denY === 0) return null;
  return num / Math.sqrt(denX * denY);
}

export default function RiskAnalyticsPage({ networkId, network }: RiskAnalyticsProps) {
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [centrality, setCentrality] = useState<CentralityMetrics | null>(null);
  const [resilience, setResilience] = useState<ResilienceData | null>(null);
  const [liveNetwork, setLiveNetwork] = useState<Network | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const [selectedMetric, setSelectedMetric] = useState<MetricKey>('degree');
  const [rankingLimit, setRankingLimit] = useState<number>(12);
  const [comparisonResult, setComparisonResult] = useState<SimulationCompareResponse | null>(null);
  const [isComparing, setIsComparing] = useState(false);
  const [comparisonError, setComparisonError] = useState<string | null>(null);
  const [pendingControls, setPendingControls] = useState<SimulationControl[]>([]);

  const { snapshots: historicalData, isLoading: historyLoading, error: historyError } = useRiskHistory(networkId, refreshKey);

  useEffect(() => {
    let active = true;
    const fetchData = async () => {
      try {
        setIsLoading(true);
        setLoadError(null);
        const [statsRes, centRes, resRes, networkRes] = await Promise.all([
          networkApi.getDashboard(networkId),
          networkApi.getMetrics(networkId),
          networkApi.getResilience(networkId),
          networkApi.getNetwork(networkId),
        ]);
        if (!active) return;
        setStats(statsRes.data);
        setCentrality(centRes.data);
        setResilience(resRes.data);
        setLiveNetwork(networkRes.data);
      } catch (err) {
        console.error('Failed to load analytics:', err);
        if (active) setLoadError('Failed to load analytics data');
      } finally {
        if (active) setIsLoading(false);
      }
    };
    fetchData();
    return () => {
      active = false;
    };
  }, [networkId, refreshKey]);

  const effectiveNetwork = liveNetwork || network;
  const nodes = useMemo(() => effectiveNetwork?.nodes || [], [effectiveNetwork]);
  const edges = effectiveNetwork?.edges || [];

  const metricConfig = METRICS.find((m) => m.key === selectedMetric) || METRICS[0];

  const rankedNodes = useMemo<RankedNode[]>(() => {
    if (!centrality) return [];
    return nodes
      .map((node: Node) => ({
        id: node.id,
        name: node.name,
        type: NODE_TYPE_LABELS[node.node_type] || node.node_type,
        riskScore: node.risk_score,
        riskCategory: node.risk_category,
        degree: centrality.degree_centrality?.[node.id] || 0,
        betweenness: centrality.betweenness_centrality?.[node.id] || 0,
        closeness: centrality.closeness_centrality?.[node.id] || 0,
        eigenvector: centrality.eigenvector_centrality?.[node.id] || 0,
      }))
      .sort((a, b) => {
        const diff = (b[selectedMetric] || 0) - (a[selectedMetric] || 0);
        if (Math.abs(diff) > 1e-12) return diff;
        return b.riskScore - a.riskScore;
      });
  }, [nodes, centrality, selectedMetric]);

  const metricAvailable = useMemo(() => {
    if (!centrality) return false;
    const map = centrality[metricConfig.field] || {};
    return Object.keys(map).length > 0;
  }, [centrality, metricConfig.field]);

  const maxMetric = rankedNodes.reduce((max, node) => Math.max(max, node[selectedMetric] || 0), 0);
  const topMetricNode = rankedNodes[0] || null;
  const visibleRanked = rankingLimit > 0 ? rankedNodes.slice(0, rankingLimit) : rankedNodes;

  const scatterData = useMemo(
    () =>
      rankedNodes.map((n) => ({
        x: n[selectedMetric] || 0,
        y: n.riskScore,
        name: n.name,
        type: n.type,
        riskCategory: n.riskCategory,
        riskScore: n.riskScore,
        metricValue: n[selectedMetric] || 0,
      })),
    [rankedNodes, selectedMetric],
  );
  const correlation = useMemo(
    () => pearson(scatterData.map((p) => ({ x: p.x, y: p.y }))),
    [scatterData],
  );

  const riskDistributionData = useMemo(() => {
    if (!stats) return [];
    return RISK_ORDER.map((category) => ({
      name: RISK_CATEGORY_LABELS[category],
      value: stats.risk_distribution[category] || 0,
      color: RISK_HEX[category],
      category,
    })).filter((item) => item.value > 0);
  }, [stats]);

  const trendData = useMemo(
    () =>
      historicalData.map((point, index) => ({
        ...point,
        time: new Date(point.timestamp * 1000).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        fullTime: new Date(point.timestamp * 1000).toLocaleString(),
        index,
      })),
    [historicalData],
  );

  const recommendations = useMemo(() => {
    if (!centrality || nodes.length === 0) return [];
    const recs: Array<{ title: string; detail: string; priority: RiskCategory }> = [];
    const byId = new Map(nodes.map((n) => [n.id, n]));

    const topBetweenness = [...rankedNodes].sort((a, b) => b.betweenness - a.betweenness)[0];
    if (topBetweenness && topBetweenness.betweenness > 0) {
      const node = byId.get(topBetweenness.id);
      const priority: RiskCategory =
        node && ['critical', 'high'].includes(node.risk_category) ? node.risk_category : 'medium';
      recs.push({
        title: `Segment and monitor ${topBetweenness.name}`,
        detail: `Highest betweenness centrality (${topBetweenness.betweenness.toFixed(3)}). It sits on the most routes between assets, so restricting its reach limits lateral movement.`,
        priority,
      });
    }

    const criticalNodes = nodes
      .filter((n) => n.risk_category === 'critical')
      .sort((a, b) => b.risk_score - a.risk_score);
    if (criticalNodes.length > 0) {
      recs.push({
        title: `Remediate ${criticalNodes.length} critical-risk asset${criticalNodes.length > 1 ? 's' : ''}`,
        detail: criticalNodes
          .slice(0, 3)
          .map((n) => `${n.name} (risk ${n.risk_score.toFixed(1)}, vulnerability ${n.vulnerability_severity}/100)`)
          .join('; ') + (criticalNodes.length > 3 ? ` and ${criticalNodes.length - 3} more` : '') + '. Patch or harden these first.',
        priority: 'critical',
      });
    }

    const highNodes = nodes.filter((n) => n.risk_category === 'high');
    if (highNodes.length > 0) {
      const topHigh = [...highNodes].sort((a, b) => b.risk_score - a.risk_score)[0];
      recs.push({
        title: `Reduce exposure on ${highNodes.length} high-risk asset${highNodes.length > 1 ? 's' : ''}`,
        detail: `Start with ${topHigh.name} (risk ${topHigh.risk_score.toFixed(1)}, privilege exposure ${topHigh.privilege_exposure}/100). Apply least privilege and close unused access.`,
        priority: 'high',
      });
    }

    const spofs = resilience?.single_points_of_failure || [];
    if (spofs.length > 0) {
      recs.push({
        title: `Add redundancy for ${spofs.length} single point${spofs.length > 1 ? 's' : ''} of failure`,
        detail: spofs
          .slice(0, 3)
          .map((s) => `${s.name} (splits network into ${s.components_created} parts if removed)`)
          .join('; ') + '. Add alternate paths so one failure does not disconnect the network.',
        priority: 'high',
      });
    }

    const bridges = resilience?.bridges || [];
    if (bridges.length > 0) {
      recs.push({
        title: `Inspect ${bridges.length} critical bridge connection${bridges.length > 1 ? 's' : ''}`,
        detail: `Removing ${bridges[0].source_name} ↔ ${bridges[0].target_name} disconnects part of the network. Filter and log traffic across these bridges.`,
        priority: 'medium',
      });
    }

    const topInfluence = [...rankedNodes].sort((a, b) => b.eigenvector - a.eigenvector)[0];
    if (topInfluence && topInfluence.eigenvector > 0) {
      recs.push({
        title: `Guard ${topInfluence.name} as an influential asset`,
        detail: `Highest eigenvector centrality (${topInfluence.eigenvector.toFixed(3)}), meaning it is linked to other well-connected assets. Compromise here spreads widely.`,
        priority: 'medium',
      });
    }

    if (recs.length === 0) {
      recs.push({
        title: 'Maintain current controls',
        detail: 'No critical or high risk assets, single points of failure or bridges were detected from the current analysis.',
        priority: 'low',
      });
    }

    return recs;
  }, [centrality, nodes, rankedNodes, resilience]);

  const runComparison = async (controls: SimulationControl[]) => {
    if (!controls.length) return;
    setIsComparing(true);
    setComparisonError(null);
    try {
      const response = await networkApi.compareSimulation(networkId, controls);
      setComparisonResult(response.data);
    } catch (err) {
      console.error('Comparison failed:', err);
      setComparisonError('Failed to run comparison. Check the selected target and try again.');
    } finally {
      setIsComparing(false);
    }
  };

  const addControl = (control: SimulationControl) => {
    setPendingControls((current) => [...current, control]);
  };

  const removeControl = (index: number) => {
    setPendingControls((current) => current.filter((_, i) => i !== index));
  };

  const resetComparison = () => {
    setComparisonResult(null);
    setPendingControls([]);
    setComparisonError(null);
  };

  if (isLoading && !stats) {
    return (
      <div className="flex items-center justify-center h-64 text-muted-foreground gap-3">
        <div className="h-6 w-6 animate-spin border-2 border-primary border-t-transparent rounded-full" />
        Loading analytics...
      </div>
    );
  }

  if (loadError || !stats || !centrality) {
    return (
      <div className="text-center py-16 text-muted-foreground">
        <AlertTriangle className="w-12 h-12 mx-auto mb-3 opacity-60" />
        <p className="font-medium text-foreground mb-1">Failed to load analytics data</p>
        <p className="text-sm mb-4">{loadError || 'No analytics data available.'}</p>
        <button
          onClick={() => setRefreshKey((k) => k + 1)}
          className="px-4 py-2 bg-primary text-primary-foreground rounded-lg hover:bg-primary/90 transition-colors inline-flex items-center gap-2 text-sm"
        >
          <RefreshCw className="w-4 h-4" /> Retry
        </button>
      </div>
    );
  }

  const riskInterpretation = getRiskInterpretation(stats.overall_risk_score);
  const nodeChanges = comparisonResult?.node_changes || [];
  const changedNodes = [...nodeChanges]
    .filter((c) => Math.abs(c.delta) > 0.001)
    .sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta))
    .slice(0, 8);
  const comparisonChartData = changedNodes.map((c) => ({
    name: c.name,
    before: c.before_risk_score,
    after: c.after_risk_score,
    delta: c.delta,
    afterCategory: c.after_risk_category,
  }));

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold">Risk Analytics</h2>
          <p className="text-muted-foreground mt-1">
            Centrality metrics, node rankings, risk drivers and defensive simulations from backend calculations
          </p>
        </div>
        <button
          onClick={() => setRefreshKey((k) => k + 1)}
          className="px-3 py-1.5 bg-primary text-primary-foreground rounded-lg hover:bg-primary/90 transition-colors flex items-center gap-2 text-sm self-start"
        >
          <RefreshCw className={cn('w-4 h-4', isLoading && 'animate-spin')} />
          Refresh Data
        </button>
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
              <p className={cn('text-3xl font-bold', riskInterpretation.color)}>{formatRiskScore(stats.overall_risk_score)}</p>
            </div>
          </div>
          <p className="text-xs text-muted-foreground mt-2">{riskInterpretation.desc}</p>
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

      {/* Centrality Metrics: metric switching + ranking */}
      <div className="bg-card border border-border rounded-xl p-5">
        <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-4 mb-5">
          <div>
            <h3 className="text-lg font-semibold flex items-center gap-2">
              <BarChart2 className="w-5 h-5 text-primary" />
              Centrality Metrics & Node Ranking
            </h3>
            <p className="text-sm text-muted-foreground mt-1 max-w-2xl">{metricConfig.description}</p>
          </div>
          <div className="flex flex-wrap gap-2" role="tablist" aria-label="Centrality metric">
            {METRICS.map((metric) => (
              <button
                key={metric.key}
                role="tab"
                aria-selected={selectedMetric === metric.key}
                onClick={() => setSelectedMetric(metric.key)}
                className={cn(
                  'px-3 py-1.5 rounded-lg text-sm font-medium transition-colors border',
                  selectedMetric === metric.key
                    ? 'bg-primary text-primary-foreground border-primary'
                    : 'border-border text-muted-foreground hover:bg-accent hover:text-foreground',
                )}
              >
                {metric.shortLabel}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 mb-5">
          <div className="p-3 rounded-lg bg-muted/50 border border-border/60">
            <p className="text-[11px] text-muted-foreground">Top node by {metricConfig.shortLabel.toLowerCase()}</p>
            <p className="font-semibold truncate">{topMetricNode ? topMetricNode.name : 'N/A'}</p>
            <p className="text-xs font-mono text-muted-foreground">
              {topMetricNode ? topMetricNode[selectedMetric].toFixed(4) : '—'}
            </p>
          </div>
          <div className="p-3 rounded-lg bg-muted/50 border border-border/60">
            <p className="text-[11px] text-muted-foreground">Highest value / nodes with value &gt; 0</p>
            <p className="font-semibold font-mono">{maxMetric.toFixed(4)}</p>
            <p className="text-xs text-muted-foreground">
              {rankedNodes.filter((n) => (n[selectedMetric] || 0) > 0).length} of {rankedNodes.length} nodes
            </p>
          </div>
          <div className="p-3 rounded-lg bg-muted/50 border border-border/60">
            <p className="text-[11px] text-muted-foreground">Metric source</p>
            <p className="font-semibold">NetworkX (backend)</p>
            <p className="text-xs text-muted-foreground">GET /network/{'{id}'}/metrics</p>
          </div>
        </div>

        {!metricAvailable && (
          <div className="mb-4 p-3 rounded-lg bg-amber-500/10 border border-amber-500/30 text-sm text-amber-300 flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
            <span>
              The backend returned no {metricConfig.shortLabel.toLowerCase()} values for this network (this metric is
              undefined for disconnected graphs). All values are shown as 0.
            </span>
          </div>
        )}

        <div className="flex items-center justify-between mb-3">
          <h4 className="font-medium text-sm">Node Ranking</h4>
          <div className="flex items-center gap-1 text-xs">
            <span className="text-muted-foreground mr-1">Show:</span>
            {[10, 12, 0].map((limit) => (
              <button
                key={limit}
                onClick={() => setRankingLimit(limit)}
                className={cn(
                  'px-2 py-1 rounded border transition-colors',
                  rankingLimit === limit
                    ? 'bg-primary text-primary-foreground border-primary'
                    : 'border-border text-muted-foreground hover:bg-accent',
                )}
              >
                {limit === 0 ? 'All' : `Top ${limit}`}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-1.5 max-h-[26rem] overflow-y-auto pr-1">
          {visibleRanked.map((node, index) => {
            const value = node[selectedMetric] || 0;
            const width = maxMetric > 0 ? Math.max(2, (value / maxMetric) * 100) : 0;
            return (
              <div
                key={node.id}
                className="flex items-center gap-3 p-2.5 rounded-lg bg-muted/30 border border-border/50"
              >
                <span
                  className={cn(
                    'w-7 h-7 rounded-md flex items-center justify-center text-xs font-mono font-semibold shrink-0',
                    index === 0
                      ? 'bg-primary/20 text-primary'
                      : index < 3
                        ? 'bg-primary/10 text-primary/90'
                        : 'bg-background text-muted-foreground',
                  )}
                >
                  {index + 1}
                </span>
                <div className="w-40 sm:w-52 shrink-0 min-w-0">
                  <p className="text-sm font-medium truncate" title={node.name}>{node.name}</p>
                  <p className="text-[11px] text-muted-foreground truncate">{node.type}</p>
                </div>
                <div className="flex-1 h-2.5 bg-background/70 rounded-full overflow-hidden min-w-[40px]">
                  {value > 0 && (
                    <div
                      className="h-full rounded-full transition-all duration-500"
                      style={{
                        width: `${width}%`,
                        background: `linear-gradient(90deg, ${RISK_HEX[node.riskCategory]}88, ${RISK_HEX[node.riskCategory]})`,
                      }}
                    />
                  )}
                </div>
                <span className="w-16 text-right font-mono text-xs shrink-0">{value.toFixed(4)}</span>
                <span
                  className={cn('risk-badge !text-[10px] w-16 justify-center shrink-0 hidden sm:inline-flex', RISK_CATEGORY_BG[node.riskCategory], RISK_CATEGORY_TEXT[node.riskCategory])}
                >
                  {RISK_CATEGORY_LABELS[node.riskCategory]}
                </span>
              </div>
            );
          })}
          {visibleRanked.length === 0 && (
            <p className="text-sm text-muted-foreground py-6 text-center">No node metrics available.</p>
          )}
        </div>
        <p className="text-xs text-muted-foreground mt-3">
          Showing {visibleRanked.length} of {rankedNodes.length} nodes, sorted by {metricConfig.label.toLowerCase()} (highest first).
          Bars are colored by risk category.
        </p>
      </div>

      {/* Risk Score vs Centrality Scatter + Risk Distribution */}
      <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
        <div className="bg-card border border-border rounded-xl p-5 lg:col-span-3">
          <div className="flex flex-wrap items-start justify-between gap-2 mb-4">
            <div>
              <h3 className="text-lg font-semibold">Risk Score vs {metricConfig.label}</h3>
              <p className="text-xs text-muted-foreground mt-0.5">Every node plotted: x = {metricConfig.shortLabel.toLowerCase()} centrality, y = risk score</p>
            </div>
            {correlation !== null && (
              <span className="px-2.5 py-1 rounded-md bg-muted text-xs font-mono" title="Pearson correlation computed from the displayed values">
                Pearson r = {correlation.toFixed(2)}
              </span>
            )}
          </div>
          <div className="h-80">
            {scatterData.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <ScatterChart margin={{ top: 10, right: 20, bottom: 16, left: 4 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                  <XAxis
                    type="number"
                    dataKey="x"
                    name={metricConfig.shortLabel}
                    tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 11 }}
                    tickLine={false}
                    axisLine={false}
                    tickFormatter={(v: number) => v.toFixed(3)}
                    domain={[0, 'auto']}
                    label={{
                      value: `${metricConfig.label} (0-1)`,
                      position: 'insideBottom',
                      offset: -10,
                      fill: 'hsl(var(--muted-foreground))',
                      fontSize: 11,
                    }}
                  />
                  <YAxis
                    type="number"
                    dataKey="y"
                    name="Risk Score"
                    tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 11 }}
                    tickLine={false}
                    axisLine={false}
                    domain={[0, 100]}
                    width={36}
                    label={{
                      value: 'Risk Score',
                      angle: -90,
                      position: 'insideLeft',
                      offset: 12,
                      fill: 'hsl(var(--muted-foreground))',
                      fontSize: 11,
                    }}
                  />
                  <ReferenceLine y={75} stroke="#ef4444" strokeDasharray="4 4" strokeOpacity={0.5} />
                  <ReferenceLine y={50} stroke="#f59e0b" strokeDasharray="4 4" strokeOpacity={0.45} />
                  <Tooltip
                    cursor={{ strokeDasharray: '3 3', stroke: 'hsl(var(--border))' }}
                    content={({ active, payload }) => {
                      if (!active || !payload || payload.length === 0) return null;
                      const node = payload[0].payload as (typeof scatterData)[number];
                      return (
                        <div style={TOOLTIP_STYLE}>
                          <p className="font-semibold">{node.name}</p>
                          <p className="text-[11px] text-muted-foreground mb-1.5">{node.type}</p>
                          <p>Risk score: <span className="font-mono font-semibold">{node.riskScore.toFixed(2)}</span> ({RISK_CATEGORY_LABELS[node.riskCategory]})</p>
                          <p>{metricConfig.shortLabel}: <span className="font-mono font-semibold">{node.metricValue.toFixed(4)}</span></p>
                        </div>
                      );
                    }}
                  />
                  <Scatter name="Nodes" data={scatterData}>
                    {scatterData.map((entry, index) => (
                      <Cell key={index} fill={RISK_HEX[entry.riskCategory]} fillOpacity={0.85} stroke={RISK_HEX[entry.riskCategory]} />
                    ))}
                  </Scatter>
                </ScatterChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex items-center justify-center h-full text-sm text-muted-foreground">No node data available</div>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-4 mt-2 text-xs text-muted-foreground">
            {RISK_ORDER.map((category) => (
              <span key={category} className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: RISK_HEX[category] }} />
                {RISK_CATEGORY_LABELS[category]} risk
              </span>
            ))}
            <span className="flex items-center gap-1.5">
              <span className="w-4 h-0 border-t border-dashed border-amber-500" /> 50 (high threshold)
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-4 h-0 border-t border-dashed border-red-500" /> 75 (critical threshold)
            </span>
          </div>
        </div>

        <div className="bg-card border border-border rounded-xl p-5 lg:col-span-2">
          <h3 className="text-lg font-semibold mb-4">Risk Distribution</h3>
          <div className="h-64 relative">
            {riskDistributionData.length > 0 ? (
              <>
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart margin={{ top: 8, right: 8, bottom: 8, left: 8 }}>
                    <Pie
                      data={riskDistributionData}
                      cx="50%"
                      cy="50%"
                      innerRadius={62}
                      outerRadius={92}
                      paddingAngle={2}
                      dataKey="value"
                      nameKey="name"
                      stroke="none"
                    >
                      {riskDistributionData.map((entry) => (
                        <Cell key={entry.category} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip
                      contentStyle={TOOLTIP_STYLE}
                      itemStyle={{ color: 'hsl(var(--foreground))' }}
                      formatter={(value: number, name: string) => {
                        const total = riskDistributionData.reduce((sum, item) => sum + item.value, 0);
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
              <div className="flex items-center justify-center h-full text-sm text-muted-foreground">No risk distribution data</div>
            )}
          </div>
          <div className="flex flex-wrap gap-3 mt-4 justify-center">
            {riskDistributionData.map((item) => (
              <div key={item.name} className="flex items-center gap-2 px-2.5 py-1 bg-muted/50 rounded-full text-sm">
                <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: item.color }} />
                <span>{item.name}</span>
                <span className="text-muted-foreground font-mono">{item.value}</span>
              </div>
            ))}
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
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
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

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 mt-4">
            {(resilience.bridges?.length || 0) > 0 && (
              <div>
                <h4 className="font-medium mb-2 text-sm">Critical Bridges</h4>
                <div className="space-y-1 max-h-40 overflow-y-auto pr-1">
                  {resilience.bridges.slice(0, 10).map((bridge, i) => (
                    <div key={i} className="p-2 bg-red-500/5 border border-red-500/20 rounded text-sm">
                      <span className="font-mono text-xs">{bridge.source_name}</span> ↔ <span className="font-mono text-xs">{bridge.target_name}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {(resilience.articulation_points?.length || 0) > 0 && (
              <div>
                <h4 className="font-medium mb-2 text-sm">Articulation Points</h4>
                <div className="flex flex-wrap gap-2">
                  {resilience.articulation_points.slice(0, 10).map((ap, i) => (
                    <span key={i} className="px-2 py-1 bg-amber-500/10 border border-amber-500/20 rounded text-xs font-mono">
                      {ap.name}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {(resilience.single_points_of_failure?.length || 0) > 0 && (
              <div>
                <h4 className="font-medium mb-2 text-sm">Single Points of Failure</h4>
                <div className="space-y-1 max-h-40 overflow-y-auto pr-1">
                  {resilience.single_points_of_failure.slice(0, 10).map((spof, i) => (
                    <div key={i} className="p-2 bg-red-500/5 border border-red-500/20 rounded text-xs">
                      <span className="font-mono">{spof.name}</span> creates {spof.components_created} components
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Historical Risk Trend from backend snapshots */}
      <div className="bg-card border border-border rounded-xl p-5">
        <div className="flex flex-wrap items-start justify-between gap-2 mb-4">
          <div>
            <h3 className="text-lg font-semibold flex items-center gap-2">
              <TrendingUp className="w-5 h-5 text-green-500" />
              Historical Risk Trend
            </h3>
            <p className="text-xs text-muted-foreground mt-0.5">
              Stored risk snapshots from the backend. Snapshots are recorded when dashboard values change or after 1 minute.
            </p>
          </div>
          <span className="text-xs text-muted-foreground">
            {trendData.length} stored snapshot{trendData.length === 1 ? '' : 's'}
          </span>
        </div>
        <div className="h-64">
          {historyLoading ? (
            <div className="flex items-center justify-center h-full text-muted-foreground">
              <div className="h-6 w-6 animate-spin border-2 border-primary border-t-transparent rounded-full" />
            </div>
          ) : historyError ? (
            <div className="flex items-center justify-center h-full text-muted-foreground text-center px-6">
              <div>
                <p className="font-medium">Historical snapshots unavailable</p>
                <p className="text-sm mt-1">{historyError}</p>
              </div>
            </div>
          ) : trendData.length > 1 ? (
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={trendData} margin={{ top: 12, right: 24, left: 0, bottom: 4 }}>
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
                  wrapperStyle={{ paddingTop: 12, fontSize: 12 }}
                  formatter={(value) => {
                    if (value === 'overall_risk_score') return 'Risk Score (lower is better)';
                    if (value === 'network_security_health') return 'Health % (higher is better)';
                    return value;
                  }}
                />
                <Tooltip
                  content={({ active, payload }) => {
                    if (!active || !payload || payload.length === 0) return null;
                    const point = payload[0].payload as (typeof trendData)[number];
                    return (
                      <div style={TOOLTIP_STYLE}>
                        <p className="font-semibold mb-1">{point.fullTime}</p>
                        <p className="text-[11px] text-muted-foreground mb-1.5">
                          {point.total_assets} assets · {point.total_connections} connections
                        </p>
                        <p style={{ color: '#ef4444' }}>Risk Score: <span className="font-mono font-semibold">{point.overall_risk_score.toFixed(2)}</span></p>
                        <p style={{ color: '#22c55e' }}>Health: <span className="font-mono font-semibold">{point.network_security_health.toFixed(1)}%</span></p>
                        <p className="text-[11px] text-muted-foreground mt-1">
                          Critical: {point.critical_risk_assets} · High: {point.high_risk_assets}
                        </p>
                      </div>
                    );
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
              </LineChart>
            </ResponsiveContainer>
          ) : (
            <div className="flex items-center justify-center h-full text-muted-foreground text-center px-6">
              <div>
                <p className="font-medium">
                  {trendData.length === 1 ? '1 snapshot recorded — trend needs at least 2' : 'No historical snapshots yet'}
                </p>
                <p className="text-sm mt-1">
                  The backend stores a real snapshot each time the dashboard is calculated with changed risk values or after 1 minute.
                  Refresh the dashboard later to build the trend.
                </p>
                {trendData.length === 1 && (
                  <p className="text-xs mt-2">
                    Latest: risk {trendData[0].overall_risk_score.toFixed(2)} · health {trendData[0].network_security_health.toFixed(1)}%
                  </p>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Before/After Comparison Simulation */}
      <div className="bg-card border border-border rounded-xl p-5">
        <h3 className="text-lg font-semibold mb-1 flex items-center gap-2">
          <ArrowRight className="w-5 h-5 text-primary" />
          Before / After Defensive Simulation
        </h3>
        <p className="text-sm text-muted-foreground mb-4">
          Queue defensive controls and run a backend comparison of the network before and after the controls are applied.
        </p>

        {comparisonResult ? (
          <div className="space-y-6">
            <div className="p-4 bg-green-500/10 border border-green-500/30 rounded-lg flex flex-wrap items-center justify-between gap-3">
              <div>
                <h4 className="font-semibold text-green-300 flex items-center gap-2 mb-1">
                  <Shield className="w-5 h-5" />
                  Simulation Complete — Overall Risk changed by {comparisonResult.improvement.risk_reduction_percent.toFixed(1)}%
                </h4>
                <p className="text-sm text-green-200/80">
                  {comparisonResult.improvement.risk_reduction > 0
                    ? 'The applied controls reduced the overall average node risk.'
                    : comparisonResult.improvement.risk_reduction < 0
                      ? 'The applied controls increased the overall average node risk.'
                      : 'The applied controls did not change the overall average node risk.'}
                </p>
              </div>
              <button
                onClick={resetComparison}
                className="px-3 py-1.5 text-sm bg-background border border-border rounded-lg hover:bg-accent transition-colors flex items-center gap-2"
              >
                <RotateCcw className="w-4 h-4" /> Run another comparison
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <MetricComparison
                label="Overall Risk Score"
                before={comparisonResult.before.overall_risk_score}
                after={comparisonResult.after.overall_risk_score}
              />
              <MetricComparison
                label="Critical Risk Nodes"
                before={comparisonResult.before.critical_risk_nodes}
                after={comparisonResult.after.critical_risk_nodes}
              />
              <MetricComparison
                label="High Risk Nodes"
                before={comparisonResult.before.high_risk_nodes}
                after={comparisonResult.after.high_risk_nodes}
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <MetricComparison
                label="Total Connections"
                before={comparisonResult.before.total_edges}
                after={comparisonResult.after.total_edges}
              />
              <MetricComparison
                label="Average Node Risk"
                before={comparisonResult.before.average_risk_score}
                after={comparisonResult.after.average_risk_score}
              />
            </div>

            {comparisonChartData.length > 0 && (
              <div>
                <h4 className="font-medium mb-3">Node Risk Score — Before vs After (largest changes)</h4>
                <div className="h-80">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={comparisonChartData} layout="vertical" margin={{ left: 8, right: 28, top: 8, bottom: 8 }} barCategoryGap={8}>
                      <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" horizontal={false} />
                      <XAxis
                        type="number"
                        domain={[0, 100]}
                        tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 11 }}
                        tickLine={false}
                        axisLine={false}
                      />
                      <YAxis
                        dataKey="name"
                        type="category"
                        width={140}
                        tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 11 }}
                        tickLine={false}
                        axisLine={false}
                      />
                      <Tooltip
                        cursor={{ fill: 'hsl(var(--muted) / 0.35)' }}
                        contentStyle={TOOLTIP_STYLE}
                        labelStyle={{ color: 'hsl(var(--foreground))', fontWeight: 600, marginBottom: 4 }}
                        formatter={(value: number, name: string) => [
                          value.toFixed(2),
                          name === 'before' ? 'Before' : 'After',
                        ]}
                      />
                      <Legend wrapperStyle={{ fontSize: 12 }} />
                      <Bar dataKey="before" name="Before" fill="#64748b" radius={[0, 3, 3, 0]} barSize={9} />
                      <Bar dataKey="after" name="After" radius={[0, 3, 3, 0]} barSize={9}>
                        {comparisonChartData.map((entry, index) => (
                          <Cell key={index} fill={RISK_HEX[entry.afterCategory]} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            )}

            {nodeChanges.length > 0 && (
              <div className="p-4 bg-muted/30 rounded-lg">
                <h4 className="font-medium mb-3">Per-node Risk Changes</h4>
                <div className="max-h-64 overflow-y-auto">
                  <table className="w-full text-sm">
                    <thead className="text-xs text-muted-foreground">
                      <tr className="border-b border-border">
                        <th className="text-left py-2 font-medium">Asset</th>
                        <th className="text-right py-2 font-medium">Before</th>
                        <th className="text-right py-2 font-medium">After</th>
                        <th className="text-right py-2 font-medium">Change</th>
                      </tr>
                    </thead>
                    <tbody>
                      {nodeChanges
                        .filter((c) => Math.abs(c.delta) > 0.001)
                        .slice(0, 15)
                        .map((change) => (
                          <tr key={change.id} className="border-b border-border/50 last:border-0">
                            <td className="py-1.5 pr-2 truncate max-w-[180px]">{change.name}</td>
                            <td className="py-1.5 text-right font-mono text-xs">{change.before_risk_score.toFixed(2)}</td>
                            <td className="py-1.5 text-right font-mono text-xs">{change.after_risk_score.toFixed(2)}</td>
                            <td
                              className={cn(
                                'py-1.5 text-right font-mono text-xs',
                                change.delta < 0 ? 'text-green-400' : change.delta > 0 ? 'text-red-400' : 'text-muted-foreground',
                              )}
                            >
                              {change.delta > 0 ? '+' : ''}{change.delta.toFixed(2)}
                            </td>
                          </tr>
                        ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            <div className="p-4 bg-muted/30 rounded-lg">
              <h4 className="font-medium mb-3">Detailed Changes</h4>
              <ul className="text-sm space-y-1.5">
                <li className="flex items-center gap-2 text-green-300">
                  <CheckCircle2 className="w-4 h-4 flex-shrink-0" />
                  Risk score changed by {comparisonResult.improvement.risk_reduction.toFixed(2)} points ({comparisonResult.improvement.risk_reduction_percent.toFixed(1)}%)
                </li>
                {comparisonResult.improvement.critical_nodes_removed !== 0 && (
                  <li className="flex items-center gap-2 text-green-300">
                    <CheckCircle2 className="w-4 h-4 flex-shrink-0" />
                    {Math.abs(comparisonResult.improvement.critical_nodes_removed)} critical-risk node(s) {comparisonResult.improvement.critical_nodes_removed > 0 ? 'eliminated' : 'added'}
                  </li>
                )}
                {comparisonResult.improvement.high_nodes_reduced !== 0 && (
                  <li className="flex items-center gap-2 text-green-300">
                    <CheckCircle2 className="w-4 h-4 flex-shrink-0" />
                    {Math.abs(comparisonResult.improvement.high_nodes_reduced)} high-risk node(s) {comparisonResult.improvement.high_nodes_reduced > 0 ? 'reduced' : 'added'}
                  </li>
                )}
                {comparisonResult.improvement.edges_removed > 0 && (
                  <li className="flex items-center gap-2 text-blue-300">
                    <Target className="w-4 h-4 flex-shrink-0" />
                    {comparisonResult.improvement.edges_removed} connection(s) removed
                  </li>
                )}
              </ul>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <SimulationControlPicker
                label="Isolate Node"
                description="Remove all connections to/from a high-risk node"
                targetType="node"
                nodes={nodes}
                onAdd={(id) => addControl({ control_type: 'isolate_node', target_node_id: id, parameters: {} })}
              />
              <SimulationControlPicker
                label="Reduce Permissions"
                description="Lower privilege exposure and trust levels"
                targetType="node"
                nodes={nodes}
                onAdd={(id) => addControl({ control_type: 'reduce_permissions', target_node_id: id, parameters: {} })}
              />
              <SimulationControlPicker
                label="Restrict Connection"
                description="Remove a specific connection"
                targetType="edge"
                edges={edges}
                nodes={nodes}
                onAdd={(id) => addControl({ control_type: 'restrict_connection', target_edge_id: id, parameters: {} })}
              />
              <SimulationControlPicker
                label="Add Firewall"
                description="Add a firewall boundary on a connection"
                targetType="edge"
                edges={edges}
                nodes={nodes}
                onAdd={(id) => addControl({ control_type: 'add_firewall', target_edge_id: id, parameters: {} })}
              />
              <SimulationControlPicker
                label="Strengthen Config"
                description="Harden node security configuration"
                targetType="node"
                nodes={nodes}
                onAdd={(id) => addControl({ control_type: 'strengthen_config', target_node_id: id, parameters: {} })}
              />
            </div>

            {pendingControls.length > 0 && (
              <div className="p-3 border border-border rounded-lg bg-muted/30">
                <h4 className="font-medium text-sm mb-2">Queued Controls ({pendingControls.length})</h4>
                <div className="space-y-1.5 mb-3">
                  {pendingControls.map((control, index) => {
                    const targetName = control.target_node_id
                      ? nodes.find((n) => n.id === control.target_node_id)?.name || control.target_node_id
                      : edges.find((e) => e.id === control.target_edge_id)
                        ? `${nodes.find((n) => n.id === edges.find((e) => e.id === control.target_edge_id)?.source_id)?.name || '?'} → ${nodes.find((n) => n.id === edges.find((e) => e.id === control.target_edge_id)?.target_id)?.name || '?'}`
                        : control.target_edge_id || '';
                    return (
                      <div key={index} className="flex items-center justify-between gap-2 px-2.5 py-1.5 bg-background border border-border rounded text-sm">
                        <span className="truncate">
                          <span className="capitalize font-medium">{control.control_type.replace(/_/g, ' ')}</span>
                          {targetName && <span className="text-muted-foreground"> · {targetName}</span>}
                        </span>
                        <button
                          onClick={() => removeControl(index)}
                          className="p-1 hover:bg-accent rounded shrink-0"
                          aria-label="Remove queued control"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    );
                  })}
                </div>
                <button
                  onClick={() => runComparison(pendingControls)}
                  disabled={isComparing}
                  className="px-4 py-2 bg-primary text-primary-foreground rounded-lg text-sm font-medium hover:bg-primary/90 disabled:opacity-50 inline-flex items-center gap-2"
                >
                  {isComparing ? (
                    <>
                      <div className="h-4 w-4 animate-spin border-2 border-primary-foreground/40 border-t-primary-foreground rounded-full" />
                      Running comparison...
                    </>
                  ) : (
                    <>
                      <Play className="w-4 h-4" /> Run Comparison ({pendingControls.length})
                    </>
                  )}
                </button>
              </div>
            )}

            {comparisonError && (
              <div className="flex items-start gap-2 p-2.5 rounded-lg bg-red-500/10 border border-red-500/30 text-xs text-red-300">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{comparisonError}</span>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Defensive Recommendations derived from backend results */}
      <div className="bg-card border border-border rounded-xl p-5">
        <div className="flex items-center gap-2 mb-1">
          <Lightbulb className="w-5 h-5 text-amber-400" />
          <h3 className="text-lg font-semibold">Defensive Recommendations</h3>
        </div>
        <p className="text-xs text-muted-foreground mb-4">
          Derived from the current risk scores, centrality metrics and resilience results calculated by the backend.
        </p>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {recommendations.map((rec, index) => (
            <div key={index} className="p-4 rounded-lg bg-muted/40 border border-border/60">
              <div className="flex items-start justify-between gap-2 mb-1.5">
                <p className="font-medium text-sm">{rec.title}</p>
                <span
                  className={cn(
                    'risk-badge !text-[10px] shrink-0',
                    RISK_CATEGORY_BG[rec.priority],
                    RISK_CATEGORY_TEXT[rec.priority],
                  )}
                >
                  {RISK_CATEGORY_LABELS[rec.priority]} priority
                </span>
              </div>
              <p className="text-xs text-muted-foreground leading-relaxed">{rec.detail}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Key Insights */}
      <div className="bg-card border border-border rounded-xl p-5">
        <h3 className="text-lg font-semibold mb-4">Key Insights</h3>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="p-4 bg-muted/50 rounded-lg">
            <p className="text-sm text-muted-foreground mb-1">Highest Betweenness (Bottleneck)</p>
            <p className="font-semibold">
              {[...rankedNodes].sort((a, b) => b.betweenness - a.betweenness)[0]?.name || 'N/A'}
            </p>
            <p className="text-xs font-mono text-muted-foreground mt-0.5">
              {([...rankedNodes].sort((a, b) => b.betweenness - a.betweenness)[0]?.betweenness ?? 0).toFixed(4)}
            </p>
            <p className="text-sm text-muted-foreground mt-1">Controls critical paths between network segments</p>
          </div>
          <div className="p-4 bg-muted/50 rounded-lg">
            <p className="text-sm text-muted-foreground mb-1">Highest Degree (Most Connected)</p>
            <p className="font-semibold">
              {[...rankedNodes].sort((a, b) => b.degree - a.degree)[0]?.name || 'N/A'}
            </p>
            <p className="text-xs font-mono text-muted-foreground mt-0.5">
              {([...rankedNodes].sort((a, b) => b.degree - a.degree)[0]?.degree ?? 0).toFixed(4)}
            </p>
            <p className="text-sm text-muted-foreground mt-1">Largest attack surface, priority for hardening</p>
          </div>
          <div className="p-4 bg-muted/50 rounded-lg">
            <p className="text-sm text-muted-foreground mb-1">Highest Risk Asset</p>
            <p className="font-semibold">
              {[...rankedNodes].sort((a, b) => b.riskScore - a.riskScore)[0]?.name || 'N/A'}
            </p>
            <p className="text-xs font-mono text-muted-foreground mt-0.5">
              Risk {([...rankedNodes].sort((a, b) => b.riskScore - a.riskScore)[0]?.riskScore ?? 0).toFixed(2)}
            </p>
            <p className="text-sm text-muted-foreground mt-1">Highest priority for immediate attention</p>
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

interface SimulationControlPickerProps {
  label: string;
  description: string;
  targetType: 'node' | 'edge';
  nodes?: Node[];
  edges?: ApiEdge[];
  onAdd: (id: string) => void;
}

function SimulationControlPicker({ label, description, targetType, nodes, edges, onAdd }: SimulationControlPickerProps) {
  const [selectedId, setSelectedId] = useState<string>('');

  const nodeName = (id: string) => nodes?.find((n) => n.id === id)?.name || id.slice(0, 8);
  const options =
    targetType === 'node'
      ? (nodes || []).map((node) => ({ value: node.id, label: `${node.name} (${node.node_type})` }))
      : (edges || []).map((edge) => ({
          value: edge.id,
          label: `${nodeName(edge.source_id)} → ${nodeName(edge.target_id)} (${edge.connection_type})`,
        }));

  return (
    <div className="p-3 border border-border rounded-lg hover:bg-accent/50 transition-colors">
      <div className="font-medium text-sm">{label}</div>
      <div className="text-xs text-muted-foreground mb-2">{description}</div>
      <select
        value={selectedId}
        onChange={(e) => setSelectedId(e.target.value)}
        className="w-full px-2 py-1.5 bg-background border border-border rounded text-sm mb-2 focus:ring-2 focus:ring-primary focus:border-transparent"
        aria-label={`${label} target`}
      >
        <option value="">Select {targetType}...</option>
        {options.map((opt) => (
          <option key={opt.value} value={opt.value}>{opt.label}</option>
        ))}
      </select>
      <button
        onClick={() => {
          if (selectedId) {
            onAdd(selectedId);
            setSelectedId('');
          }
        }}
        disabled={!selectedId}
        className="w-full px-2 py-1.5 bg-background border border-border rounded text-sm hover:bg-primary hover:text-primary-foreground hover:border-primary transition-colors disabled:opacity-50 disabled:hover:bg-background disabled:hover:text-foreground disabled:hover:border-border"
      >
        Add control
      </button>
    </div>
  );
}

interface MetricComparisonProps {
  label: string;
  before: number;
  after: number;
}

function MetricComparison({ label, before, after }: MetricComparisonProps) {
  const change = after - before;
  const isImprovement = change < 0;
  const changePercent = before !== 0 ? ((change / before) * 100).toFixed(1) : '0.0';

  return (
    <div className="p-4 bg-card border border-border rounded-lg">
      <p className="text-sm text-muted-foreground mb-1">{label}</p>
      <div className="flex items-baseline gap-3 flex-wrap">
        <div className="text-2xl font-bold">{after.toFixed(1)}</div>
        <div className="text-xs text-muted-foreground">before {before.toFixed(1)}</div>
        <div
          className={cn(
            'text-xs font-medium px-2 py-0.5 rounded ml-auto',
            isImprovement
              ? 'bg-green-500/15 text-green-300'
              : change !== 0
                ? 'bg-red-500/15 text-red-300'
                : 'bg-muted text-muted-foreground',
          )}
        >
          {isImprovement ? '↓' : change !== 0 ? '↑' : '→'} {Math.abs(change).toFixed(1)} ({changePercent}%)
        </div>
      </div>
    </div>
  );
}
