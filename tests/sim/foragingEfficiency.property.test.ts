import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { createWorld, step } from '../../src/sim/engine';
import { BALANCED_CONDITION, DEFAULT_GENESIS_SETTINGS } from '../../src/sim/presets/presets';
import { foragingEfficiency } from '../../src/sim/world/fitness';

// Spent is either exactly 0 or at least 1e-6: a denormal divisor would overflow gained/spent to
// Infinity, which no real simulation can produce (energy is capped and spending is per-tick).
const nonNeg = fc.double({ min: 0, max: 1e9, noNaN: true });
const spentArb = fc.oneof(fc.constant(0), fc.double({ min: 1e-6, max: 1e9, noNaN: true }));

describe('Property 14: Foraging Efficiency well-formedness', () => {
  it('is finite, >= 0; 0 when spent is 0 or gained is 0; gained/spent otherwise', () => {
    // **Validates: Requirements 9.5, 9.6, 9.7, 9.8, 14.4.12**
    fc.assert(
      fc.property(nonNeg, spentArb, (gained, spent) => {
        const e = foragingEfficiency(gained, spent);
        expect(Number.isFinite(e)).toBe(true);
        expect(e).toBeGreaterThanOrEqual(0);
        if (spent === 0) expect(e).toBe(0);
        if (gained === 0) expect(e).toBe(0);
        if (spent > 0 && gained > 0) expect(e).toBe(gained / spent);
      }),
      { numRuns: 200 },
    );
  });

  it('holds for every organism and DeathRecord in seeded worlds; counters are non-negative and non-decreasing', () => {
    // **Validates: Requirements 9.5, 9.6, 9.7, 9.8, 14.4.12**
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 0xffffffff }), (seed) => {
        const w = createWorld(
          seed,
          { ...DEFAULT_GENESIS_SETTINGS, organismCount: 20, foodCount: 40, obstacleCount: 3 },
          { ...BALANCED_CONDITION },
        );
        const prev = new Map<number, { g: number; s: number }>();
        const checkDeaths = new Set<object>();
        for (let t = 0; t < 300; t++) {
          step(w, 1);
          for (const o of w.organisms.values()) {
            expect(o.energyGained).toBeGreaterThanOrEqual(0);
            expect(o.energySpent).toBeGreaterThanOrEqual(0);
            const p = prev.get(o.id);
            if (p) {
              expect(o.energyGained).toBeGreaterThanOrEqual(p.g);
              expect(o.energySpent).toBeGreaterThanOrEqual(p.s);
            }
            prev.set(o.id, { g: o.energyGained, s: o.energySpent });
            const e = foragingEfficiency(o.energyGained, o.energySpent);
            expect(Number.isFinite(e)).toBe(true);
            expect(e).toBeGreaterThanOrEqual(0);
            if (o.foodsConsumed === 0) {
              expect(o.energyGained).toBe(0);
              expect(e).toBe(0);
            }
          }
          for (const d of w.recentDeaths) {
            if (checkDeaths.has(d)) continue;
            checkDeaths.add(d);
            expect(Number.isFinite(d.foragingEfficiency)).toBe(true);
            expect(d.foragingEfficiency).toBeGreaterThanOrEqual(0);
            if (d.foodsConsumed === 0) expect(d.foragingEfficiency).toBe(0);
          }
          if (w.extinct) break;
        }
      }),
      { numRuns: 10 },
    );
  });
});
