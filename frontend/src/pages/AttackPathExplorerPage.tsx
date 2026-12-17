import React, { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import ReactFlow, {
  Node,
  Edge,
  Background,
  Controls,
  MiniMap,
  Panel,
  useNodesState,
  useEdgesState,
  NodeTypes,
  EdgeTypes,
  NodeProps,
  EdgeProps,
  ReactFlowInstance,
  Connection,
  MarkerType,
  addEdge,
} from 'reactflow';
import {
  Search,
  RotateCcw,
  Maximize2,
  Minimize2,
  Info,
  Target,
  Shield,
  Zap,
  X,
  Link2,
  Layers,
  RefreshCw,
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Play,
  ArrowRight,
} from 'lucide-react';
import { cn, NODE_TYPE_LABELS, NODE_TYPE_COLORS, RISK_CATEGORY_LABELS, RISK_CATEGORY_BG, RISK_CATEGORY_TEXT } from '../utils/helpers';
import { riskColors, nodeTypeIcons } from '../constants';
import { networkApi } from '../api/client';
import type { Node as AppNode, Edge as AppEdge, Network, RiskCategory, NodeType, AttackPath, AttackPathResponse } from '../types';

import 'reactflow/dist/style.css';

interface AttackPathExplorerProps {
  networkId: string;
  network: Network | null;
}

interface CustomNodeProps extends NodeProps {
  data: {
    label: string;
    type: NodeType;
    riskCategory: RiskCategory;
    riskScore: number;
    ipAddress?: string;
    isEntry?: boolean;
    isTarget?: boolean;
    isOnPath?: boolean;
    pathIndices?: number[];
  };
}

function CustomNode({ data, selected }: CustomNodeProps) {
  const riskColor = riskColors[data.riskCategory] || riskColors.low;
  const isSpecial = data.isEntry || data.isTarget;
  const isOnPath = data.isOnPath && data.pathIndices && data.pathIndices.length > 0;
  
  return (
    <div 
      className={cn(
        'node-card',
        `risk-${data.riskCategory}`,
        selected && 'ring-2 ring-primary ring-offset-2 ring-offset-card',
        isSpecial && 'ring-2 ring-amber-500 ring-offset-2 ring-offset-card',
        isOnPath && 'shadow-lg shadow-amber-500/30 border-amber-500/50'
      )}
      style={{ 
        borderLeft: `4px solid ${riskColor}`,
        boxShadow: isOnPath ? '0 0 20px -5px rgba(245, 158, 11, 0.5)' : undefined,
        transition: 'all 0.2s ease',
      }}
    >
      <div className="flex items-start justify-between mb-2">
        <div className="flex items-center gap-2">
          <div className={cn('p-1.5 rounded', NODE_TYPE_COLORS[data.type] + '/10')}>
            {nodeTypeIcons[data.type]}
          </div>
          <div>
            <p className="font-semibold text-sm truncate max-w-[140px]">{data.label}</p>
            <p className="text-xs text-muted-foreground">{NODE_TYPE_LABELS[data.type]}</p>
          </div>
        </div>
        <div className="flex items-center gap-1">
          <span className={cn('risk-badge', RISK_CATEGORY_BG[data.riskCategory], RISK_CATEGORY_TEXT[data.riskCategory])}>
            {RISK_CATEGORY_LABELS[data.riskCategory]}
          </span>
          {data.isEntry && (
            <span className="px-1.5 py-0.5 bg-amber-500 text-amber-500-foreground text-xs font-medium rounded">ENTRY</span>
          )}
          {data.isTarget && (
            <span className="px-1.5 py-0.5 bg-red-500 text-red-500-foreground text-xs font-medium rounded">TARGET</span>
          )}
        </div>
      </div>
      
      {data.ipAddress && (
        <p className="text-xs text-muted-foreground font-mono mb-2">{data.ipAddress}</p>
      )}
      
      <div className="flex items-center justify-between pt-2 border-t border-border/50">
        <span className="text-xs text-muted-foreground">Risk: {data.riskScore.toFixed(1)}</span>
        {data.isOnPath && data.pathIndices && data.pathIndices.length > 0 && (
          <span className="px-1.5 py-0.5 bg-amber-100 dark:bg-amber-900/30 text-amber-800 dark:text-amber-300 text-xs rounded">
            Path #{data.pathIndices.map(i => i + 1).join(', ')}
          </span>
        )}
      </div>
    </div>
  );
}

interface CustomEdgeProps extends EdgeProps {
  animated?: boolean;
  d?: string;
  isOnPath?: boolean;
  pathIndices?: number[];
}

function CustomEdge({ animated, d, isOnPath, pathIndices, ...props }: CustomEdgeProps) {
  const isPathEdge = isOnPath && pathIndices && pathIndices.length > 0;
  
  return (
    <>
      <path
        {...props}
        strokeWidth={isPathEdge ? 3 : animated ? 2 : 1.5}
        stroke={isPathEdge ? '#f59e0b' : animated ? 'hsl(var(--primary))' : 'hsl(var(--muted-foreground)/0.5)'}
        strokeDasharray={animated ? '5 5' : 'none'}
        filter={isPathEdge ? 'drop-shadow(0 0 4px #f59e0b)' : 'none'}
        className="edge-transition"
      />
      {isPathEdge && d && (
        <animateMotion
          path={d}
          dur="1.5s"
          repeatCount="indefinite"
        >
          <circle r="5" fill="#f59e0b" filter="drop-shadow(0 0 3px #f59e0b)" />
        </animateMotion>
      )}
      {animated && !isPathEdge && d && (
        <animateMotion
          path={d}
          dur="2s"
          repeatCount="indefinite"
        >
          <circle r="4" fill="hsl(var(--primary))" />
        </animateMotion>
      )}
    </>
  );
}

const nodeTypes: NodeTypes = {
  custom: CustomNode,
};

const edgeTypes: EdgeTypes = {
  custom: CustomEdge,
};

interface PathLegendItem {
  index: number;
  color: string;
  cost: number;
  length: number;
  risk: number;
  entryName: string;
  targetName: string;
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
  const [selectedEdge, setSelectedEdge] = useState<Edge | null>(null);
  const [showAllPaths, setShowAllPaths] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterRisk, setFilterRisk] = useState<RiskCategory | 'all'>('all');
  const reactFlowWrapper = useRef<HTMLDivElement | null>(null);
  const reactFlowInstance = useRef<ReactFlowInstance<Node, Edge> | null>(null);

  const availableNodes = network?.nodes || [];
  const entryOptions = availableNodes.map(n => ({ value: n.id, label: `${n.name} (${n.node_type})` }));
  const targetOptions = availableNodes.map(n => ({ value: n.id, label: `${n.name} (${n.node_type})` }));

  const loadNetwork = useCallback(async () => {
    if (!network) return;
    
    try {
      setIsLoading(true);
      const rfNodes: Node[] = network.nodes.map(n => ({
        id: n.id,
        position: { x: Math.random() * 800, y: Math.random() * 600 },
        type: 'custom',
        data: {
          label: n.name,
          type: n.node_type,
          riskCategory: n.risk_category,
          riskScore: n.risk_score,
          ipAddress: n.ip_address,
        },
      }));

      const rfEdges: Edge[] = network.edges.map(e => ({
        id: e.id,
        source: e.source_id,
        target: e.target_id,
        type: 'custom',
        animated: e.connection_type === 'admin' || e.connection_type === 'trust',
        style: { strokeWidth: Math.max(1, e.weight) },
        markerEnd: {
          type: MarkerType.ArrowClosed,
          color: 'hsl(var(--muted-foreground)/0.5)',
        },
        data: {
          connectionType: e.connection_type,
          trustLevel: e.trust_level,
        },
      }));

      setNodes(rfNodes);
      setEdges(rfEdges);
    } catch (err) {
      console.error('Failed to load network:', err);
    } finally {
      setIsLoading(false);
    }
  }, [network]);

  useEffect(() => {
    loadNetwork();
  }, [loadNetwork]);

  const runAnalysis = useCallback(async () => {
    if (!entryNode || !targetNode) return;
    if (entryNode === targetNode) {
      alert('Entry and target nodes must be different');
      return;
    }

    setIsAnalyzing(true);
    try {
      const response = await networkApi.analyzeAttackPath({
        entry_node_id: entryNode,
        target_node_id: targetNode,
        max_paths: maxPaths,
      }, networkId);
      
      setPaths(response.data.paths);
      setAssumptions(response.data.assumptions);
      setRecommendations(response.data.defensive_recommendations);
      setSelectedPathIndex(0);
      updatePathHighlighting(0);
    } catch (err) {
      console.error('Attack path analysis failed:', err);
      alert('Failed to analyze attack paths');
    } finally {
      setIsAnalyzing(false);
    }
  }, [entryNode, targetNode, maxPaths, networkId]);

  const updatePathHighlighting = useCallback((pathIndex: number | null) => {
    if (!network) return;
    
    const rfNodes: Node[] = network.nodes.map(n => {
      let isEntry = false;
      let isTarget = false;
      let isOnPath = false;
      let pathIndices: number[] = [];
      
      if (pathIndex !== null && paths[pathIndex]) {
        const path = paths[pathIndex];
        isEntry = path.nodes[0]?.id === n.id;
        isTarget = path.nodes[path.nodes.length - 1]?.id === n.id;
        const pathNode = path.nodes.find(pn => pn.id === n.id);
        if (pathNode) {
          isOnPath = true;
          paths.forEach((p, i) => {
            if (p.nodes.some(pn => pn.id === n.id)) {
              pathIndices.push(i);
            }
          });
        }
      }
      
      return {
        id: n.id,
        position: { x: Math.random() * 800, y: Math.random() * 600 },
        type: 'custom',
        data: {
          label: n.name,
          type: n.node_type,
          riskCategory: n.risk_category,
          riskScore: n.risk_score,
          ipAddress: n.ip_address,
          isEntry,
          isTarget,
          isOnPath,
          pathIndices,
        },
      };
    });

    const pathEdgeIds = new Set<string>();
    if (pathIndex !== null && paths[pathIndex]) {
      paths[pathIndex].edges.forEach(e => {
        pathEdgeIds.add(`${e.source}->${e.target}`);
        pathEdgeIds.add(`${e.target}->${e.source}`);
      });
    }

    const rfEdges: Edge[] = network.edges.map(e => {
      const edgeKey1 = `${e.source_id}->${e.target_id}`;
      const edgeKey2 = `${e.target_id}->${e.source_id}`;
      const isOnPath = pathEdgeIds.has(edgeKey1) || pathEdgeIds.has(edgeKey2);
      const pathIndices: number[] = [];
      if (isOnPath) {
        paths.forEach((p, i) => {
          if (p.edges.some(pe => 
            (pe.source === e.source_id && pe.target === e.target_id) ||
            (pe.source === e.target_id && pe.target === e.source_id)
          )) {
            pathIndices.push(i);
          }
        });
      }
      
      return {
        id: e.id,
        source: e.source_id,
        target: e.target_id,
        type: 'custom',
        animated: e.connection_type === 'admin' || e.connection_type === 'trust' || isOnPath,
        style: { strokeWidth: Math.max(1, e.weight) },
        markerEnd: {
          type: MarkerType.ArrowClosed,
          color: isOnPath ? '#f59e0b' : 'hsl(var(--muted-foreground)/0.5)',
        },
        data: {
          connectionType: e.connection_type,
          trustLevel: e.trust_level,
          isOnPath,
          pathIndices,
        },
      };
    });

    setNodes(rfNodes);
    setEdges(rfEdges);
  }, [network, paths]);

  const handlePathSelect = (index: number) => {
    setSelectedPathIndex(index);
    updatePathHighlighting(index);
  };

  const clearSelection = () => {
    setSelectedPathIndex(null);
    setSelectedEdge(null);
    updatePathHighlighting(null);
  };

  const fitView = () => {
    reactFlowInstance.current?.fitView({ padding: 0.1 });
  };

  const resetLayout = () => {
    if (network) {
      const newNodes = nodes.map((node, index) => ({
        ...node,
        position: { x: (index % 8) * 200 + 100, y: Math.floor(index / 8) * 180 + 100 },
      }));
      setNodes(newNodes);
    }
  };

  const onNodeClick = useCallback((_event: React.MouseEvent, node: Node) => {
    setSelectedEdge(null);
  }, []);

  const onEdgeClick = useCallback((_event: React.MouseEvent, edge: Edge) => {
    setSelectedEdge(edge);
  }, []);

  const onPaneClick = useCallback(() => {
    setSelectedEdge(null);
  }, []);

  const pathLegends = useMemo((): PathLegendItem[] => {
    return paths.map((path, index) => ({
      index,
      color: index === 0 ? '#ef4444' : index === 1 ? '#f59e0b' : index === 2 ? '#3b82f6' : '#22c55e',
      cost: path.cost,
      length: path.length,
      risk: path.risk_score,
      entryName: path.nodes[0]?.name || 'Unknown',
      targetName: path.nodes[path.nodes.length - 1]?.name || 'Unknown',
    }));
  }, [paths]);

  const filteredNodes = useMemo(() => nodes.filter(node => {
    if (searchQuery && !node.data.label.toLowerCase().includes(searchQuery.toLowerCase())) {
      return false;
    }
    if (filterRisk !== 'all' && node.data.riskCategory !== filterRisk) {
      return false;
    }
    return true;
  }), [nodes, searchQuery, filterRisk]);

  const onConnect = useCallback((params: Connection) => {
    setEdges(eds => addEdge({ ...params, type: 'custom', animated: true }, eds));
  }, [setEdges]);

  const onReactFlowInit = (instance: ReactFlowInstance<Node, Edge>) => {
    reactFlowInstance.current = instance;
  };

  const graphContent = isLoading ? (
    <div className="absolute inset-0 flex items-center justify-center bg-card/50">
      <div className="animate-spin rounded-full border-4 border-primary border-t-transparent w-8 h-8" />
    </div>
  ) : (
    <div className="relative h-full w-full">
      <ReactFlow
        ref={reactFlowWrapper}
        nodes={filteredNodes}
        edges={edges}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        onConnect={onConnect}
        onNodeClick={onNodeClick}
        onEdgeClick={onEdgeClick}
        onPaneClick={onPaneClick}
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        fitView={false}
        attributionPosition="bottom-left"
        onInit={onReactFlowInit}
      >
        <Background color="hsl(var(--muted-foreground)/0.1)" gap={16} />
        <Controls />
        <MiniMap
          nodeColor={(node) => riskColors[node.data?.riskCategory as RiskCategory] || '#64748b'}
          maskColor="hsl(var(--primary)/0.2)"
        />
      </ReactFlow>
    </div>
  );

  return (
    <div className="h-[calc(100vh-10rem)] flex bg-card border border-border rounded-xl overflow-hidden">
      {/* Left Panel - Controls */}
      <div className="w-80 md:w-96 flex flex-col border-r border-border bg-muted/30">
        <div className="p-4 border-b border-border">
          <h2 className="text-lg font-semibold flex items-center gap-2">
            <Target className="w-5 h-5" />
            Attack Path Explorer
          </h2>
          <p className="text-xs text-muted-foreground mt-1">Analyze potential attack paths between entry points and critical assets</p>
        </div>

        <div className="p-4 border-b border-border flex-1 overflow-y-auto">
          <div className="space-y-4">
            <div>
              <label className="block text-sm font-medium mb-1">Entry Point (Compromised Node)</label>
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                <select
                  value={entryNode}
                  onChange={e => setEntryNode(e.target.value)}
                  className="w-full pl-10 pr-4 py-2 bg-background border border-border rounded-lg text-sm focus:ring-2 focus:ring-primary focus:border-transparent appearance-none"
                >
                  <option value="">Select entry node...</option>
                  {entryOptions.map(opt => (
                    <option key={opt.value} value={opt.value}>{opt.label}</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex items-center justify-center my-2">
              <div className="w-px h-8 bg-border" />
              <ArrowRight className="w-5 h-5 text-muted-foreground mx-2" />
              <div className="w-px h-8 bg-border" />
            </div>

            <div>
              <label className="block text-sm font-medium mb-1">Target (Critical Asset)</label>
              <div className="relative">
                <Target className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                <select
                  value={targetNode}
                  onChange={e => setTargetNode(e.target.value)}
                  className="w-full pl-10 pr-4 py-2 bg-background border border-border rounded-lg text-sm focus:ring-2 focus:ring-primary focus:border-transparent appearance-none"
                >
                  <option value="">Select target node...</option>
                  {targetOptions.map(opt => (
                    <option key={opt.value} value={opt.value}>{opt.label}</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <label className="text-sm font-medium">Max Paths:</label>
              <select
                value={maxPaths}
                onChange={e => setMaxPaths(parseInt(e.target.value))}
                className="w-20 px-2 py-1 bg-background border border-border rounded text-sm focus:ring-2 focus:ring-primary focus:border-transparent"
              >
                {[3, 5, 10, 15, 20].map(n => (
                  <option key={n} value={n}>{n}</option>
                ))}
              </select>
            </div>

            <button
              onClick={runAnalysis}
              disabled={isAnalyzing || !entryNode || !targetNode}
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

            {paths.length > 0 && (
              <div className="pt-4 border-t border-border">
                <h4 className="font-medium mb-2">Path Controls</h4>
                <label className="flex items-center gap-2 text-sm cursor-pointer">
                  <input
                    type="checkbox"
                    checked={showAllPaths}
                    onChange={e => setShowAllPaths(e.target.checked)}
                    className="w-4 h-4 text-primary border-border rounded focus:ring-primary"
                  />
                  Show all paths on graph
                </label>
                <button
                  onClick={clearSelection}
                  className="w-full mt-2 px-3 py-1.5 bg-muted text-muted-foreground rounded-lg hover:bg-muted/80 transition-colors text-sm flex items-center justify-center gap-2"
                >
                  <X className="w-4 h-4" />
                  Clear Selection
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Path Legend */}
        {paths.length > 0 && (
          <div className="p-4 border-t border-border">
            <h4 className="font-medium mb-3">Discovered Paths</h4>
            <div className="space-y-2 max-h-60 overflow-y-auto">
              {pathLegends.map((legend) => (
                <button
                  key={legend.index}
                  onClick={() => handlePathSelect(legend.index)}
                  className={cn(
                    'w-full p-3 rounded-lg text-left border transition-colors',
                    selectedPathIndex === legend.index
                      ? 'border-primary bg-primary/5 ring-1 ring-primary'
                      : 'border-border hover:bg-accent'
                  )}
                >
                  <div className="flex items-center gap-2 mb-1">
                    <span 
                      className="w-3 h-3 rounded" 
                      style={{ backgroundColor: legend.color }}
                    />
                    <span className="font-medium text-sm">Path #{legend.index + 1}</span>
                    <span className="px-1.5 py-0.5 bg-muted text-xs rounded">
                      Cost: {legend.cost.toFixed(1)}
                    </span>
                  </div>
                  <div className="text-xs text-muted-foreground flex items-center gap-2">
                    <span>{legend.length} hops</span>
                    <span>•</span>
                    <span>Avg Risk: {legend.risk.toFixed(1)}</span>
                  </div>
                  <div className="text-xs text-muted-foreground mt-1 truncate">
                    {legend.entryName} → {legend.targetName}
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Center - Graph */}
      <div className="flex-1 relative min-w-0">
        <div className="absolute top-4 left-4 right-4 z-10 flex items-center justify-between pointer-events-none">
          <div className="pointer-events-auto flex items-center gap-2">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              <input
                type="text"
                placeholder="Search nodes..."
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                className="w-64 pl-10 pr-4 py-2 bg-background/90 backdrop-blur border border-border rounded-lg text-sm focus:ring-2 focus:ring-primary focus:border-transparent"
              />
            </div>
            <select
              value={filterRisk}
              onChange={e => setFilterRisk(e.target.value as RiskCategory | 'all')}
              className="px-3 py-2 bg-background/90 backdrop-blur border border-border rounded-lg text-sm focus:ring-2 focus:ring-primary focus:border-transparent pointer-events-auto"
            >
              <option value="all">All Risks</option>
              <option value="critical">Critical</option>
              <option value="high">High</option>
              <option value="medium">Medium</option>
              <option value="low">Low</option>
            </select>
            <div className="flex items-center gap-2 ml-auto pointer-events-auto">
              <button onClick={fitView} className="p-2 bg-background/90 backdrop-blur border border-border rounded-lg hover:bg-accent transition-colors" title="Fit View">
                <Maximize2 className="w-4 h-4" />
              </button>
              <button onClick={resetLayout} className="p-2 bg-background/90 backdrop-blur border border-border rounded-lg hover:bg-accent transition-colors" title="Reset Layout">
                <RotateCcw className="w-4 h-4" />
              </button>
              <button onClick={loadNetwork} className="p-2 bg-background/90 backdrop-blur border border-border rounded-lg hover:bg-accent transition-colors" title="Reload">
                <RefreshCw className="w-4 h-4" />
              </button>
            </div>
          </div>
          <div className="absolute bottom-4 left-4 right-4 pointer-events-none flex justify-center">
            <div className="pointer-events-auto flex items-center gap-2 bg-background/90 backdrop-blur border border-border rounded-lg p-2">
              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                <span className="flex items-center gap-1">
                  <span className="w-3 h-3 rounded" style={{ backgroundColor: '#ef4444' }} />
                  Critical
                </span>
                <span className="flex items-center gap-1">
                  <span className="w-3 h-3 rounded" style={{ backgroundColor: '#f59e0b' }} />
                  High
                </span>
                <span className="flex items-center gap-1">
                  <span className="w-3 h-3 rounded" style={{ backgroundColor: '#3b82f6' }} />
                  Medium
                </span>
                <span className="flex items-center gap-1">
                  <span className="w-3 h-3 rounded" style={{ backgroundColor: '#22c55e' }} />
                  Low
                </span>
              </div>
              <div className="w-px h-6 bg-border mx-2" />
              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                <span className="flex items-center gap-1">
                  <span className="w-3 h-3 rounded bg-amber-500/20 border border-amber-500" />
                  On Path
                </span>
                <span className="flex items-center gap-1">
                  <span className="w-3 h-3 rounded bg-amber-500/20 border-2 border-amber-500" />
                  Entry/Target
                </span>
              </div>
            </div>
          </div>
        </div>
        {graphContent}
      </div>

      {/* Right Panel - Details */}
      <div className="w-80 md:w-96 flex flex-col border-l border-border bg-muted/30">
        {selectedPathIndex !== null && paths[selectedPathIndex] ? (
          <PathDetailPanel 
            path={paths[selectedPathIndex]} 
            index={selectedPathIndex}
            onClose={clearSelection}
            network={network}
            assumptions={assumptions}
            recommendations={recommendations}
          />
        ) : selectedEdge ? (
          <EdgeDetailPanel 
            edge={selectedEdge} 
            network={network}
            onClose={() => setSelectedEdge(null)}
          />
        ) : (
          <div className="flex-1 flex items-center justify-center p-8 text-center text-muted-foreground">
            <div className="space-y-3">
              <Target className="w-16 h-16 mx-auto opacity-20" />
              <h3 className="font-medium">Select a Path or Edge</h3>
              <p className="text-sm max-w-xs">
                Choose an entry and target node, then click "Analyze Attack Paths" to discover potential attack routes.
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

interface PathDetailPanelProps {
  path: AttackPath;
  index: number;
  onClose: () => void;
  network: Network | null;
  assumptions: string[];
  recommendations: string[];
}

function PathDetailPanel({ path, index, onClose, network, assumptions, recommendations }: PathDetailPanelProps) {
  return (
    <div className="flex-1 flex flex-col overflow-hidden">
      <div className="p-4 border-b border-border bg-background">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-amber-500/20 flex items-center justify-center">
              <span className="text-amber-500 font-bold text-lg">#{index + 1}</span>
            </div>
            <div>
              <h3 className="font-semibold">Attack Path #{index + 1}</h3>
              <p className="text-sm text-muted-foreground">{path.length} hops • Cost: {path.cost.toFixed(1)} • Avg Risk: {path.risk_score.toFixed(1)}</p>
            </div>
          </div>
          <button onClick={onClose} className="p-1 hover:bg-accent rounded">
            <X className="w-5 h-5" />
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {/* Path Nodes */}
        <div>
          <h4 className="font-medium mb-3 flex items-center gap-2">
            <Layers className="w-4 h-4" />
            Path Nodes ({path.nodes.length})
          </h4>
          <div className="space-y-2">
            {path.nodes.map((node, nodeIndex) => (
              <div key={nodeIndex} className="flex items-center gap-3 p-3 bg-muted/50 rounded-lg border border-border/50">
                <span className="w-8 h-8 flex items-center justify-center text-xs font-mono text-muted-foreground bg-background rounded">
                  {nodeIndex + 1}
                </span>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <p className="font-medium truncate">{node.name}</p>
                    <span className={cn('risk-badge text-xs', RISK_CATEGORY_BG[node.risk_category], RISK_CATEGORY_TEXT[node.risk_category])}>
                      {RISK_CATEGORY_LABELS[node.risk_category]}
                    </span>
                    {nodeIndex === 0 && (
                      <span className="px-1.5 py-0.5 bg-amber-500 text-amber-500-foreground text-xs font-medium rounded">ENTRY</span>
                    )}
                    {nodeIndex === path.nodes.length - 1 && (
                      <span className="px-1.5 py-0.5 bg-red-500 text-red-500-foreground text-xs font-medium rounded">TARGET</span>
                    )}
                  </div>
                  <p className="text-xs text-muted-foreground">{node.type} • Risk: {node.risk_score.toFixed(1)}</p>
                </div>
                <span className="text-xs text-muted-foreground font-mono">{node.risk_score.toFixed(1)}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Path Edges */}
        {path.edges.length > 0 && (
          <div>
            <h4 className="font-medium mb-3 flex items-center gap-2">
              <Link2 className="w-4 h-4" />
              Connections ({path.edges.length})
            </h4>
            <div className="space-y-2">
              {path.edges.map((edge, edgeIndex) => (
                <div key={edgeIndex} className="p-3 bg-muted/50 rounded-lg border border-border/50">
                  <div className="flex items-center gap-3 text-sm">
                    <span className="px-2 py-1 bg-muted rounded text-muted-foreground font-mono">{edge.connection_type}</span>
                    <span>Trust: <span className="font-mono">{edge.trust_level}</span></span>
                    <span>Weight: <span className="font-mono">{edge.weight}</span></span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Assumptions */}
        {assumptions.length > 0 && (
          <div className="p-4 bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 rounded-lg">
            <h4 className="font-medium text-amber-800 dark:text-amber-200 flex items-center gap-2 mb-2">
              <AlertTriangle className="w-4 h-4" />
              Key Assumptions
            </h4>
            <ul className="text-sm text-amber-700 dark:text-amber-300 space-y-1">
              {assumptions.map((a, i) => (
                <li key={i} className="flex items-start gap-2">
                  <span className="w-1.5 h-1.5 rounded-full bg-amber-500 mt-2 flex-shrink-0" />
                  {a}
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* Recommendations */}
        {recommendations.length > 0 && (
          <div className="p-4 bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800 rounded-lg">
            <h4 className="font-medium text-blue-800 dark:text-blue-200 flex items-center gap-2 mb-2">
              <Shield className="w-4 h-4" />
              Defensive Recommendations
            </h4>
            <ul className="text-sm text-blue-700 dark:text-blue-300 space-y-1">
              {recommendations.map((r, i) => (
                <li key={i} className="flex items-start gap-2">
                  <span className="w-1.5 h-1.5 rounded-full bg-blue-500 mt-2 flex-shrink-0" />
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
  network: Network | null;
  onClose: () => void;
}

function EdgeDetailPanel({ edge, network, onClose }: EdgeDetailPanelProps) {
  const sourceNode = network?.nodes.find(n => n.id === edge.source);
  const targetNode = network?.nodes.find(n => n.id === edge.target);
  const edgeData = edge.data as { connectionType?: string; trustLevel?: number } | undefined;

  return (
    <div className="flex-1 flex flex-col overflow-hidden">
      <div className="p-4 border-b border-border bg-background">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-blue-500/20 flex items-center justify-center">
              <Link2 className="w-5 h-5 text-blue-500" />
            </div>
            <div>
              <h3 className="font-semibold">Connection Details</h3>
              <p className="text-sm text-muted-foreground">Edge properties and trust relationship</p>
            </div>
          </div>
          <button onClick={onClose} className="p-1 hover:bg-accent rounded">
            <X className="w-5 h-5" />
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <div className="p-3 bg-muted/50 rounded-lg">
            <p className="text-xs text-muted-foreground">Source</p>
            <p className="font-medium">{sourceNode?.name || edge.source}</p>
            <p className="text-xs text-muted-foreground">{sourceNode?.node_type || 'Unknown'}</p>
          </div>
          <div className="p-3 bg-muted/50 rounded-lg">
            <p className="text-xs text-muted-foreground">Target</p>
            <p className="font-medium">{targetNode?.name || edge.target}</p>
            <p className="text-xs text-muted-foreground">{targetNode?.node_type || 'Unknown'}</p>
          </div>
        </div>

        <div className="space-y-3">
          <div className="p-3 bg-muted/50 rounded-lg">
            <p className="text-xs text-muted-foreground mb-1">Connection Type</p>
            <p className="font-medium capitalize">{edgeData?.connectionType || 'Unknown'}</p>
          </div>
          <div className="p-3 bg-muted/50 rounded-lg">
            <p className="text-xs text-muted-foreground mb-1">Trust Level</p>
            <p className="font-medium">{edgeData?.trustLevel || 0}/100</p>
          </div>
          <div className="p-3 bg-muted/50 rounded-lg">
            <p className="text-xs text-muted-foreground mb-1">Weight (Risk Cost)</p>
            <p className="font-medium">{(edge.style?.strokeWidth as number) || 1}</p>
          </div>
        </div>
      </div>
    </div>
  );
}