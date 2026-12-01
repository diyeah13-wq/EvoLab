import { describe, expect, it } from 'vitest';
import { createWorld } from '../../src/sim/engine';
import type { FoodItem, Organism } from '../../src/sim/entities/types';
import { BALANCED_CONDITION, DEFAULT_GENESIS_SETTINGS } from '../../src/sim/presets/presets';
import {
  BASE_METABOLIC_COST,
  BASELINE_TEMPERATURE,
  FOOD_RADIUS,
  MAX_ENERGY,
  MOVEMENT_COST_COEFFICIENT,
  SIZE_COST_COEFFICIENT,
  TEMPERATURE_COST_SLOPE,
  metabolicCost,
  temperatureScale,
} from '../../src/sim/world/energy';
import { phaseEating, phaseMetabolism, phaseRebuildGrids } from '../../src/sim/world/tick';
import type { World } from '../../src/sim/world/types';

function setup(orgCount: number): { w: World; orgs: Organism[] } {
  const w = createWorld(
    5,
    { ...DEFAULT_GENESIS_SETTINGS, organismCount: orgCount, foodCount: 0, obstacleCount: 0 },
    BALANCED_CONDITION,
  );
  const orgs = [...w.organisms.values()];
  orgs.forEach((o, i) => {
    o.x = 100 + i * 300; // far apart by default
    o.y = 100;
    o.speed = 0;
    o.energy = 50;
    o.energyGained = 0;
    o.energySpent = 0;
    o.foodsConsumed = 0;
    o.age = 0;
  });
  return { w, orgs };
}

let nextFoodId = 10_000;
function addFood(w: World, x: number, y: number, energyValue = 30): FoodItem {
  const f = { id: nextFoodId++, x, y, energyValue };
  w.food.set(f.id, f);
  return f;
}

function eat(w: World): void {
  phaseRebuildGrids(w);
  phaseEating(w);
}

describe('temperatureScale / metabolicCost', () => {
  it('is 1 at or below baseline and rises linearly above it', () => {
    expect(temperatureScale(BASELINE_TEMPERATURE - 10)).toBe(1);
    expect(temperatureScale(BASELINE_TEMPERATURE)).toBe(1);
    expect(temperatureScale(BASELINE_TEMPERATURE + 10)).toBeCloseTo(1 + 10 * TEMPERATURE_COST_SLOPE, 12);
  });

  it('equals (base + movement + size) * temperatureScale and grows with speed, size and temperature', () => {
    const { w, orgs } = setup(1);
    const o = orgs[0];
    o.speed = -1.5;
    o.genome.traits.bodySize = 5;
    const cond = { ...w.condition, temperature: 30 };
    const expected =
      (BASE_METABOLIC_COST + MOVEMENT_COST_COEFFICIENT * 1.5 + SIZE_COST_COEFFICIENT * 5) *
      temperatureScale(30);
    expect(metabolicCost(o, cond)).toBeCloseTo(expected, 12);

    const base = metabolicCost(o, cond);
    o.speed = -2.5;
    expect(metabolicCost(o, cond)).toBeGreaterThan(base);
    o.speed = -1.5;
    o.genome.traits.bodySize = 7;
    expect(metabolicCost(o, cond)).toBeGreaterThan(base);
    o.genome.traits.bodySize = 5;
    expect(metabolicCost(o, { ...cond, temperature: 40 })).toBeGreaterThan(base);
  });
});

