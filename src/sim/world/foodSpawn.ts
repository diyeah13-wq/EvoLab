import { FOOD_ENERGY, FOOD_RADIUS, TICK_RATE } from './energy';
import { placePoint } from './init';
import type { World } from './types';

/**
 * Food spawn phase (tick phase 11).
 *
 * - During a famine (famineTicksRemaining > 0) nothing spawns, the counter is decremented
 *   and the fractional carry is left untouched.
 * - Otherwise foodSpawnRate / TICK_RATE is added to world.foodSpawnAccumulator and
 *   floor(accumulator) items are spawned, the fractional part being carried over.
 * - Total food never exceeds condition.foodMax; spawns that do not fit are dropped.
 * - Positions come from the world stream (bounded rejection sampling outside obstacles,
 *   within bounds). New items take ascending ids from nextEntityId.
 */
export function spawnFood(world: World): void {
  if (world.famineTicksRemaining > 0) {
    world.famineTicksRemaining -= 1;
    return;
  }
  const rate = world.condition.foodSpawnRate;
  if (!(rate > 0)) return;

  world.foodSpawnAccumulator += rate / TICK_RATE;
  // Epsilon absorbs float drift (e.g. 300 additions of 4/30 sum to 39.99999...).
  const due = Math.floor(world.foodSpawnAccumulator + 1e-9);
  world.foodSpawnAccumulator = Math.max(0, world.foodSpawnAccumulator - due);

  const room = Math.max(0, Math.floor(world.condition.foodMax) - world.food.size);
  const count = Math.min(due, room);
  for (let i = 0; i < count; i++) {
    const p = placePoint(world.streams.worldStream, world.width, world.height, FOOD_RADIUS, world.obstacles.values());
    const id = world.nextEntityId++;
    world.food.set(id, { id, x: p.x, y: p.y, energyValue: FOOD_ENERGY });
  }
}
