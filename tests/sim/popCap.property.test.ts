import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { createWorld, step } from '../../src/sim/engine';
import { BALANCED_CONDITION, DEFAULT_GENESIS_SETTINGS } from '../../src/sim/presets/presets';
import { MAX_ENERGY, MIN_REPRODUCTION_AGE } from '../../src/sim/world/energy';
import { phaseRebuildGrids, phaseReproduction } from '../../src/sim/world/tick';

describe('Property 13: Reproduction deferral at population cap', () => {
  it('never exceeds the cap; deferred parents keep energy and offspringCount; no births when already at cap', () => {
    // **Validates: Requirements 3.9**
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 0xffffffff }),
        fc.integer({ min: 2, max: 30 }),
        fc.integer({ min: 0, max: 40 }),
        fc.double({ min: 0, max: 1, noNaN: true }),
        (seed, organismCount, extraRoom, mutationRate) => {
          // Cap between organismCount (already at cap) and organismCount + extraRoom.
          const populationCap = organismCount + (extraRoom % (organismCount + 1));
          const w = createWorld(
            seed,
            { ...DEFAULT_GENESIS_SETTINGS, organismCount, foodCount: 0, obstacleCount: 3, populationCap },
            { ...BALANCED_CONDITION, mutationRate },
          );
          const parents = [...w.organisms.values()];
          for (const p of parents) {
            p.energy = MAX_ENERGY;
            p.age = MIN_REPRODUCTION_AGE + 1;
          }
          const before = new Map(parents.map((p) => [p.id, { energy: p.energy, offspring: p.offspringCount }]));
          const births0 = w.totalBirths;
          const room = populationCap - organismCount;

          phaseRebuildGrids(w);
          phaseReproduction(w);

          expect(w.organisms.size).toBeLessThanOrEqual(populationCap);
          // All parents are eligible, so births fill exactly the available room (at most one each).
          const births = w.totalBirths - births0;
          expect(births).toBe(Math.min(room, organismCount));
          expect(w.organisms.size).toBe(organismCount + births);
          if (room === 0) expect(births).toBe(0);

          // Parents are processed in ascending id order, so the first `births` reproduced.
          parents.forEach((p, i) => {
            const b = before.get(p.id)!;
            if (i < births) {
              expect(p.offspringCount).toBe(b.offspring + 1);
              expect(p.energy).toBeLessThan(b.energy);
            } else {
              expect(p.energy).toBe(b.energy);
              expect(p.offspringCount).toBe(b.offspring);
            }
          });
        },
      ),
      { numRuns: 100 },
    );
  });

  it('population never exceeds the cap over many full ticks with abundant energy', () => {
    // **Validates: Requirements 3.9**
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 0xffffffff }),
        fc.integer({ min: 3, max: 15 }),
        fc.integer({ min: 0, max: 10 }),
        (seed, organismCount, room) => {
          const populationCap = organismCount + room;
          const w = createWorld(
            seed,
            { ...DEFAULT_GENESIS_SETTINGS, organismCount, foodCount: 20, obstacleCount: 3, populationCap },
            { ...BALANCED_CONDITION },
          );
          for (let t = 0; t < 60; t++) {
            for (const o of w.organisms.values()) {
              o.energy = MAX_ENERGY;
              if (o.age <= MIN_REPRODUCTION_AGE) o.age = MIN_REPRODUCTION_AGE + 1;
            }
            step(w, 1);
            expect(w.organisms.size).toBeLessThanOrEqual(populationCap);
          }
        },
      ),
      { numRuns: 30 },
    );
  });
});
