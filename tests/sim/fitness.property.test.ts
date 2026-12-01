import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { createWorld, step } from '../../src/sim/engine';
import type { DeathRecord } from '../../src/sim/entities/types';
import { BALANCED_CONDITION, DEFAULT_GENESIS_SETTINGS } from '../../src/sim/presets/presets';
import { REPRODUCTION_WEIGHT } from '../../src/sim/world/energy';
import { fitness } from '../../src/sim/world/fitness';

const count = fc.integer({ min: 0, max: 1_000_000 });

describe('Property 15: Fitness formula', () => {
  it('equals age + offspringCount * REPRODUCTION_WEIGHT exactly for non-negative integers', () => {
    // **Validates: Requirements 9.1**
    fc.assert(
      fc.property(count, count, (age, offspring) => {
        expect(fitness(age, offspring)).toBe(age + offspring * REPRODUCTION_WEIGHT);
      }),
      { numRuns: 200 },
    );
  });

  it('is monotone non-decreasing in age and in offspring count', () => {
    // **Validates: Requirements 9.1**
    fc.assert(
      fc.property(count, count, count, count, (age, offspring, dAge, dOff) => {
        const base = fitness(age, offspring);
        expect(fitness(age + dAge, offspring)).toBeGreaterThanOrEqual(base);
        expect(fitness(age, offspring + dOff)).toBeGreaterThanOrEqual(base);
        expect(fitness(age + dAge, offspring + dOff)).toBeGreaterThanOrEqual(base);
      }),
      { numRuns: 200 },
    );
  });

  it('every DeathRecord in seeded simulations has fitness = age + offspringCount * weight', () => {
    // **Validates: Requirements 9.1**
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 0xffffffff }), (seed) => {
        const w = createWorld(
          seed,
          { ...DEFAULT_GENESIS_SETTINGS, organismCount: 20, foodCount: 40, obstacleCount: 3 },
          { ...BALANCED_CONDITION },
        );
        const seen = new Set<DeathRecord>();
        for (let t = 0; t < 400; t++) {
          step(w, 1);
          for (const d of w.recentDeaths) {
            if (seen.has(d)) continue;
            seen.add(d);
            expect(Number.isInteger(d.age)).toBe(true);
            expect(Number.isInteger(d.offspringCount)).toBe(true);
            expect(d.fitness).toBe(d.age + d.offspringCount * REPRODUCTION_WEIGHT);
          }
          if (w.extinct) break;
        }
      }),
      { numRuns: 10 },
    );
  });
});

describe('Fitness is never used for parent selection', () => {
  const source = readFileSync(resolve(dirname(fileURLToPath(import.meta.url)), '../../src/sim/world/reproduction.ts'), 'utf8');
  // Strip comments, then split off the death section (the only place fitness is recorded).
  const code = source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
  const deathIdx = code.indexOf('export function runDeaths');

  it('finds the death section marker', () => {
    expect(deathIdx).toBeGreaterThan(0);
  });

  it('parent eligibility and reproduction code (canReproduce, runReproduction) does not reference fitness', () => {
    const eligibility = code
      .slice(0, deathIdx)
      .split('\n')
      .filter((line) => !/^\s*import\b/.test(line) && !/^\s*\}?\s*from\s/.test(line))
      .join('\n');
    expect(eligibility).toContain('canReproduce');
    expect(eligibility).toContain('runReproduction');
    expect(eligibility).not.toMatch(/fitness/i);
  });

  it('fitness is only used inside the death-recording function', () => {
    const outside = code.slice(0, deathIdx);
    // The only mention before runDeaths is the import of the reporting helper.
    const mentions = outside.split('\n').filter((l) => /\bfitness\b/.test(l));
    for (const line of mentions) expect(line).toMatch(/^\s*import\b/);
  });
});
