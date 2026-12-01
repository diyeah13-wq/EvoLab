import { randomBrainWeights } from '../brain/init';
import { BRAIN_INPUT_SIZE, BRAIN_OUTPUT_SIZE } from '../brain/types';
import type { Obstacle, Organism } from '../entities/types';
import type { GeneticTraits } from '../genome/types';
import { cloneCondition } from '../presets/presets';
import { deriveStreams } from '../prng/streams';
import type { RngStream } from '../prng/rngStream';
import {
  FOOD_ENERGY,
  FOOD_RADIUS,
  INITIAL_ENERGY,
  OBSTACLE_MAX_SIZE,
  OBSTACLE_MIN_SIZE,
  TRAIT_BOUNDS,
} from './energy';
import type { Condition, GenesisSettings, World } from './types';

/** Bounded rejection-sampling attempts per entity. */
export const MAX_PLACEMENT_ATTEMPTS = 50;
/**
 * Minimum clear gap between two obstacles and between an obstacle and a world edge. It
 * exceeds the largest possible body diameter (bodySize is a radius, clamped to
 * TRAIT_BOUNDS by mutation), so a body can never be pinched in a gap it cannot fit
 * through, and one push out of any obstacle always lands inside the world and clear of
 * every other obstacle (Property 8).
 */
export const OBSTACLE_GAP = 2 * TRAIT_BOUNDS.bodySize[1] + 2;
/** Step of the deterministic fallback scan used when random sampling is exhausted. */
const FALLBACK_STEP = 20;

function insideObstacle(x: number, y: number, margin: number, obstacles: Iterable<Obstacle>): boolean {
  for (const o of obstacles) {
    if (
      Math.abs(x - o.x) < o.width / 2 + margin &&
      Math.abs(y - o.y) < o.height / 2 + margin
    ) {
      return true;
    }
  }
  return false;
}

function obstaclesOverlap(a: Obstacle, b: Obstacle, gap: number): boolean {
  return (
    Math.abs(a.x - b.x) < (a.width + b.width) / 2 + gap &&
    Math.abs(a.y - b.y) < (a.height + b.height) / 2 + gap
  );
}

/**
 * Picks a point at least `margin` from the world edge and outside every obstacle (grown by
 * `margin`). Uses the world stream for up to MAX_PLACEMENT_ATTEMPTS draws, then a
 * deterministic grid scan, then the last candidate as a last resort.
 */
export function placePoint(
  stream: RngStream,
  width: number,
  height: number,
  margin: number,
  obstacles: Iterable<Obstacle>,
): { x: number; y: number } {
  const obs = Array.from(obstacles);
  const spanX = Math.max(0, width - 2 * margin);
  const spanY = Math.max(0, height - 2 * margin);
  let x = margin;
  let y = margin;
  for (let i = 0; i < MAX_PLACEMENT_ATTEMPTS; i++) {
    x = margin + stream.next() * spanX;
    y = margin + stream.next() * spanY;
    if (!insideObstacle(x, y, margin, obs)) return { x, y };
  }
  for (let gy = margin; gy <= height - margin; gy += FALLBACK_STEP) {
    for (let gx = margin; gx <= width - margin; gx += FALLBACK_STEP) {
      if (!insideObstacle(gx, gy, margin, obs)) return { x: gx, y: gy };
    }
  }
  return { x, y };
}

function clearOfObstacles(c: Obstacle, obstacles: readonly Obstacle[]): boolean {
  for (const other of obstacles) if (obstaclesOverlap(c, other, OBSTACLE_GAP)) return false;
  return true;
}

/**
 * Places one obstacle at least OBSTACLE_GAP from every world edge and every existing
 * obstacle. Uses the world stream for up to MAX_PLACEMENT_ATTEMPTS candidates, then a
 * deterministic grid scan with a minimum-size obstacle. Returns null if nothing fits.
 */
