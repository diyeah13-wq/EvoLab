import { useEffect, useRef } from 'react';
import type { SimulationHost } from '../../host/SimulationHost';
import { computeView, drawWorld } from './draw';

export interface RendererProps {
  host: SimulationHost;
}

/**
 * Canvas with its own requestAnimationFrame loop. It reads the live world from the host
 * every frame, so drawing never goes through React state. The canvas fills its container;
 * the world is scaled to fit with its aspect ratio preserved.
 */
export function Renderer({ host }: RendererProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let cssW = container.clientWidth;
    let cssH = container.clientHeight;
    const observer = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect;
      if (rect) {
        cssW = rect.width;
        cssH = rect.height;
      }
    });
    observer.observe(container);

    let handle = 0;
    const frame = () => {
      const dpr = window.devicePixelRatio || 1;
      const pxW = Math.max(1, Math.round(cssW * dpr));
      const pxH = Math.max(1, Math.round(cssH * dpr));
      // Assigning width/height clears the canvas, so only do it when the size changed.
      if (canvas.width !== pxW || canvas.height !== pxH) {
        canvas.width = pxW;
        canvas.height = pxH;
      }
      const world = host.getWorldSnapshot();
      drawWorld(ctx, world, computeView(pxW, pxH, world.width, world.height));
      handle = requestAnimationFrame(frame);
    };
    handle = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(handle);
      observer.disconnect();
    };
  }, [host]);

  return (
    <div ref={containerRef} style={{ position: 'relative', flex: 1, minHeight: 0, minWidth: 0 }}>
      <canvas
        ref={canvasRef}
        role="img"
        aria-label="Simulation world"
        style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', display: 'block' }}
      />
    </div>
  );
}
