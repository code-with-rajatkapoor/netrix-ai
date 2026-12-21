import React, { useState, useEffect } from 'react';
import { 
  Search, 
  Target, 
  Play, 
  RotateCcw, 
  Shield,
  AlertTriangle,
  ArrowRight,
  ChevronDown,
  ChevronUp,
  Copy,
  Check,
  Info,
  Zap,
  X,
} from 'lucide-react';
import { networkApi } from '../api/client';
import { cn, formatRiskScore, RISK_CATEGORY_LABELS, RISK_CATEGORY_BG, RISK_CATEGORY_TEXT, RISK_CATEGORY_COLORS } from '../utils/helpers';
import type { AttackPathResponse, AttackPath, Node, Network, SimulationControl } from '../types';

interface AttackPathSimulatorProps {
  networkId: string;
  network: Network | null;
}

const CONTROL_TYPES = [
  { value: 'isolate_node', label: 'Isolate Node', description: 'Remove all connections to/from this node' },
  { value: 'reduce_permissions', label: 'Reduce Permissions', description: 'Lower privilege exposure and trust levels' },
  { value: 'restrict_connection', label: 'Restrict Connection', description: 'Remove a specific connection' },
  { value: 'add_firewall', label: 'Add Firewall', description: 'Add firewall boundary on a connection' },
  { value: 'strengthen_config', label: 'Strengthen Config', description: 'Harden node security configuration' },
];

