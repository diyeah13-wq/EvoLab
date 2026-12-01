import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { step } from '../../src/sim/engine';
import { SimulationHost, type SpeedMultiplier } from '../../src/host/SimulationHost';
import { applyMode, buildWorld, conditionArb, genesisSettings, type Mode } from '../helpers/worldSetup';
import { serializeWorld } from '../helpers/worldState';

const modeArb = fc.constantFrom<Mode>('normal', 'primed', 'primed', 'aged');

describe('Property 2: Pause/resume invariance', () => {
  it('stepping N ticks in one batch equals any partition into chunks (incl. empty chunks) on one engine', () => {
    // **Validates: Requirements 5.5, 14.4.2**
    let births = 0;
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 0xffffffff }),
        fc.integer({ min: 5, max: 30 }),
        fc.integer({ min: 10, max: 80 }),
        fc.integer({ min: 0, max: 8 }),
        conditionArb,
        modeArb,
        fc.integer({ min: 0, max: 300 }),
        fc.array(fc.integer({ min: 0, max: 400 }), { minLength: 1, maxLength: 20 }),
        (seed, orgs, food, obstacles, condition, mode, total, rawCuts) => {
          // Partition `total` ticks: each raw value is a chunk size, clamped to what remains;
          // any leftover goes in a final chunk. Zero-size chunks are kept.
          const chunks: number[] = [];
          let left = total;
          for (const c of rawCuts) {
            const n = Math.min(c % (total + 1), left);
            chunks.push(n);
            left -= n;
          }
          chunks.push(left);

          const batched = buildWorld(seed, orgs, food, obstacles, condition, mode);
          const split = buildWorld(seed, orgs, food, obstacles, condition, mode);
          step(batched, total);
          for (const n of chunks) step(split, n);

          expect(split.tick).toBe(batched.tick);
          expect(serializeWorld(split)).toEqual(serializeWorld(batched));
          births += batched.totalBirths;
        },
      ),
      { numRuns: 120 },
    );
    expect(births).toBeGreaterThan(0);
  });

  it('host: random pause/resume/speed interleavings reach the same state as stepping a fresh world to that tick', () => {
    // **Validates: Requirements 5.5, 14.4.2**
    type Op =
      | { kind: 'frame'; ms: number }
      | { kind: 'pause' }
      | { kind: 'resume' }
      | { kind: 'speed'; speed: SpeedMultiplier };
    const opArb: fc.Arbitrary<Op> = fc.oneof(
      { weight: 5, arbitrary: fc.integer({ min: 0, max: 200 }).map((ms): Op => ({ kind: 'frame', ms })) },
      { weight: 2, arbitrary: fc.constant<Op>({ kind: 'pause' }) },
      { weight: 2, arbitrary: fc.constant<Op>({ kind: 'resume' }) },
      {
        weight: 2,
        arbitrary: fc.constantFrom<SpeedMultiplier>(0.5, 1, 2, 5, 10).map((speed): Op => ({ kind: 'speed', speed })),
      },
    );

    let totalTicks = 0;
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 0xffffffff }),
        fc.integer({ min: 5, max: 20 }),
        conditionArb,
        modeArb,
        fc.array(opArb, { minLength: 1, maxLength: 60 }),
        (seed, orgs, condition, mode, ops) => {
          // Fake clock and manual frame queue (same approach as SimulationHost.test.ts).
          let t = 0;
          let pending = null as (() => void) | null;
          let handle = 1;
          const settings = genesisSettings(orgs, 40, 3);
          const host = new SimulationHost({
            seed,
            settings,
            condition,
            now: () => t,
            requestFrame: (cb) => {
              pending = cb;
              return handle++;
            },
            cancelFrame: () => {
              pending = null;
            },
          });
          applyMode(host.getWorld(), mode);

          for (const op of ops) {
            if (op.kind === 'frame') {
              t += op.ms;
              const cb = pending;
              pending = null;
              cb?.();
            } else if (op.kind === 'pause') host.pause();
            else if (op.kind === 'resume') host.resume();
            else host.setSpeed(op.speed);
          }

          const T = host.getSnapshot().tick;
          totalTicks += T;
          const fresh = buildWorld(seed, orgs, 40, 3, condition, mode);
          step(fresh, T);
          expect(host.getWorld().tick).toBe(T);
          expect(serializeWorld(host.getWorld())).toEqual(serializeWorld(fresh));
          host.dispose();
        },
      ),
      { numRuns: 100 },
    );
    expect(totalTicks).toBeGreaterThan(0);
  });
});
