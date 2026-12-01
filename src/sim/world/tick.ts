import { forward } from '../brain/forward';
import { applyActions } from '../entities/actions';
import { buildSensorInputs, createObstacleHit, type ObstacleHit } from '../entities/sensors';
import type { FoodItem, Obstacle, Organism, Predator } from '../entities/types';
import { UniformGrid } from '../spatial/grid';
import { resolveCollisions, type Point } from './collision';
import { FOOD_RADIUS, MAX_ENERGY, metabolicCost } from './energy';
import { spawnFood } from './foodSpawn';
import { runDeaths, runReproduction } from './reproduction';
import type { World } from './types';

/** Grid cell edge in px; about half the largest sensor range. */
const GRID_CELL_SIZE = 100;

/**
 * Per-world reusable buffers. Never serialised and never read across ticks (every phase
 * fully rebuilds what it uses), so it cannot affect determinism.
 */
interface TickScratch {
  width: number;
  height: number;
  foodGrid: UniformGrid<FoodItem>;
  predatorGrid: UniformGrid<Predator>;
  organismGrid: UniformGrid<Organism>;
  foodList: FoodItem[];
  predatorList: Predator[];
  organismList: Organism[];
  obstacleList: Obstacle[];
  foodHits: FoodItem[];
  hit: ObstacleHit;
  pos: Point;
}

const scratchByWorld = new WeakMap<World, TickScratch>();

function getScratch(world: World): TickScratch {
  let s = scratchByWorld.get(world);
  if (s === undefined || s.width !== world.width || s.height !== world.height) {
    s = {
      width: world.width,
      height: world.height,
      foodGrid: new UniformGrid<FoodItem>(GRID_CELL_SIZE, world.width, world.height),
      predatorGrid: new UniformGrid<Predator>(GRID_CELL_SIZE, world.width, world.height),
      organismGrid: new UniformGrid<Organism>(GRID_CELL_SIZE, world.width, world.height),
      foodList: [],
      predatorList: [],
      organismList: [],
      obstacleList: [],
      foodHits: [],
      hit: createObstacleHit(),
      pos: { x: 0, y: 0 },
    };
    scratchByWorld.set(world, s);
  }
  return s;
}

/** Copies a Map's values into `out` in Map (ascending id) order, reusing the array. */
function fillList<T>(out: T[], map: Map<number, T>): T[] {
  out.length = 0;
  for (const v of map.values()) out.push(v);
  return out;
}

/**
 * Tick pipeline (design.md, "Tick pipeline order"). The order below is fixed every tick.
 * Each phase is a stub for now; later tasks fill them in. Phases iterate entities in
 * ascending id order and draw randomness only from world.streams.
 */

/** 1. Apply every Intervention in the log whose tick equals world.tick (task 9.2). */
export function phaseApplyInterventions(_world: World): void {}

/** 2. Rebuild the spatial grids for organisms, food, obstacles and predators (task 6.3). */
export function phaseRebuildGrids(world: World): void {
  const s = getScratch(world);
  s.foodGrid.rebuild(fillList(s.foodList, world.food));
  s.predatorGrid.rebuild(fillList(s.predatorList, world.predators));
  s.organismGrid.rebuild(fillList(s.organismList, world.organisms));
  fillList(s.obstacleList, world.obstacles);
}

/**
 * 3. Sense: build each organism's Sensor_Input_Vector into lastInputs (task 6.3).
 * Uses the lists and grids built in phase 2, so they must be current.
 */
export function phaseSense(world: World): void {
  const s = getScratch(world);
  const list = s.organismList;
  for (let i = 0; i < list.length; i++) {
    const org = list[i];
    buildSensorInputs(org.lastInputs, org, s.foodGrid, s.predatorGrid, s.obstacleList, s.hit);
  }
}

/** 4. Brain forward pass for each organism; writes lastOutputs (task 6.3). */
export function phaseBrain(world: World): void {
  const list = getScratch(world).organismList;
  for (let i = 0; i < list.length; i++) {
    const org = list[i];
    forward(org.genome.brain, org.lastInputs, org.lastOutputs);
  }
}

/**
 * 5. Apply actions (heading, speed) from the brain output, move along the new heading,
 * then clamp to the world bounds and push out of obstacles (task 6.3).
 */
