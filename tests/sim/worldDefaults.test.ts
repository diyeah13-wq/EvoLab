import { describe, expect, it } from 'vitest';
import {
  ENERGY_TRANSFER_FRACTION,
  FOOD_ENERGY,
  MAX_ENERGY,
  REPRODUCTION_COST,
  REPRODUCTION_THRESHOLD,
  REPRODUCTION_WEIGHT,
  TRAIT_BOUNDS,
  temperatureScale,
} from '../../src/sim/world/energy';
import { DEFAULT_GENESIS_SETTINGS, PRESETS, cloneCondition } from '../../src/sim/presets/presets';

describe('world defaults', () => {
  it('uses the required Genesis defaults', () => {
    expect(DEFAULT_GENESIS_SETTINGS).toMatchObject({
      organismCount: 60,
      foodCount: 120,
      obstacleCount: 8,
      populationCap: 400,
    });
    expect(REPRODUCTION_WEIGHT).toBe(100);
  });

  it('has self-consistent energy constants', () => {
    expect(REPRODUCTION_THRESHOLD).toBeLessThanOrEqual(MAX_ENERGY);
    expect(REPRODUCTION_COST).toBeLessThan(REPRODUCTION_THRESHOLD);
    expect(ENERGY_TRANSFER_FRACTION).toBeGreaterThanOrEqual(0);
    expect(ENERGY_TRANSFER_FRACTION).toBeLessThanOrEqual(1);
    expect(FOOD_ENERGY).toBeGreaterThan(0);
    for (const [lo, hi] of Object.values(TRAIT_BOUNDS)) expect(lo).toBeLessThan(hi);
  });

  it('temperatureScale is 1 at baseline and non-decreasing', () => {
    expect(temperatureScale(20)).toBe(1);
    expect(temperatureScale(0)).toBe(1);
    expect(temperatureScale(40)).toBeGreaterThan(temperatureScale(30));
  });

  it('cloneCondition returns an independent copy of the balanced preset', () => {
    const c = cloneCondition(PRESETS.balanced);
    c.temperature = 99;
    expect(PRESETS.balanced.temperature).toBe(20);
  });
});
