import { describe, expect, it } from 'vitest';
import { createWorld, step } from '../../src/sim/engine';
import { BALANCED_CONDITION, DEFAULT_GENESIS_SETTINGS } from '../../src/sim/presets/presets';

/**
 * Functional smoke check of the provisional constants. Prints a per-seed report and asserts
 * only weak invariants (no NaN, bounds, counts >= 0), never outcomes.
 */
const SEEDS = [1, 2, 3, 4, 5];
const TICKS = 6000;

interface Report {
  seed: number;
  minPop: number;
  maxPop: number;
  firstRepro: number | null;
  maxGen: number;
  extinctTick: number | null;
  finalPop: number;
  finalFood: number;
}

function runSeed(seed: number): Report {
  const w = createWorld(seed, DEFAULT_GENESIS_SETTINGS, BALANCED_CONDITION);
  const r: Report = {
    seed, minPop: w.organisms.size, maxPop: w.organisms.size, firstRepro: null, maxGen: 0,
    extinctTick: null, finalPop: 0, finalFood: 0,
  };
  const { width, height } = w;
  for (let t = 0; t < TICKS; t++) {
    step(w, 1);
    const pop = w.organisms.size;
    r.minPop = Math.min(r.minPop, pop);
    r.maxPop = Math.max(r.maxPop, pop);
    if (r.firstRepro === null && w.totalBirths > 0) r.firstRepro = w.tick;
    if (r.extinctTick === null && w.extinct) r.extinctTick = w.tick;
    expect(pop).toBeGreaterThanOrEqual(0);
    expect(pop).toBeLessThanOrEqual(w.settings.populationCap);
    expect(w.food.size).toBeLessThanOrEqual(w.condition.foodMax);
    for (const o of w.organisms.values()) {
      if (o.generation > r.maxGen) r.maxGen = o.generation;
      if (!Number.isFinite(o.x) || !Number.isFinite(o.y) || !Number.isFinite(o.energy) || !Number.isFinite(o.heading)) {
        throw new Error(`non-finite organism state seed=${seed} tick=${w.tick}`);
      }
      if (o.x < 0 || o.x > width || o.y < 0 || o.y > height) {
        throw new Error(`organism out of bounds seed=${seed} tick=${w.tick}`);
      }
    }
    if (w.extinct) break;
  }
  r.finalPop = w.organisms.size;
  r.finalFood = w.food.size;
  return r;
}

describe('smoke: default Balanced world', () => {
  it(`runs ${SEEDS.length} seeds x ${TICKS} ticks with sane invariants`, () => {
    const reports = SEEDS.map(runSeed);
    console.log('SMOKE REPORT\n' + reports.map((r) => JSON.stringify(r)).join('\n'));
    for (const r of reports) {
      expect(r.minPop).toBeGreaterThanOrEqual(0);
      expect(Number.isFinite(r.maxGen)).toBe(true);
    }
  }, 120000);
});