export function phaseActions(world: World): void {
  const s = getScratch(world);
  const list = s.organismList;
  const pos = s.pos;
  for (let i = 0; i < list.length; i++) {
    const org = list[i];
    applyActions(org, org.lastOutputs);
    pos.x = org.x + Math.cos(org.heading) * org.speed;
    pos.y = org.y + Math.sin(org.heading) * org.speed;
    resolveCollisions(pos, org.genome.traits.bodySize, world.width, world.height, s.obstacleList);
    org.x = pos.x;
    org.y = pos.y;
  }
}

/** 6. Predator update: pursue or random-walk, contact damage with cooldown (task 10.1). */
export function phasePredators(_world: World): void {}

/**
 * 7. Eating (task 6.5). Organisms in ascending id order; each consumes at most one food item
 * per tick: the nearest one it touches (distance <= bodySize + FOOD_RADIUS), lowest id on a
 * distance tie. Food already eaten this tick is skipped, so the first organism in id order
 * wins a contested item. Credit is capped at MAX_ENERGY and energyGained records only the
 * amount actually credited (Requirement 9.4).
 */
export function phaseEating(world: World): void {
  const s = getScratch(world);
  const list = s.organismList;
  const hits = s.foodHits;
  for (let i = 0; i < list.length; i++) {
    const org = list[i];
    s.foodGrid.queryRadius(org.x, org.y, org.genome.traits.bodySize + FOOD_RADIUS, hits);
    // `hits` is sorted by ascending id, so a strict "<" keeps the lowest id on ties.
    let best: FoodItem | null = null;
    let bestD2 = 0;
    for (let k = 0; k < hits.length; k++) {
      const f = hits[k];
      if (!world.food.has(f.id)) continue; // eaten earlier this tick
      const dx = f.x - org.x;
      const dy = f.y - org.y;
      const d2 = dx * dx + dy * dy;
      if (best === null || d2 < bestD2) {
        best = f;
        bestD2 = d2;
      }
    }
    if (best === null) continue;
    world.food.delete(best.id);
    const credited = Math.min(best.energyValue, MAX_ENERGY - org.energy);
    const gain = credited > 0 ? credited : 0;
    org.energy += gain;
    org.energyGained += gain;
    org.foodsConsumed += 1;
  }
}

/**
 * 8. Metabolism (task 6.5): subtract metabolicCost, clamping energy at 0. energySpent counts
 * only the energy actually deducted. Every organism alive this tick ages by one tick here;
 * the death phase (task 6.8) then checks energy <= 0 and age >= MAX_LIFESPAN.
 */
export function phaseMetabolism(world: World): void {
  const list = getScratch(world).organismList;
  for (let i = 0; i < list.length; i++) {
    const org = list[i];
    const cost = metabolicCost(org, world.condition);
    const spent = Math.min(cost, org.energy);
    org.energy -= spent;
    org.energySpent += spent;
    org.age += 1;
  }
}

/** 9. Reproduction: threshold and age check, deferred at the population cap (task 6.8). */
export function phaseReproduction(world: World): void {
  const s = getScratch(world);
  // organismList holds the organisms alive at the start of the tick, in ascending id order.
  runReproduction(world, s.organismList, s.obstacleList);
}

/** 10. Death: energy <= 0 or age >= max lifespan; record DeathRecord and extinction (task 6.8). */
export function phaseDeath(world: World): void {
  runDeaths(world);
}

/** 11. Spawn food up to the cap, rate-limited, from the world stream (task 6.14). */
export function phaseFoodSpawn(world: World): void {
  spawnFood(world);
}

/** 12. Metrics sample when tick % interval == 0 (task 11.1). */
export function phaseMetrics(_world: World): void {}

/** The 12 phases in execution order. */
export const TICK_PHASES: ReadonlyArray<{ name: string; run: (world: World) => void }> = [
  { name: 'applyInterventions', run: phaseApplyInterventions },
  { name: 'rebuildGrids', run: phaseRebuildGrids },
  { name: 'sense', run: phaseSense },
  { name: 'brain', run: phaseBrain },
  { name: 'actions', run: phaseActions },
  { name: 'predators', run: phasePredators },
  { name: 'eating', run: phaseEating },
  { name: 'metabolism', run: phaseMetabolism },
  { name: 'reproduction', run: phaseReproduction },
  { name: 'death', run: phaseDeath },
  { name: 'foodSpawn', run: phaseFoodSpawn },
  { name: 'metrics', run: phaseMetrics },
];

/** Advances the world by exactly one tick, then increments world.tick. */
export function tickOnce(world: World): void {
  for (const phase of TICK_PHASES) phase.run(world);
  world.tick += 1;
}