export default function AttackPathSimulatorPage({ networkId, network }: AttackPathSimulatorProps) {
  const [entryNode, setEntryNode] = useState<string>('');
  const [targetNode, setTargetNode] = useState<string>('');
  const [maxPaths, setMaxPaths] = useState(5);
  const [paths, setPaths] = useState<AttackPath[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [assumptions, setAssumptions] = useState<string[]>([]);
  const [recommendations, setRecommendations] = useState<string[]>([]);
  const [expandedPaths, setExpandedPaths] = useState<Set<number>>(new Set());
  
  // Simulation state
  const [simulationControls, setSimulationControls] = useState<SimulationControl[]>([]);
  const [comparisonResult, setComparisonResult] = useState<any>(null);
  const [isSimulating, setIsSimulating] = useState(false);
  const [activeTab, setActiveTab] = useState<'analyze' | 'simulate'>('analyze');

  // Simulation target selection state
  const [simNodeTarget, setSimNodeTarget] = useState<string>('');
  const [simEdgeTarget, setSimEdgeTarget] = useState<string>('');

  // In-app error banner state (replaces browser alert())
  const [error, setError] = useState<string | null>(null);

  const availableNodes = network?.nodes || [];
  const entryOptions = availableNodes.map(n => ({ value: n.id, label: `${n.name} (${n.node_type})` }));
  const targetOptions = availableNodes.map(n => ({ value: n.id, label: `${n.name} (${n.node_type})` }));

  const runAnalysis = async () => {
    setError(null);
    if (!entryNode || !targetNode) return;
    if (entryNode === targetNode) {
      setError('Entry and target nodes must be different.');
      return;
    }

    setIsLoading(true);
    try {
      const response = await networkApi.analyzeAttackPath({
        entry_node_id: entryNode,
        target_node_id: targetNode,
        max_paths: maxPaths,
      }, networkId);
      
      setPaths(response.data.paths);
      setAssumptions(response.data.assumptions);
      setRecommendations(response.data.defensive_recommendations);
    } catch (err) {
      console.error('Attack path analysis failed:', err);
      setError('Failed to analyze attack paths. Please try again.');
    } finally {
      setIsLoading(false);
    }
  };

  const runSimulation = async () => {
    setError(null);
    if (simulationControls.length === 0) return;
    
    setIsSimulating(true);
    try {
      const response = await networkApi.compareSimulation(networkId, simulationControls);
      setComparisonResult(response.data);
    } catch (err) {
      console.error('Simulation failed:', err);
      setError('Failed to run simulation. Please try again.');
    } finally {
      setIsSimulating(false);
    }
  };

  const addControl = (controlType: string, nodeId?: string, edgeId?: string) => {
    setError(null);
    // For controls that need a target, require selection first
    const needsNodeTarget = ['isolate_node', 'reduce_permissions', 'strengthen_config'].includes(controlType);
    const needsEdgeTarget = ['restrict_connection', 'add_firewall'].includes(controlType);
    
    if (needsNodeTarget && !nodeId) {
      setError(`Please select a target node first for "${CONTROL_TYPES.find(c => c.value === controlType)?.label || controlType}".`);
      return;
    }
    if (needsEdgeTarget && !edgeId) {
      setError(`Please select a target edge first for "${CONTROL_TYPES.find(c => c.value === controlType)?.label || controlType}".`);
      return;
    }
    
    setSimulationControls(prev => [...prev, { 
      control_type: controlType, 
      target_node_id: nodeId, 
      target_edge_id: edgeId,
      parameters: {}
    }]);
  };

  const removeControl = (index: number) => {
    setSimulationControls(prev => prev.filter((_, i) => i !== index));
  };

  const togglePath = (index: number) => {
    setExpandedPaths(prev => {
      const next = new Set(prev);
      if (next.has(index)) next.delete(index);
      else next.add(index);
      return next;
    });
  };

  const copyPath = (path: AttackPath) => {
    const text = path.nodes.map(n => n.name).join(' → ');
    navigator.clipboard.writeText(text);
  };

  return (
    <div className="h-[calc(100vh-10rem)] flex flex-col bg-card border border-border rounded-xl overflow-hidden">
      {/* Tabs */}
      <div className="border-b border-border">
        <nav className="flex gap-1 p-1" role="tablist">
          <button
            role="tab"
            aria-selected={activeTab === 'analyze'}
            onClick={() => setActiveTab('analyze')}
            className={cn(
              'px-4 py-2 rounded-lg text-sm font-medium transition-colors',
              activeTab === 'analyze' ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground'
            )}
          >
            <Target className="w-4 h-4 mr-2 inline" />
            Analyze Paths
          </button>
          <button
            role="tab"
            aria-selected={activeTab === 'simulate'}
            onClick={() => setActiveTab('simulate')}
            className={cn(
              'px-4 py-2 rounded-lg text-sm font-medium transition-colors',
              activeTab === 'simulate' ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground'
            )}
          >
            <Shield className="w-4 h-4 mr-2 inline" />
            Simulate Defenses
          </button>
        </nav>
      </div>

      {error && (
        <div className="flex items-center justify-between gap-2 px-4 py-2 bg-red-50 dark:bg-red-900/20 border-b border-red-200 dark:border-red-800" role="alert">
          <span className="text-sm text-red-700 dark:text-red-300 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 flex-shrink-0" />
            {error}
          </span>
          <button
            onClick={() => setError(null)}
            className="p-1 text-red-500 hover:text-red-700 dark:hover:text-red-300 rounded hover:bg-red-100 dark:hover:bg-red-900/40"
            aria-label="Dismiss error"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {activeTab === 'analyze' && (
        <div className="flex-1 flex flex-col overflow-hidden">
          {/* Input Panel */}
          <div className="p-4 border-b border-border bg-muted/30">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-4">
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
              
              <div className="flex items-center justify-center">
                <ArrowRight className="w-6 h-6 text-muted-foreground" />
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
            </div>

            <div className="flex items-center gap-4">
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
                disabled={isLoading || !entryNode || !targetNode}
                className="ml-auto px-6 py-2 bg-primary text-primary-foreground rounded-lg font-medium hover:bg-primary/90 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
              >
                {isLoading ? (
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
            </div>
          </div>

          {/* Results */}
          <div className="flex-1 overflow-y-auto p-4">
            {paths.length === 0 && !isLoading && entryNode && targetNode ? (
              <div className="flex flex-col items-center justify-center h-full text-center text-muted-foreground">
                <AlertTriangle className="w-16 h-16 mb-4 opacity-50" />
                <p className="text-lg font-medium">No Attack Paths Found</p>
                <p className="text-sm">The selected nodes appear to be well-segmented</p>
              </div>
            ) : paths.length === 0 && !isLoading ? (
              <div className="flex flex-col items-center justify-center h-full text-center text-muted-foreground">
                <Target className="w-16 h-16 mb-4 opacity-50" />
                <p className="text-lg font-medium">Select Entry & Target Nodes</p>
                <p className="text-sm">Choose a hypothetical compromised node and a critical asset to analyze</p>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="font-semibold">Found {paths.length} Potential Path(s)</h3>
                  <div className="text-sm text-muted-foreground">
                    Sorted by cost (lower = more concerning)
                  </div>
                </div>

                <div className="space-y-3">
                  {paths.map((path, index) => (
                    <PathCard
                      key={index}
                      path={path}
                      index={index}
                      isExpanded={expandedPaths.has(index)}
                      onToggle={() => togglePath(index)}
                      onCopy={() => copyPath(path)}
                    />
                  ))}
                </div>

                {/* Assumptions */}
                {assumptions.length > 0 && (
                  <div className="mt-6 p-4 bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 rounded-lg">
                    <h4 className="font-medium text-amber-800 dark:text-amber-200 flex items-center gap-2 mb-2">
                      <Info className="w-4 h-4" />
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
                  <div className="mt-4 p-4 bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800 rounded-lg">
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
            )}
          </div>
        </div>
      )}

      {activeTab === 'simulate' && (
        <div className="flex-1 flex flex-col overflow-hidden">
          {/* Controls Panel */}
          <div className="p-4 border-b border-border bg-muted/30">
            <h3 className="font-semibold mb-3">Defensive Controls</h3>
            
            {/* Target Selectors */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mb-4">
              <div>
                <label className="block text-sm font-medium mb-1">Target Node (for isolate, reduce perms, strengthen)</label>
                <select
                  value={simNodeTarget}
                  onChange={e => setSimNodeTarget(e.target.value)}
                  className="w-full px-3 py-2 bg-background border border-border rounded-lg text-sm focus:ring-2 focus:ring-primary focus:border-transparent"
                >
                  <option value="">Select node...</option>
                  {availableNodes.map(n => (
                    <option key={n.id} value={n.id}>{n.name} ({n.node_type})</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">Target Edge (for restrict, firewall)</label>
                <select
                  value={simEdgeTarget}
                  onChange={e => setSimEdgeTarget(e.target.value)}
                  className="w-full px-3 py-2 bg-background border border-border rounded-lg text-sm focus:ring-2 focus:ring-primary focus:border-transparent"
                >
                  <option value="">Select edge...</option>
                  {network?.edges.map(e => (
                    <option key={e.id} value={e.id}>
                      {e.source_id.slice(0,8)} → {e.target_id.slice(0,8)} ({e.connection_type})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mb-4">
              {CONTROL_TYPES.map(control => (
                <button
                  key={control.value}
                  onClick={() => addControl(
                    control.value,
                    ['isolate_node', 'reduce_permissions', 'strengthen_config'].includes(control.value) ? simNodeTarget : undefined,
                    ['restrict_connection', 'add_firewall'].includes(control.value) ? simEdgeTarget : undefined
                  )}
                  className="p-3 border border-border rounded-lg hover:bg-accent transition-colors text-left"
                >
                  <div className="font-medium">{control.label}</div>
                  <div className="text-xs text-muted-foreground">{control.description}</div>
                </button>
              ))}
            </div>

            {simulationControls.length > 0 && (
              <div className="border-t border-border pt-4">
                <h4 className="font-medium mb-2">Applied Controls ({simulationControls.length})</h4>
                <div className="space-y-2 max-h-40 overflow-y-auto">
                  {simulationControls.map((control, index) => (
                    <div key={index} className="flex items-center justify-between p-2 bg-background border border-border rounded">
                      <span className="text-sm">{CONTROL_TYPES.find(c => c.value === control.control_type)?.label || control.control_type}</span>
                      <button
                        onClick={() => removeControl(index)}
                        className="p-1 hover:bg-accent rounded text-muted-foreground hover:text-foreground"
                      >
                        <RotateCcw className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
                <button
                  onClick={runSimulation}
                  disabled={isSimulating}
                  className="mt-3 w-full px-4 py-2 bg-green-600 text-white rounded-lg font-medium hover:bg-green-700 transition-colors disabled:opacity-50 flex items-center justify-center gap-2"
                >
                  {isSimulating ? (
                    <>
                      <svg className="animate-spin h-4 w-4" viewBox="0 0 24 24">
                        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
                        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                      </svg>
                      Running Simulation...
                    </>
                  ) : (
                    <>
                      <Zap className="w-4 h-4" />
                      Run Simulation & Compare
                    </>
                  )}
                </button>
              </div>
            )}
          </div>

          {/* Comparison Results */}
          <div className="flex-1 overflow-y-auto p-4">
            {comparisonResult ? (
              <ComparisonResults comparison={comparisonResult} />
            ) : (
              <div className="flex flex-col items-center justify-center h-full text-center text-muted-foreground">
                <Shield className="w-16 h-16 mb-4 opacity-50" />
                <p className="text-lg font-medium">Configure Defensive Controls</p>
                <p className="text-sm">Add controls above and run simulation to see before/after comparison</p>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

interface PathCardProps {
  path: AttackPath;
  index: number;
  isExpanded: boolean;
  onToggle: () => void;
  onCopy: () => void;
}

function PathCard({ path, index, isExpanded, onToggle, onCopy }: PathCardProps) {
  const avgRisk = path.risk_score;
  const riskCategory = avgRisk >= 75 ? 'critical' : avgRisk >= 50 ? 'high' : avgRisk >= 25 ? 'medium' : 'low';
  
  return (
    <div className={cn('border border-border rounded-lg overflow-hidden', isExpanded && 'ring-2 ring-primary')}>
      <div 
        className="p-3 flex items-center justify-between cursor-pointer hover:bg-muted/50 transition-colors"
        onClick={onToggle}
      >
        <div className="flex items-center gap-3">
          <span className={cn('px-2 py-1 rounded text-xs font-mono bg-muted', 'text-muted-foreground')}>
            Path #{index + 1}
          </span>
          <span className={cn('risk-badge', RISK_CATEGORY_BG[riskCategory], RISK_CATEGORY_TEXT[riskCategory])}>
            {RISK_CATEGORY_LABELS[riskCategory]} Risk
          </span>
          <span className="text-sm text-muted-foreground">
            Cost: {path.cost.toFixed(1)} • Length: {path.length} hops • Avg Risk: {path.risk_score.toFixed(1)}
          </span>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={e => { e.stopPropagation(); onCopy(); }} className="p-1.5 hover:bg-accent rounded" title="Copy path">
            <Copy className="w-4 h-4" />
          </button>
          <ChevronDown className={cn('w-4 h-4 text-muted-foreground transition-transform', isExpanded && 'rotate-180')} />
        </div>
      </div>

      {isExpanded && (
        <div className="px-3 pb-3 border-t border-border">
          <div className="space-y-2 mt-3">
            {path.nodes.map((node, nodeIndex) => (
              <div key={nodeIndex} className="flex items-center gap-3 p-2 bg-muted/30 rounded">
                <span className="w-6 h-6 flex items-center justify-center text-xs font-mono text-muted-foreground">
                  {nodeIndex + 1}
                </span>
                <div className="flex-1 min-w-0">
                  <p className="font-medium truncate">{node.name}</p>
                  <p className="text-xs text-muted-foreground">{node.type}</p>
                </div>
                <span className={cn('risk-badge text-xs', RISK_CATEGORY_BG[node.risk_category], RISK_CATEGORY_TEXT[node.risk_category])}>
                  {RISK_CATEGORY_LABELS[node.risk_category]}
                </span>
                <span className="text-xs text-muted-foreground font-mono">
                  {node.risk_score.toFixed(1)}
                </span>
              </div>
            ))}

            {path.edges.length > 0 && (
              <div className="mt-3 pt-3 border-t border-border">
                <h5 className="text-xs font-medium text-muted-foreground mb-2 uppercase tracking-wide">Connections</h5>
                <div className="space-y-1">
                  {path.edges.map((edge, edgeIndex) => (
                    <div key={edgeIndex} className="text-xs text-muted-foreground font-mono flex items-center gap-2">
                      <span className="px-1.5 py-0.5 bg-muted rounded">{edge.connection_type}</span>
                      <span>Trust: {edge.trust_level}</span>
                      <span>Weight: {edge.weight}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

interface ComparisonResultsProps {
  comparison: any;
}

function ComparisonResults({ comparison }: ComparisonResultsProps) {
  const { before, after, improvement } = comparison;
  const riskReduction = improvement.risk_reduction_percent;

  return (
    <div className="space-y-6">
      <div className="p-4 bg-green-50 dark:bg-green-900/20 border border-green-200 dark:border-green-800 rounded-lg">
        <h3 className="font-semibold text-green-800 dark:text-green-200 flex items-center gap-2 mb-3">
          <Check className="w-5 h-5" />
          Simulation Complete - Risk Reduced by {riskReduction.toFixed(1)}%
        </h3>
        <p className="text-sm text-green-700 dark:text-green-300">
          The applied defensive controls successfully reduced the overall network risk exposure.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <MetricComparison
          label="Overall Risk Score"
          before={before.overall_risk_score}
          after={after.overall_risk_score}
          unit=""
          lowerIsBetter
        />
        <MetricComparison
          label="Critical Risk Nodes"
          before={before.critical_risk_nodes}
          after={after.critical_risk_nodes}
          unit=""
          lowerIsBetter
        />
        <MetricComparison
          label="High Risk Nodes"
          before={before.high_risk_nodes}
          after={after.high_risk_nodes}
          unit=""
          lowerIsBetter
        />
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <MetricComparison
          label="Total Connections"
          before={before.total_edges}
          after={after.total_edges}
          unit=""
          lowerIsBetter
        />
        <MetricComparison
          label="Average Node Risk"
          before={before.average_risk_score}
          after={after.average_risk_score}
          unit=""
          lowerIsBetter
        />
      </div>

      <div className="p-4 bg-muted/30 rounded-lg">
        <h4 className="font-medium mb-3">Detailed Changes</h4>
        <ul className="text-sm space-y-1">
          <li className="flex items-center gap-2 text-green-700 dark:text-green-300">
            <Check className="w-4 h-4 flex-shrink-0" />
            Risk score reduced by {improvement.risk_reduction.toFixed(2)} points ({riskReduction.toFixed(1)}%)
          </li>
          {improvement.critical_nodes_removed > 0 && (
            <li className="flex items-center gap-2 text-green-700 dark:text-green-300">
              <Check className="w-4 h-4 flex-shrink-0" />
              {improvement.critical_nodes_removed} critical-risk node(s) eliminated
            </li>
          )}
          {improvement.high_nodes_reduced > 0 && (
            <li className="flex items-center gap-2 text-green-700 dark:text-green-300">
              <Check className="w-4 h-4 flex-shrink-0" />
              {improvement.high_nodes_reduced} high-risk node(s) reduced
            </li>
          )}
          {improvement.edges_removed > 0 && (
            <li className="flex items-center gap-2 text-blue-700 dark:text-blue-300">
              <Info className="w-4 h-4 flex-shrink-0" />
              {improvement.edges_removed} connection(s) removed through isolation
            </li>
          )}
        </ul>
      </div>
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