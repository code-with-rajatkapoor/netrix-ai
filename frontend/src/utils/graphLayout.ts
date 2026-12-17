import { Position, type Edge, type Node } from 'reactflow';

/** Bounding box used by the layout algorithm for every graph node card. */
export const GRAPH_NODE_WIDTH = 224;
export const GRAPH_NODE_HEIGHT = 116;

/** Distinct colors for attack paths (index 0..n). */
export const PATH_COLORS = [
  '#f43f5e',
  '#f59e0b',
  '#38bdf8',
  '#a78bfa',
  '#34d399',
  '#fb7185',
  '#e879f9',
  '#2dd4bf',
];

export function pathColor(index: number): string {
  return PATH_COLORS[index % PATH_COLORS.length];
}

export interface LayoutOptions {
  /** Direction of network flow. RIGHT (default) = layers flow left to right. */
  direction?: 'RIGHT' | 'DOWN';
  /** Vertical gap between node boxes inside a column. */
  nodesep?: number;
  /** Horizontal gap between columns (layers). */
  ranksep?: number;
}

const MARGIN = 24;

function withLayoutBox(node: Node, position: { x: number; y: number }, direction: 'RIGHT' | 'DOWN'): Node {
  const horizontal = direction === 'RIGHT';
  return {
    ...node,
    width: GRAPH_NODE_WIDTH,
    height: GRAPH_NODE_HEIGHT,
    position: {
      x: Math.round(position.x),
      y: Math.round(position.y),
    },
    sourcePosition: horizontal ? Position.Right : Position.Bottom,
    targetPosition: horizontal ? Position.Left : Position.Top,
  };
}

/**
 * Layered graph layout with automatic column wrapping.
 *
 * 1. Nodes are assigned to layers by edge direction (longest-path layering),
 *    so connected assets sit next to each other in flow order.
 * 2. Nodes inside a layer are ordered by the barycenter of their neighbours
 *    in the previous layer to reduce edge crossings.
 * 3. Tall layers are wrapped into extra columns, and every node gets its own
 *    grid cell with fixed spacing. This guarantees that node boxes never
 *    overlap, keeps the layout roughly landscape for desktop viewports, and
 *    recomputes whenever the network data changes.
 */
export async function applyAutoLayout(
  nodes: Node[],
  edges: Edge[],
  options: LayoutOptions = {},
): Promise<Node[]> {
  if (nodes.length === 0) return [];

  const direction = options.direction ?? 'RIGHT';
  const rowGap = options.nodesep ?? 40;
  const colGap = options.ranksep ?? 72;

  const nodeIds = new Set(nodes.map((node) => node.id));
  const order = new Map(nodes.map((node, index) => [node.id, index]));

  const outgoing = new Map<string, string[]>();
  const incoming = new Map<string, string[]>();
  nodes.forEach((node) => {
    outgoing.set(node.id, []);
    incoming.set(node.id, []);
  });

  edges.forEach((edge) => {
    if (!nodeIds.has(edge.source) || !nodeIds.has(edge.target) || edge.source === edge.target) return;
    outgoing.get(edge.source)?.push(edge.target);
    incoming.get(edge.target)?.push(edge.source);
  });

  // Longest-path layering. Relaxation is capped at node count so cycles in the
  // directed graph cannot loop forever.
  const layer = new Map<string, number>();
  nodes.forEach((node) => layer.set(node.id, 0));
  for (let pass = 0; pass < nodes.length; pass++) {
    let changed = false;
    edges.forEach((edge) => {
      if (!nodeIds.has(edge.source) || !nodeIds.has(edge.target) || edge.source === edge.target) return;
      const next = (layer.get(edge.source) ?? 0) + 1;
      if (next > (layer.get(edge.target) ?? 0) && next < nodes.length) {
        layer.set(edge.target, next);
        changed = true;
      }
    });
    if (!changed) break;
  }

  const maxLayer = Math.max(0, ...Array.from(layer.values()));
  const layers: string[][] = Array.from({ length: maxLayer + 1 }, () => []);
  nodes.forEach((node) => {
    layers[layer.get(node.id) ?? 0].push(node.id);
  });

  // Order nodes in each layer by the average position of their parents.
  const positionInLayer = new Map<string, number>();
  layers.forEach((layerNodes) => {
    layerNodes.sort((a, b) => {
      const parentsA = incoming.get(a) || [];
      const parentsB = incoming.get(b) || [];
      const center = (parents: string[]) => {
        const known = parents.filter((id) => positionInLayer.has(id));
        if (known.length === 0) return Number.MAX_SAFE_INTEGER;
        return known.reduce((sum, id) => sum + (positionInLayer.get(id) ?? 0), 0) / known.length;
      };
      const diff = center(parentsA) - center(parentsB);
      if (diff !== 0) return diff;
      return (order.get(a) ?? 0) - (order.get(b) ?? 0);
    });
    layerNodes.forEach((id, index) => positionInLayer.set(id, index));
  });

  // Wrap tall layers into multiple columns. Target a near-square node grid so
  // the graph uses wide and tall screenspaces well.
  const maxRows = Math.max(3, Math.ceil(Math.sqrt(nodes.length)));
  const columns: string[][] = [];
  layers.forEach((layerNodes) => {
    for (let start = 0; start < layerNodes.length; start += maxRows) {
      columns.push(layerNodes.slice(start, start + maxRows));
    }
  });

  const tallestColumn = Math.max(1, ...columns.map((column) => column.length));
  const totalHeight = tallestColumn * GRAPH_NODE_HEIGHT + (tallestColumn - 1) * rowGap;

  const positions = new Map<string, { x: number; y: number }>();
  columns.forEach((column, colIndex) => {
    const columnHeight = column.length * GRAPH_NODE_HEIGHT + Math.max(0, column.length - 1) * rowGap;
    const yOffset = (totalHeight - columnHeight) / 2;
    column.forEach((id, rowIndex) => {
      if (direction === 'RIGHT') {
        positions.set(id, {
          x: MARGIN + colIndex * (GRAPH_NODE_WIDTH + colGap),
          y: MARGIN + yOffset + rowIndex * (GRAPH_NODE_HEIGHT + rowGap),
        });
      } else {
        positions.set(id, {
          x: MARGIN + yOffset + rowIndex * (GRAPH_NODE_WIDTH + rowGap),
          y: MARGIN + colIndex * (GRAPH_NODE_HEIGHT + colGap),
        });
      }
    });
  });

  return nodes.map((node) => {
    const position = positions.get(node.id);
    return position ? withLayoutBox(node, position, direction) : node;
  });
}

/** Re-apply manually dragged positions on top of a fresh layout. */
export function applyManualPositions(
  nodes: Node[],
  manualPositions: Map<string, { x: number; y: number }>,
): Node[] {
  if (manualPositions.size === 0) return nodes;
  return nodes.map((node) => {
    const manual = manualPositions.get(node.id);
    return manual ? { ...node, position: { ...manual } } : node;
  });
}
