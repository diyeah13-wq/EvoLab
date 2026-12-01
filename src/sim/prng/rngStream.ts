import { nextUint32, type RngState } from './mulberry32';

/** Complete serializable stream state: the Mulberry32 word plus the cached Box-Muller spare. */
export interface RngStreamState extends RngState {
  spare: number | null;
}

export interface RngStream {
  readonly state: RngStreamState;
  /** Uniform in [0, 1). */
  next(): number;
  /** Uniform integer in [0, maxExclusive). */
  nextInt(maxExclusive: number): number;
  /** Normal deviate via Box-Muller; the second value of each pair is cached. */
  nextGaussian(mean: number, stddev: number): number;
  clone(): RngStream;
}

/** Creates a stream from a full state (copied). Use `{ s: seed, spare: null }` for a fresh stream. */
export function createRngStream(initial: RngStreamState): RngStream {
  const state: RngStreamState = { s: initial.s >>> 0, spare: initial.spare };

  const next = (): number => nextUint32(state) / 4294967296;

  return {
    state,
    next,
    nextInt(maxExclusive: number): number {
      if (!Number.isInteger(maxExclusive) || maxExclusive <= 0) {
        throw new RangeError(`nextInt: maxExclusive must be a positive integer, got ${maxExclusive}`);
      }
      return Math.floor(next() * maxExclusive);
    },
    nextGaussian(mean: number, stddev: number): number {
      if (state.spare !== null) {
        const z = state.spare;
        state.spare = null;
        return mean + stddev * z;
      }
      const u1 = 1 - next(); // (0, 1], avoids log(0)
      const u2 = next();
      const r = Math.sqrt(-2 * Math.log(u1));
      const theta = 2 * Math.PI * u2;
      state.spare = r * Math.sin(theta);
      return mean + stddev * (r * Math.cos(theta));
    },
    clone(): RngStream {
      return createRngStream(state);
    },
  };
}
