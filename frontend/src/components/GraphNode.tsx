import { memo } from 'react';
import { Handle, Position, type NodeProps } from 'reactflow';
import { cn, NODE_TYPE_LABELS, NODE_TYPE_COLORS, RISK_CATEGORY_LABELS } from '../utils/helpers';
import { riskColors, nodeTypeIcons } from '../constants';
import type { NodeType, RiskCategory } from '../types';

export interface EntityNodeData {
  label: string;
  type: NodeType;
  riskCategory: RiskCategory;
  riskScore: number;
  ipAddress?: string;
  isEntry?: boolean;
  isTarget?: boolean;
  isOnPath?: boolean;
  isIntermediateCritical?: boolean;
  pathColor?: string;
  pathIndices?: number[];
  isDimmed?: boolean;
}

interface EntityNodeProps extends NodeProps {
  data: EntityNodeData;
}

export const EntityNode = memo(function EntityNode({ data, selected }: EntityNodeProps) {
  const riskColor = riskColors[data.riskCategory] || riskColors.low;
  const pathColor = data.pathColor;
  const highlighted = Boolean(data.isOnPath && pathColor);

  return (
    <div
      className={cn(
        'node-card !p-3 !w-full !h-full flex flex-col justify-between !min-w-0 !max-w-none',
        `risk-${data.riskCategory}`,
        selected && 'ring-2 ring-primary ring-offset-2 ring-offset-background',
      )}
      style={{
        borderLeft: `4px solid ${riskColor}`,
        borderColor: highlighted ? pathColor : undefined,
        opacity: data.isDimmed ? 0.22 : 1,
        boxShadow: highlighted && pathColor ? `0 0 0 1.5px ${pathColor}, 0 0 18px -6px ${pathColor}` : undefined,
        transition: 'opacity 0.2s ease, box-shadow 0.2s ease, border-color 0.2s ease',
        filter: data.isDimmed ? 'saturate(0.4)' : undefined,
      }}
    >
      <Handle type="target" position={Position.Left} className="graph-handle" />
      <div className="flex items-start gap-2 min-w-0">
        <div className={cn('p-1.5 rounded shrink-0', NODE_TYPE_COLORS[data.type] + '/15')}>
          {nodeTypeIcons[data.type]}
        </div>
        <div className="min-w-0 flex-1">
          <p className="font-semibold text-sm leading-tight truncate" title={data.label}>
            {data.label}
          </p>
          <p className="text-[11px] text-muted-foreground truncate">
            {NODE_TYPE_LABELS[data.type]}
            {data.ipAddress ? ` · ${data.ipAddress}` : ''}
          </p>
        </div>
        <span
          className="risk-badge shrink-0 !px-1.5 !py-0.5"
          style={{ backgroundColor: `${riskColor}22`, color: riskColor }}
        >
          {RISK_CATEGORY_LABELS[data.riskCategory]}
        </span>
      </div>

      <div className="flex items-center justify-between gap-2 pt-2 mt-2 border-t border-border/60 text-[11px]">
        <span className="text-muted-foreground whitespace-nowrap">
          Risk <span className="font-mono font-semibold text-foreground">{data.riskScore.toFixed(1)}</span>
        </span>
        <div className="flex items-center gap-1 min-w-0">
          {data.isEntry && (
            <span className="px-1.5 py-0.5 rounded bg-cyan-500/20 text-cyan-300 font-semibold">ENTRY</span>
          )}
          {data.isTarget && (
            <span className="px-1.5 py-0.5 rounded bg-red-500/20 text-red-300 font-semibold">TARGET</span>
          )}
          {data.isIntermediateCritical && !data.isEntry && !data.isTarget && (
            <span
              className="px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 font-semibold"
              title="Critical intermediate node on the selected path"
            >
              CRITICAL HOP
            </span>
          )}
          {!data.isEntry && !data.isTarget && !data.isIntermediateCritical &&
            data.pathIndices && data.pathIndices.length > 0 && (
              <span
                className="px-1.5 py-0.5 rounded font-mono whitespace-nowrap"
                style={{
                  backgroundColor: `${pathColor ?? '#f59e0b'}22`,
                  color: pathColor ?? '#f59e0b',
                }}
              >
                {data.pathIndices.map((i) => `#${i + 1}`).join(' ')}
              </span>
            )}
        </div>
      </div>
      <Handle type="source" position={Position.Right} className="graph-handle" />
    </div>
  );
});
