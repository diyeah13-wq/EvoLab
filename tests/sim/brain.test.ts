import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { forward } from '../../src/sim/brain/forward';
import { randomBrainWeights } from '../../src/sim/brain/init';
import {
  BRAIN_HIDDEN_SIZE,
  BRAIN_INPUT_SIZE,
  BRAIN_OUTPUT_SIZE,
  BRAIN_PARAM_COUNT,
  type BrainWeights,
} from '../../src/sim/brain/types';
import { createRngStream } from '../../src/sim/prng/rngStream';

const f32 = () => fc.float({ noNaN: true, noDefaultInfinity: true });
const f32Array = (n: number) => fc.array(f32(), { minLength: n, maxLength: n }).map((a) => Float32Array.from(a));

const weightsArb: fc.Arbitrary<BrainWeights> = fc.record({
  w1: f32Array(BRAIN_HIDDEN_SIZE * BRAIN_INPUT_SIZE),
  b1: f32Array(BRAIN_HIDDEN_SIZE),
  w2: f32Array(BRAIN_OUTPUT_SIZE * BRAIN_HIDDEN_SIZE),
  b2: f32Array(BRAIN_OUTPUT_SIZE),
});
const inputsArb = f32Array(BRAIN_INPUT_SIZE);

const zeroWeights = (): BrainWeights => ({
  w1: new Float32Array(BRAIN_HIDDEN_SIZE * BRAIN_INPUT_SIZE),
  b1: new Float32Array(BRAIN_HIDDEN_SIZE),
  w2: new Float32Array(BRAIN_OUTPUT_SIZE * BRAIN_HIDDEN_SIZE),
  b2: new Float32Array(BRAIN_OUTPUT_SIZE),
});

describe('Property 7: Brain output boundedness and determinism', () => {
  it('outputs are finite and within the closed range [-1, 1]', () => {
    // **Validates: Requirements 2.4, 2.7, 2.8, 14.4.8**
    fc.assert(
      fc.property(weightsArb, inputsArb, (w, x) => {
        const out = forward(w, x);
        expect(out.length).toBe(BRAIN_OUTPUT_SIZE);
        for (const v of out) {
          expect(Number.isFinite(v)).toBe(true);
          expect(v).toBeGreaterThanOrEqual(-1);
          expect(v).toBeLessThanOrEqual(1);
        }
      }),
      { numRuns: 200 },
    );
  });

  it('is deterministic across repeated calls and with or without an out buffer', () => {
    // **Validates: Requirements 2.4, 2.7, 2.8, 14.4.8**
    fc.assert(
      fc.property(weightsArb, inputsArb, (w, x) => {
        const first = Array.from(forward(w, x));
        const second = Array.from(forward(w, x));
        const buf = new Float32Array(BRAIN_OUTPUT_SIZE).fill(7);
        const returned = forward(w, x, buf);
        expect(returned).toBe(buf);
        expect(second).toEqual(first);
        expect(Array.from(buf)).toEqual(first);
        // A different call in between must not leak state.
        forward(w, new Float32Array(BRAIN_INPUT_SIZE).fill(1));
        expect(Array.from(forward(w, x))).toEqual(first);
      }),
      { numRuns: 200 },
    );
  });
});

describe('forward pass hand-computed examples', () => {
  it('zero weights give tanh(b2) outputs regardless of inputs', () => {
    const w = zeroWeights();
    w.b2[0] = 0.5;
    w.b2[1] = -1.25;
    const out = forward(w, Float32Array.from([1, -1, 0.5, 2, -3, 0, 1, 1]));
    expect(out[0]).toBeCloseTo(Math.tanh(0.5), 6);
    expect(out[1]).toBeCloseTo(Math.tanh(-1.25), 6);
  });

  it('zero weights and zero biases give zero outputs', () => {
    const out = forward(zeroWeights(), new Float32Array(BRAIN_INPUT_SIZE).fill(1));
    expect(Array.from(out)).toEqual([0, 0]);
  });

  it('hidden biases propagate through zero input weights: tanh(w2 * tanh(b1) + b2)', () => {
    const w = zeroWeights();
    w.b1[0] = 0.5;
    w.w2[0] = 2; // output 0 <- hidden 0
    w.w2[BRAIN_HIDDEN_SIZE] = -1; // output 1 <- hidden 0
    w.b2[0] = -0.25;
    w.b2[1] = 0.125;
    const out = forward(w, new Float32Array(BRAIN_INPUT_SIZE).fill(3));
    const h0 = Math.tanh(0.5);
    expect(out[0]).toBeCloseTo(Math.tanh(2 * h0 - 0.25), 6);
    expect(out[1]).toBeCloseTo(Math.tanh(-1 * h0 + 0.125), 6);
  });

  it('specific weight configuration matches a manual computation', () => {
    // All values are exactly representable in float32.
    const w = zeroWeights();
    // hidden 0: tanh(0.125 + 0.5*1 + (-0.25)*2) = tanh(0.125)
    w.w1[0 * 8 + 0] = 0.5;
    w.w1[0 * 8 + 1] = -0.25;
    w.b1[0] = 0.125;
    // hidden 1: tanh(-0.5 + 1.5*(-1)) = tanh(-2) using input 2
    w.w1[1 * 8 + 2] = 1.5;
    w.b1[1] = -0.5;
    // outputs
    w.w2[0 * 8 + 0] = 2;
    w.w2[0 * 8 + 1] = 0.5;
    w.b2[0] = -0.25;
    w.w2[1 * 8 + 1] = -1;
    w.b2[1] = 0.5;
    const x = Float32Array.from([1, 2, -1, 0, 0, 0, 0, 0]);

    const h0 = Math.tanh(0.125);
    const h1 = Math.tanh(-2);
    // Other hidden units have zero weights and bias: tanh(0) = 0.
    const expected0 = Math.tanh(2 * h0 + 0.5 * h1 - 0.25);
    const expected1 = Math.tanh(-1 * h1 + 0.5);

    const out = forward(w, x);
    expect(out[0]).toBeCloseTo(expected0, 6);
    expect(out[1]).toBeCloseTo(expected1, 6);
  });
});

describe('randomBrainWeights', () => {
  const fresh = (seed: number) => createRngStream({ s: seed >>> 0, spare: null });
  const flat = (w: BrainWeights) => [...w.w1, ...w.b1, ...w.w2, ...w.b2];

  it('has 90 parameters with the expected layer sizes', () => {
    const w = randomBrainWeights(fresh(1));
    expect(w.w1.length).toBe(64);
    expect(w.b1.length).toBe(8);
    expect(w.w2.length).toBe(16);
    expect(w.b2.length).toBe(2);
    expect(flat(w).length).toBe(BRAIN_PARAM_COUNT);
    expect(BRAIN_PARAM_COUNT).toBe(90);
  });

  it('is reproducible from the same stream seed and differs for another seed', () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 0xffffffff }), (seed) => {
        expect(flat(randomBrainWeights(fresh(seed)))).toEqual(flat(randomBrainWeights(fresh(seed))));
      }),
      { numRuns: 50 },
    );
    expect(flat(randomBrainWeights(fresh(1)))).not.toEqual(flat(randomBrainWeights(fresh(2))));
  });
});
