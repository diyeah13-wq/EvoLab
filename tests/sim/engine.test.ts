import { describe, expect, it } from 'vitest';
import { createWorld, getState, step } from '../../src/sim/engine';
import { BALANCED_CONDITION, DEFAULT_GENESIS_SETTINGS } from '../../src/sim/presets/presets';
import { TICK_PHASES } from '../../src/sim/world/tick';

describe('engine facade', () => {
  it('step advances tick by n', () => {
    const w = createWorld(1, DEFAULT_GENESIS_SETTINGS, BALANCED_CONDITION);
    step(w, 1);
    expect(w.tick).toBe(1);
    step(w, 5);
    expect(w.tick).toBe(6);
  });

  it('step(0) is a no-op', () => {
    const w = createWorld(1, DEFAULT_GENESIS_SETTINGS, BALANCED_CONDITION);
    step(w, 0);
    expect(w.tick).toBe(0);
  });

  it('getState exposes the renderer fields', () => {
    const w = createWorld(7, DEFAULT_GENESIS_SETTINGS, BALANCED_CONDITION);
    const s = getState(w);
    expect(s.seed).toBe(7);
    expect(s.tick).toBe(0);
    expect(s.organisms.size).toBe(DEFAULT_GENESIS_SETTINGS.organismCount);
    expect(s.width).toBe(DEFAULT_GENESIS_SETTINGS.worldWidth);
  });

  it('lays out 12 phases in the design order', () => {
    expect(TICK_PHASES.map((p) => p.name)).toEqual([
      'applyInterventions', 'rebuildGrids', 'sense', 'brain', 'actions', 'predators',
      'eating', 'metabolism', 'reproduction', 'death', 'foodSpawn', 'metrics',
    ]);
  });
});
