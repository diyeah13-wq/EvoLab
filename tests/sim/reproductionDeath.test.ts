import { describe, expect, it } from 'vitest';
import { createWorld } from '../../src/sim/engine';
import type { Organism } from '../../src/sim/entities/types';
import { BALANCED_CONDITION, DEFAULT_GENESIS_SETTINGS } from '../../src/sim/presets/presets';
import {
  ENERGY_TRANSFER_FRACTION,
  MAX_LIFESPAN,
  MIN_REPRODUCTION_AGE,
  REPRODUCTION_COST,
  REPRODUCTION_THRESHOLD,
  REPRODUCTION_WEIGHT,
} from '../../src/sim/world/energy';
import { fitness, foragingEfficiency } from '../../src/sim/world/fitness';
import { MAX_RECENT_DEATHS } from '../../src/sim/world/reproduction';
import { phaseDeath, phaseRebuildGrids, phaseReproduction } from '../../src/sim/world/tick';
import type { World } from '../../src/sim/world/types';

function setup(count: number, cap = 400, mutationRate = 0.5): { w: World; orgs: Organism[] } {
  const w = createWorld(
    9,
    { ...DEFAULT_GENESIS_SETTINGS, organismCount: count, foodCount: 0, obstacleCount: 0, populationCap: cap },
    { ...BALANCED_CONDITION, mutationRate },
  );
  const orgs = [...w.organisms.values()];
  orgs.forEach((o, i) => {
    o.x = 100 + i * 20;
    o.y = 100;
    o.energy = 50;
    o.age = 10;
  });
  return { w, orgs };
}

function ready(o: Organism): void {
  o.energy = REPRODUCTION_THRESHOLD;
  o.age = MIN_REPRODUCTION_AGE + 1;
}

function reproduce(w: World): void {
  phaseRebuildGrids(w);
  phaseReproduction(w);
}

describe('reproduction', () => {
  it('creates one offspring with correct energy, generation, parent, counters', () => {
    const { w, orgs } = setup(1);
    const p = orgs[0];
    ready(p);
    p.generation = 2;
    reproduce(w);
    expect(w.organisms.size).toBe(2);
    const child = [...w.organisms.values()][1];
    expect(p.energy).toBe(REPRODUCTION_THRESHOLD - REPRODUCTION_COST);
    expect(child.energy).toBe(REPRODUCTION_COST * ENERGY_TRANSFER_FRACTION);
    expect(child.generation).toBe(3);
    expect(child.parentId).toBe(p.id);
    expect(child.id).toBeGreaterThan(p.id);
    expect(child.age).toBe(0);
    expect(child.energyGained + child.energySpent + child.foodsConsumed + child.offspringCount).toBe(0);
    expect(p.offspringCount).toBe(1);
    expect(w.totalBirths).toBe(1);
    expect(Math.hypot(child.x - p.x, child.y - p.y)).toBeLessThan(30);
  });

  it('does not reproduce below the energy threshold or at/below the minimum age', () => {
    const { w, orgs } = setup(2);
    ready(orgs[0]);
    orgs[0].energy = REPRODUCTION_THRESHOLD - 0.001;
    ready(orgs[1]);
    orgs[1].age = MIN_REPRODUCTION_AGE;
    reproduce(w);
    expect(w.organisms.size).toBe(2);
    expect(w.totalBirths).toBe(0);
  });

  it('offspring do not reproduce in the tick they are born', () => {
    const { w, orgs } = setup(1);
    ready(orgs[0]);
    reproduce(w);
    expect(w.organisms.size).toBe(2);
    expect(w.totalBirths).toBe(1);
  });

  it('defers at the population cap and keeps the parent energy', () => {
    const { w, orgs } = setup(3, 4);
    orgs.forEach(ready);
    reproduce(w);
    expect(w.organisms.size).toBe(4); // one birth fills the cap
    expect(orgs[0].energy).toBe(REPRODUCTION_THRESHOLD - REPRODUCTION_COST);
    expect(orgs[1].energy).toBe(REPRODUCTION_THRESHOLD);
    expect(orgs[2].energy).toBe(REPRODUCTION_THRESHOLD);
    expect(orgs[1].offspringCount).toBe(0);
  });

  it('with mutationRate 0 the child genome equals the parent and the mutation stream is untouched', () => {
    const { w, orgs } = setup(1, 400, 0);
    ready(orgs[0]);
    const before = { ...w.streams.mutationStream.state };
    reproduce(w);
    const child = [...w.organisms.values()][1];
    expect(child.genome).toEqual(orgs[0].genome);
    expect(child.genome.brain.w1).not.toBe(orgs[0].genome.brain.w1);
    expect(w.streams.mutationStream.state).toEqual(before);
  });

  it('with a positive mutation rate the child genome differs and the stream advances', () => {
    const { w, orgs } = setup(1, 400, 0.5);
    ready(orgs[0]);
    const before = { ...w.streams.mutationStream.state };
    reproduce(w);
    const child = [...w.organisms.values()][1];
    expect(child.genome).not.toEqual(orgs[0].genome);
    expect(w.streams.mutationStream.state).not.toEqual(before);
  });
});

