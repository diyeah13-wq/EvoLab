import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { nextUint32 } from '../../src/sim/prng/mulberry32';
import { createRngStream } from '../../src/sim/prng/rngStream';
import { deriveStreams } from '../../src/sim/prng/streams';

const fresh = (seed: number) => createRngStream({ s: seed >>> 0, spare: null });

/** Independently written copy of the published Mulberry32 reference algorithm (returns uint32). */
function referenceMulberry32(seed: number): () => number {
  let a = seed | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return (t ^ (t >>> 14)) >>> 0;
  };
}

const seedArb = fc.integer({ min: 0, max: 0xffffffff });

describe('Property 18: PRNG reproducibility and range', () => {
  it('same seed gives the same sequence', () => {
    // **Validates: Requirements 14.4.11, 5.1**
    fc.assert(
      fc.property(seedArb, fc.integer({ min: 1, max: 200 }), (seed, n) => {
        const a = fresh(seed);
        const b = fresh(seed);
        for (let i = 0; i < n; i++) expect(a.next()).toBe(b.next());
      }),
      { numRuns: 100 },
    );
  });

  it('next() outputs lie in [0, 1)', () => {
    // **Validates: Requirements 14.4.11, 5.1**
    fc.assert(
      fc.property(seedArb, (seed) => {
        const r = fresh(seed);
        for (let i = 0; i < 500; i++) {
          const v = r.next();
          expect(v).toBeGreaterThanOrEqual(0);
          expect(v).toBeLessThan(1);
        }
      }),
      { numRuns: 100 },
    );
  });

  it('nextInt(max) is an integer in [0, max)', () => {
    // **Validates: Requirements 14.4.11, 5.1**
    fc.assert(
      fc.property(seedArb, fc.integer({ min: 1, max: 1_000_000 }), (seed, max) => {
        const r = fresh(seed);
        for (let i = 0; i < 100; i++) {
          const v = r.nextInt(max);
          expect(Number.isInteger(v)).toBe(true);
          expect(v).toBeGreaterThanOrEqual(0);
          expect(v).toBeLessThan(max);
        }
      }),
      { numRuns: 100 },
    );
  });

  it('derived streams are different and independent of each other', () => {
    // **Validates: Requirements 14.4.11, 5.1**
    fc.assert(
      fc.property(seedArb, (seed) => {
        const s = deriveStreams(seed);
        const w = Array.from({ length: 8 }, () => s.worldStream.next());
        const g = Array.from({ length: 8 }, () => s.genomeStream.next());
        const m = Array.from({ length: 8 }, () => s.mutationStream.next());
        expect(w).not.toEqual(g);
        expect(w).not.toEqual(m);
        expect(g).not.toEqual(m);

        // Drawing from one stream never changes another's sequence.
        const a = deriveStreams(seed);
        const b = deriveStreams(seed);
        for (let i = 0; i < 50; i++) a.worldStream.next();
        for (let i = 0; i < 8; i++) expect(a.genomeStream.next()).toBe(b.genomeStream.next());
        for (let i = 0; i < 8; i++) expect(a.mutationStream.next()).toBe(b.mutationStream.next());
      }),
      { numRuns: 100 },
    );
  });

  it('deriveStreams is reproducible for the same seed', () => {
    // **Validates: Requirements 14.4.11, 5.1**
    fc.assert(
      fc.property(seedArb, (seed) => {
        const a = deriveStreams(seed);
        const b = deriveStreams(seed);
        for (let i = 0; i < 20; i++) {
          expect(a.worldStream.next()).toBe(b.worldStream.next());
          expect(a.genomeStream.next()).toBe(b.genomeStream.next());
          expect(a.mutationStream.next()).toBe(b.mutationStream.next());
        }
      }),
      { numRuns: 100 },
    );
  });
});

describe('Mulberry32 unit tests', () => {
  const FIXED: Record<number, number[]> = {
    0: [1144304738, 1416247, 958946056, 627933444, 2007157716, 2340967985],
    42: [2581720956, 1925393290, 3661312704, 2876485805, 750819978, 2261697747],
  };

  it.each([0, 42])('seed %i gives the fixed first outputs', (seed) => {
    const state = { s: seed };
    const got = FIXED[seed].map(() => nextUint32(state));
    expect(got).toEqual(FIXED[seed]);

    const r = fresh(seed);
    expect(FIXED[seed].map(() => r.next())).toEqual(FIXED[seed].map((v) => v / 4294967296));
  });

  it('matches the published reference algorithm over many seeds', () => {
    fc.assert(
      fc.property(seedArb, (seed) => {
        const ref = referenceMulberry32(seed);
        const state = { s: seed };
        for (let i = 0; i < 100; i++) expect(nextUint32(state)).toBe(ref());
      }),
      { numRuns: 100 },
    );
  });

  it('Gaussian spare is cached after the first draw and cleared by the second', () => {
    const r = fresh(7);
    expect(r.state.spare).toBeNull();
    r.nextGaussian(0, 1);
    expect(r.state.spare).not.toBeNull();
    const sAfterFirst = r.state.s;
    const spare = r.state.spare as number;

    // Second draw uses the spare, consumes no uniform draw, and clears it.
    expect(r.nextGaussian(0, 1)).toBe(spare);
    expect(r.state.s).toBe(sAfterFirst);
    expect(r.state.spare).toBeNull();

    // Third draw generates a new pair.
    r.nextGaussian(0, 1);
    expect(r.state.s).not.toBe(sAfterFirst);
    expect(r.state.spare).not.toBeNull();
  });

  it('Gaussian applies mean and stddev to the spare, and clone preserves it', () => {
    const r = fresh(11);
    const z1 = r.nextGaussian(0, 1);
    const c = r.clone();
    const spare = r.state.spare as number;
    expect(c.state.spare).toBe(spare);
    expect(c.nextGaussian(10, 2)).toBe(10 + 2 * spare);
    expect(r.nextGaussian(0, 1)).toBe(spare);
    expect(Number.isFinite(z1)).toBe(true);
  });

  it('nextInt rejects non-positive or non-integer bounds', () => {
    const r = fresh(1);
    expect(() => r.nextInt(0)).toThrow(RangeError);
    expect(() => r.nextInt(1.5)).toThrow(RangeError);
  });
});