describe('eating phase', () => {
  it('credits food energy, removes the item, and updates accounting exactly', () => {
    const { w, orgs } = setup(1);
    const o = orgs[0];
    const f = addFood(w, o.x + 1, o.y, 30);
    eat(w);
    expect(w.food.has(f.id)).toBe(false);
    expect(o.energy).toBe(80);
    expect(o.energyGained).toBe(30);
    expect(o.foodsConsumed).toBe(1);
  });

  it('caps energy at MAX_ENERGY and counts only the credited amount', () => {
    const { w, orgs } = setup(1);
    const o = orgs[0];
    o.energy = MAX_ENERGY - 10;
    addFood(w, o.x, o.y, 30);
    eat(w);
    expect(o.energy).toBe(MAX_ENERGY);
    expect(o.energyGained).toBe(10);
    expect(o.foodsConsumed).toBe(1);
  });

  it('consumes food at exactly bodySize + FOOD_RADIUS but not beyond', () => {
    const { w, orgs } = setup(1);
    const o = orgs[0];
    const reach = o.genome.traits.bodySize + FOOD_RADIUS;
    const near = addFood(w, o.x + reach, o.y);
    const far = addFood(w, o.x, o.y + reach + 0.5);
    eat(w);
    expect(w.food.has(near.id)).toBe(false);
    expect(w.food.has(far.id)).toBe(true);
    expect(o.foodsConsumed).toBe(1);
  });

  it('takes only the nearest item per tick; ties go to the lowest id', () => {
    const { w, orgs } = setup(1);
    const o = orgs[0];
    const a = addFood(w, o.x + 2, o.y); // lower id, same distance as b
    const b = addFood(w, o.x - 2, o.y);
    const c = addFood(w, o.x, o.y + 1); // nearest
    eat(w);
    expect(w.food.has(c.id)).toBe(false);
    expect(w.food.has(a.id)).toBe(true);
    expect(w.food.has(b.id)).toBe(true);
    eat(w);
    expect(w.food.has(a.id)).toBe(false);
    expect(w.food.has(b.id)).toBe(true);
  });

  it('gives a contested item to the lower-id organism only, once', () => {
    const { w, orgs } = setup(2);
    const [lo, hi] = orgs;
    expect(lo.id).toBeLessThan(hi.id);
    lo.x = 200;
    lo.y = 200;
    hi.x = 201;
    hi.y = 200;
    const f = addFood(w, 200.8, 200, 30); // touches both, nearer to hi; lo goes first
    eat(w);
    expect(w.food.has(f.id)).toBe(false);
    expect(lo.foodsConsumed).toBe(1);
    expect(hi.foodsConsumed).toBe(0);
    expect(lo.energyGained).toBe(30);
    expect(hi.energyGained).toBe(0);
    expect(hi.energy).toBe(50);
  });

  it('lets the next organism take the next-nearest item when the nearest was eaten', () => {
    const { w, orgs } = setup(2);
    const [lo, hi] = orgs;
    lo.x = 200;
    lo.y = 200;
    hi.x = 201;
    hi.y = 200;
    const f1 = addFood(w, 200.5, 200);
    const f2 = addFood(w, 202, 200);
    eat(w);
    expect(w.food.size).toBe(0);
    expect(lo.foodsConsumed).toBe(1);
    expect(hi.foodsConsumed).toBe(1);
    expect(f1.id).not.toBe(f2.id);
  });
});

describe('metabolism phase', () => {
  it('deducts the exact cost, accumulates energySpent and ages by one', () => {
    const { w, orgs } = setup(1);
    const o = orgs[0];
    o.speed = 1;
    const cost = metabolicCost(o, w.condition);
    phaseRebuildGrids(w);
    phaseMetabolism(w);
    expect(o.energy).toBeCloseTo(50 - cost, 12);
    expect(o.energySpent).toBe(cost);
    expect(o.age).toBe(1);
    phaseMetabolism(w);
    expect(o.energySpent).toBeCloseTo(2 * cost, 12);
    expect(o.age).toBe(2);
  });

  it('never drives energy below 0 and counts only the energy actually deducted', () => {
    const { w, orgs } = setup(1);
    const o = orgs[0];
    o.energy = 0.001;
    phaseRebuildGrids(w);
    phaseMetabolism(w);
    expect(o.energy).toBe(0);
    expect(o.energySpent).toBe(0.001);
    phaseMetabolism(w);
    expect(o.energy).toBe(0);
    expect(o.energySpent).toBe(0.001);
  });
});
