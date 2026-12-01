/**
 * Physics, energy and cost constants.
 *
 * PROVISIONAL / TUNABLE: every value here other than REPRODUCTION_WEIGHT and TICK_RATE is a
 * placeholder chosen so a world is plausibly viable before calibration (task 13.2). They
 * may only be tuned as physics/energy/cost parameters, never via scripted outcomes.
 *
 * Units: pixels, ticks (30 per second), px/tick, rad/tick, energy points.
 */
import type { Organism } from '../entities/types';
import type { TraitBounds } from '../genome/types';
import type { Condition } from './types';

// --- Fixed by requirements ---------------------------------------------------------
/** Ticks per simulated second at 1x speed (Requirement glossary). */
export const TICK_RATE = 30;
/** Fitness = age + offspringCount * REPRODUCTION_WEIGHT (Requirement 9.1). */
export const REPRODUCTION_WEIGHT = 100;

// --- World geometry ----------------------------------------------------------------
export const DEFAULT_WORLD_WIDTH = 1200;
export const DEFAULT_WORLD_HEIGHT = 800;
export const OBSTACLE_MIN_SIZE = 40;
export const OBSTACLE_MAX_SIZE = 110;
export const FOOD_RADIUS = 4;

// --- Energy ------------------------------------------------------------------------
export const MAX_ENERGY = 100;
/** Energy of each initial organism (60% of max, so they can search for a while). */
export const INITIAL_ENERGY = 60;
/** Energy of one food item: about 700 ticks of average metabolism, so food clearly pays. */
export const FOOD_ENERGY = 30;

// --- Metabolism (per tick) ---------------------------------------------------------
export const BASE_METABOLIC_COST = 0.015;
/** Multiplied by |speed| in px/tick. */
export const MOVEMENT_COST_COEFFICIENT = 0.01;
/** Multiplied by bodySize in px. */
export const SIZE_COST_COEFFICIENT = 0.003;

/** Temperature at which metabolism is unscaled. */
export const BASELINE_TEMPERATURE = 20;
/** Extra cost fraction per degree above baseline (e.g. 35 degrees => 1.3x). */
export const TEMPERATURE_COST_SLOPE = 0.02;

// --- Reproduction and lifespan -----------------------------------------------------
export const REPRODUCTION_THRESHOLD = 80;
export const REPRODUCTION_COST = 40;
/** Offspring energy = REPRODUCTION_COST * ENERGY_TRANSFER_FRACTION, in [0, 1]. */
export const ENERGY_TRANSFER_FRACTION = 0.75;
/** Ticks an organism must have lived (age must exceed this) before it can reproduce. */
export const MIN_REPRODUCTION_AGE = 300;
/** 5 minutes of simulated time. */
export const MAX_LIFESPAN = 9000;
/** Offspring spawn within this distance of the parent. */
export const OFFSPRING_SPAWN_DISTANCE = 12;

// --- Movement ----------------------------------------------------------------------
/** Maximum heading change per tick at full turn output (about 8.6 degrees). */
export const MAX_TURN_RATE = 0.15;

/** Provisional trait bounds. Mutation strength is absolute, so trait scales are kept small. */
export const TRAIT_BOUNDS: TraitBounds = {
  bodySize: [3, 8], // px radius
  maxSpeed: [1, 3], // px/tick (30 to 90 px/s)
  sensorRange: [60, 200], // px
};
/** Initial traits are drawn uniformly within TRAIT_BOUNDS (genome stream). */

// --- Predators ---------------------------------------------------------------------
export const PREDATOR_RADIUS = 9;
export const PREDATOR_SPEED = 1.8; // px/tick
export const PREDATOR_SENSOR_RANGE = 180;
export const PREDATOR_DAMAGE = 20;
export const PREDATOR_COOLDOWN_TICKS = 45;

/**
 * Metabolism multiplier from temperature. 1.0 at or below BASELINE_TEMPERATURE, then rises
 * linearly: 1 + (temperature - BASELINE_TEMPERATURE) * TEMPERATURE_COST_SLOPE. Non-decreasing
 * in temperature, so hotter worlds never cost less (Requirement 8.3).
 */
export function temperatureScale(temperature: number): number {
  return 1 + Math.max(0, temperature - BASELINE_TEMPERATURE) * TEMPERATURE_COST_SLOPE;
}

/**
 * Per-tick metabolic cost: (base + movement + size) * temperatureScale. Non-decreasing in
 * |speed|, bodySize and temperature (Requirement 3.1).
 */
export function metabolicCost(org: Organism, condition: Condition): number {
  const base = BASE_METABOLIC_COST;
  const movement = MOVEMENT_COST_COEFFICIENT * Math.abs(org.speed);
  const size = SIZE_COST_COEFFICIENT * org.genome.traits.bodySize;
  return (base + movement + size) * temperatureScale(condition.temperature);
}
