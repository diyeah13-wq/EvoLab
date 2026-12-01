import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { createWorld } from '../../src/sim/world/init';
import type { World } from '../../src/sim/world/types';
import { BALANCED_CONDITION, DEFAULT_GENESIS_SETTINGS } from '../../src/sim/presets/presets';

/** Plain-data view of the Tick 0 state (streams are compared by their .state, not closures). */
function tick0Data(w: World) {
  return {
    tick: w.tick,
    nextEntityId: w.nextEntityId,
    organisms: Array.from(w.organisms.values()).map((o) => ({
      id: o.id,
      x: o.x,
      y: o.y,
      heading: o.heading,
      speed: o.speed,
      energy: o.energy,
      age: o.age,
      generation: o.generation,
      parentId: o.parentId,
      brain: {
        w1: Array.from(o.genome.brain.w1),
        b1: Array.from(o.genome.brain.b1),
        w2: Array.from(o.genome.brain.w2),
        b2: Array.from(o.genome.brain.b2),
      },
      traits: { ...o.genome.traits },
    })),
    food: Array.from(w.food.values()).map((f) => ({ ...f })),
    obstacles: Array.from(w.obstacles.values()).map((o) => ({ ...o })),
    streams: {
      world: { ...w.streams.worldStream.state },
      genome: { ...w.streams.genomeStream.state },
      mutation: { ...w.streams.mutationStream.state },
    },
  };
}

const mutationPair = fc.record({
  mutationRate: fc.double({ min: 0, max: 1, noNaN: true }),
  mutationStrength: fc.double({ min: 0, max: 1, noNaN: true }),
});

describe('Property 4: Mutation-rate-independent Tick 0', () => {
  it('createWorld yields identical Tick 0 state for any two mutation settings', () => {
    // **Validates: Requirements 4.9, 4.10, 14.4.5, 18.11**
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 0xffffffff }),
        fc.integer({ min: 1, max: 40 }),
        fc.integer({ min: 0, max: 80 }),
        fc.integer({ min: 0, max: 8 }),
        mutationPair,
        mutationPair,
        (seed, organismCount, foodCount, obstacleCount, a, b) => {
          fc.pre(a.mutationRate !== b.mutationRate || a.mutationStrength !== b.mutationStrength);
          const settings = { ...DEFAULT_GENESIS_SETTINGS, organismCount, foodCount, obstacleCount };
          const wa = createWorld(seed, settings, { ...BALANCED_CONDITION, ...a });
          const wb = createWorld(seed, settings, { ...BALANCED_CONDITION, ...b });
          expect(tick0Data(wa)).toEqual(tick0Data(wb));
          expect(wa.organisms.size).toBe(organismCount);
          expect(wa.food.size).toBe(foodCount);
          expect(wa.obstacles.size).toBe(obstacleCount);
        },
      ),
      { numRuns: 100 },
    );
  });
});
