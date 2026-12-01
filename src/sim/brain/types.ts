/** Fixed 8-8-2 topology (Requirement 4.5: constant per run, not user-configurable). */
export interface BrainTopology {
  inputSize: 8;
  hiddenSize: 8;
  outputSize: 2;
}

export const BRAIN_TOPOLOGY: BrainTopology = { inputSize: 8, hiddenSize: 8, outputSize: 2 };

export const BRAIN_INPUT_SIZE = 8;
export const BRAIN_HIDDEN_SIZE = 8;
export const BRAIN_OUTPUT_SIZE = 2;

/**
 * Brain parameters. Layout (row-major, one row per destination unit):
 *   hidden[j] = tanh(b1[j] + sum_i w1[j * 8 + i] * input[i])
 *   output[k] = tanh(b2[k] + sum_j w2[k * 8 + j] * hidden[j])
 * Canonical flat order (used by mutation): w1, b1, w2, b2.
 */
export interface BrainWeights {
  w1: Float32Array; // hiddenSize * inputSize = 64
  b1: Float32Array; // hiddenSize = 8
  w2: Float32Array; // outputSize * hiddenSize = 16
  b2: Float32Array; // outputSize = 2
}

/** 8*8 + 8 + 8*2 + 2 */
export const BRAIN_PARAM_COUNT = 90;
