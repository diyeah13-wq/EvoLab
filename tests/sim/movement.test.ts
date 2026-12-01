import { describe, expect, it } from 'vitest';
import { createWorld, step } from '../../src/sim/engine';
import { BALANCED_CONDITION, DEFAULT_GENESIS_SETTINGS } from '../../src/sim/presets/presets';
import { pushOutOfObstacle, resolveCollisions } from '../../src/sim/world/collision';
import type { World } from '../../src/sim/world/types';

function openWorld(): World {
  return createWorld(
    3,
    { ...DEFAULT_GENESIS_SETTINGS, organismCount: 1, foodCount: 0, obstacleCount: 0 },
    BALANCED_CONDITION,
  );
}

describe('movement phases', () => {
  it('an organism with a large positive thrust bias moves forward along its heading', () => {
    const w = openWorld();
    const org = [...w.organisms.values()][0];
    const { brain } = org.genome;
    brain.w1.fill(0);
    brain.b1.fill(0);
    brain.w2.fill(0);
    brain.b2[0] = 0; // no turn
    brain.b2[1] = 10; // full thrust
    org.x = 600;
    org.y = 400;
    org.heading = 0;
    step(w, 1);
    expect(org.heading).toBeCloseTo(0, 6);
    expect(org.x - 600).toBeCloseTo(org.genome.traits.maxSpeed, 3);
    expect(org.y).toBeCloseTo(400, 6);
    expect(org.lastOutputs[1]).toBeGreaterThan(0.99);
    expect(org.lastInputs[7]).toBe(1); // bias input
  });

  it('keeps organisms in bounds and out of obstacles on a seeded world; positions change', () => {
    const w = createWorld(11, DEFAULT_GENESIS_SETTINGS, BALANCED_CONDITION);
    const start = new Map([...w.organisms.values()].map((o) => [o.id, [o.x, o.y]]));
    const obstacles = [...w.obstacles.values()];
    const tol = 1e-3;
    let allContained = true;
    for (let t = 0; t < 400; t++) {
      step(w, 1);
      for (const o of w.organisms.values()) {
        const r = o.genome.traits.bodySize;
        let ok = o.x >= r - tol && o.x <= w.width - r + tol && o.y >= r - tol && o.y <= w.height - r + tol;
        for (let i = 0; ok && i < obstacles.length; i++) {
          const ob = obstacles[i];
          const cx = Math.max(ob.x - ob.width / 2, Math.min(o.x, ob.x + ob.width / 2));
          const cy = Math.max(ob.y - ob.height / 2, Math.min(o.y, ob.y + ob.height / 2));
          ok = Math.hypot(o.x - cx, o.y - cy) >= r - tol;
        }
        if (!ok) allContained = false;
      }
    }
    expect(allContained).toBe(true);
    let moved = 0;
    for (const o of w.organisms.values()) {
      const s = start.get(o.id);
      if (s && (s[0] !== o.x || s[1] !== o.y)) moved++;
    }
    expect(moved).toBeGreaterThan(0);
  });
});

describe('collision helpers', () => {
  const ob = { id: 1, x: 100, y: 100, width: 40, height: 20 };

  it('pushes a circle out along the normal when the center is outside', () => {
    const p = { x: 130, y: 100 }; // 10 right of the right edge (x=120); radius 12 overlaps
    expect(pushOutOfObstacle(p, 12, ob)).toBe(true);
    expect(p.x).toBeCloseTo(132, 3);
    expect(p.y).toBeCloseTo(100, 6);
  });

  it('pushes out along the shortest axis when the center is fully inside', () => {
    const p = { x: 100, y: 108 }; // 2 from the bottom edge (y=110)
    pushOutOfObstacle(p, 5, ob);
    expect(p.x).toBe(100);
    expect(p.y).toBeCloseTo(115, 3);
  });

  it('clamps to bounds considering radius', () => {
    const p = { x: -5, y: 900 };
    resolveCollisions(p, 6, 1200, 800, []);
    expect(p).toEqual({ x: 6, y: 794 });
  });
});
