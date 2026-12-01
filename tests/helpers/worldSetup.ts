import * as fc from 'fast-check';
import { createWorld } from '../../src/sim/engine';
import type { Condition, GenesisSettings, World } from '../../src/sim/world/types';
import { DEFAULT_GENESIS_SETTINGS } from '../../src/sim/presets/presets';
import { MAX_ENERGY, MAX_LIFESPAN, MIN_REPRODUCTION_AGE } from '../../src/sim/world/energy';

/**
 * 'normal': untouched Tick 0. 'primed': high energy and past the minimum reproduction age,
 * so births occur within a few ticks. 'aged': close to MAX_LIFESPAN, so old-age deaths
 * occur early. The same preparation is applied to every compared run, so it cannot hide divergence.
 */
export type Mode = 'normal' | 'primed' | 'aged';

export function applyMode(w: World, mode: Mode): World {
  for (const o of w.organisms.values()) {
    if (mode === 'primed') {
      o.energy = MAX_ENERGY * 0.95;
      o.age = MIN_REPRODUCTION_AGE + 10;
    } else if (mode === 'aged') {
      o.age = MAX_LIFESPAN - 20 - (o.id % 30);
    }
  }
  return w;
}

export function genesisSettings(organismCount: number, foodCount: number, obstacleCount: number): GenesisSettings {
  return { ...DEFAULT_GENESIS_SETTINGS, organismCount, foodCount, obstacleCount };
}

export function buildWorld(
  seed: number,
  organismCount: number,
  foodCount: number,
  obstacleCount: number,
  condition: Condition,
  mode: Mode,
): World {
  return applyMode(createWorld(seed, genesisSettings(organismCount, foodCount, obstacleCount), condition), mode);
}

export const conditionArb: fc.Arbitrary<Condition> = fc.record({
  mutationRate: fc.double({ min: 0, max: 1, noNaN: true }),
  mutationStrength: fc.double({ min: 0, max: 0.5, noNaN: true }),
  temperature: fc.double({ min: 15, max: 40, noNaN: true }),
  foodSpawnRate: fc.double({ min: 0, max: 10, noNaN: true }),
  foodMax: fc.integer({ min: 10, max: 300 }),
  predatorCount: fc.constant(0),
});
