import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { createWorld, step } from '../../src/sim/engine';
import { BALANCED_CONDITION, DEFAULT_GENESIS_SETTINGS } from '../../src/sim/presets/presets';
import { buildWorld as build, conditionArb, type Mode } from '../helpers/worldSetup';
import { serializeWorld } from '../helpers/worldState';

describe('Property 1: Determinism from seed', () => {
  it('two independent runs from the same seed and settings produce identical state', () => {
    // **Validates: Requirements 5.1, 5.4, 5.8, 14.4.1**
    let births = 0;
    let deaths = 0;
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 0xffffffff }),
        fc.integer({ min: 5, max: 30 }),
        fc.integer({ min: 10, max: 80 }),
        fc.integer({ min: 0, max: 8 }),
        conditionArb,
        fc.constantFrom<Mode>('normal', 'primed', 'primed', 'aged'),
        fc.integer({ min: 0, max: 200 }),
        (seed, orgs, food, obstacles, condition, mode, ticks) => {
          const a = build(seed, orgs, food, obstacles, condition, mode);
          const b = build(seed, orgs, food, obstacles, condition, mode);
          step(a, ticks);
          step(b, ticks);
          expect(serializeWorld(a)).toEqual(serializeWorld(b));
          expect(a.tick).toBe(ticks);
          births += a.totalBirths;
          deaths += a.totalDeaths;
        },
      ),
      { numRuns: 120 },
    );
    // Guard against a vacuous property: reproduction and death were genuinely exercised.
    expect(births).toBeGreaterThan(0);
    expect(deaths).toBeGreaterThan(0);
  });

  it('different seeds generally produce different states (sanity)', () => {
    const run = (seed: number) => {
      const w = createWorld(seed, DEFAULT_GENESIS_SETTINGS, BALANCED_CONDITION);
      step(w, 100);
      return serializeWorld(w);
    };
    expect(run(1)).not.toEqual(run(2));
  });

  it('a fixed seed run of 1500 ticks has births and deaths (non-vacuous)', () => {
    const w = createWorld(12345, DEFAULT_GENESIS_SETTINGS, BALANCED_CONDITION);
    step(w, 1500);
    expect(w.totalBirths).toBeGreaterThan(0);
    expect(w.totalDeaths).toBeGreaterThan(0);
  });
});
