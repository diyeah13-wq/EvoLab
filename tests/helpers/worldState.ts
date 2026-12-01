import type { World } from '../../src/sim/world/types';

const arr = (a: ArrayLike<number>): number[] => Array.from(a);

/**
 * Complete plain-data view of a World's simulation state, for deep-equality comparisons
 * (determinism, pause/resume, intervention-log replay). Maps are emitted as arrays in
 * iteration (ascending id) order; typed arrays become number arrays; PRNG streams are
 * captured through their `.state`.
 */
export function serializeWorld(world: World) {
  return {
    seed: world.seed,
    width: world.width,
    height: world.height,
    tick: world.tick,
    nextEntityId: world.nextEntityId,
    foodSpawnAccumulator: world.foodSpawnAccumulator,
    famineTicksRemaining: world.famineTicksRemaining,
    totalBirths: world.totalBirths,
    totalDeaths: world.totalDeaths,
    extinct: world.extinct,
    condition: { ...world.condition },
    settings: { ...world.settings },
    interventionLog: JSON.parse(JSON.stringify(world.interventionLog)) as unknown,
    disasterEvents: world.disasterEvents.map((e) => ({ ...e })),
    organisms: Array.from(world.organisms.values()).map((o) => ({
      id: o.id,
      x: o.x,
      y: o.y,
      heading: o.heading,
      speed: o.speed,
      energy: o.energy,
      age: o.age,
      parentId: o.parentId,
      generation: o.generation,
      energyGained: o.energyGained,
      energySpent: o.energySpent,
      foodsConsumed: o.foodsConsumed,
      offspringCount: o.offspringCount,
      genome: {
        brain: {
          w1: arr(o.genome.brain.w1),
          b1: arr(o.genome.brain.b1),
          w2: arr(o.genome.brain.w2),
          b2: arr(o.genome.brain.b2),
        },
        traits: { ...o.genome.traits },
      },
    })),
    predators: Array.from(world.predators.values()).map((p) => ({ ...p })),
    food: Array.from(world.food.values()).map((f) => ({ ...f })),
    obstacles: Array.from(world.obstacles.values()).map((o) => ({ ...o })),
    recentDeaths: world.recentDeaths.map((d) => ({
      ...d,
      genome: {
        brain: {
          w1: arr(d.genome.brain.w1),
          b1: arr(d.genome.brain.b1),
          w2: arr(d.genome.brain.w2),
          b2: arr(d.genome.brain.b2),
        },
        traits: { ...d.genome.traits },
      },
    })),
    streams: {
      world: { ...world.streams.worldStream.state },
      genome: { ...world.streams.genomeStream.state },
      mutation: { ...world.streams.mutationStream.state },
    },
  };
}

export type SerializedWorld = ReturnType<typeof serializeWorld>;
