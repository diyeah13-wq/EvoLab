import { describe, expect, it } from 'vitest';
import { SimulationHost } from '../../src/host/SimulationHost';
import { createWorld, step } from '../../src/sim/engine';
import type { Organism } from '../../src/sim/entities/types';
import { BALANCED_CONDITION, DEFAULT_GENESIS_SETTINGS } from '../../src/sim/presets/presets';
import {
  MAX_LIFESPAN,
  MIN_REPRODUCTION_AGE,
  REPRODUCTION_COST,
  REPRODUCTION_THRESHOLD,
} from '../../src/sim/world/energy';
import type { World } from '../../src/sim/world/types';

/** Empty world (no food, no obstacles) with organisms spread out and mid-life defaults. */
function lifeWorld(count: number): { w: World; orgs: Organism[] } {
  const w = createWorld(
    21,
    { ...DEFAULT_GENESIS_SETTINGS, organismCount: count, foodCount: 0, obstacleCount: 0 },
    BALANCED_CONDITION,
  );
  const orgs = [...w.organisms.values()];
  orgs.forEach((o, i) => {
    o.x = 200 + i * 300;
    o.y = 400;
    o.energy = 50;
    o.age = 10;
  });
  return { w, orgs };
}

describe('lifecycle through the full tick pipeline (step)', () => {
  it('starves an organism with no food around and records cause starvation', () => {
    const { w, orgs } = lifeWorld(2);
    const [doomed, survivor] = orgs;
    doomed.energy = 0.001; // less than one tick of metabolism
    step(w, 1);
    expect(w.organisms.has(doomed.id)).toBe(false);
    expect(w.organisms.has(survivor.id)).toBe(true);
    expect(w.totalDeaths).toBe(1);
    expect(w.extinct).toBe(false);
    expect(w.recentDeaths).toHaveLength(1);
    expect(w.recentDeaths[0].organismId).toBe(doomed.id);
    expect(w.recentDeaths[0].cause).toBe('starvation');
  });

  it('reproduces at threshold energy and min age; the child has generation + 1', () => {
    const { w, orgs } = lifeWorld(1);
    const parent = orgs[0];
    parent.generation = 4;
    parent.energy = REPRODUCTION_THRESHOLD + 5; // margin for this tick's metabolism
    parent.age = MIN_REPRODUCTION_AGE + 1;
    step(w, 1);
    expect(w.organisms.size).toBe(2);
    expect(w.totalBirths).toBe(1);
    const child = [...w.organisms.values()].find((o) => o.id !== parent.id)!;
    expect(child.generation).toBe(5);
    expect(child.parentId).toBe(parent.id);
    expect(parent.offspringCount).toBe(1);
    expect(parent.energy).toBeLessThan(REPRODUCTION_THRESHOLD + 5 - REPRODUCTION_COST + 1e-9);
    expect(w.tick).toBe(1);
  });

  it('kills an organism reaching MAX_LIFESPAN with cause oldAge', () => {
    const { w, orgs } = lifeWorld(2);
    const [old, young] = orgs;
    old.age = MAX_LIFESPAN - 1; // metabolism ages it to MAX_LIFESPAN this tick
    step(w, 1);
    expect(w.organisms.has(old.id)).toBe(false);
    expect(w.organisms.has(young.id)).toBe(true);
    expect(w.recentDeaths).toHaveLength(1);
    expect(w.recentDeaths[0].organismId).toBe(old.id);
    expect(w.recentDeaths[0].cause).toBe('oldAge');
    expect(w.recentDeaths[0].age).toBe(MAX_LIFESPAN);
  });

  it('sets extinct when the last organism dies', () => {
    const { w, orgs } = lifeWorld(1);
    orgs[0].energy = 0.001;
    step(w, 1);
    expect(w.organisms.size).toBe(0);
    expect(w.extinct).toBe(true);
    expect(w.recentDeaths[0].cause).toBe('starvation');
  });
});

describe('extinction and SimulationHost', () => {
  it('pauses on extinction reached through step and refuses to resume', () => {
    let t = 0;
    let pending: (() => void) | null = null;
    const host = new SimulationHost({
      seed: 42,
      settings: { ...DEFAULT_GENESIS_SETTINGS, organismCount: 3, foodCount: 0, obstacleCount: 0 },
      condition: BALANCED_CONDITION,
      now: () => t,
      requestFrame: (cb) => {
        pending = cb;
        return 1;
      },
      cancelFrame: () => {
        pending = null;
      },
    });
    const frame = (ms: number) => {
      t += ms;
      const cb = pending;
      pending = null;
      cb?.();
    };

    for (const o of host.getWorld().organisms.values()) o.energy = 0.001;
    frame(100); // 3 ticks; every organism starves on the first
    expect(host.getWorld().organisms.size).toBe(0);
    expect(host.getWorld().extinct).toBe(true);
    expect(host.getSnapshot().extinct).toBe(true);
    expect(host.getSnapshot().running).toBe(false);
    expect(pending).toBeNull();

    host.resume();
    expect(host.getSnapshot().running).toBe(false);
    expect(pending).toBeNull();
  });
});
