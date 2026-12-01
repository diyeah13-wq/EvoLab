import { BRAIN_INPUT_SIZE, BRAIN_OUTPUT_SIZE } from '../brain/types';
import type { Obstacle, Organism } from '../entities/types';
import { mutate } from '../genome/mutate';
import { resolveCollisions, type Point } from './collision';
import {
  ENERGY_TRANSFER_FRACTION,
  MAX_LIFESPAN,
  MIN_REPRODUCTION_AGE,
  OFFSPRING_SPAWN_DISTANCE,
  REPRODUCTION_COST,
  REPRODUCTION_THRESHOLD,
  TRAIT_BOUNDS,
} from './energy';
import { fitness, foragingEfficiency } from './fitness';
import type { World } from './types';

/** Most DeathRecords kept in world.recentDeaths between sampler drains; oldest are dropped. */
export const MAX_RECENT_DEATHS = 4000;

/** True when `org` meets the energy and age requirements (population cap checked separately). */
export function canReproduce(org: Organism): boolean {
  return org.energy >= REPRODUCTION_THRESHOLD && org.age > MIN_REPRODUCTION_AGE;
}

/**
 * Reproduction phase. `parents` are the organisms alive at the start of the tick in
 * ascending id order; offspring are appended to world.organisms and are never in
 * `parents`, so they cannot reproduce in the tick they are born. Each parent makes at most
 * one offspring. At the population cap reproduction is deferred (the parent keeps its
 * energy). Parents are never chosen by fitness. Randomness: offset and heading from the
 * world stream, genome mutation from the mutation stream.
 */
export function runReproduction(
  world: World,
  parents: readonly Organism[],
  obstacles: readonly Obstacle[],
): void {
  const { worldStream, mutationStream } = world.streams;
  const cap = world.settings.populationCap;
  const pos: Point = { x: 0, y: 0 };

  for (let i = 0; i < parents.length; i++) {
    const parent = parents[i];
    if (world.organisms.size >= cap) return; // deferred for every remaining parent
    if (!canReproduce(parent)) continue;

    parent.energy -= REPRODUCTION_COST;

    const genome = mutate(
      parent.genome,
      world.condition.mutationRate,
      world.condition.mutationStrength,
      TRAIT_BOUNDS,
      mutationStream,
    );
    const angle = worldStream.next() * 2 * Math.PI;
    const heading = worldStream.next() * 2 * Math.PI;
    pos.x = parent.x + Math.cos(angle) * OFFSPRING_SPAWN_DISTANCE;
    pos.y = parent.y + Math.sin(angle) * OFFSPRING_SPAWN_DISTANCE;
    resolveCollisions(pos, genome.traits.bodySize, world.width, world.height, obstacles);

    const id = world.nextEntityId++;
    world.organisms.set(id, {
      id,
      x: pos.x,
      y: pos.y,
      heading,
      speed: 0,
      energy: REPRODUCTION_COST * ENERGY_TRANSFER_FRACTION,
      age: 0,
      genome,
      parentId: parent.id,
      generation: parent.generation + 1,
      energyGained: 0,
      energySpent: 0,
      foodsConsumed: 0,
      offspringCount: 0,
      lastInputs: new Float32Array(BRAIN_INPUT_SIZE),
      lastOutputs: new Float32Array(BRAIN_OUTPUT_SIZE),
    });
    parent.offspringCount += 1;
    world.totalBirths += 1;
  }
}

/**
 * Death phase: removes organisms with energy <= 0 ('starvation') or age >= MAX_LIFESPAN
 * ('oldAge'; starvation wins if both hold), records a DeathRecord for each, and sets
 * world.extinct when nobody is left. Removal happens after iteration.
 */
export function runDeaths(world: World): void {
  const dead: number[] = [];
  for (const org of world.organisms.values()) {
    const cause = org.energy <= 0 ? 'starvation' : org.age >= MAX_LIFESPAN ? 'oldAge' : null;
    if (cause === null) continue;
    dead.push(org.id);
    world.recentDeaths.push({
      organismId: org.id,
      tick: world.tick,
      cause,
      age: org.age,
      offspringCount: org.offspringCount,
      generation: org.generation,
      fitness: fitness(org.age, org.offspringCount),
      foodsConsumed: org.foodsConsumed,
      foragingEfficiency: foragingEfficiency(org.energyGained, org.energySpent),
      genome: org.genome,
    });
  }
  for (const id of dead) world.organisms.delete(id);
  world.totalDeaths += dead.length;

  const excess = world.recentDeaths.length - MAX_RECENT_DEATHS;
  if (excess > 0) world.recentDeaths.splice(0, excess);

  if (world.organisms.size === 0) world.extinct = true;
}
