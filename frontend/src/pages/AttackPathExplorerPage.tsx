import React, { useState, useEffect, useCallback, useRef, useMemo } from 'react';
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
  Maximize2,
  Target,
  Shield,
  X,
  Link2,
  Layers,
  RefreshCw,
  AlertTriangle,
  Play,
  ArrowRight,
  ArrowLeftRight,
  LayoutGrid,
  CheckCircle2,
  Circle,
  Crosshair,
  ChevronLeft,
  ChevronRight,
  TrendingUp,
} from 'lucide-react';
import {
  cn,
  NODE_TYPE_LABELS,
  RISK_CATEGORY_LABELS,
  RISK_CATEGORY_BG,
  RISK_CATEGORY_TEXT,
} from '../utils/helpers';
import { riskColors, nodeTypeIcons } from '../constants';
import { networkApi } from '../api/client';
import type {
  Node as AppNode,
  Network,
  RiskCategory,
  NodeType,
  AttackPath,
} from '../types';
import { GraphView } from '../components/GraphView';
import { EntityNode, type EntityNodeData } from '../components/GraphNode';
import { EntityEdge, type EntityEdgeData } from '../components/GraphEdge';
import {
  GRAPH_NODE_WIDTH,
  GRAPH_NODE_HEIGHT,
  applyAutoLayout,
  pathColor,
} from '../utils/graphLayout';
import { fitGraphView, useResponsiveFitView } from '../hooks/useResponsiveGraph';

import 'reactflow/dist/style.css';

interface AttackPathExplorerProps {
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

const NODE_TYPE_ORDER: NodeType[] = [
  'workstation',
  'server',
  'database',
  'firewall',
  'router',
  'cloud_service',
  'user_account',
  'critical_infrastructure',
];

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
      },
      markerEnd: {
        type: MarkerType.ArrowClosed,
        color: 'hsl(215 20% 65% / 0.7)',
        width: 18,
        height: 18,
      },
    };
  });
}

function getIntermediateCriticalNodes(path: AttackPath) {
  return path.nodes
    .slice(1, -1)
    .filter((n) => n.risk_category === 'critical' || n.risk_category === 'high');
}

