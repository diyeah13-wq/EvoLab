import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { createWorld } from '../../src/sim/engine';
import type { Organism } from '../../src/sim/entities/types';
import { BALANCED_CONDITION, DEFAULT_GENESIS_SETTINGS } from '../../src/sim/presets/presets';
import {
  ENERGY_TRANSFER_FRACTION,
  MAX_ENERGY,
  MIN_REPRODUCTION_AGE,
  REPRODUCTION_COST,
  REPRODUCTION_THRESHOLD,
  TRAIT_BOUNDS,
} from '../../src/sim/world/energy';
import { phaseRebuildGrids, phaseReproduction } from '../../src/sim/world/tick';

const EPS = 1e-6;

describe('Property 12: Reproduction offspring correctness', () => {
  it('each reproducing parent gets exactly one correct offspring, placed legally, with room under the cap', () => {
    // **Validates: Requirements 3.3, 3.4**
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 0xffffffff }),
        fc.integer({ min: 1, max: 30 }),
        fc.integer({ min: 0, max: 8 }),
        fc.double({ min: 0, max: 1, noNaN: true }),
        fc.double({ min: 0, max: 0.5, noNaN: true }),
        fc.array(
          fc.record({
            ready: fc.boolean(),
            energy: fc.double({ min: REPRODUCTION_THRESHOLD, max: MAX_ENERGY, noNaN: true }),
            age: fc.integer({ min: MIN_REPRODUCTION_AGE + 1, max: 8000 }),
            generation: fc.integer({ min: 0, max: 40 }),
            // For non-ready parents, which condition fails.
            lowEnergy: fc.boolean(),
          }),
          { minLength: 30, maxLength: 30 },
        ),
        (seed, organismCount, obstacleCount, mutationRate, mutationStrength, setups) => {
          const w = createWorld(
            seed,
            { ...DEFAULT_GENESIS_SETTINGS, organismCount, foodCount: 0, obstacleCount, populationCap: organismCount * 2 + 5 },
            { ...BALANCED_CONDITION, mutationRate, mutationStrength },
          );
          const parents: Organism[] = [...w.organisms.values()];
          const before = new Map<number, { energy: number; offspring: number; generation: number }>();
          const reproducing = new Set<number>();
          parents.forEach((p, i) => {
            const s = setups[i];
            p.age = s.age;
            p.energy = s.energy;
            p.generation = s.generation;
            if (!s.ready) {
              if (s.lowEnergy) p.energy = REPRODUCTION_THRESHOLD - 1;
              else p.age = MIN_REPRODUCTION_AGE;
            } else {
              reproducing.add(p.id);
            }
            before.set(p.id, { energy: p.energy, offspring: p.offspringCount, generation: p.generation });
          });
          const maxOldId = Math.max(...parents.map((p) => p.id));
          const genomes = new Map(parents.map((p) => [p.id, structuredClone(p.genome)]));

          phaseRebuildGrids(w);
          phaseReproduction(w);

          const children = [...w.organisms.values()].filter((o) => o.id > maxOldId);
          expect(children.length).toBe(reproducing.size);
          expect(w.organisms.size).toBe(organismCount + reproducing.size);

          const byParent = new Map<number, Organism[]>();
          for (const c of children) {
            const list = byParent.get(c.parentId as number) ?? [];
            list.push(c);
            byParent.set(c.parentId as number, list);
          }

          const obstacles = [...w.obstacles.values()];
          for (const p of parents) {
            const b = before.get(p.id)!;
            const kids = byParent.get(p.id) ?? [];
            if (!reproducing.has(p.id)) {
              expect(kids.length).toBe(0);
              expect(p.energy).toBe(b.energy);
              expect(p.offspringCount).toBe(b.offspring);
              continue;
            }
            expect(kids.length).toBe(1);
            const c = kids[0];
            expect(c.generation).toBe(b.generation + 1);
            expect(c.parentId).toBe(p.id);
            expect(c.energy).toBe(REPRODUCTION_COST * ENERGY_TRANSFER_FRACTION);
            expect(c.age).toBe(0);
            expect(p.energy).toBe(b.energy - REPRODUCTION_COST);
            expect(p.offspringCount).toBe(b.offspring + 1);

            const t = c.genome.traits;
            for (const key of ['bodySize', 'maxSpeed', 'sensorRange'] as const) {
              expect(t[key]).toBeGreaterThanOrEqual(TRAIT_BOUNDS[key][0]);
              expect(t[key]).toBeLessThanOrEqual(TRAIT_BOUNDS[key][1]);
            }

            const r = t.bodySize;
            expect(c.x).toBeGreaterThanOrEqual(r - EPS);
            expect(c.x).toBeLessThanOrEqual(w.width - r + EPS);
            expect(c.y).toBeGreaterThanOrEqual(r - EPS);
            expect(c.y).toBeLessThanOrEqual(w.height - r + EPS);
            for (const o of obstacles) {
              const cx = Math.min(Math.max(c.x, o.x - o.width / 2), o.x + o.width / 2);
              const cy = Math.min(Math.max(c.y, o.y - o.height / 2), o.y + o.height / 2);
              expect(Math.hypot(c.x - cx, c.y - cy)).toBeGreaterThanOrEqual(r - EPS);
            }

            if (mutationRate === 0) expect(c.genome).toEqual(genomes.get(p.id));
          }
        },
      ),
      { numRuns: 100 },
    );
  });

  it('with mutationRate 0 the offspring genome deep-equals the parent genome', () => {
    // **Validates: Requirements 3.3, 3.4**
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 0xffffffff }),
        fc.integer({ min: 1, max: 20 }),
        (seed, organismCount) => {
          const w = createWorld(
            seed,
            { ...DEFAULT_GENESIS_SETTINGS, organismCount, foodCount: 0, obstacleCount: 4, populationCap: 400 },
            { ...BALANCED_CONDITION, mutationRate: 0 },
          );
          const parents = [...w.organisms.values()];
          for (const p of parents) {
            p.energy = REPRODUCTION_THRESHOLD;
            p.age = MIN_REPRODUCTION_AGE + 1;
          }
          const genomes = new Map(parents.map((p) => [p.id, structuredClone(p.genome)]));
          phaseRebuildGrids(w);
          phaseReproduction(w);
          const children = [...w.organisms.values()].filter((o) => o.parentId !== null && genomes.has(o.parentId) && !genomes.has(o.id));
          expect(children.length).toBe(organismCount);
          for (const c of children) expect(c.genome).toEqual(genomes.get(c.parentId as number));
        },
      ),
      { numRuns: 50 },
    );
  });
});