function placeObstacle(
  stream: RngStream,
  width: number,
  height: number,
  obstacles: Iterable<Obstacle>,
): Obstacle | null {
  const obs = Array.from(obstacles);
  const g = OBSTACLE_GAP;
  for (let attempt = 0; attempt < MAX_PLACEMENT_ATTEMPTS; attempt++) {
    const w = OBSTACLE_MIN_SIZE + stream.next() * (OBSTACLE_MAX_SIZE - OBSTACLE_MIN_SIZE);
    const h = OBSTACLE_MIN_SIZE + stream.next() * (OBSTACLE_MAX_SIZE - OBSTACLE_MIN_SIZE);
    const fx = stream.next();
    const fy = stream.next();
    const spanX = width - w - 2 * g;
    const spanY = height - h - 2 * g;
    if (spanX < 0 || spanY < 0) continue;
    const c: Obstacle = { id: 0, x: g + w / 2 + fx * spanX, y: g + h / 2 + fy * spanY, width: w, height: h };
    if (clearOfObstacles(c, obs)) return c;
  }
  const s = OBSTACLE_MIN_SIZE;
  for (let y = g + s / 2; y <= height - g - s / 2; y += FALLBACK_STEP) {
    for (let x = g + s / 2; x <= width - g - s / 2; x += FALLBACK_STEP) {
      const c: Obstacle = { id: 0, x, y, width: s, height: s };
      if (clearOfObstacles(c, obs)) return c;
    }
  }
  return null;
}

function randomTraits(stream: RngStream): GeneticTraits {
  const draw = ([lo, hi]: [number, number]): number => lo + stream.next() * (hi - lo);
  return {
    bodySize: draw(TRAIT_BOUNDS.bodySize),
    maxSpeed: draw(TRAIT_BOUNDS.maxSpeed),
    sensorRange: draw(TRAIT_BOUNDS.sensorRange),
  };
}

/**
 * THE shared world initializer (Genesis, Reset, Experiment Runner, Reseed).
 *
 * Uses only the world stream (positions, sizes, headings) and the genome stream (brain
 * weights, traits). The mutation stream is never touched, and mutationRate/mutationStrength
 * are only copied into `condition`, so Tick 0 does not depend on them (Requirement 4.9).
 * Ids are assigned ascending: obstacles, then food, then organisms.
 */
export function createWorld(seed: number, settings: GenesisSettings, condition: Condition): World {
  const streams = deriveStreams(seed);
  const { worldStream, genomeStream } = streams;
  const { worldWidth: width, worldHeight: height } = settings;

  const world: World = {
    seed,
    width,
    height,
    tick: 0,
    organisms: new Map(),
    predators: new Map(),
    food: new Map(),
    obstacles: new Map(),
    streams,
    condition: cloneCondition(condition),
    settings: { ...settings },
    interventionLog: [],
    nextEntityId: 1,
    foodSpawnAccumulator: 0,
    famineTicksRemaining: 0,
    disasterEvents: [],
    recentDeaths: [],
    totalBirths: 0,
    totalDeaths: 0,
    extinct: false,
  };

  // Obstacles keep OBSTACLE_GAP from the world edges and from each other. Bounded random
  // rejection first, then a deterministic scan with a minimum-size obstacle. An obstacle
  // is only dropped if the world has no room left for one (never for realistic settings).
  for (let i = 0; i < settings.obstacleCount; i++) {
    const o = placeObstacle(worldStream, width, height, world.obstacles.values());
    if (!o) continue;
    o.id = world.nextEntityId++;
    world.obstacles.set(o.id, o);
  }

  // Food
  for (let i = 0; i < settings.foodCount; i++) {
    const p = placePoint(worldStream, width, height, FOOD_RADIUS, world.obstacles.values());
    const id = world.nextEntityId++;
    world.food.set(id, { id, x: p.x, y: p.y, energyValue: FOOD_ENERGY });
  }

  // Organisms: genome first (genome stream), then position and heading (world stream).
  for (let i = 0; i < settings.organismCount; i++) {
    const brain = randomBrainWeights(genomeStream);
    const traits = randomTraits(genomeStream);
    const p = placePoint(worldStream, width, height, traits.bodySize, world.obstacles.values());
    const heading = worldStream.next() * 2 * Math.PI;
    const id = world.nextEntityId++;
    const organism: Organism = {
      id,
      x: p.x,
      y: p.y,
      heading,
      speed: 0,
      energy: INITIAL_ENERGY,
      age: 0,
      genome: { brain, traits },
      parentId: null,
      generation: 0,
      energyGained: 0,
      energySpent: 0,
      foodsConsumed: 0,
      offspringCount: 0,
      lastInputs: new Float32Array(BRAIN_INPUT_SIZE),
      lastOutputs: new Float32Array(BRAIN_OUTPUT_SIZE),
    };
    world.organisms.set(id, organism);
  }

  return world;
}
