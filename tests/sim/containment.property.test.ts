import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { createWorld, step } from '../../src/sim/engine';
import { BALANCED_CONDITION, DEFAULT_GENESIS_SETTINGS } from '../../src/sim/presets/presets';
import { resolveCollisions } from '../../src/sim/world/collision';
import { OBSTACLE_GAP } from '../../src/sim/world/init';
import type { Obstacle } from '../../src/sim/entities/types';

const TOL = 1e-3;

/** True when a circle at (x, y) with radius r is inside the bounds and clear of the obstacle. */
function inBounds(x: number, y: number, r: number, w: number, h: number): boolean {
  return x >= r - TOL && x <= w - r + TOL && y >= r - TOL && y <= h - r + TOL;
}

function clearOfObstacle(x: number, y: number, r: number, ob: Obstacle): boolean {
  const cx = Math.max(ob.x - ob.width / 2, Math.min(x, ob.x + ob.width / 2));
  const cy = Math.max(ob.y - ob.height / 2, Math.min(y, ob.y + ob.height / 2));
  return Math.hypot(x - cx, y - cy) >= r - TOL;
}

describe('Property 8: Obstacle and boundary containment', () => {
  it('every organism stays inside the world and outside obstacles after each tick', () => {
    // **Validates: Requirements 1.6, 1.7, 14.4.10**
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 0xffffffff }),
        fc.integer({ min: 5, max: 30 }),
        fc.integer({ min: 0, max: 10 }),
        fc.integer({ min: 20, max: 200 }),
        (seed, organismCount, obstacleCount, ticks) => {
          const w = createWorld(
            seed,
            { ...DEFAULT_GENESIS_SETTINGS, organismCount, foodCount: 40, obstacleCount },
            BALANCED_CONDITION,
          );
          const obstacles = [...w.obstacles.values()];
          let ok = true;
          let firstBad = '';
          for (let t = 0; t < ticks && ok; t++) {
            step(w, 1);
            for (const o of w.organisms.values()) {
              const r = o.genome.traits.bodySize;
              let good = inBounds(o.x, o.y, r, w.width, w.height);
              for (let i = 0; good && i < obstacles.length; i++) good = clearOfObstacle(o.x, o.y, r, obstacles[i]);
              if (!good) {
                ok = false;
                firstBad = `tick ${w.tick} organism ${o.id} at (${o.x}, ${o.y}) r=${r}`;
                break;
              }
            }
          }
          expect(firstBad).toBe('');
          expect(ok).toBe(true);
        },
      ),
      { numRuns: 50 },
    );
  });

  it('resolveCollisions leaves a fast organism near walls and obstacles inside bounds and outside the obstacle', () => {
    // **Validates: Requirements 1.6, 1.7, 14.4.10**
    const W = 1200;
    const H = 800;
    const obstacleArb = fc
      .record({
        width: fc.double({ min: 40, max: 110, noNaN: true }),
        height: fc.double({ min: 40, max: 110, noNaN: true }),
        fx: fc.double({ min: 0, max: 1, noNaN: true }),
        fy: fc.double({ min: 0, max: 1, noNaN: true }),
        // Often snap the obstacle to a wall or corner to probe the corner case.
        snapX: fc.constantFrom('none', 'left', 'right'),
        snapY: fc.constantFrom('none', 'top', 'bottom'),
      })
      .map(({ width, height, fx, fy, snapX, snapY }): Obstacle => {
        let x = width / 2 + fx * (W - width);
        let y = height / 2 + fy * (H - height);
        if (snapX === 'left') x = width / 2;
        if (snapX === 'right') x = W - width / 2;
        if (snapY === 'top') y = height / 2;
        if (snapY === 'bottom') y = H - height / 2;
        return { id: 1, x, y, width, height };
      });

    fc.assert(
      fc.property(
        obstacleArb,
        fc.double({ min: 3, max: 8, noNaN: true }),
        fc.double({ min: -1, max: 1, noNaN: true }), // offset around the obstacle, scaled below
        fc.double({ min: -1, max: 1, noNaN: true }),
        fc.double({ min: 0, max: 2 * Math.PI, noNaN: true }),
        fc.double({ min: 0, max: 40, noNaN: true }), // large speed
        (ob, r, ux, uy, heading, speed) => {
          const start = {
            x: ob.x + ux * (ob.width / 2 + 30),
            y: ob.y + uy * (ob.height / 2 + 30),
          };
          // Start from a valid in-bounds position, then move with a large step.
          const p = {
            x: Math.min(Math.max(start.x, r), W - r) + Math.cos(heading) * speed,
            y: Math.min(Math.max(start.y, r), H - r) + Math.sin(heading) * speed,
          };
          resolveCollisions(p, r, W, H, [ob]);
          expect(inBounds(p.x, p.y, r, W, H)).toBe(true);
          expect(clearOfObstacle(p.x, p.y, r, ob)).toBe(true);
        },
      ),
      { numRuns: 2000 },
    );
  });
});

