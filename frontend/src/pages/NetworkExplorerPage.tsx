import { useEffect, useState, useCallback, useRef } from 'react';
import ReactFlow, { 
  Node, 
  Edge, 
  addEdge, 
  Connection, 
  MarkerType, 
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
} from 'reactflow';
import { 
  Search, 
  RotateCcw, 
  Maximize2,
  Minimize2,
  Info,
  Server,
  Database,
  Shield,
  Router,
  Cloud,
  User,
  Zap,
} from 'lucide-react';
import { cn, NODE_TYPE_LABELS, NODE_TYPE_COLORS, RISK_CATEGORY_LABELS, RISK_CATEGORY_BG, RISK_CATEGORY_TEXT } from '../utils/helpers';
import { riskColors, nodeTypeIcons } from '../constants';
import type { Node as AppNode, Edge as AppEdge, Network, RiskCategory, NodeType } from '../types';
import { GraphView } from '../components/GraphView';

import 'reactflow/dist/style.css';

interface NetworkExplorerProps {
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
  };
}

function CustomNode({ data, selected }: CustomNodeProps) {
  const riskColor = riskColors[data.riskCategory] || riskColors.low;
  
  return (
    <div 
      className={cn(
        'node-card',
        `risk-${data.riskCategory}`,
        selected && 'ring-2 ring-primary ring-offset-2 ring-offset-card'
      )}
      style={{ borderLeft: `4px solid ${riskColor}` }}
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
        <span className={cn('risk-badge', RISK_CATEGORY_BG[data.riskCategory], RISK_CATEGORY_TEXT[data.riskCategory])}>
          {RISK_CATEGORY_LABELS[data.riskCategory]}
        </span>
      </div>
      
      {data.ipAddress && (
        <p className="text-xs text-muted-foreground font-mono mb-2">{data.ipAddress}</p>
      )}
      
      <div className="flex items-center justify-between pt-2 border-t border-border/50">
        <span className="text-xs text-muted-foreground">Risk: {data.riskScore.toFixed(1)}</span>
        <Info className="w-3 h-3 text-muted-foreground hover:text-foreground cursor-pointer" />
      </div>
    </div>
  );
}

interface CustomEdgeProps extends EdgeProps {
  animated?: boolean;
  d?: string;
}

