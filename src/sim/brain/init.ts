import type { RngStream } from '../prng/rngStream';
import {
  BRAIN_HIDDEN_SIZE,
  BRAIN_INPUT_SIZE,
  BRAIN_OUTPUT_SIZE,
  type BrainWeights,
} from './types';

/** Standard deviation of the initial Gaussian weights and biases. */
export const BRAIN_INIT_STDDEV = 0.5;

/**
 * Random initial Brain. Pass the genome stream only. Draw order is fixed: w1, b1, w2, b2,
 * one Gaussian draw per value.
 */
export function randomBrainWeights(stream: RngStream): BrainWeights {
  const fill = (n: number): Float32Array => {
    const a = new Float32Array(n);
    for (let i = 0; i < n; i++) a[i] = stream.nextGaussian(0, BRAIN_INIT_STDDEV);
    return a;
  };
  const w1 = fill(BRAIN_HIDDEN_SIZE * BRAIN_INPUT_SIZE);
  const b1 = fill(BRAIN_HIDDEN_SIZE);
  const w2 = fill(BRAIN_OUTPUT_SIZE * BRAIN_HIDDEN_SIZE);
  const b2 = fill(BRAIN_OUTPUT_SIZE);
  return { w1, b1, w2, b2 };
}
