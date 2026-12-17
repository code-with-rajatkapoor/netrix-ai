import { useEffect, useState, useCallback, useRef, useMemo } from 'react';
import {
  Node,
  Edge,
  MarkerType,
  NodeTypes,
  EdgeTypes,
  ReactFlowInstance,
  Panel,
  useNodesState,
  useEdgesState,
} from 'reactflow';
import {
  Search,
  RotateCcw,
  Maximize2,
  Minimize2,
  Info,
  RefreshCw,
  LayoutGrid,
  Crosshair,
  Link2,
  X,
} from 'lucide-react';
import {
  cn,
  NODE_TYPE_LABELS,
  NODE_TYPE_COLORS,
  RISK_CATEGORY_LABELS,
  RISK_CATEGORY_BG,
  RISK_CATEGORY_TEXT,
} from '../utils/helpers';
import { riskColors, nodeTypeIcons } from '../constants';
import type {
  Node as AppNode,
  Network,
  RiskCategory,
  NodeType,
} from '../types';
import { GraphView } from '../components/GraphView';
import { EntityNode } from '../components/GraphNode';
import { EntityEdge } from '../components/GraphEdge';
import {
  GRAPH_NODE_WIDTH,
  GRAPH_NODE_HEIGHT,
  applyAutoLayout,
  applyManualPositions,
} from '../utils/graphLayout';
import { fitGraphView, useResponsiveFitView } from '../hooks/useResponsiveGraph';

import 'reactflow/dist/style.css';

interface NetworkExplorerProps {
  networkId: string;
  network: Network | null;
}

const nodeTypes: NodeTypes = {
  entity: EntityNode,
};

const edgeTypes: EdgeTypes = {
  entity: EntityEdge,
};

const LAYOUT_OPTIONS = { direction: 'RIGHT' as const, nodesep: 44, ranksep: 88 };

const RISK_ORDER: RiskCategory[] = ['critical', 'high', 'medium', 'low'];

function buildBaseNodes(network: Network): Node[] {
  return network.nodes.map((n) => ({
    id: n.id,
    type: 'entity',
    position: { x: 0, y: 0 },
    width: GRAPH_NODE_WIDTH,
    height: GRAPH_NODE_HEIGHT,
    data: {
      label: n.name,
      type: n.node_type,
      riskCategory: n.risk_category,
      riskScore: n.risk_score,
      ipAddress: n.ip_address,
    },
  }));
}

function buildBaseEdges(network: Network): Edge[] {
  return network.edges.map((e) => {
    const animated = e.connection_type === 'admin' || e.connection_type === 'trust';
    return {
      id: e.id,
      source: e.source_id,
      target: e.target_id,
      type: 'entity',
      data: {
        connectionType: e.connection_type,
        trustLevel: e.trust_level,
        weight: e.weight,
        animated,
        color: animated ? 'hsl(199 89% 48% / 0.8)' : 'hsl(215 20% 65% / 0.55)',
        strokeWidth: Math.max(1.4, Math.min(2.6, e.weight * 0.5)),
      },
      markerEnd: {
        type: MarkerType.ArrowClosed,
        color: animated ? 'hsl(199 89% 48% / 0.9)' : 'hsl(215 20% 65% / 0.7)',
        width: 18,
        height: 18,
      },
    };
  });
}

