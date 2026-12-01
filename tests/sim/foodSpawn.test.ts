import { describe, expect, it } from 'vitest';
import { createWorld } from '../../src/sim/engine';
import { BALANCED_CONDITION, DEFAULT_GENESIS_SETTINGS } from '../../src/sim/presets/presets';
import { FOOD_RADIUS, TICK_RATE } from '../../src/sim/world/energy';
import { spawnFood } from '../../src/sim/world/foodSpawn';
import { phaseApplyInterventions, phaseMetrics, phasePredators } from '../../src/sim/world/tick';
import type { Condition, World } from '../../src/sim/world/types';

/** A world with no organisms, so only foodSpawn changes the food store. */
function emptyWorld(seed: number, cond: Partial<Condition> = {}): World {
  const w = createWorld(seed, { ...DEFAULT_GENESIS_SETTINGS, organismCount: 0, foodCount: 0 }, {
    ...BALANCED_CONDITION,
    ...cond,
  });
  return w;
}

function run(w: World, ticks: number): void {
  for (let i = 0; i < ticks; i++) spawnFood(w);
}

describe('foodSpawn phase', () => {
  it('spawns about foodSpawnRate items per second with a fractional carry', () => {
    const w = emptyWorld(1, { foodSpawnRate: 4, foodMax: 100000 });
    run(w, TICK_RATE * 10);
    expect(w.food.size).toBe(40);
    const w2 = emptyWorld(1, { foodSpawnRate: 1.5, foodMax: 100000 });
    run(w2, TICK_RATE * 10);
    expect(w2.food.size).toBe(15);
    expect(w2.foodSpawnAccumulator).toBeGreaterThanOrEqual(0);
    expect(w2.foodSpawnAccumulator).toBeLessThan(1);
  });

  it('never exceeds foodMax', () => {
    const w = emptyWorld(2, { foodSpawnRate: 30, foodMax: 25 });
    run(w, 300);
    expect(w.food.size).toBe(25);
  });

  it('spawns nothing during famine and decrements the counter', () => {
    const w = emptyWorld(3, { foodSpawnRate: 30, foodMax: 1000 });
    w.famineTicksRemaining = 5;
    run(w, 5);
    expect(w.food.size).toBe(0);
    expect(w.famineTicksRemaining).toBe(0);
    run(w, 30);
    expect(w.food.size).toBe(30);
  });

  it('places food within bounds, outside obstacles, with ascending ids', () => {
    const w = createWorld(4, { ...DEFAULT_GENESIS_SETTINGS, organismCount: 0, foodCount: 0 }, {
      ...BALANCED_CONDITION,
      foodSpawnRate: 30,
      foodMax: 1000,
    });
    const startId = w.nextEntityId;
    run(w, 200);
    const ids = [...w.food.keys()];
    expect(ids.length).toBe(200);
    expect(ids[0]).toBe(startId);
    for (let i = 1; i < ids.length; i++) expect(ids[i]).toBeGreaterThan(ids[i - 1]);
    expect(w.nextEntityId).toBe(startId + 200);
    for (const f of w.food.values()) {
      expect(f.x).toBeGreaterThanOrEqual(FOOD_RADIUS);
      expect(f.x).toBeLessThanOrEqual(w.width - FOOD_RADIUS);
      expect(f.y).toBeGreaterThanOrEqual(FOOD_RADIUS);
      expect(f.y).toBeLessThanOrEqual(w.height - FOOD_RADIUS);
      for (const o of w.obstacles.values()) {
        const inside = Math.abs(f.x - o.x) < o.width / 2 && Math.abs(f.y - o.y) < o.height / 2;
        expect(inside).toBe(false);
      }
    }
  });

  it('is deterministic: same seed gives the same positions', () => {
    const a = emptyWorld(9, { foodSpawnRate: 10, foodMax: 1000 });
    const b = emptyWorld(9, { foodSpawnRate: 10, foodMax: 1000 });
    run(a, 150);
    run(b, 150);
    expect([...a.food.values()]).toEqual([...b.food.values()]);
    const c = emptyWorld(10, { foodSpawnRate: 10, foodMax: 1000 });
    run(c, 150);
    expect([...c.food.values()]).not.toEqual([...a.food.values()]);
  });

  it('stub phases (interventions, predators, metrics) leave the world unchanged', () => {
    const w = createWorld(5, DEFAULT_GENESIS_SETTINGS, BALANCED_CONDITION);
    const before = JSON.stringify({
      t: w.tick, f: [...w.food.values()], o: [...w.organisms.values()].map((o) => [o.x, o.y, o.energy]),
      s: [{ ...w.streams.worldStream.state }, w.nextEntityId],
    });
    phaseApplyInterventions(w);
    phasePredators(w);
    phaseMetrics(w);
    const after = JSON.stringify({
      t: w.tick, f: [...w.food.values()], o: [...w.organisms.values()].map((o) => [o.x, o.y, o.energy]),
      s: [{ ...w.streams.worldStream.state }, w.nextEntityId],
    });
    expect(after).toBe(before);
  });
});
