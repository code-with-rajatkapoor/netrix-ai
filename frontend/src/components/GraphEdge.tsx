import { memo } from 'react';
import { BaseEdge, getBezierPath, type EdgeProps } from 'reactflow';

export interface EntityEdgeData {
  connectionType?: string;
  trustLevel?: number;
  weight?: number;
  color?: string;
  strokeWidth?: number;
  highlighted?: boolean;
  dimmed?: boolean;
  animated?: boolean;
}

export const EntityEdge = memo(function EntityEdge({
  id,
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  markerEnd,
  data,
}: EdgeProps) {
  const edgeData = (data ?? {}) as EntityEdgeData;
  const [path] = getBezierPath({
    sourceX,
    sourceY,
    sourcePosition,
    targetX,
    targetY,
    targetPosition,
    curvature: 0.25,
  });

  const color = edgeData.color ?? 'hsl(215 20% 65% / 0.55)';
  const width = edgeData.strokeWidth ?? 1.6;

  return (
    <>
      <BaseEdge
        id={id}
        path={path}
        markerEnd={markerEnd}
        style={{
          stroke: color,
          strokeWidth: width,
          opacity: edgeData.dimmed ? 0.14 : 0.95,
          transition: 'stroke 0.2s ease, stroke-width 0.2s ease, opacity 0.2s ease',
          strokeDasharray: edgeData.animated ? '6 4' : undefined,
        }}
      />
      {edgeData.highlighted && (
        <circle r="4" fill={color}>
          <animateMotion path={path} dur="1.6s" repeatCount="indefinite" />
        </circle>
      )}
    </>
  );
});