describe('death and extinction', () => {
  it('removes a starved organism and records fitness and foraging efficiency', () => {
    const { w, orgs } = setup(2);
    const o = orgs[0];
    o.energy = 0;
    o.age = 500;
    o.offspringCount = 2;
    o.energyGained = 30;
    o.energySpent = 60;
    o.foodsConsumed = 1;
    w.tick = 77;
    phaseDeath(w);
    expect(w.organisms.has(o.id)).toBe(false);
    expect(w.organisms.size).toBe(1);
    expect(w.totalDeaths).toBe(1);
    expect(w.extinct).toBe(false);
    const rec = w.recentDeaths[0];
    expect(rec.cause).toBe('starvation');
    expect(rec.organismId).toBe(o.id);
    expect(rec.tick).toBe(77);
    expect(rec.age).toBe(500);
    expect(rec.fitness).toBe(500 + 2 * REPRODUCTION_WEIGHT);
    expect(rec.foragingEfficiency).toBe(0.5);
    expect(rec.foodsConsumed).toBe(1);
    expect(rec.generation).toBe(o.generation);
    expect(rec.genome).toBe(o.genome);
  });

  it('kills at MAX_LIFESPAN with cause oldAge and not before', () => {
    const { w, orgs } = setup(2);
    orgs[0].age = MAX_LIFESPAN - 1;
    orgs[1].age = MAX_LIFESPAN;
    phaseDeath(w);
    expect(w.organisms.has(orgs[0].id)).toBe(true);
    expect(w.organisms.has(orgs[1].id)).toBe(false);
    expect(w.recentDeaths).toHaveLength(1);
    expect(w.recentDeaths[0].cause).toBe('oldAge');
    expect(w.recentDeaths[0].foragingEfficiency).toBe(0); // nothing spent
  });

  it('sets extinct when the last organism dies', () => {
    const { w, orgs } = setup(2);
    orgs.forEach((o) => (o.energy = 0));
    phaseDeath(w);
    expect(w.organisms.size).toBe(0);
    expect(w.extinct).toBe(true);
    expect(w.totalDeaths).toBe(2);
  });

  it('caps recentDeaths, dropping the oldest', () => {
    const { w, orgs } = setup(1);
    for (let i = 0; i < MAX_RECENT_DEATHS; i++) {
      w.recentDeaths.push({ ...{ organismId: -i, tick: 0, cause: 'oldAge', age: 0, offspringCount: 0, generation: 0, fitness: 0, foodsConsumed: 0, foragingEfficiency: 0, genome: orgs[0].genome } });
    }
    orgs[0].energy = 0;
    phaseDeath(w);
    expect(w.recentDeaths).toHaveLength(MAX_RECENT_DEATHS);
    expect(w.recentDeaths[MAX_RECENT_DEATHS - 1].organismId).toBe(orgs[0].id);
    expect(w.recentDeaths[0].organismId).toBe(-1);
  });
});

describe('fitness helpers', () => {
  it('computes fitness and foraging efficiency', () => {
    expect(fitness(100, 3)).toBe(100 + 3 * REPRODUCTION_WEIGHT);
    expect(foragingEfficiency(10, 40)).toBe(0.25);
    expect(foragingEfficiency(10, 0)).toBe(0);
  });
});