export default function AttackPathExplorerPage({ networkId, network }: AttackPathExplorerProps) {
  const [nodes, setNodes, onNodesChange] = useNodesState([]);
  const [edges, setEdges, onEdgesChange] = useEdgesState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [entryNode, setEntryNode] = useState<string>('');
  const [targetNode, setTargetNode] = useState<string>('');
  const [maxPaths, setMaxPaths] = useState(5);
  const [paths, setPaths] = useState<AttackPath[]>([]);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [assumptions, setAssumptions] = useState<string[]>([]);
  const [recommendations, setRecommendations] = useState<string[]>([]);
  const [selectedPathIndex, setSelectedPathIndex] = useState<number | null>(null);
  const [selectedEdgeId, setSelectedEdgeId] = useState<string | null>(null);
  const [showAllPaths, setShowAllPaths] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterRisk, setFilterRisk] = useState<RiskCategory | 'all'>('all');
  const [hasAnalyzed, setHasAnalyzed] = useState(false);
  const [analysisError, setAnalysisError] = useState<string | null>(null);
  const [isLayingOut, setIsLayingOut] = useState(false);
  const reactFlowWrapper = useRef<HTMLDivElement | null>(null);
  const reactFlowInstance = useRef<ReactFlowInstance<Node, Edge> | null>(null);
  const manualPositions = useRef<Map<string, { x: number; y: number }>>(new Map());
  const layoutRequestRef = useRef(0);

  const fitView = useCallback((padding = 0.16) => {
    fitGraphView(reactFlowInstance.current, { padding, duration: 350 });
  }, []);

  useResponsiveFitView(reactFlowWrapper, reactFlowInstance, nodes.length > 0);

  const resetAnalysis = useCallback(() => {
    setPaths([]);
    setAssumptions([]);
    setRecommendations([]);
    setSelectedPathIndex(null);
    setSelectedEdgeId(null);
    setHasAnalyzed(false);
    setAnalysisError(null);
  }, []);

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
    resetAnalysis();
    setTimeout(() => fitView(0.16), 80);
  }, [network, setNodes, setEdges, fitView, resetAnalysis]);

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
      setTimeout(() => fitView(0.16), 80);
    }
    setIsLayingOut(false);
  }, [nodes, edges, setNodes, fitView]);

  const handleDragStop = useCallback((_event: React.MouseEvent, node: Node) => {
    manualPositions.current.set(node.id, { ...node.position });
  }, []);

  const runAnalysis = useCallback(async () => {
    if (!entryNode || !targetNode || entryNode === targetNode) return;

    setIsAnalyzing(true);
    setAnalysisError(null);
    try {
      const response = await networkApi.analyzeAttackPath(
        {
          entry_node_id: entryNode,
          target_node_id: targetNode,
          max_paths: maxPaths,
        },
        networkId,
      );
      const foundPaths = response.data.paths || [];
      setPaths(foundPaths);
      setAssumptions(response.data.assumptions || []);
      setRecommendations(response.data.defensive_recommendations || []);
      setHasAnalyzed(true);
      setSelectedPathIndex(foundPaths.length > 0 ? 0 : null);
      setSelectedEdgeId(null);
      setTimeout(() => fitView(0.16), 80);
    } catch (err) {
      console.error('Attack path analysis failed:', err);
      setPaths([]);
      setHasAnalyzed(true);
      setSelectedPathIndex(null);
      setAnalysisError('Failed to analyze attack paths. Check the connection and try again.');
    } finally {
      setIsAnalyzing(false);
    }
  }, [entryNode, targetNode, maxPaths, networkId, fitView]);

  const selectedPath = selectedPathIndex !== null ? paths[selectedPathIndex] ?? null : null;

  // Node -> path indices membership.
  const nodePathMap = useMemo(() => {
    const map = new Map<string, number[]>();
    paths.forEach((path, index) => {
      path.nodes.forEach((pn) => {
        const list = map.get(pn.id) ?? [];
        if (!list.includes(index)) list.push(index);
        map.set(pn.id, list);
      });
    });
    return map;
  }, [paths]);

  // Network edge id -> path indices membership (paths traverse edges in either direction).
  const edgePathMap = useMemo(() => {
    const map = new Map<string, number[]>();
    if (!network) return map;
    paths.forEach((path, index) => {
      path.edges.forEach((pe) => {
        network.edges.forEach((e) => {
          const matches =
            (e.source_id === pe.source && e.target_id === pe.target) ||
            (e.source_id === pe.target && e.target_id === pe.source);
          if (matches) {
            const list = map.get(e.id) ?? [];
            if (!list.includes(index)) list.push(index);
            map.set(e.id, list);
          }
        });
      });
    });
    return map;
  }, [network, paths]);

  const activeEntryId = selectedPath?.nodes[0]?.id ?? entryNode;
  const activeTargetId = selectedPath?.nodes[selectedPath.nodes.length - 1]?.id ?? targetNode;

  const displayedNodes = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return nodes
      .filter((node) => {
        const data = node.data as EntityNodeData;
        if (query) {
          const haystack = `${data.label} ${data.ipAddress ?? ''} ${NODE_TYPE_LABELS[data.type]}`.toLowerCase();
          if (!haystack.includes(query)) return false;
        }
        if (filterRisk !== 'all' && data.riskCategory !== filterRisk) return false;
        return true;
      })
      .map((node) => {
        const data = node.data as EntityNodeData;
        const indices = nodePathMap.get(node.id) ?? [];
        const inSelected = selectedPath ? selectedPath.nodes.some((pn) => pn.id === node.id) : false;
        const isEntry = node.id === activeEntryId;
        const isTarget = node.id === activeTargetId;
        const isOnPath = selectedPath ? inSelected : indices.length > 0;
        const isIntermediateCritical =
          inSelected && !isEntry && !isTarget && ['critical', 'high'].includes(data.riskCategory);

        let isDimmed = false;
        let color: string | undefined;
        if (selectedPath) {
          if (inSelected) {
            color = pathColor(selectedPathIndex ?? 0);
          } else if (showAllPaths && indices.length > 0) {
            color = pathColor(indices[0]);
          } else {
            isDimmed = true;
          }
        } else if (paths.length > 0 && showAllPaths) {
          if (indices.length > 0) color = pathColor(indices[0]);
          else isDimmed = true;
        }

        return {
          ...node,
          data: {
            ...data,
            isEntry,
            isTarget,
            isOnPath,
            isIntermediateCritical,
            pathColor: color,
            pathIndices: indices,
            isDimmed,
          },
        };
      });
  }, [nodes, searchQuery, filterRisk, nodePathMap, selectedPath, selectedPathIndex, showAllPaths, paths.length, activeEntryId, activeTargetId]);

  const displayedEdges = useMemo(() => {
    const visibleIds = new Set(displayedNodes.map((n) => n.id));
    return edges
      .filter((edge) => visibleIds.has(edge.source) && visibleIds.has(edge.target))
      .map((edge) => {
        const base = (edge.data ?? {}) as EntityEdgeData;
        const indices = edgePathMap.get(edge.id) ?? [];
        const inSelected = selectedPath ? indices.includes(selectedPathIndex ?? -1) : false;

        let color = base.animated ? 'hsl(199 89% 48% / 0.75)' : 'hsl(215 20% 65% / 0.5)';
        let width = 1.6;
        let highlighted = false;
        let dimmed = false;
        let animated = Boolean(base.animated);

        if (inSelected) {
          color = pathColor(selectedPathIndex ?? 0);
          width = 3.2;
          highlighted = true;
          animated = false;
        } else if (paths.length > 0 && showAllPaths && indices.length > 0) {
          color = `${pathColor(indices[0])}99`;
          width = 2.2;
          dimmed = Boolean(selectedPath);
          highlighted = !selectedPath;
          animated = false;
        } else if (selectedPath) {
          dimmed = true;
        }

        return {
          ...edge,
          data: { ...base, color, strokeWidth: width, highlighted, dimmed, animated },
          markerEnd: {
            type: MarkerType.ArrowClosed,
            color,
            width: 18,
            height: 18,
          },
        };
      });
  }, [edges, displayedNodes, edgePathMap, selectedPath, selectedPathIndex, paths.length, showAllPaths]);

  const selectedEdge = useMemo(
    () => (selectedEdgeId ? displayedEdges.find((e) => e.id === selectedEdgeId) ?? edges.find((e) => e.id === selectedEdgeId) ?? null : null),
    [selectedEdgeId, displayedEdges, edges],
  );

  const onNodeClick = useCallback(() => {
    setSelectedEdgeId(null);
  }, []);

  const onEdgeClick = useCallback((_event: React.MouseEvent, edge: Edge) => {
    setSelectedEdgeId(edge.id);
  }, []);

  const onPaneClick = useCallback(() => {
    setSelectedEdgeId(null);
  }, []);

  const handleEntryChange = (value: string) => {
    setEntryNode(value);
    resetAnalysis();
  };

  const handleTargetChange = (value: string) => {
    setTargetNode(value);
    resetAnalysis();
  };

  const swapNodes = () => {
    setEntryNode(targetNode);
    setTargetNode(entryNode);
    resetAnalysis();
  };

  const pickHighestRiskTarget = () => {
    if (!network) return;
    const sorted = [...network.nodes].sort((a, b) => b.risk_score - a.risk_score);
    const preferred = sorted.find((n) => n.risk_category === 'critical' || n.risk_category === 'high') || sorted[0];
    if (preferred) handleTargetChange(preferred.id);
  };

  const pickHighestRiskEntry = () => {
    if (!network) return;
    const workstations = network.nodes
      .filter((n) => n.node_type === 'workstation')
      .sort((a, b) => b.risk_score - a.risk_score);
    const pick = workstations[0] || [...network.nodes].sort((a, b) => b.vulnerability_severity - a.vulnerability_severity)[0];
    if (pick) handleEntryChange(pick.id);
  };

  const handlePathSelect = (index: number) => {
    setSelectedPathIndex(index);
    setSelectedEdgeId(null);
  };

  const clearSelection = () => {
    setSelectedPathIndex(null);
    setSelectedEdgeId(null);
  };

  const stepPath = (direction: -1 | 1) => {
    if (paths.length === 0) return;
    const current = selectedPathIndex ?? 0;
    const next = (current + direction + paths.length) % paths.length;
    setSelectedPathIndex(next);
    setSelectedEdgeId(null);
  };

  const availableNodes = network?.nodes || [];

  const nodeGroups = useMemo(() => {
    const groups = new Map<NodeType, AppNode[]>();
    availableNodes.forEach((node) => {
      const list = groups.get(node.node_type) ?? [];
      list.push(node);
      groups.set(node.node_type, list);
    });
    return NODE_TYPE_ORDER.filter((type) => groups.has(type)).map((type) => ({
      type,
      nodes: [...(groups.get(type) || [])].sort((a, b) => b.risk_score - a.risk_score),
    }));
  }, [availableNodes]);

  const entryNodeData = availableNodes.find((n) => n.id === entryNode) || null;
  const targetNodeData = availableNodes.find((n) => n.id === targetNode) || null;
  const nodeNameById = useMemo(() => {
    const map = new Map<string, string>();
    availableNodes.forEach((n) => map.set(n.id, n.name));
    return map;
  }, [availableNodes]);

  const selectedEdgeModel = useMemo(
    () => (selectedEdgeId ? network?.edges.find((e) => e.id === selectedEdgeId) || null : null),
    [selectedEdgeId, network],
  );

  const graphContent = isLoading ? (
    <div className="absolute inset-0 flex items-center justify-center bg-card/50">
      <div className="animate-spin rounded-full border-4 border-primary border-t-transparent w-8 h-8" />
    </div>
  ) : (
    <GraphView
      reactFlowWrapper={reactFlowWrapper}
      onReactFlowInit={(instance) => {
        reactFlowInstance.current = instance;
        setTimeout(() => fitGraphView(instance, { padding: 0.16, duration: 0 }), 60);
      }}
      nodes={displayedNodes}
      edges={displayedEdges}
      onNodesChange={onNodesChange}
      onEdgesChange={onEdgesChange}
      onNodeClick={onNodeClick}
      onNodeDragStop={handleDragStop}
      onEdgeClick={onEdgeClick}
      onPaneClick={onPaneClick}
      nodeTypes={nodeTypes}
      edgeTypes={edgeTypes}
      riskColors={riskColors}
    >
      <Panel position="bottom-left" className="!m-3">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 bg-background/90 backdrop-blur border border-border rounded-lg px-3 py-2 text-[11px] text-muted-foreground max-w-[calc(100vw-3rem)]">
          <span className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: pathColor(selectedPathIndex ?? 0) }} />
            Selected path
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-3 h-3 rounded bg-cyan-500/20 border border-cyan-500/70" />
            Entry
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-3 h-3 rounded bg-red-500/20 border border-red-500/70" />
            Target
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-3 h-3 rounded bg-amber-500/20 border border-amber-500/70" />
            Critical hop
          </span>
          <span className="hidden sm:flex items-center gap-1.5">
            <span className="w-3 h-3 rounded bg-muted/40 border border-border" />
            Dimmed = unrelated
          </span>
        </div>
      </Panel>
      {displayedNodes.length === 0 && nodes.length > 0 && (
        <Panel position="top-center" className="!mt-4">
          <div className="bg-background/95 border border-border rounded-lg px-4 py-3 text-sm text-muted-foreground shadow-lg">
            No nodes match the current search and risk filter.
          </div>
        </Panel>
      )}
    </GraphView>
  );

  return (
    <div className="min-h-[calc(100vh-10rem)] lg:h-[calc(100vh-10rem)] flex flex-col lg:flex-row bg-card border border-border rounded-xl overflow-hidden">
      {/* Left Panel - Controls and discovered paths */}
      <div className="w-full lg:w-80 xl:w-[21rem] shrink-0 flex flex-col border-b lg:border-b-0 lg:border-r border-border bg-muted/20 max-h-[60vh] lg:max-h-none overflow-hidden">
        <div className="p-4 border-b border-border">
          <h2 className="text-lg font-semibold flex items-center gap-2">
            <Target className="w-5 h-5 text-primary" />
            Attack Path Explorer
          </h2>
          <p className="text-xs text-muted-foreground mt-1">
            Find the easiest routes from an entry point to a critical asset.
          </p>
        </div>

        <div className="p-4 space-y-4 overflow-y-auto flex-1">
          {/* Entry selector */}
          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-sm font-medium" htmlFor="attack-entry-select">
                Entry Point (compromised node)
              </label>
              <button
                type="button"
                onClick={pickHighestRiskEntry}
                className="text-[11px] text-primary hover:underline"
                title="Pick the highest-risk workstation"
              >
                Top risky entry
              </button>
            </div>
            <select
              id="attack-entry-select"
              value={entryNode}
              onChange={(e) => handleEntryChange(e.target.value)}
              className="w-full px-3 py-2 bg-background border border-border rounded-lg text-sm focus:ring-2 focus:ring-primary focus:border-transparent"
            >
              <option value="">Select entry node...</option>
              {nodeGroups.map((group) => (
                <optgroup key={group.type} label={NODE_TYPE_LABELS[group.type]}>
                  {group.nodes.map((node) => (
                    <option key={node.id} value={node.id} disabled={node.id === targetNode}>
                      {node.name} · {RISK_CATEGORY_LABELS[node.risk_category]} risk ({node.risk_score.toFixed(0)})
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
            {entryNodeData && (
              <div className="mt-2 flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-md bg-background/70 border border-cyan-500/30">
                <span className="text-xs flex items-center gap-1.5 min-w-0">
                  <span className="w-2 h-2 rounded-full bg-cyan-400 shrink-0" />
                  <span className="truncate font-medium">{entryNodeData.name}</span>
                </span>
                <span className="text-[11px] text-muted-foreground shrink-0">
                  {NODE_TYPE_LABELS[entryNodeData.node_type]} · Risk {entryNodeData.risk_score.toFixed(1)}
                </span>
              </div>
            )}
          </div>

          <div className="flex items-center justify-center">
            <button
              type="button"
              onClick={swapNodes}
              disabled={!entryNode && !targetNode}
              className="p-1.5 rounded-full border border-border bg-background hover:bg-accent transition-colors disabled:opacity-40"
              title="Swap entry and target"
              aria-label="Swap entry and target"
            >
              <ArrowLeftRight className="w-4 h-4" />
            </button>
          </div>

          {/* Target selector */}
          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-sm font-medium" htmlFor="attack-target-select">
                Target (critical asset)
              </label>
              <button
                type="button"
                onClick={pickHighestRiskTarget}
                className="text-[11px] text-primary hover:underline"
                title="Pick the highest-risk critical or high risk asset"
              >
                Top critical asset
              </button>
            </div>
            <select
              id="attack-target-select"
              value={targetNode}
              onChange={(e) => handleTargetChange(e.target.value)}
              className="w-full px-3 py-2 bg-background border border-border rounded-lg text-sm focus:ring-2 focus:ring-primary focus:border-transparent"
            >
              <option value="">Select target node...</option>
              {nodeGroups.map((group) => (
                <optgroup key={group.type} label={NODE_TYPE_LABELS[group.type]}>
                  {group.nodes.map((node) => (
                    <option key={node.id} value={node.id} disabled={node.id === entryNode}>
                      {node.name} · {RISK_CATEGORY_LABELS[node.risk_category]} risk ({node.risk_score.toFixed(0)})
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
            {targetNodeData && (
              <div className="mt-2 flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-md bg-background/70 border border-red-500/30">
                <span className="text-xs flex items-center gap-1.5 min-w-0">
                  <span className="w-2 h-2 rounded-full bg-red-400 shrink-0" />
                  <span className="truncate font-medium">{targetNodeData.name}</span>
                </span>
                <span className="text-[11px] text-muted-foreground shrink-0">
                  {NODE_TYPE_LABELS[targetNodeData.node_type]} · Risk {targetNodeData.risk_score.toFixed(1)}
                </span>
              </div>
            )}
          </div>

          <div className="flex items-center justify-between gap-2">
            <label className="text-sm font-medium" htmlFor="attack-max-paths">
              Max paths
            </label>
            <select
              id="attack-max-paths"
              value={maxPaths}
              onChange={(e) => setMaxPaths(parseInt(e.target.value, 10))}
              className="w-20 px-2 py-1 bg-background border border-border rounded text-sm focus:ring-2 focus:ring-primary focus:border-transparent"
            >
              {[3, 5, 10, 15, 20].map((n) => (
                <option key={n} value={n}>{n}</option>
              ))}
            </select>
          </div>

          {entryNode && targetNode && entryNode === targetNode && (
            <p className="text-xs text-red-400">Entry and target nodes must be different.</p>
          )}

          <button
            onClick={runAnalysis}
            disabled={isAnalyzing || !entryNode || !targetNode || entryNode === targetNode}
            className="w-full px-4 py-2 bg-primary text-primary-foreground rounded-lg font-medium hover:bg-primary/90 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
          >
            {isAnalyzing ? (
              <>
                <svg className="animate-spin h-4 w-4" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                </svg>
                Analyzing...
              </>
            ) : (
              <>
                <Play className="w-4 h-4" />
                Analyze Attack Paths
              </>
            )}
          </button>

          {analysisError && (
            <div className="flex items-start gap-2 p-2.5 rounded-lg bg-red-500/10 border border-red-500/30 text-xs text-red-300">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{analysisError}</span>
            </div>
          )}

          {paths.length > 0 && (
            <div className="pt-3 border-t border-border space-y-2">
              <h4 className="font-medium text-sm">Path Controls</h4>
              <label className="flex items-center gap-2 text-sm cursor-pointer">
                <input
                  type="checkbox"
                  checked={showAllPaths}
                  onChange={(e) => setShowAllPaths(e.target.checked)}
                  className="w-4 h-4 text-primary border-border rounded focus:ring-primary"
                />
                Show all paths on graph
              </label>
              <button
                onClick={clearSelection}
                className="w-full px-3 py-1.5 bg-muted text-muted-foreground rounded-lg hover:bg-muted/80 transition-colors text-sm flex items-center justify-center gap-2"
              >
                <X className="w-4 h-4" />
                Clear Selection
              </button>
            </div>
          )}
        </div>

        {/* Discovered paths */}
        {paths.length > 0 && (
          <div className="p-4 border-t border-border max-h-64 overflow-y-auto">
            <h4 className="font-medium mb-3 text-sm">Discovered Paths ({paths.length})</h4>
            <div className="space-y-2">
              {paths.map((path, index) => {
                const criticalIntermediates = getIntermediateCriticalNodes(path);
                const isSelected = selectedPathIndex === index;
                return (
                  <button
                    key={index}
                    onClick={() => handlePathSelect(index)}
                    className={cn(
                      'w-full p-3 rounded-lg text-left border transition-colors',
                      isSelected
                        ? 'border-primary bg-primary/5 ring-1 ring-primary'
                        : 'border-border hover:bg-accent',
                    )}
                  >
                    <div className="flex items-center gap-2 mb-1">
                      <span className="w-3 h-3 rounded shrink-0" style={{ backgroundColor: pathColor(index) }} />
                      <span className="font-medium text-sm">Path #{index + 1}</span>
                      <span className="ml-auto px-1.5 py-0.5 bg-muted text-[11px] font-mono rounded">
                        Cost {path.cost.toFixed(1)}
                      </span>
                    </div>
                    <div className="text-xs text-muted-foreground flex flex-wrap items-center gap-x-2 gap-y-0.5">
                      <span>{path.length} hops</span>
                      <span>•</span>
                      <span>Avg risk {path.risk_score.toFixed(1)}</span>
                      {criticalIntermediates.length > 0 && (
                        <>
                          <span>•</span>
                          <span className="text-amber-400">{criticalIntermediates.length} critical hop{criticalIntermediates.length > 1 ? 's' : ''}</span>
                        </>
                      )}
                    </div>
                    <div className="text-xs text-muted-foreground mt-1 truncate">
                      {path.nodes[0]?.name || 'Unknown'} → {path.nodes[path.nodes.length - 1]?.name || 'Unknown'}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Center - Graph */}
      <div className="flex-1 relative min-w-0 flex flex-col min-h-[440px]">
        <div className="p-2.5 border-b border-border flex flex-wrap items-center gap-2">
          <div className="relative flex-1 min-w-[160px] max-w-xs">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <input
              type="text"
              placeholder="Search nodes..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-10 pr-4 py-1.5 bg-background border border-border rounded-lg text-sm focus:ring-2 focus:ring-primary focus:border-transparent"
            />
          </div>
          <select
            value={filterRisk}
            onChange={(e) => setFilterRisk(e.target.value as RiskCategory | 'all')}
            className="px-3 py-1.5 bg-background border border-border rounded-lg text-sm focus:ring-2 focus:ring-primary focus:border-transparent"
            aria-label="Filter by risk level"
          >
            <option value="all">All Risks</option>
            <option value="critical">Critical</option>
            <option value="high">High</option>
            <option value="medium">Medium</option>
            <option value="low">Low</option>
          </select>
          <div className="flex items-center gap-1.5 ml-auto">
            <button
              onClick={autoLayout}
              disabled={isLayingOut}
              className="px-2.5 py-1.5 bg-background border border-border rounded-lg hover:bg-accent transition-colors text-xs font-medium flex items-center gap-1.5 disabled:opacity-50"
              title="Automatically arrange nodes by network relationships"
              aria-label="Auto Layout"
            >
              <LayoutGrid className={cn('w-4 h-4', isLayingOut && 'animate-pulse')} />
              <span className="hidden sm:inline">Auto Layout</span>
            </button>
            <button
              onClick={() => fitView(0.16)}
              className="px-2.5 py-1.5 bg-background border border-border rounded-lg hover:bg-accent transition-colors text-xs font-medium flex items-center gap-1.5"
              title="Fit to Screen"
              aria-label="Fit to Screen"
            >
              <Maximize2 className="w-4 h-4" />
              <span className="hidden sm:inline">Fit to Screen</span>
            </button>
            <button
              onClick={loadNetwork}
              className="p-1.5 bg-background border border-border rounded-lg hover:bg-accent transition-colors"
              title="Reload network"
              aria-label="Reload network"
            >
              <RefreshCw className="w-4 h-4" />
            </button>
          </div>
        </div>
        <div className="flex-1 relative min-h-[380px]">{graphContent}</div>
      </div>

      {/* Right Panel - Details */}
      <div className="w-full lg:w-80 xl:w-96 shrink-0 flex flex-col border-t lg:border-t-0 lg:border-l border-border bg-muted/20 max-h-[60vh] lg:max-h-none overflow-hidden">
        {selectedPath ? (
          <PathDetailPanel
            path={selectedPath}
            index={selectedPathIndex ?? 0}
            onClose={clearSelection}
            onPrev={() => stepPath(-1)}
            onNext={() => stepPath(1)}
            totalPaths={paths.length}
            nodeNameById={nodeNameById}
            assumptions={assumptions}
            recommendations={recommendations}
          />
        ) : selectedEdge && selectedEdgeModel ? (
          <EdgeDetailPanel
            edge={selectedEdge}
            sourceNode={availableNodes.find((n) => n.id === selectedEdgeModel.source_id) || null}
            targetNode={availableNodes.find((n) => n.id === selectedEdgeModel.target_id) || null}
            edgeModel={selectedEdgeModel}
            onClose={() => setSelectedEdgeId(null)}
          />
        ) : paths.length > 0 ? (
          <AnalysisSummaryPanel
            paths={paths}
            entryName={entryNodeData?.name || 'Entry'}
            targetName={targetNodeData?.name || 'Target'}
            assumptions={assumptions}
            recommendations={recommendations}
            onSelectPath={handlePathSelect}
            onClear={resetAnalysis}
          />
        ) : (
          <EmptyStatePanel
            hasAnalyzed={hasAnalyzed}
            entrySelected={Boolean(entryNode)}
            targetSelected={Boolean(targetNode)}
            entryName={entryNodeData?.name || null}
            targetName={targetNodeData?.name || null}
          />
        )}
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Right-side detail panels                                                   */
/* -------------------------------------------------------------------------- */

interface PathDetailPanelProps {
  path: AttackPath;
  index: number;
  onClose: () => void;
  onPrev: () => void;
  onNext: () => void;
  totalPaths: number;
  nodeNameById: Map<string, string>;
  assumptions: string[];
  recommendations: string[];
}

function PathDetailPanel({
  path,
  index,
  onClose,
  onPrev,
  onNext,
  totalPaths,
  nodeNameById,
  assumptions,
  recommendations,
}: PathDetailPanelProps) {
  const color = pathColor(index);
  const intermediateCritical = getIntermediateCriticalNodes(path);
  const entryName = path.nodes[0]?.name || 'Unknown';
  const targetName = path.nodes[path.nodes.length - 1]?.name || 'Unknown';

  return (
    <div className="flex-1 flex flex-col overflow-hidden min-h-0">
      <div className="p-4 border-b border-border bg-background">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className="w-10 h-10 rounded-lg flex items-center justify-center shrink-0 font-bold text-lg"
              style={{ backgroundColor: `${color}22`, color }}
            >
              #{index + 1}
            </div>
            <div className="min-w-0">
              <h3 className="font-semibold">Attack Path #{index + 1}</h3>
              <p className="text-xs text-muted-foreground truncate">
                {entryName} → {targetName}
              </p>
            </div>
          </div>
          <button onClick={onClose} className="p-1 hover:bg-accent rounded shrink-0" aria-label="Close path details">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2 mt-4">
          <div className="p-2.5 rounded-lg bg-muted/50 border border-border/60">
            <p className="text-[11px] text-muted-foreground flex items-center gap-1">
              <TrendingUp className="w-3 h-3" /> Path Length
            </p>
            <p className="font-semibold font-mono">{path.length} hops</p>
          </div>
          <div className="p-2.5 rounded-lg bg-muted/50 border border-border/60">
            <p className="text-[11px] text-muted-foreground">Weighted Cost</p>
            <p className="font-semibold font-mono">{path.cost.toFixed(1)}</p>
            <p className="text-[10px] text-muted-foreground mt-0.5">Sum of edge weights (lower = easier path)</p>
          </div>
          <div className="p-2.5 rounded-lg bg-muted/50 border border-border/60">
            <p className="text-[11px] text-muted-foreground">Average Node Risk</p>
            <p className="font-semibold font-mono">{path.risk_score.toFixed(1)} / 100</p>
          </div>
          <div className="p-2.5 rounded-lg bg-muted/50 border border-border/60">
            <p className="text-[11px] text-muted-foreground">Critical Intermediates</p>
            <p className={cn('font-semibold font-mono', intermediateCritical.length > 0 ? 'text-amber-400' : '')}>
              {intermediateCritical.length}
            </p>
          </div>
        </div>

        <div className="flex items-center justify-between mt-3">
          <button
            onClick={onPrev}
            disabled={totalPaths <= 1}
            className="px-2 py-1 text-xs bg-muted rounded hover:bg-accent disabled:opacity-40 flex items-center gap-1"
          >
            <ChevronLeft className="w-3.5 h-3.5" /> Previous
          </button>
          <span className="text-[11px] text-muted-foreground">
            Path {index + 1} of {totalPaths}
          </span>
          <button
            onClick={onNext}
            disabled={totalPaths <= 1}
            className="px-2 py-1 text-xs bg-muted rounded hover:bg-accent disabled:opacity-40 flex items-center gap-1"
          >
            Next <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {/* Intermediate critical nodes callout */}
        {intermediateCritical.length > 0 && (
          <div className="p-3 rounded-lg bg-amber-500/10 border border-amber-500/30">
            <h4 className="font-medium text-amber-300 text-sm flex items-center gap-2 mb-2">
              <AlertTriangle className="w-4 h-4" />
              Intermediate Critical Nodes
            </h4>
            <div className="space-y-1.5">
              {intermediateCritical.map((node) => (
                <div key={node.id} className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-medium truncate">{node.name}</span>
                  <span className="flex items-center gap-2 shrink-0">
                    <span className={cn('risk-badge !text-[10px]', RISK_CATEGORY_BG[node.risk_category], RISK_CATEGORY_TEXT[node.risk_category])}>
                      {RISK_CATEGORY_LABELS[node.risk_category]}
                    </span>
                    <span className="font-mono text-muted-foreground">{node.risk_score.toFixed(1)}</span>
                  </span>
                </div>
              ))}
            </div>
            <p className="text-[11px] text-amber-200/70 mt-2">
              Hardening or isolating these nodes breaks this path.
            </p>
          </div>
        )}

        {/* Path nodes */}
        <div>
          <h4 className="font-medium mb-3 flex items-center gap-2 text-sm">
            <Layers className="w-4 h-4" />
            Path Nodes ({path.nodes.length})
          </h4>
          <div className="space-y-2">
            {path.nodes.map((node, nodeIndex) => {
              const isEntry = nodeIndex === 0;
              const isTarget = nodeIndex === path.nodes.length - 1;
              const isCriticalHop = !isEntry && !isTarget && (node.risk_category === 'critical' || node.risk_category === 'high');
              return (
                <div
                  key={`${node.id}-${nodeIndex}`}
                  className={cn(
                    'flex items-center gap-3 p-2.5 bg-muted/50 rounded-lg border border-border/50',
                    isCriticalHop && 'border-amber-500/40',
                  )}
                >
                  <span
                    className="w-7 h-7 flex items-center justify-center text-xs font-mono rounded shrink-0"
                    style={{ backgroundColor: `${color}22`, color }}
                  >
                    {nodeIndex + 1}
                  </span>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <p className="font-medium text-sm truncate">{node.name}</p>
                      {isEntry && (
                        <span className="px-1.5 py-0.5 bg-cyan-500/20 text-cyan-300 text-[10px] font-semibold rounded">ENTRY</span>
                      )}
                      {isTarget && (
                        <span className="px-1.5 py-0.5 bg-red-500/20 text-red-300 text-[10px] font-semibold rounded">TARGET</span>
                      )}
                      {isCriticalHop && (
                        <span className="px-1.5 py-0.5 bg-amber-500/20 text-amber-300 text-[10px] font-semibold rounded">CRITICAL HOP</span>
                      )}
                    </div>
                    <p className="text-[11px] text-muted-foreground">
                      {NODE_TYPE_LABELS[node.type as NodeType] || node.type.replace(/_/g, ' ')}
                    </p>
                  </div>
                  <div className="flex flex-col items-end shrink-0">
                    <span className={cn('risk-badge !text-[10px]', RISK_CATEGORY_BG[node.risk_category], RISK_CATEGORY_TEXT[node.risk_category])}>
                      {RISK_CATEGORY_LABELS[node.risk_category]}
                    </span>
                    <span className="text-[11px] text-muted-foreground font-mono mt-0.5">{node.risk_score.toFixed(1)}</span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Path edges */}
        {path.edges.length > 0 && (
          <div>
            <h4 className="font-medium mb-3 flex items-center gap-2 text-sm">
              <Link2 className="w-4 h-4" />
              Connections ({path.edges.length})
            </h4>
            <div className="space-y-2">
              {path.edges.map((edge, edgeIndex) => (
                <div key={edgeIndex} className="p-2.5 bg-muted/50 rounded-lg border border-border/50">
                  <div className="flex items-center justify-between gap-2 text-xs mb-1">
                    <span className="truncate font-medium">
                      {nodeNameById.get(edge.source) || edge.source} → {nodeNameById.get(edge.target) || edge.target}
                    </span>
                    <span className="px-1.5 py-0.5 bg-background rounded text-muted-foreground font-mono shrink-0">
                      {edge.connection_type}
                    </span>
                  </div>
                  <div className="flex items-center gap-3 text-[11px] text-muted-foreground">
                    <span>Trust: <span className="font-mono text-foreground">{edge.trust_level}</span></span>
                    <span>Weight: <span className="font-mono text-foreground">{edge.weight}</span></span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Assumptions */}
        {assumptions.length > 0 && (
          <div className="p-3.5 bg-amber-500/10 border border-amber-500/25 rounded-lg">
            <h4 className="font-medium text-amber-300 flex items-center gap-2 mb-2 text-sm">
              <AlertTriangle className="w-4 h-4" />
              Path Assumptions
            </h4>
            <ul className="text-xs text-amber-200/80 space-y-1.5">
              {assumptions.map((a, i) => (
                <li key={i} className="flex items-start gap-2">
                  <span className="w-1.5 h-1.5 rounded-full bg-amber-400 mt-1.5 flex-shrink-0" />
                  {a}
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* Recommendations */}
        {recommendations.length > 0 && (
          <div className="p-3.5 bg-blue-500/10 border border-blue-500/25 rounded-lg">
            <h4 className="font-medium text-blue-300 flex items-center gap-2 mb-2 text-sm">
              <Shield className="w-4 h-4" />
              Defensive Recommendations
            </h4>
            <ul className="text-xs text-blue-200/85 space-y-1.5">
              {recommendations.map((r, i) => (
                <li key={i} className="flex items-start gap-2">
                  <span className="w-1.5 h-1.5 rounded-full bg-blue-400 mt-1.5 flex-shrink-0" />
                  {r}
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </div>
  );
}

interface EdgeDetailPanelProps {
  edge: Edge;
  sourceNode: AppNode | null;
  targetNode: AppNode | null;
  edgeModel: Network['edges'][number];
  onClose: () => void;
}

function EdgeDetailPanel({ edge, sourceNode, targetNode, edgeModel, onClose }: EdgeDetailPanelProps) {
  const edgeData = (edge.data ?? {}) as EntityEdgeData;
  return (
    <div className="flex-1 flex flex-col overflow-hidden min-h-0">
      <div className="p-4 border-b border-border bg-background">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-blue-500/20 flex items-center justify-center">
              <Link2 className="w-5 h-5 text-blue-400" />
            </div>
            <div>
              <h3 className="font-semibold">Connection Details</h3>
              <p className="text-xs text-muted-foreground">Edge properties and trust relationship</p>
            </div>
          </div>
          <button onClick={onClose} className="p-1 hover:bg-accent rounded" aria-label="Close edge details">
            <X className="w-5 h-5" />
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <div className="p-3 bg-muted/50 rounded-lg">
            <p className="text-xs text-muted-foreground">Source</p>
            <p className="font-medium text-sm truncate">{sourceNode?.name || edgeModel.source_id}</p>
            <p className="text-xs text-muted-foreground">
              {sourceNode ? NODE_TYPE_LABELS[sourceNode.node_type] : 'Unknown'}
            </p>
          </div>
          <div className="p-3 bg-muted/50 rounded-lg">
            <p className="text-xs text-muted-foreground">Target</p>
            <p className="font-medium text-sm truncate">{targetNode?.name || edgeModel.target_id}</p>
            <p className="text-xs text-muted-foreground">
              {targetNode ? NODE_TYPE_LABELS[targetNode.node_type] : 'Unknown'}
            </p>
          </div>
        </div>

        <div className="space-y-3">
          <div className="p-3 bg-muted/50 rounded-lg">
            <p className="text-xs text-muted-foreground mb-1">Connection Type</p>
            <p className="font-medium capitalize">{edgeData.connectionType || edgeModel.connection_type}</p>
          </div>
          <div className="p-3 bg-muted/50 rounded-lg">
            <p className="text-xs text-muted-foreground mb-1">Trust Level</p>
            <div className="flex items-center gap-3">
              <div className="flex-1 h-1.5 bg-background rounded-full overflow-hidden">
                <div className="h-full bg-primary rounded-full" style={{ width: `${edgeModel.trust_level}%` }} />
              </div>
              <p className="font-medium font-mono text-sm">{edgeModel.trust_level}/100</p>
            </div>
          </div>
          <div className="p-3 bg-muted/50 rounded-lg">
            <p className="text-xs text-muted-foreground mb-1">Weight (path cost)</p>
            <p className="font-medium font-mono">{edgeModel.weight}</p>
            <p className="text-[11px] text-muted-foreground mt-0.5">Added to weighted cost of any path using this connection.</p>
          </div>
          {edgeModel.access_permissions.length > 0 && (
            <div className="p-3 bg-muted/50 rounded-lg">
              <p className="text-xs text-muted-foreground mb-1.5">Access Permissions</p>
              <div className="flex flex-wrap gap-1.5">
                {edgeModel.access_permissions.map((permission) => (
                  <span key={permission} className="px-2 py-0.5 bg-background rounded text-[11px] font-mono text-muted-foreground">
                    {permission}
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

interface AnalysisSummaryPanelProps {
  paths: AttackPath[];
  entryName: string;
  targetName: string;
  assumptions: string[];
  recommendations: string[];
  onSelectPath: (index: number) => void;
  onClear: () => void;
}

function AnalysisSummaryPanel({
  paths,
  entryName,
  targetName,
  assumptions,
  recommendations,
  onSelectPath,
  onClear,
}: AnalysisSummaryPanelProps) {
  const cheapest = paths[0];
  return (
    <div className="flex-1 flex flex-col overflow-hidden min-h-0">
      <div className="p-4 border-b border-border bg-background">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-lg bg-primary/15 flex items-center justify-center shrink-0">
              <Target className="w-5 h-5 text-primary" />
            </div>
            <div className="min-w-0">
              <h3 className="font-semibold">Analysis Summary</h3>
              <p className="text-xs text-muted-foreground truncate">
                {entryName} → {targetName}
              </p>
            </div>
          </div>
          <button
            onClick={onClear}
            className="px-2 py-1 text-xs bg-muted rounded hover:bg-accent transition-colors shrink-0"
          >
            Clear
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        <div className="grid grid-cols-2 gap-2">
          <div className="p-3 rounded-lg bg-muted/50 border border-border/60">
            <p className="text-[11px] text-muted-foreground">Paths Found</p>
            <p className="text-xl font-bold font-mono">{paths.length}</p>
          </div>
          <div className="p-3 rounded-lg bg-muted/50 border border-border/60">
            <p className="text-[11px] text-muted-foreground">Lowest Weighted Cost</p>
            <p className="text-xl font-bold font-mono">{cheapest ? cheapest.cost.toFixed(1) : '—'}</p>
          </div>
        </div>

        <div>
          <h4 className="font-medium text-sm mb-2">Select a path to inspect it</h4>
          <div className="space-y-2">
            {paths.map((path, index) => (
              <button
                key={index}
                onClick={() => onSelectPath(index)}
                className="w-full flex items-center gap-3 p-2.5 rounded-lg border border-border hover:bg-accent transition-colors text-left"
              >
                <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: pathColor(index) }} />
                <span className="text-sm font-medium">Path #{index + 1}</span>
                <span className="ml-auto text-[11px] text-muted-foreground font-mono">
                  {path.length} hops · cost {path.cost.toFixed(1)}
                </span>
              </button>
            ))}
          </div>
        </div>

        {assumptions.length > 0 && (
          <div className="p-3.5 bg-amber-500/10 border border-amber-500/25 rounded-lg">
            <h4 className="font-medium text-amber-300 flex items-center gap-2 mb-2 text-sm">
              <AlertTriangle className="w-4 h-4" />
              Path Assumptions
            </h4>
            <ul className="text-xs text-amber-200/80 space-y-1.5">
              {assumptions.map((a, i) => (
                <li key={i} className="flex items-start gap-2">
                  <span className="w-1.5 h-1.5 rounded-full bg-amber-400 mt-1.5 flex-shrink-0" />
                  {a}
                </li>
              ))}
            </ul>
          </div>
        )}

        {recommendations.length > 0 && (
          <div className="p-3.5 bg-blue-500/10 border border-blue-500/25 rounded-lg">
            <h4 className="font-medium text-blue-300 flex items-center gap-2 mb-2 text-sm">
              <Shield className="w-4 h-4" />
              Defensive Recommendations
            </h4>
            <ul className="text-xs text-blue-200/85 space-y-1.5">
              {recommendations.map((r, i) => (
                <li key={i} className="flex items-start gap-2">
                  <span className="w-1.5 h-1.5 rounded-full bg-blue-400 mt-1.5 flex-shrink-0" />
                  {r}
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </div>
  );
}

interface EmptyStatePanelProps {
  hasAnalyzed: boolean;
  entrySelected: boolean;
  targetSelected: boolean;
  entryName: string | null;
  targetName: string | null;
}

function EmptyStatePanel({ hasAnalyzed, entrySelected, targetSelected, entryName, targetName }: EmptyStatePanelProps) {
  if (hasAnalyzed && entrySelected && targetSelected) {
    return (
      <div className="flex-1 flex items-center justify-center p-6 text-center text-muted-foreground">
        <div className="space-y-3 max-w-xs">
          <div className="w-14 h-14 mx-auto rounded-full bg-green-500/10 flex items-center justify-center">
            <Shield className="w-7 h-7 text-green-500" />
          </div>
          <h3 className="font-medium text-foreground">No Attack Path Found</h3>
          <p className="text-sm">
            There is no route between <span className="font-medium text-foreground">{entryName}</span> and{' '}
            <span className="font-medium text-foreground">{targetName}</span> within 10 hops. These assets appear well segmented.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 flex items-center justify-center p-6 text-center text-muted-foreground overflow-y-auto">
      <div className="space-y-5 max-w-xs w-full">
        <div className="space-y-2">
          <div className="w-14 h-14 mx-auto rounded-full bg-primary/10 flex items-center justify-center">
            <Crosshair className="w-7 h-7 text-primary" />
          </div>
          <h3 className="font-medium text-foreground">No path selected yet</h3>
          <p className="text-sm">Follow these steps to map how an attacker could reach a critical asset.</p>
        </div>

        <ol className="space-y-2 text-left">
          <li className="flex items-start gap-3 p-3 rounded-lg border border-border bg-background/50">
            {entrySelected ? (
              <CheckCircle2 className="w-5 h-5 text-green-500 shrink-0 mt-0.5" />
            ) : (
              <Circle className="w-5 h-5 text-muted-foreground shrink-0 mt-0.5" />
            )}
            <div>
              <p className="text-sm font-medium text-foreground">1. Choose an entry point</p>
              <p className="text-xs text-muted-foreground">
                {entrySelected ? entryName : 'A workstation, account or exposed service that may be compromised.'}
              </p>
            </div>
          </li>
          <li className="flex items-start gap-3 p-3 rounded-lg border border-border bg-background/50">
            {targetSelected ? (
              <CheckCircle2 className="w-5 h-5 text-green-500 shrink-0 mt-0.5" />
            ) : (
              <Circle className="w-5 h-5 text-muted-foreground shrink-0 mt-0.5" />
            )}
            <div>
              <p className="text-sm font-medium text-foreground">2. Choose a target asset</p>
              <p className="text-xs text-muted-foreground">
                {targetSelected ? targetName : 'A critical server, database or infrastructure asset to protect.'}
              </p>
            </div>
          </li>
          <li className="flex items-start gap-3 p-3 rounded-lg border border-border bg-background/50">
            <Circle className="w-5 h-5 text-muted-foreground shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-medium text-foreground">3. Run the analysis</p>
              <p className="text-xs text-muted-foreground">
                Paths, weighted cost, critical hops and recommendations appear here.
              </p>
            </div>
          </li>
        </ol>

        <p className="text-xs text-muted-foreground flex items-center justify-center gap-1.5">
          <ArrowRight className="w-3.5 h-3.5" />
          Click a node, edge or path on the graph to inspect details.
        </p>
      </div>
    </div>
  );
}
