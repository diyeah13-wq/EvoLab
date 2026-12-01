import { describe, it } from 'vitest';
import fc from 'fast-check';
import { UniformGrid, bruteForceNearest, type GridPoint } from '../../src/sim/spatial/grid';

const W = 200;
const H = 120;

// Coordinates inside the world and slightly outside it. Integer coordinates are
// used often so that equal-distance ties actually occur.
const coord = (max: number) =>
  fc.oneof(
    fc.integer({ min: -10, max: max + 10 }),
    fc.double({ min: -10, max: max + 10, noNaN: true, noDefaultInfinity: true }),
  );

const scenario = fc.record({
  cellSize: fc.constantFrom(5, 10, 16, 25, 40),
  pts: fc.uniqueArray(fc.tuple(coord(W), coord(H)), {
    minLength: 0,
    maxLength: 80,
    selector: ([x, y]) => `${x},${y}`,
  }),
  ids: fc.uniqueArray(fc.integer({ min: 0, max: 500 }), { minLength: 80, maxLength: 80 }),
  shuffleSeed: fc.integer(),
  queries: fc.array(
    fc.record({
      x: coord(W),
      y: coord(H),
      // Includes ranges far larger than any cell size, and zero.
      range: fc.oneof(fc.constant(0), fc.integer({ min: 0, max: 30 }), fc.double({ min: 0, max: 300, noNaN: true })),
    }),
    { minLength: 1, maxLength: 12 },
  ),
});

function shuffled<T>(arr: readonly T[], seed: number): T[] {
  const out = [...arr];
  let s = seed >>> 0;
  for (let i = out.length - 1; i > 0; i--) {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    const j = s % (i + 1);
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

describe('Property 19: Spatial lookup equivalence', () => {
  it('grid.nearest and grid.queryRadius match brute force for any insertion order', () => {
    /** **Validates: Requirements 14.4.14, 14.12** */
    fc.assert(
      fc.property(scenario, ({ cellSize, pts, ids, shuffleSeed, queries }) => {
        const items: GridPoint[] = pts.map(([x, y], i) => ({ id: ids[i], x, y }));
        const insertion = shuffled(items, shuffleSeed);
        const grid = new UniformGrid<GridPoint>(cellSize, W, H);
        grid.rebuild(insertion);

        for (const q of queries) {
          const expectedNearest = bruteForceNearest(items, q.x, q.y, q.range);
          const gotNearest = grid.nearest(q.x, q.y, q.range);
          if ((gotNearest?.id ?? null) !== (expectedNearest?.id ?? null)) return false;

          const r2 = q.range * q.range;
          const expectedRadius = items
            .filter((it) => {
              const dx = it.x - q.x;
              const dy = it.y - q.y;
              return dx * dx + dy * dy <= r2;
            })
            .map((it) => it.id)
            .sort((a, b) => a - b);
          const gotRadius = grid.queryRadius(q.x, q.y, q.range).map((it) => it.id);
          if (gotRadius.length !== expectedRadius.length) return false;
          for (let i = 0; i < gotRadius.length; i++) if (gotRadius[i] !== expectedRadius[i]) return false;
        }
        return true;
      }),
      { numRuns: 300 },
    );
  });
});