function CustomEdge({ animated, d, ...props }: CustomEdgeProps) {
  return (
    <>
      <path
        {...props}
        strokeWidth={animated ? 2 : 1.5}
        stroke={animated ? 'hsl(var(--primary))' : 'hsl(var(--muted-foreground)/0.5)'}
        strokeDasharray={animated ? '5 5' : 'none'}
      />
      {animated && d && (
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

export default function NetworkExplorerPage({ networkId: _networkId, network }: NetworkExplorerProps) {
  const [nodes, setNodes, onNodesChange] = useNodesState([]);
  const [edges, setEdges, onEdgesChange] = useEdgesState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedNode, setSelectedNode] = useState<AppNode | null>(null);
  const [filterRisk, setFilterRisk] = useState<RiskCategory | 'all'>('all');
  const [filterType, setFilterType] = useState<NodeType | 'all'>('all');
  const [showHighRiskOnly, setShowHighRiskOnly] = useState(false);
  const reactFlowWrapper = useRef<HTMLDivElement | null>(null);
  const reactFlowInstance = useRef<ReactFlowInstance<Node, Edge> | null>(null);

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
        style: { strokeWidth: e.weight },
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

  const onConnect = useCallback((params: Connection) => {
    setEdges(eds => addEdge({ ...params, type: 'custom', animated: true }, eds));
  }, [setEdges]);

  const onNodeClick = useCallback((_event: React.MouseEvent, node: Node) => {
    const appNode = network?.nodes.find(n => n.id === node.id);
    if (appNode) {
      setSelectedNode(appNode);
    }
  }, [network]);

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

  const filteredNodes = nodes.filter(node => {
    if (searchQuery && !node.data.label.toLowerCase().includes(searchQuery.toLowerCase())) {
      return false;
    }
    if (filterRisk !== 'all' && node.data.riskCategory !== filterRisk) {
      return false;
    }
    if (filterType !== 'all' && node.data.type !== filterType) {
      return false;
    }
    if (showHighRiskOnly && !['high', 'critical'].includes(node.data.riskCategory)) {
      return false;
    }
    return true;
  });

  const graphContent = isLoading ? (
    <div className="absolute inset-0 flex items-center justify-center bg-card/50">
      <div className="animate-spin rounded-full border-4 border-primary border-t-transparent w-8 h-8" />
    </div>
  ) : (
    <GraphView
      reactFlowWrapper={reactFlowWrapper}
      onReactFlowInit={(instance) => { reactFlowInstance.current = instance; }}
      filteredNodes={filteredNodes}
      edges={edges}
      onNodesChange={onNodesChange}
      onEdgesChange={onEdgesChange}
      onConnect={onConnect}
      onNodeClick={onNodeClick}
      nodeTypes={nodeTypes}
      edgeTypes={edgeTypes}
      riskColors={riskColors}
    />
  );

  return (
    <div className="h-[calc(100vh-10rem)] flex flex-col bg-card border border-border rounded-xl overflow-hidden">
      {/* Toolbar */}
      <div className="p-3 border-b border-border flex flex-wrap gap-3 items-center">
        <div className="relative flex-1 max-w-xs">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <input
            type="text"
            placeholder="Search nodes..."
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            className="w-full pl-10 pr-4 py-2 bg-background border border-border rounded-lg text-sm focus:ring-2 focus:ring-primary focus:border-transparent"
          />
        </div>

        <div className="flex items-center gap-2">
          <select
            value={filterRisk}
            onChange={e => setFilterRisk(e.target.value as RiskCategory | 'all')}
            className="px-3 py-2 bg-background border border-border rounded-lg text-sm focus:ring-2 focus:ring-primary focus:border-transparent"
          >
            <option value="all">All Risks</option>
            <option value="critical">Critical</option>
            <option value="high">High</option>
            <option value="medium">Medium</option>
            <option value="low">Low</option>
          </select>

          <select
            value={filterType}
            onChange={e => setFilterType(e.target.value as NodeType | 'all')}
            className="px-3 py-2 bg-background border border-border rounded-lg text-sm focus:ring-2 focus:ring-primary focus:border-transparent"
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
              onChange={e => setShowHighRiskOnly(e.target.checked)}
              className="w-4 h-4 text-primary border-border rounded focus:ring-primary"
            />
            High Risk Only
          </label>
        </div>

        <div className="flex items-center gap-2 ml-auto">
          <button onClick={fitView} className="p-2 hover:bg-accent rounded-lg transition-colors" title="Fit View">
            <Maximize2 className="w-4 h-4" />
          </button>
          <button onClick={resetLayout} className="p-2 hover:bg-accent rounded-lg transition-colors" title="Reset Layout">
            <RotateCcw className="w-4 h-4" />
          </button>
          <button onClick={loadNetwork} className="p-2 hover:bg-accent rounded-lg transition-colors" title="Reload">
            <RotateCcw className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Graph */}
      <div className="flex-1 relative">
        {graphContent}
      </div>

      {/* Selected Node Panel */}
      {selectedNode && (
        <Panel position="bottom-right" className="w-80">
          <div className="p-4">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-semibold">Node Details</h3>
              <button onClick={() => setSelectedNode(null)} className="p-1 hover:bg-accent rounded">
                <Minimize2 className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-4">
              <div className="flex items-center gap-3">
                <div className={cn('p-2 rounded', NODE_TYPE_COLORS[selectedNode.node_type] + '/10')}>
                  {nodeTypeIcons[selectedNode.node_type]}
                </div>
                <div>
                  <p className="font-semibold">{selectedNode.name}</p>
                  <p className="text-sm text-muted-foreground">{NODE_TYPE_LABELS[selectedNode.node_type]}</p>
                </div>
              </div>

              {selectedNode.ip_address && (
                <p className="text-sm text-muted-foreground font-mono">{selectedNode.ip_address}</p>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div className={cn('p-2 rounded', RISK_CATEGORY_BG[selectedNode.risk_category as RiskCategory], RISK_CATEGORY_TEXT[selectedNode.risk_category as RiskCategory])}>
                  <p className="text-xs font-medium">Risk Level</p>
                  <p className="font-semibold">{RISK_CATEGORY_LABELS[selectedNode.risk_category as RiskCategory]}</p>
                </div>
                <div className="p-2 rounded bg-muted/50">
                  <p className="text-xs font-medium text-muted-foreground">Risk Score</p>
                  <p className="font-semibold">{selectedNode.risk_score.toFixed(1)}/100</p>
                </div>
              </div>

              {selectedNode.ip_address && (
                <p className="text-sm text-muted-foreground font-mono">{selectedNode.ip_address}</p>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div className="p-2 rounded bg-muted/50">
                  <p className="text-xs font-medium text-muted-foreground">Criticality</p>
                  <p className="font-semibold">{selectedNode.criticality}/100</p>
                </div>
                <div className="p-2 rounded bg-muted/50">
                  <p className="text-xs font-medium text-muted-foreground">Vulnerability Severity</p>
                  <p className="font-semibold">{selectedNode.vulnerability_severity}/100</p>
                </div>
              </div>

              <div className="p-2 rounded bg-muted/50">
                <p className="text-xs font-medium text-muted-foreground">Connections</p>
                <p className="font-semibold">{selectedNode.connected_node_ids.length}</p>
              </div>

              <div className="pt-2 border-t border-border">
                <h4 className="font-medium mb-2">Centrality Metrics</h4>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div className="p-2 rounded bg-muted/50">
                    <p className="text-muted-foreground">Degree</p>
                    <p className="font-mono">{selectedNode.centrality_scores.degree?.toFixed(3) || '0'}</p>
                  </div>
                  <div className="p-2 rounded bg-muted/50">
                    <p className="text-muted-foreground">Betweenness</p>
                    <p className="font-mono">{selectedNode.centrality_scores.betweenness?.toFixed(3) || '0'}</p>
                  </div>
                  <div className="p-2 rounded bg-muted/50">
                    <p className="text-muted-foreground">Closeness</p>
                    <p className="font-mono">{selectedNode.centrality_scores.closeness?.toFixed(3) || '0'}</p>
                  </div>
                  <div className="p-2 rounded bg-muted/50">
                    <p className="text-muted-foreground">Eigenvector</p>
                    <p className="font-mono">{selectedNode.centrality_scores.eigenvector?.toFixed(3) || '0'}</p>
                  </div>
                </div>
              </div>

              <div className="pt-2 border-t border-border">
                <button 
                  className="w-full py-2 px-3 bg-primary text-primary-foreground rounded-lg hover:bg-primary/90 transition-colors text-sm font-medium"
                  onClick={() => {
                    // Navigate to AI page with this node context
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
        </Panel>
      )}
    </div>
  );
}