describe('Property 8 regressions', () => {
  it('does not push a body out of the world when the obstacle sits closer to the wall than one diameter', () => {
    // Shrunk counterexample (fast-check seed 13): obstacle spans x in [3, 43], y in [0, 40];
    // the center sits 3.6e-15 left of the obstacle, so the normal push used to exit through
    // the left wall and the bounds clamp put it back, for every pass.
    const ob: Obstacle = { id: 1, x: 23.000000000000004, y: 20, width: 40, height: 40 };
    const r = 3;
    const p = { x: 3, y: 20 };
    resolveCollisions(p, r, 1200, 800, [ob]);
    expect(inBounds(p.x, p.y, r, 1200, 800)).toBe(true);
    expect(clearOfObstacle(p.x, p.y, r, ob)).toBe(true);
  });

  // World seeds (obstacleCount) that previously left an organism inside an obstacle within
  // 200 ticks: obstacle corners near a wall, and obstacles or walls closer than a body width.
  const failingWorlds: Array<[number, number]> = [
    [142555, 10], [332611, 10], [609776, 6], [1259134, 6], [1987682, 10],
    [5662098, 10], [7515144, 10], [10666906, 10], [12979254, 10], [15014437, 10],
  ];

  it.each(failingWorlds)('world seed %i with %i obstacles keeps the placement gap and containment', (seed, obstacleCount) => {
    const w = createWorld(
      seed,
      { ...DEFAULT_GENESIS_SETTINGS, organismCount: 30, foodCount: 40, obstacleCount },
      BALANCED_CONDITION,
    );
    const obstacles = [...w.obstacles.values()];
    expect(obstacles.length).toBe(obstacleCount);
    for (const a of obstacles) {
      expect(a.x - a.width / 2).toBeGreaterThanOrEqual(OBSTACLE_GAP);
      expect(a.y - a.height / 2).toBeGreaterThanOrEqual(OBSTACLE_GAP);
      expect(w.width - (a.x + a.width / 2)).toBeGreaterThanOrEqual(OBSTACLE_GAP);
      expect(w.height - (a.y + a.height / 2)).toBeGreaterThanOrEqual(OBSTACLE_GAP);
      for (const b of obstacles) {
        if (a === b) continue;
        const gapX = Math.abs(a.x - b.x) - (a.width + b.width) / 2;
        const gapY = Math.abs(a.y - b.y) - (a.height + b.height) / 2;
        expect(Math.max(gapX, gapY)).toBeGreaterThanOrEqual(OBSTACLE_GAP);
      }
    }
    for (let t = 0; t < 200; t++) {
      step(w, 1);
      for (const o of w.organisms.values()) {
        const r = o.genome.traits.bodySize;
        expect(inBounds(o.x, o.y, r, w.width, w.height)).toBe(true);
        for (const ob of obstacles) expect(clearOfObstacle(o.x, o.y, r, ob)).toBe(true);
      }
    }
  });
});
