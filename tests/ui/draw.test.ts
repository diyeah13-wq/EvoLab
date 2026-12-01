import { describe, expect, it } from 'vitest';
import { createWorld } from '../../src/sim/engine';
import { BALANCED_CONDITION, DEFAULT_GENESIS_SETTINGS } from '../../src/sim/presets/presets';
import { computeView, drawWorld, energyColor } from '../../src/ui/canvas/draw';

/** Records method calls; property assignments are ignored. */
function recordingCtx(): { ctx: CanvasRenderingContext2D; calls: Record<string, number> } {
  const calls: Record<string, number> = {};
  const ctx = new Proxy(
    {},
    {
      get: (_t, prop: string) => (..._args: unknown[]) => {
        calls[prop] = (calls[prop] ?? 0) + 1;
      },
      set: () => true,
    },
  ) as unknown as CanvasRenderingContext2D;
  return { ctx, calls };
}

describe('computeView', () => {
  it('fits 1200x800 into a wider canvas, centred, preserving aspect ratio', () => {
    const v = computeView(2400, 800, 1200, 800);
    expect(v.scale).toBe(1);
    expect(v.offsetX).toBe(600);
    expect(v.offsetY).toBe(0);
  });

  it('fits into a taller canvas', () => {
    const v = computeView(600, 1000, 1200, 800);
    expect(v.scale).toBe(0.5);
    expect(v.offsetX).toBe(0);
    expect(v.offsetY).toBe(300);
  });
});

describe('energyColor', () => {
  it('clamps out-of-range energy', () => {
    expect(energyColor(-5)).toBe(energyColor(0));
    expect(energyColor(1e9)).toBe(energyColor(100));
    expect(energyColor(0)).not.toBe(energyColor(100));
  });
});

describe('drawWorld', () => {
  it('draws one circle per organism and does not throw on a seeded world', () => {
    const world = createWorld(1, DEFAULT_GENESIS_SETTINGS, BALANCED_CONDITION);
    const { ctx, calls } = recordingCtx();
    drawWorld(ctx, world, computeView(1200, 800, world.width, world.height));
    expect(calls.arc).toBe(world.organisms.size);
    expect(calls.arcTo).toBe(world.obstacles.size * 4);
    expect(calls.fillRect).toBeGreaterThanOrEqual(2);
  });
});
