import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { createWorld } from '../../src/sim/engine';
import type { Organism } from '../../src/sim/entities/types';
import { BALANCED_CONDITION, DEFAULT_GENESIS_SETTINGS } from '../../src/sim/presets/presets';
import { BASELINE_TEMPERATURE, metabolicCost, temperatureScale } from '../../src/sim/world/energy';

/** metabolicCost reads only speed, genome.traits.bodySize and condition.temperature. */
function template(): Organism {
  const w = createWorld(1, { ...DEFAULT_GENESIS_SETTINGS, organismCount: 1, foodCount: 0, obstacleCount: 0 }, BALANCED_CONDITION);
  return [...w.organisms.values()][0];
}

const org = template();
function costOf(speed: number, bodySize: number, temperature: number): number {
  org.speed = speed;
  org.genome.traits.bodySize = bodySize;
  return metabolicCost(org, { ...BALANCED_CONDITION, temperature });
}

const speedArb = fc.double({ min: -20, max: 20, noNaN: true });
const sizeArb = fc.double({ min: 0, max: 50, noNaN: true });
const tempArb = fc.double({ min: -100, max: 200, noNaN: true });
const absArb = fc.double({ min: 0, max: 20, noNaN: true });

describe('Property 10: Metabolic cost monotonicity', () => {
  it('cost is non-negative and finite', () => {
    // **Validates: Requirements 3.1, 8.3**
    fc.assert(
      fc.property(speedArb, sizeArb, tempArb, (s, b, t) => {
        const c = costOf(s, b, t);
        expect(Number.isFinite(c)).toBe(true);
        expect(c).toBeGreaterThanOrEqual(0);
      }),
      { numRuns: 200 },
    );
  });

  it('cost is non-decreasing in |speed|', () => {
    // **Validates: Requirements 3.1**
    fc.assert(
      fc.property(absArb, absArb, fc.boolean(), fc.boolean(), sizeArb, tempArb, (a, b, sa, sb, size, t) => {
        const [lo, hi] = a <= b ? [a, b] : [b, a];
        const sLo = sa ? lo : -lo;
        const sHi = sb ? hi : -hi;
        expect(costOf(sHi, size, t)).toBeGreaterThanOrEqual(costOf(sLo, size, t));
      }),
      { numRuns: 200 },
    );
  });

  it('cost is non-decreasing in bodySize', () => {
    // **Validates: Requirements 3.1**
    fc.assert(
      fc.property(sizeArb, sizeArb, speedArb, tempArb, (a, b, s, t) => {
        const [lo, hi] = a <= b ? [a, b] : [b, a];
        expect(costOf(s, hi, t)).toBeGreaterThanOrEqual(costOf(s, lo, t));
      }),
      { numRuns: 200 },
    );
  });

  it('cost is non-decreasing in temperature', () => {
    // **Validates: Requirements 3.1, 8.3**
    fc.assert(
      fc.property(tempArb, tempArb, speedArb, sizeArb, (a, b, s, size) => {
        const [lo, hi] = a <= b ? [a, b] : [b, a];
        expect(costOf(s, size, hi)).toBeGreaterThanOrEqual(costOf(s, size, lo));
      }),
      { numRuns: 200 },
    );
  });

  it('temperatureScale is >= 1, non-decreasing, and exactly 1 at or below baseline', () => {
    // **Validates: Requirements 8.3**
    fc.assert(
      fc.property(tempArb, tempArb, (a, b) => {
        const [lo, hi] = a <= b ? [a, b] : [b, a];
        expect(temperatureScale(lo)).toBeGreaterThanOrEqual(1);
        expect(temperatureScale(hi)).toBeGreaterThanOrEqual(temperatureScale(lo));
        if (hi <= BASELINE_TEMPERATURE) expect(temperatureScale(hi)).toBe(1);
      }),
      { numRuns: 200 },
    );
  });
});
