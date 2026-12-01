import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { createWorld } from '../../src/sim/engine';
import { BALANCED_CONDITION, DEFAULT_GENESIS_SETTINGS } from '../../src/sim/presets/presets';
import { MAX_ENERGY } from '../../src/sim/world/energy';
import { TICK_PHASES } from '../../src/sim/world/tick';
import type { World } from '../../src/sim/world/types';

/**
 * Advances one tick phase by phase (same order and code as tickOnce) so the eating phase can
 * be observed in isolation. Returns a description of the first violation, or '' if none.
 * Reproduction/death are not required: when they exist they simply run as later phases.
 */
function checkedTick(world: World, credits: Map<number, number>): string {
  for (const phase of TICK_PHASES) {
    if (phase.name !== 'eating') {
      phase.run(world);
      continue;
    }
    const before = new Map<number, { energy: number; gained: number; eaten: number }>();
    for (const o of world.organisms.values()) {
      before.set(o.id, { energy: o.energy, gained: o.energyGained, eaten: o.foodsConsumed });
    }
    const foodBefore = new Map<number, number>();
    for (const f of world.food.values()) foodBefore.set(f.id, f.energyValue);

    phase.run(world);

    const removed: number[] = [];
    for (const [id, v] of foodBefore) if (!world.food.has(id)) removed.push(v);
    let totalEaten = 0;
    for (const o of world.organisms.values()) {
      const b = before.get(o.id);
      if (b === undefined) return `organism ${o.id} appeared during eating`;
      const eatenDelta = o.foodsConsumed - b.eaten;
      const gainedDelta = o.energyGained - b.gained;
      totalEaten += eatenDelta;
      if (eatenDelta !== 0 && eatenDelta !== 1) return `organism ${o.id} ate ${eatenDelta} items in one tick`;
      if (eatenDelta === 0) {
        if (gainedDelta !== 0 || o.energy !== b.energy) return `organism ${o.id} gained energy without eating`;
        continue;
      }
      const expectedFor = (v: number) => Math.min(v, MAX_ENERGY - b.energy);
      if (!removed.some((v) => expectedFor(v) === gainedDelta)) {
        return `tick ${world.tick} organism ${o.id}: credited ${gainedDelta}, energyBefore ${b.energy}, removed food ${JSON.stringify(removed)}`;
      }
      if (o.energy !== b.energy + gainedDelta) return `organism ${o.id}: energy ${o.energy} != before ${b.energy} + credit ${gainedDelta}`;
      if (!(o.energy <= MAX_ENERGY)) return `organism ${o.id} energy ${o.energy} above cap after eating`;
      credits.set(o.id, (credits.get(o.id) ?? 0) + gainedDelta);
    }
    if (totalEaten !== removed.length) return `consumed ${totalEaten} items but ${removed.length} food items were removed`;
  }
  world.tick += 1;
  for (const o of world.organisms.values()) {
    if (!(o.energy >= 0 && o.energy <= MAX_ENERGY)) return `tick ${world.tick} organism ${o.id} energy ${o.energy} outside [0, MAX_ENERGY]`;
  }
  // energyGained equals the sum of credited amounts (not the raw food energy).
  for (const o of world.organisms.values()) {
    if (o.energyGained !== (credits.get(o.id) ?? 0)) {
      return `organism ${o.id}: energyGained ${o.energyGained} != sum of credits ${credits.get(o.id) ?? 0}`;
    }
  }
  return '';
}

function runChecked(world: World, ticks: number): string {
  const credits = new Map<number, number>();
  for (const o of world.organisms.values()) credits.set(o.id, o.energyGained);
  for (let t = 0; t < ticks; t++) {
    const bad = checkedTick(world, credits);
    if (bad !== '') return bad;
  }
  return '';
}

describe('Property 11: Food consumption energy cap', () => {
  it('random seeded small worlds keep energy in [0, MAX_ENERGY] and credit min(foodEnergy, MAX_ENERGY - energyBefore)', () => {
    // **Validates: Requirements 3.2, 14.4.9**
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 0xffffffff }),
        fc.integer({ min: 5, max: 25 }),
        fc.integer({ min: 20, max: 150 }),
        fc.integer({ min: 100, max: 300 }),
        (seed, organismCount, foodCount, ticks) => {
          const w = createWorld(seed, { ...DEFAULT_GENESIS_SETTINGS, organismCount, foodCount, obstacleCount: 3 }, BALANCED_CONDITION);
          expect(runChecked(w, ticks)).toBe('');
        },
      ),
      { numRuns: 40 },
    );
  });

  it('organisms at or near MAX_ENERGY touching food are capped and credited only the headroom', () => {
    // **Validates: Requirements 3.2, 14.4.9**
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 0xffffffff }),
        fc.integer({ min: 3, max: 15 }),
        fc.array(
          fc.record({
            headroom: fc.oneof(
              fc.constant(0),
              fc.constant(0.5),
              fc.integer({ min: 0, max: 40 }),
              fc.double({ min: 0, max: 40, noNaN: true }),
            ),
            foodEnergy: fc.oneof(fc.integer({ min: 1, max: 60 }), fc.double({ min: 0.01, max: 60, noNaN: true })),
          }),
          { minLength: 15, maxLength: 15 },
        ),
        fc.integer({ min: 1, max: 40 }),
        (seed, organismCount, setups, ticks) => {
          const w = createWorld(seed, { ...DEFAULT_GENESIS_SETTINGS, organismCount, foodCount: 0, obstacleCount: 0 }, BALANCED_CONDITION);
          w.food.clear();
          let i = 0;
          for (const o of w.organisms.values()) {
            const s = setups[i++];
            o.energy = MAX_ENERGY - s.headroom;
            const id = w.nextEntityId++;
            w.food.set(id, { id, x: o.x, y: o.y, energyValue: s.foodEnergy });
          }
          expect(runChecked(w, ticks)).toBe('');
        },
      ),
      { numRuns: 100 },
    );
  });

  it('an organism exactly at MAX_ENERGY eating food gains nothing and stays at MAX_ENERGY before metabolism', () => {
    // **Validates: Requirements 3.2, 14.4.9**
    const w = createWorld(7, { ...DEFAULT_GENESIS_SETTINGS, organismCount: 1, foodCount: 0, obstacleCount: 0 }, BALANCED_CONDITION);
    const o = [...w.organisms.values()][0];
    o.energy = MAX_ENERGY;
    w.food.set(w.nextEntityId, { id: w.nextEntityId, x: o.x, y: o.y, energyValue: 30 });
    w.nextEntityId++;
    expect(runChecked(w, 1)).toBe('');
    expect(o.foodsConsumed).toBe(1);
    expect(o.energyGained).toBe(0);
    expect(o.energy).toBeLessThanOrEqual(MAX_ENERGY);
  });
});
