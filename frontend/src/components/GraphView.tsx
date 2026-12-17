import React from 'react';
import ReactFlow, {
  Background,
  Controls,
  MiniMap,
  ReactFlowInstance,
  Node,
  Edge,
  OnNodesChange,
  OnEdgesChange,
  NodeTypes,
  EdgeTypes,
  NodeMouseHandler,
  EdgeMouseHandler,
} from 'reactflow';
import type { RiskCategory } from '../types';

interface GraphViewProps {
  reactFlowWrapper: React.RefObject<HTMLDivElement>;
  onReactFlowInit: (instance: ReactFlowInstance<Node, Edge>) => void;
  nodes: Node[];
  edges: Edge[];
  onNodesChange: OnNodesChange;
  onEdgesChange: OnEdgesChange;
  onNodeClick: NodeMouseHandler;
  onNodeDragStop?: NodeMouseHandler;
  onEdgeClick?: EdgeMouseHandler;
  onPaneClick?: (event: React.MouseEvent) => void;
  nodeTypes: NodeTypes;
  edgeTypes: EdgeTypes;
  riskColors: Record<RiskCategory, string>;
  showMiniMap?: boolean;
  children?: React.ReactNode;
}

export function GraphView({
  reactFlowWrapper,
  onReactFlowInit,
  nodes,
  edges,
  onNodesChange,
  onEdgesChange,
  onNodeClick,
  onNodeDragStop,
  onEdgeClick,
  onPaneClick,
  nodeTypes,
  edgeTypes,
  riskColors,
  showMiniMap = true,
  children,
}: GraphViewProps) {
  return (
    <div ref={reactFlowWrapper} className="w-full h-full">
      <ReactFlow
        nodes={nodes}
        edges={edges}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        onNodeClick={onNodeClick}
        onNodeDragStop={onNodeDragStop}
        onEdgeClick={onEdgeClick}
        onPaneClick={onPaneClick}
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        fitView={false}
        minZoom={0.15}
        maxZoom={2.2}
        zoomOnDoubleClick={false}
        nodesConnectable={false}
        deleteKeyCode={null}
        attributionPosition="bottom-left"
        onInit={onReactFlowInit}
      >
        <Background color="hsl(var(--muted-foreground) / 0.18)" gap={18} size={1} />
        <Controls position="top-right" showInteractive={false} />
        {showMiniMap && (
          <MiniMap
            position="bottom-right"
            pannable
            zoomable
            nodeColor={(node) => riskColors[node.data?.riskCategory as RiskCategory] || '#64748b'}
            maskColor="hsl(var(--background) / 0.7)"
            style={{ background: 'hsl(var(--card))', border: '1px solid hsl(var(--border))' }}
          />
        )}
        {children}
      </ReactFlow>
    </div>
  );
}
