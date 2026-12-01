import {
  BRAIN_HIDDEN_SIZE,
  BRAIN_INPUT_SIZE,
  BRAIN_OUTPUT_SIZE,
  type BrainWeights,
} from './types';

// Scratch for hidden activations. Fully overwritten on every call, so it carries no state between calls.
const hiddenScratch = new Float64Array(BRAIN_HIDDEN_SIZE);

/**
 * Pure forward pass. Writes the 2 outputs (turn, thrust), each in (-1, 1), into `out`
 * (allocated only if not provided) and returns it.
 */
export function forward(
  weights: BrainWeights,
  inputs: Float32Array,
  out: Float32Array = new Float32Array(BRAIN_OUTPUT_SIZE),
): Float32Array {
  const { w1, b1, w2, b2 } = weights;
  const hidden = hiddenScratch;

  // Inputs are read once; the summation order (i = 0..7, left to right) is unchanged.
  const i0 = inputs[0];
  const i1 = inputs[1];
  const i2 = inputs[2];
  const i3 = inputs[3];
  const i4 = inputs[4];
  const i5 = inputs[5];
  const i6 = inputs[6];
  const i7 = inputs[7];
  for (let j = 0, row = 0; j < BRAIN_HIDDEN_SIZE; j++, row += BRAIN_INPUT_SIZE) {
    let sum = b1[j];
    sum += w1[row] * i0;
    sum += w1[row + 1] * i1;
    sum += w1[row + 2] * i2;
    sum += w1[row + 3] * i3;
    sum += w1[row + 4] * i4;
    sum += w1[row + 5] * i5;
    sum += w1[row + 6] * i6;
    sum += w1[row + 7] * i7;
    hidden[j] = Math.tanh(sum);
  }

  for (let k = 0; k < BRAIN_OUTPUT_SIZE; k++) {
    let sum = b2[k];
    const row = k * BRAIN_HIDDEN_SIZE;
    for (let j = 0; j < BRAIN_HIDDEN_SIZE; j++) {
      sum += w2[row + j] * hidden[j];
    }
    out[k] = Math.tanh(sum);
  }

  return out;
}
