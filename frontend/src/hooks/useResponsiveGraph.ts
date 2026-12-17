import { useEffect, useRef } from 'react';
import type { Edge, Node, ReactFlowInstance } from 'reactflow';

export interface FitViewOptions {
  padding?: number;
  duration?: number;
  maxZoom?: number;
}

/** Fit the graph inside the viewport with safe padding. */
export function fitGraphView(
  instance: ReactFlowInstance<Node, Edge> | null,
  options: FitViewOptions = {},
) {
  if (!instance) return;
  instance.fitView({
    padding: options.padding ?? 0.18,
    duration: options.duration ?? 350,
    maxZoom: options.maxZoom ?? 1.1,
  });
}

/**
 * Re-fit the graph when its container changes size (window resize, sidebar
 * toggle, mobile rotation) so the layout stays readable on every viewport.
 */
export function useResponsiveFitView(
  containerRef: React.RefObject<HTMLDivElement>,
  instanceRef: React.MutableRefObject<ReactFlowInstance<Node, Edge> | null>,
  enabled: boolean,
) {
  const lastWidth = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const element = containerRef.current;
    if (!element || typeof ResizeObserver === 'undefined') return;

    const observer = new ResizeObserver((entries) => {
      const width = Math.round(entries[0].contentRect.width);
      if (width < 80) return;
      if (lastWidth.current === 0) {
        lastWidth.current = width;
        return;
      }
      if (Math.abs(width - lastWidth.current) < 40) return;
      lastWidth.current = width;
      if (!enabled) return;
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => {
        fitGraphView(instanceRef.current, { padding: 0.16, duration: 250 });
      }, 200);
    });

    observer.observe(element);
    return () => {
      observer.disconnect();
      if (timer.current) clearTimeout(timer.current);
    };
  }, [containerRef, instanceRef, enabled]);
}