export default function NetworkExplorerPage({ networkId: _networkId, network }: NetworkExplorerProps) {
  const [nodes, setNodes, onNodesChange] = useNodesState([]);
  const [edges, setEdges, onEdgesChange] = useEdgesState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [filterRisk, setFilterRisk] = useState<RiskCategory | 'all'>('all');
  const [filterType, setFilterType] = useState<NodeType | 'all'>('all');
  const [showHighRiskOnly, setShowHighRiskOnly] = useState(false);
  const [isLayingOut, setIsLayingOut] = useState(false);
  const reactFlowWrapper = useRef<HTMLDivElement | null>(null);
  const reactFlowInstance = useRef<ReactFlowInstance<Node, Edge> | null>(null);
  const manualPositions = useRef<Map<string, { x: number; y: number }>>(new Map());
  const layoutRequestRef = useRef(0);

  const fitView = useCallback((padding = 0.18) => {
    fitGraphView(reactFlowInstance.current, { padding, duration: 350 });
  }, []);

  useResponsiveFitView(reactFlowWrapper, reactFlowInstance, nodes.length > 0);

  const loadNetwork = useCallback(async () => {
    if (!network) {
      setIsLoading(false);
      return;
    }
    const requestId = ++layoutRequestRef.current;
    setIsLoading(true);
    const baseNodes = buildBaseNodes(network);
    const baseEdges = buildBaseEdges(network);
    const layouted = await applyAutoLayout(baseNodes, baseEdges, LAYOUT_OPTIONS);
    if (requestId !== layoutRequestRef.current) return;
    manualPositions.current.clear();
    setNodes(layouted);
    setEdges(baseEdges);
    setIsLoading(false);
    setTimeout(() => fitView(0.2), 80);
  }, [network, setNodes, setEdges, fitView]);

  useEffect(() => {
    loadNetwork();
  }, [loadNetwork]);

  const autoLayout = useCallback(async () => {
    const requestId = ++layoutRequestRef.current;
    setIsLayingOut(true);
    const layouted = await applyAutoLayout(nodes, edges, LAYOUT_OPTIONS);
    if (requestId === layoutRequestRef.current) {
      manualPositions.current.clear();
      setNodes(layouted);
      setTimeout(() => fitView(0.18), 80);
    }
    setIsLayingOut(false);
  }, [nodes, edges, setNodes, fitView]);

  const resetControls = useCallback(async () => {
    const requestId = ++layoutRequestRef.current;
    setSearchQuery('');
    setFilterRisk('all');
    setFilterType('all');
    setShowHighRiskOnly(false);
    setIsLayingOut(true);
    const layouted = await applyAutoLayout(nodes, edges, LAYOUT_OPTIONS);
    if (requestId === layoutRequestRef.current) {
      manualPositions.current.clear();
      setNodes(layouted);
      setTimeout(() => fitView(0.18), 80);
    }
    setIsLayingOut(false);
  }, [nodes, edges, setNodes, fitView]);

  const handleDragStop = useCallback((_event: React.MouseEvent, node: Node) => {
    manualPositions.current.set(node.id, { ...node.position });
  }, []);

  // Apply preserved manual positions when nodes are rebuilt (e.g. reload).
  useEffect(() => {
    if (manualPositions.current.size === 0) return;
    setNodes((current) => applyManualPositions(current, manualPositions.current));
  }, [network, setNodes]);

  const onNodeClick = useCallback((_event: React.MouseEvent, node: Node) => {
    setSelectedNodeId(node.id);
  }, []);

  const onPaneClick = useCallback(() => {
    setSelectedNodeId(null);
  }, []);

  const selectedNode = useMemo(
    () => network?.nodes.find((n) => n.id === selectedNodeId) || null,
    [network, selectedNodeId],
  );

  const visibleNodes = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    const visible = nodes.filter((node) => {
      const data = node.data as { label: string; type: NodeType; riskCategory: RiskCategory; ipAddress?: string };
      if (query) {
        const haystack = `${data.label} ${data.ipAddress ?? ''} ${NODE_TYPE_LABELS[data.type]}`.toLowerCase();
        if (!haystack.includes(query)) return false;
      }
      if (filterRisk !== 'all' && data.riskCategory !== filterRisk) return false;
      if (filterType !== 'all' && data.type !== filterType) return false;
      if (showHighRiskOnly && !['high', 'critical'].includes(data.riskCategory)) return false;
      return true;
    });
    return visible.map((node) => ({
      ...node,
      selected: node.id === selectedNodeId,
    }));
  }, [nodes, searchQuery, filterRisk, filterType, showHighRiskOnly, selectedNodeId]);

  const visibleEdges = useMemo(() => {
    const visibleIds = new Set(visibleNodes.map((n) => n.id));
    return edges.filter((edge) => visibleIds.has(edge.source) && visibleIds.has(edge.target));
  }, [edges, visibleNodes]);

  const connectedNodes = useMemo(() => {
    if (!network || !selectedNode) return [];
    const ids = new Set(selectedNode.connected_node_ids);
    return network.nodes.filter((n) => ids.has(n.id));
  }, [network, selectedNode]);

  const focusNode = useCallback((nodeId: string) => {
    reactFlowInstance.current?.fitView({
      nodes: [{ id: nodeId }],
      padding: 0.6,
      duration: 350,
      maxZoom: 1.4,
    });
  }, []);

  const hasActiveFilters =
    searchQuery.trim() !== '' || filterRisk !== 'all' || filterType !== 'all' || showHighRiskOnly;

  const graphContent = isLoading ? (
    <div className="absolute inset-0 flex items-center justify-center bg-card/50">
      <div className="animate-spin rounded-full border-4 border-primary border-t-transparent w-8 h-8" />
    </div>
  ) : (
    <GraphView
      reactFlowWrapper={reactFlowWrapper}
      onReactFlowInit={(instance) => {
        reactFlowInstance.current = instance;
        setTimeout(() => fitGraphView(instance, { padding: 0.2, duration: 0 }), 60);
      }}
      nodes={visibleNodes}
      edges={visibleEdges}
      onNodesChange={onNodesChange}
      onEdgesChange={onEdgesChange}
      onNodeClick={onNodeClick}
      onNodeDragStop={handleDragStop}
      onPaneClick={onPaneClick}
      nodeTypes={nodeTypes}
      edgeTypes={edgeTypes}
      riskColors={riskColors}
    >
      {/* Legend */}
      <Panel position="bottom-left" className="!m-3">
        <div className="flex flex-wrap items-center gap-3 bg-background/90 backdrop-blur border border-border rounded-lg px-3 py-2 text-[11px] text-muted-foreground">
          {RISK_ORDER.map((category) => (
            <span key={category} className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: riskColors[category] }} />
              {RISK_CATEGORY_LABELS[category]}
            </span>
          ))}
          <span className="w-px h-3.5 bg-border" />
          <span className="flex items-center gap-1.5">
            <span className="w-4 h-0.5 bg-primary/80" />
            Admin / Trust (animated)
          </span>
        </div>
      </Panel>
      {visibleNodes.length === 0 && nodes.length > 0 && (
        <Panel position="top-center" className="!mt-4">
          <div className="bg-background/95 border border-border rounded-lg px-4 py-3 text-sm text-muted-foreground shadow-lg">
            No nodes match the current search and filters.
            <button onClick={resetControls} className="ml-2 text-primary hover:underline">
              Clear filters
            </button>
          </div>
        </Panel>
      )}
    </GraphView>
  );

  return (
    <div className="h-[calc(100vh-10rem)] min-h-[560px] flex flex-col bg-card border border-border rounded-xl overflow-hidden">
      {/* Toolbar */}
      <div className="p-3 border-b border-border flex flex-wrap gap-2 items-center">
        <div className="relative flex-1 min-w-[180px] max-w-xs">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <input
            type="text"
            placeholder="Search name, IP, type..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-10 pr-4 py-2 bg-background border border-border rounded-lg text-sm focus:ring-2 focus:ring-primary focus:border-transparent"
          />
        </div>

        <select
          value={filterRisk}
          onChange={(e) => setFilterRisk(e.target.value as RiskCategory | 'all')}
          className="px-3 py-2 bg-background border border-border rounded-lg text-sm focus:ring-2 focus:ring-primary focus:border-transparent"
          aria-label="Filter by risk level"
        >
          <option value="all">All Risks</option>
          <option value="critical">Critical</option>
          <option value="high">High</option>
          <option value="medium">Medium</option>
          <option value="low">Low</option>
        </select>

        <select
          value={filterType}
          onChange={(e) => setFilterType(e.target.value as NodeType | 'all')}
          className="px-3 py-2 bg-background border border-border rounded-lg text-sm focus:ring-2 focus:ring-primary focus:border-transparent"
          aria-label="Filter by node type"
        >
          <option value="all">All Types</option>
          {Object.entries(NODE_TYPE_LABELS).map(([key, label]) => (
            <option key={key} value={key}>{label}</option>
          ))}
        </select>

        <label className="flex items-center gap-2 px-3 py-2 bg-background border border-border rounded-lg text-sm cursor-pointer">
          <input
            type="checkbox"
            checked={showHighRiskOnly}
            onChange={(e) => setShowHighRiskOnly(e.target.checked)}
            className="w-4 h-4 text-primary border-border rounded focus:ring-primary"
          />
          High Risk Only
        </label>

        <span className="text-xs text-muted-foreground px-1 whitespace-nowrap">
          {visibleNodes.length} / {nodes.length} nodes
        </span>

        <div className="flex items-center gap-1.5 ml-auto">
          <button
            onClick={autoLayout}
            disabled={isLayingOut}
            className="px-2.5 py-2 bg-background border border-border hover:bg-accent rounded-lg transition-colors text-xs font-medium flex items-center gap-1.5 disabled:opacity-50"
            title="Automatically arrange nodes by network relationships"
            aria-label="Auto Layout"
          >
            <LayoutGrid className={cn('w-4 h-4', isLayingOut && 'animate-pulse')} />
            <span className="hidden sm:inline">Auto Layout</span>
          </button>
          <button
            onClick={() => fitView(0.18)}
            className="px-2.5 py-2 bg-background border border-border hover:bg-accent rounded-lg transition-colors text-xs font-medium flex items-center gap-1.5"
            title="Fit to Screen"
            aria-label="Fit to Screen"
          >
            <Maximize2 className="w-4 h-4" />
            <span className="hidden sm:inline">Fit to Screen</span>
          </button>
          <button
            onClick={resetControls}
            className="px-2.5 py-2 bg-background border border-border hover:bg-accent rounded-lg transition-colors text-xs font-medium flex items-center gap-1.5"
            title="Reset filters, manual positions and layout"
            aria-label="Reset layout and filters"
          >
            <RotateCcw className="w-4 h-4" />
            <span className="hidden sm:inline">Reset</span>
          </button>
          <button
            onClick={loadNetwork}
            className="p-2 bg-background border border-border hover:bg-accent rounded-lg transition-colors"
            title="Reload network"
            aria-label="Reload network"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Graph + Details */}
      <div className="flex-1 flex flex-col lg:flex-row min-h-0">
        <div className="flex-1 relative min-h-[340px] min-w-0">{graphContent}</div>

        {selectedNode && (
          <aside className="w-full lg:w-80 xl:w-[22rem] shrink-0 border-t lg:border-t-0 lg:border-l border-border bg-muted/20 overflow-y-auto max-h-[42vh] lg:max-h-none">
            <div className="p-4">
              <div className="flex items-center justify-between mb-4">
                <h3 className="font-semibold">Node Details</h3>
                <div className="flex items-center gap-1">
                  <button
                    onClick={() => focusNode(selectedNode.id)}
                    className="p-1.5 hover:bg-accent rounded"
                    title="Focus node"
                    aria-label="Focus node"
                  >
                    <Crosshair className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => setSelectedNodeId(null)}
                    className="p-1.5 hover:bg-accent rounded"
                    title="Close details"
                    aria-label="Close details"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div className="space-y-4">
                <div className="flex items-start gap-3">
                  <div className={cn('p-2 rounded', NODE_TYPE_COLORS[selectedNode.node_type] + '/15')}>
                    {nodeTypeIcons[selectedNode.node_type]}
                  </div>
                  <div className="min-w-0">
                    <p className="font-semibold truncate">{selectedNode.name}</p>
                    <p className="text-sm text-muted-foreground">
                      {NODE_TYPE_LABELS[selectedNode.node_type]}
                      {selectedNode.ip_address ? ` · ${selectedNode.ip_address}` : ''}
                    </p>
                  </div>
                </div>

                {/* Risk level visualization */}
                <div className="p-3 rounded-lg bg-background/60 border border-border">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Risk Level</span>
                    <span className={cn('risk-badge', RISK_CATEGORY_BG[selectedNode.risk_category], RISK_CATEGORY_TEXT[selectedNode.risk_category])}>
                      {RISK_CATEGORY_LABELS[selectedNode.risk_category]}
                    </span>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="text-2xl font-bold font-mono" style={{ color: riskColors[selectedNode.risk_category] }}>
                      {selectedNode.risk_score.toFixed(1)}
                    </span>
                    <div className="flex-1 h-2 bg-muted rounded-full overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all duration-500"
                        style={{
                          width: `${Math.min(100, Math.max(0, selectedNode.risk_score))}%`,
                          backgroundColor: riskColors[selectedNode.risk_category],
                        }}
                      />
                    </div>
                  </div>
                  <p className="text-[11px] text-muted-foreground mt-1">Risk score out of 100 (lower is better)</p>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div className="p-2 rounded bg-background/60 border border-border">
                    <p className="text-xs font-medium text-muted-foreground">Criticality</p>
                    <p className="font-semibold font-mono">{selectedNode.criticality}/100</p>
                  </div>
                  <div className="p-2 rounded bg-background/60 border border-border">
                    <p className="text-xs font-medium text-muted-foreground">Vulnerability</p>
                    <p className="font-semibold font-mono">{selectedNode.vulnerability_severity}/100</p>
                  </div>
                  <div className="p-2 rounded bg-background/60 border border-border">
                    <p className="text-xs font-medium text-muted-foreground">Privilege Exposure</p>
                    <p className="font-semibold font-mono">{selectedNode.privilege_exposure}/100</p>
                  </div>
                  <div className="p-2 rounded bg-background/60 border border-border">
                    <p className="text-xs font-medium text-muted-foreground">Impact</p>
                    <p className="font-semibold font-mono">{selectedNode.impact}/100</p>
                  </div>
                </div>

                <div className="p-2 rounded bg-background/60 border border-border flex items-center justify-between">
                  <span className="text-xs font-medium text-muted-foreground">Security Status</span>
                  <span className="text-sm font-medium capitalize">{selectedNode.security_status.replace(/_/g, ' ')}</span>
                </div>

                <div className="pt-2 border-t border-border">
                  <h4 className="font-medium mb-2">Centrality Metrics</h4>
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div className="p-2 rounded bg-background/60 border border-border">
                      <p className="text-muted-foreground">Degree</p>
                      <p className="font-mono">{selectedNode.centrality_scores.degree?.toFixed(3) || '0.000'}</p>
                    </div>
                    <div className="p-2 rounded bg-background/60 border border-border">
                      <p className="text-muted-foreground">Betweenness</p>
                      <p className="font-mono">{selectedNode.centrality_scores.betweenness?.toFixed(3) || '0.000'}</p>
                    </div>
                    <div className="p-2 rounded bg-background/60 border border-border">
                      <p className="text-muted-foreground">Closeness</p>
                      <p className="font-mono">{selectedNode.centrality_scores.closeness?.toFixed(3) || '0.000'}</p>
                    </div>
                    <div className="p-2 rounded bg-background/60 border border-border">
                      <p className="text-muted-foreground">Eigenvector</p>
                      <p className="font-mono">{selectedNode.centrality_scores.eigenvector?.toFixed(3) || '0.000'}</p>
                    </div>
                  </div>
                </div>

                <div className="pt-2 border-t border-border">
                  <h4 className="font-medium mb-2 flex items-center gap-1.5">
                    <Link2 className="w-4 h-4" />
                    Connections ({connectedNodes.length})
                  </h4>
                  {connectedNodes.length > 0 ? (
                    <div className="space-y-1 max-h-48 overflow-y-auto pr-1">
                      {connectedNodes.map((neighbor) => (
                        <button
                          key={neighbor.id}
                          onClick={() => setSelectedNodeId(neighbor.id)}
                          className="w-full flex items-center justify-between gap-2 p-2 rounded bg-background/60 border border-border/60 hover:border-primary/50 transition-colors text-left"
                        >
                          <span className="text-xs font-medium truncate">{neighbor.name}</span>
                          <span
                            className="text-[11px] font-mono shrink-0"
                            style={{ color: riskColors[neighbor.risk_category] }}
                          >
                            {neighbor.risk_score.toFixed(1)}
                          </span>
                        </button>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-muted-foreground">No connections recorded.</p>
                  )}
                </div>

                <div className="pt-2 border-t border-border">
                  <button
                    className="w-full py-2 px-3 bg-primary text-primary-foreground rounded-lg hover:bg-primary/90 transition-colors text-sm font-medium"
                    onClick={() => {
                      const url = `/ai?node_id=${selectedNode.id}&node_name=${encodeURIComponent(selectedNode.name)}`;
                      window.location.href = url;
                    }}
                  >
                    <Info className="w-4 h-4 mr-2 inline" />
                    Ask AI to Explain
                  </button>
                </div>
              </div>
            </div>
          </aside>
        )}
      </div>
    </div>
  );
}
