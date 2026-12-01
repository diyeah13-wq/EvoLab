import type { BrainWeights } from '../brain/types';
import type { RngStream } from '../prng/rngStream';
import { TRAIT_KEYS, type Genome, type GeneticTraits, type TraitBounds } from './types';

/** Deep copy with no shared buffers. */
export function cloneGenome(genome: Genome): Genome {
  const { w1, b1, w2, b2 } = genome.brain;
  return {
    brain: { w1: w1.slice(), b1: b1.slice(), w2: w2.slice(), b2: b2.slice() },
    traits: { ...genome.traits },
  };
}

function clamp(v: number, [lo, hi]: [number, number]): number {
  return v < lo ? lo : v > hi ? hi : v;
}

/**
 * Returns a mutated copy of `genome`; the input is never modified.
 *
 * Values are visited in a fixed order: w1, b1, w2, b2, bodySize, maxSpeed, sensorRange.
 * For each value one uniform draw from `stream` decides whether it mutates (draw < rate).
 * If so, one Gaussian draw with stddev = `strength` (absolute, in the value's own units)
 * is added. Trait results are clamped to `bounds`; brain weights are unbounded.
 *
 * When `rate <= 0` the result is an exact deep copy and the stream is not consumed.
 * Pass the mutation stream only.
 */
export function mutate(
  genome: Genome,
  rate: number,
  strength: number,
  bounds: TraitBounds,
  stream: RngStream,
): Genome {
  const child = cloneGenome(genome);
  if (rate <= 0) return child;

  const brain: BrainWeights = child.brain;
  for (const arr of [brain.w1, brain.b1, brain.w2, brain.b2]) {
    for (let i = 0; i < arr.length; i++) {
      if (stream.next() < rate) arr[i] += stream.nextGaussian(0, strength);
    }
  }

  const traits: GeneticTraits = child.traits;
  for (const key of TRAIT_KEYS) {
    if (stream.next() < rate) {
      traits[key] = clamp(traits[key] + stream.nextGaussian(0, strength), bounds[key]);
    }
  }
  return child;
}
