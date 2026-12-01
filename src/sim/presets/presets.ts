import { DEFAULT_WORLD_HEIGHT, DEFAULT_WORLD_WIDTH, BASELINE_TEMPERATURE } from '../world/energy';
import type { Condition, GenesisSettings } from '../world/types';

/**
 * Single source of truth for preset values.
 * PROVISIONAL / TUNABLE: numbers are placeholders until calibration (tasks 13.2, 15.1).
 */

/** Balanced Ecosystem. Only this preset exists so far; the others arrive in task 15.1. */
export const BALANCED_CONDITION: Condition = {
  foodSpawnRate: 4, // food items per second (about 0.13 per tick)
  foodMax: 200,
  predatorCount: 0,
  temperature: BASELINE_TEMPERATURE,
  mutationRate: 0.05,
  mutationStrength: 0.15,
};

export type PresetId = 'balanced';

export const PRESETS: Readonly<Record<PresetId, Readonly<Condition>>> = {
  balanced: BALANCED_CONDITION,
};

/** Defaults from Requirements 1.2 and 1.8. */
export const DEFAULT_GENESIS_SETTINGS: GenesisSettings = {
  organismCount: 60,
  foodCount: 120,
  obstacleCount: 8,
  populationCap: 400,
  worldWidth: DEFAULT_WORLD_WIDTH,
  worldHeight: DEFAULT_WORLD_HEIGHT,
};

/** Fresh mutable copy, so a World never aliases the shared preset object. */
export function cloneCondition(c: Readonly<Condition>): Condition {
  return { ...c };
}
