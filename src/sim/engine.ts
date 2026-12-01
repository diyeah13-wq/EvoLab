/**
 * Engine facade: createWorld / step / getState. Worker-compatible contract; pure TS.
 */
import type { DeathRecord, FoodItem, Obstacle, Organism, Predator } from './entities/types';
import type { InterventionLog } from './interventions/types';
import { tickOnce } from './world/tick';
import type { Condition, DisasterEvent, GenesisSettings, World } from './world/types';

export { createWorld } from './world/init';

/** Advances the world by `n` single ticks. n <= 0 (or non-finite) is a no-op. */
export function step(world: World, n: number): void {
  const count = Math.floor(n);
  for (let i = 0; i < count; i++) tickOnce(world);
}

/**
 * Read-only view for the renderer and UI. It references the world's live stores (no
 * copying), so it is cheap, but callers must not mutate it. Values reflect the world at
 * the time they are read.
 */
export interface WorldSnapshot {
  readonly seed: number;
  readonly width: number;
  readonly height: number;
  readonly tick: number;
  readonly organisms: ReadonlyMap<number, Organism>;
  readonly predators: ReadonlyMap<number, Predator>;
  readonly food: ReadonlyMap<number, FoodItem>;
  readonly obstacles: ReadonlyMap<number, Obstacle>;
  readonly condition: Readonly<Condition>;
  readonly settings: Readonly<GenesisSettings>;
  readonly interventionLog: Readonly<InterventionLog>;
  readonly famineTicksRemaining: number;
  readonly disasterEvents: ReadonlyArray<DisasterEvent>;
  readonly recentDeaths: ReadonlyArray<DeathRecord>;
  readonly totalBirths: number;
  readonly totalDeaths: number;
  readonly extinct: boolean;
}

/** Returns a read-only snapshot view of the world. */
export function getState(world: World): WorldSnapshot {
  return world;
}
