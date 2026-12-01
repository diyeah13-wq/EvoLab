import type { DeathRecord, FoodItem, Obstacle, Organism, Predator } from '../entities/types';
import type { InterventionLog } from '../interventions/types';
import type { Streams } from '../prng/streams';

/**
 * Environment parameters that can differ between experiment arms and that God Mode edits
 * live. Numeric values are provisional (see presets.ts).
 */
export interface Condition {
  /** Expected food items spawned per second of simulated time (30 ticks). */
  foodSpawnRate: number;
  /** Maximum number of food items alive at once. */
  foodMax: number;
  predatorCount: number;
  /** Arbitrary degrees; scales metabolism above BASELINE_TEMPERATURE. */
  temperature: number;
  /** Probability that each genome value is perturbed on reproduction (0..1). */
  mutationRate: number;
  /** Std-dev of the Gaussian perturbation, in each value's own units. */
  mutationStrength: number;
}

/** Genesis inputs that fix the initial world. The seed is passed to createWorld separately. */
export interface GenesisSettings {
  organismCount: number;
  foodCount: number;
  obstacleCount: number;
  /** Maximum living organisms; reproduction is deferred at the cap (Requirement 3.9). */
  populationCap: number;
  worldWidth: number;
  worldHeight: number;
}

export type DisasterType = 'famine' | 'meteor' | 'plague';

export interface DisasterEvent {
  type: DisasterType;
  tick: number;
  x?: number;
  y?: number;
}

export interface World {
  seed: number;
  width: number;
  height: number;
  /** Number of ticks completed. */
  tick: number;
  /** Stores are iterated in ascending id order (Map insertion order == ascending id). */
  organisms: Map<number, Organism>;
  predators: Map<number, Predator>;
  food: Map<number, FoodItem>;
  obstacles: Map<number, Obstacle>;
  /** Serializable stream state lives inside each stream. */
  streams: Streams;
  /** Live, mutable parameters (God Mode edits these via interventions). */
  condition: Condition;
  settings: GenesisSettings;
  interventionLog: InterventionLog;
  /** Next id handed to any entity; ids are unique and ascending across all entity kinds. */
  nextEntityId: number;
  /** Fractional food spawn carry between ticks (foodSpawnRate / TICK_RATE per tick). */
  foodSpawnAccumulator: number;
  famineTicksRemaining: number;
  disasterEvents: DisasterEvent[];
  /** Deaths since the metrics sampler last drained this list. */
  recentDeaths: DeathRecord[];
  totalBirths: number;
  totalDeaths: number;
  /** Set when the population hits zero; cleared only by createWorld (Requirement 3.8). */
  extinct: boolean;
}
