import type { Genome } from '../genome/types';

/**
 * Entity types. All positioned entities use flat `x` / `y` fields (not a Vec2) so they
 * satisfy the spatial grid's `{ id, x, y }` item shape directly.
 *
 * Units: world units are pixels, time is measured in ticks (30 ticks = 1 second),
 * so speeds are px/tick and turn rates are rad/tick.
 */

export interface Organism {
  id: number;
  x: number;
  y: number;
  /** Radians. */
  heading: number;
  /** Signed current speed in px/tick, |speed| <= genome.traits.maxSpeed. */
  speed: number;
  /** In [0, MAX_ENERGY]. */
  energy: number;
  /** Ticks lived. */
  age: number;
  genome: Genome;
  parentId: number | null;
  /** 0 for the initial population. */
  generation: number;
  /** Credited food energy after the max-energy cap (Requirement 9.4). */
  energyGained: number;
  /** Metabolic energy spent; excludes reproduction cost and predator damage. */
  energySpent: number;
  foodsConsumed: number;
  offspringCount: number;
  /** Most recent Sensor_Input_Vector (length 8), kept for the Brain Inspector. */
  lastInputs: Float32Array;
  /** Most recent Action_Output_Vector (length 2: turn, thrust). */
  lastOutputs: Float32Array;
}

export interface Predator {
  id: number;
  x: number;
  y: number;
  heading: number;
  /** Ticks until the predator can damage again; 0 means ready. */
  cooldownTicks: number;
}

export interface FoodItem {
  id: number;
  x: number;
  y: number;
  energyValue: number;
}

/** Axis-aligned rectangle. `x`/`y` is the CENTER, so it fits the grid's `{ id, x, y }` shape. */
export interface Obstacle {
  id: number;
  x: number;
  y: number;
  width: number;
  height: number;
}

export type DeathCause = 'starvation' | 'oldAge';

/** Recorded when an organism dies (Requirement 3.5, 3.6). Fitness lives here only. */
export interface DeathRecord {
  organismId: number;
  tick: number;
  cause: DeathCause;
  /** Age in ticks at death. */
  age: number;
  offspringCount: number;
  generation: number;
  /** age + offspringCount * REPRODUCTION_WEIGHT. Reporting only. */
  fitness: number;
  foodsConsumed: number;
  foragingEfficiency: number;
  genome: Genome;
}
