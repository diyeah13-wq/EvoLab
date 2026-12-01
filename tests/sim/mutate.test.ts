import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { randomBrainWeights } from '../../src/sim/brain/init';
import { mutate } from '../../src/sim/genome/mutate';
import type { Genome, TraitBounds } from '../../src/sim/genome/types';
import { deriveStreams } from '../../src/sim/prng/streams';

const bounds: TraitBounds = { bodySize: [4, 12], maxSpeed: [1, 5], sensorRange: [40, 160] };

function makeGenome(seed: number): Genome {
  const { genomeStream } = deriveStreams(seed);
  return {
    brain: randomBrainWeights(genomeStream),
    traits: { bodySize: 8, maxSpeed: 3, sensorRange: 100 },
  };
}

describe('mutate', () => {
  it('rate 0 returns an equal deep copy and does not consume the stream', () => {
    const g = makeGenome(1);
    const stream = deriveStreams(2).mutationStream;
    const before = { ...stream.state };
    const c = mutate(g, 0, 0.5, bounds, stream);
    expect(c).toEqual(g);
    expect(c).not.toBe(g);
    expect(c.brain.w1.buffer).not.toBe(g.brain.w1.buffer);
    expect(c.traits).not.toBe(g.traits);
    expect(stream.state).toEqual(before);
  });

  it('does not modify the input and is deterministic for equal stream state', () => {
    const g = makeGenome(3);
    const snapshot = structuredClone(g);
    const a = mutate(g, 1, 0.3, bounds, deriveStreams(9).mutationStream);
    const b = mutate(g, 1, 0.3, bounds, deriveStreams(9).mutationStream);
    expect(g).toEqual(snapshot);
    expect(a).toEqual(b);
    expect(a).not.toEqual(g);
  });

  it('clamps traits to bounds', () => {
    const g = makeGenome(4);
    const c = mutate(g, 1, 1000, bounds, deriveStreams(5).mutationStream);
    for (const k of ['bodySize', 'maxSpeed', 'sensorRange'] as const) {
      expect(c.traits[k]).toBeGreaterThanOrEqual(bounds[k][0]);
      expect(c.traits[k]).toBeLessThanOrEqual(bounds[k][1]);
    }
  });
});

const traitKeys = ['bodySize', 'maxSpeed', 'sensorRange'] as const;

function advanced(seed: number, draws: number) {
  const s = deriveStreams(seed).mutationStream;
  for (let i = 0; i < draws; i++) s.next();
  return s;
}

describe('mutate properties', () => {
  // Feature: evolab, Property 5: Mutation identity at zero rate
  // **Validates: Requirements 4.3, 14.4.6**
  it('Property 5: rate 0 returns a deep-equal, non-aliased genome for any stream state', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 0xffffffff }),
        fc.integer({ min: 0, max: 0xffffffff }),
        fc.integer({ min: 0, max: 50 }),
        fc.double({ min: 0, max: 10, noNaN: true }),
        (genomeSeed, streamSeed, draws, strength) => {
          const g = makeGenome(genomeSeed);
          const snapshot = structuredClone(g);
          const stream = advanced(streamSeed, draws);
          const c = mutate(g, 0, strength, bounds, stream);
          expect(c).toEqual(g);
          expect(g).toEqual(snapshot);
          expect(c.traits).not.toBe(g.traits);
          expect(c.brain).not.toBe(g.brain);
          for (const k of ['w1', 'b1', 'w2', 'b2'] as const) {
            expect(c.brain[k]).not.toBe(g.brain[k]);
            expect(c.brain[k].buffer).not.toBe(g.brain[k].buffer);
          }
        },
      ),
      { numRuns: 100 },
    );
  });

  // Feature: evolab, Property 6: Trait bounds preserved under mutation
  // **Validates: Requirements 4.4, 14.4.7**
  it('Property 6: repeated mutation keeps traits in bounds and all values finite', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 0xffffffff }),
        fc.integer({ min: 0, max: 0xffffffff }),
        fc.record({
          bodySize: fc.double({ min: bounds.bodySize[0], max: bounds.bodySize[1], noNaN: true }),
          maxSpeed: fc.double({ min: bounds.maxSpeed[0], max: bounds.maxSpeed[1], noNaN: true }),
          sensorRange: fc.double({ min: bounds.sensorRange[0], max: bounds.sensorRange[1], noNaN: true }),
        }),
        fc.double({ min: 0, max: 1, noNaN: true }),
        fc.double({ min: 0, max: 100, noNaN: true }),
        fc.integer({ min: 1, max: 50 }),
        (genomeSeed, streamSeed, traits, rate, strength, generations) => {
          let g: Genome = { ...makeGenome(genomeSeed), traits };
          const stream = deriveStreams(streamSeed).mutationStream;
          for (let i = 0; i < generations; i++) {
            g = mutate(g, rate, strength, bounds, stream);
            for (const k of traitKeys) {
              expect(Number.isFinite(g.traits[k])).toBe(true);
              expect(g.traits[k]).toBeGreaterThanOrEqual(bounds[k][0]);
              expect(g.traits[k]).toBeLessThanOrEqual(bounds[k][1]);
            }
            for (const arr of [g.brain.w1, g.brain.b1, g.brain.w2, g.brain.b2]) {
              for (const v of arr) expect(Number.isFinite(v)).toBe(true);
            }
          }
        },
      ),
      { numRuns: 100 },
    );
  });
});