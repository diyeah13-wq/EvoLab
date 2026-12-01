import { describe, expect, it } from 'vitest';
import { createWorld } from '../../src/sim/engine';
import { BALANCED_CONDITION, DEFAULT_GENESIS_SETTINGS } from '../../src/sim/presets/presets';
import { FOOD_RADIUS, INITIAL_ENERGY, TRAIT_BOUNDS } from '../../src/sim/world/energy';

const make = (seed: number, cond = BALANCED_CONDITION) =>
  createWorld(seed, DEFAULT_GENESIS_SETTINGS, cond);

/** Plain-data view: RngStream objects hold closures, so compare their states instead. */
const plain = (w: ReturnType<typeof make>) => ({
  ...w,
  streams: {
    worldStream: { ...w.streams.worldStream.state },
    genomeStream: { ...w.streams.genomeStream.state },
    mutationStream: { ...w.streams.mutationStream.state },
  },
});

describe('createWorld', () => {
  it('creates the requested entity counts at tick 0', () => {
    const w = make(1);
    expect(w.organisms.size).toBe(60);
    expect(w.food.size).toBe(120);
    expect(w.obstacles.size).toBe(8);
    expect(w.predators.size).toBe(0);
    expect(w.tick).toBe(0);
    expect(w.extinct).toBe(false);
  });

  it('assigns unique ascending ids and nextEntityId follows the last', () => {
    const w = make(2);
    const ids = [...w.obstacles.keys(), ...w.food.keys(), ...w.organisms.keys()];
    for (let i = 1; i < ids.length; i++) expect(ids[i]).toBeGreaterThan(ids[i - 1]);
    expect(w.nextEntityId).toBe(ids[ids.length - 1] + 1);
  });

  it('initializes organisms per spec', () => {
    const w = make(3);
    for (const o of w.organisms.values()) {
      expect(o.energy).toBe(INITIAL_ENERGY);
      expect(o.age).toBe(0);
      expect(o.generation).toBe(0);
      expect(o.parentId).toBeNull();
      expect([o.energyGained, o.energySpent, o.foodsConsumed, o.offspringCount]).toEqual([0, 0, 0, 0]);
      for (const [k, [lo, hi]] of Object.entries(TRAIT_BOUNDS)) {
        const v = o.genome.traits[k as keyof typeof TRAIT_BOUNDS];
        expect(v).toBeGreaterThanOrEqual(lo);
        expect(v).toBeLessThanOrEqual(hi);
      }
    }
  });

  it('keeps entities inside the world and outside obstacles; obstacles do not overlap', () => {
    for (const seed of [1, 2, 3, 4, 5]) {
      const w = make(seed);
      const obs = [...w.obstacles.values()];
      const inside = (x: number, y: number, m: number) =>
        obs.some((o) => Math.abs(x - o.x) < o.width / 2 + m && Math.abs(y - o.y) < o.height / 2 + m);
      for (const f of w.food.values()) {
        expect(inside(f.x, f.y, FOOD_RADIUS)).toBe(false);
        expect(f.x).toBeGreaterThanOrEqual(0);
        expect(f.x).toBeLessThanOrEqual(w.width);
      }
      for (const o of w.organisms.values()) {
        expect(inside(o.x, o.y, o.genome.traits.bodySize)).toBe(false);
        expect(o.y).toBeGreaterThanOrEqual(0);
        expect(o.y).toBeLessThanOrEqual(w.height);
      }
      for (let i = 0; i < obs.length; i++) {
        for (let j = i + 1; j < obs.length; j++) {
          const a = obs[i];
          const b = obs[j];
          const overlap =
            Math.abs(a.x - b.x) < (a.width + b.width) / 2 && Math.abs(a.y - b.y) < (a.height + b.height) / 2;
          expect(overlap).toBe(false);
        }
      }
    }
  });

  it('is deterministic for the same seed and differs across seeds', () => {
    expect(plain(make(42))).toEqual(plain(make(42)));
    const a = make(42);
    const b = make(43);
    expect(a.organisms.get(a.nextEntityId - 1)!.x).not.toBe(b.organisms.get(b.nextEntityId - 1)!.x);
    expect(plain(a)).not.toEqual(plain(b));
  });

  it('leaves the mutation stream untouched and ignores mutation settings', () => {
    const w = make(7);
    expect(w.streams.mutationStream.state).toEqual({ s: (7 ^ 0xc2b2ae35) >>> 0, spare: null });
    const other = make(7, { ...BALANCED_CONDITION, mutationRate: 0.9, mutationStrength: 0.5 });
    expect(other.organisms).toEqual(w.organisms);
    expect(other.food).toEqual(w.food);
    expect(other.obstacles).toEqual(w.obstacles);
    expect(other.streams.worldStream.state).toEqual(w.streams.worldStream.state);
    expect(other.streams.genomeStream.state).toEqual(w.streams.genomeStream.state);
  });

  it('does not alias the shared condition object', () => {
    const w = make(1);
    w.condition.temperature = 99;
    expect(BALANCED_CONDITION.temperature).toBe(20);
  });
});
