import React, { useRef } from 'react';
import ReactFlow, { 
  Background, 
  Controls, 
  MiniMap,
  ReactFlowInstance,
  Node,
  Edge,
  OnNodesChange,
  OnEdgesChange,
  OnConnect,
  NodeTypes,
  EdgeTypes,
  Connection,
  NodeMouseHandler,
} from 'reactflow';
import { cn } from '../utils/helpers';
import { riskColors, RISK_CATEGORY_LABELS } from '../constants';
import type { Node as AppNode, Edge as AppEdge, RiskCategory, NodeType } from '../types';

interface GraphViewProps {
  reactFlowWrapper: React.RefObject<HTMLDivElement>;
  onReactFlowInit: (instance: ReactFlowInstance<Node, Edge>) => void;
  filteredNodes: Node[];
  edges: Edge[];
  onNodesChange: OnNodesChange;
  onEdgesChange: OnEdgesChange;
  onConnect: OnConnect;
  onNodeClick: NodeMouseHandler;
  nodeTypes: NodeTypes;
  edgeTypes: EdgeTypes;
  riskColors: Record<RiskCategory, string>;
}

export function GraphView({
  reactFlowWrapper,
  onReactFlowInit,
  filteredNodes,
  edges,
  onNodesChange,
  onEdgesChange,
  onConnect,
  onNodeClick,
  nodeTypes,
  edgeTypes,
  riskColors,
}: GraphViewProps) {
  return (
    <div ref={reactFlowWrapper} className="w-full h-full">
      <ReactFlow
        nodes={filteredNodes}
        edges={edges}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        onConnect={onConnect}
        onNodeClick={onNodeClick}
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
}