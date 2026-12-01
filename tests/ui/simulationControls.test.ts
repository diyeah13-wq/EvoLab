import { describe, expect, it } from 'vitest';
import { SimulationHost } from '../../src/host/SimulationHost';
import { BALANCED_CONDITION, DEFAULT_GENESIS_SETTINGS } from '../../src/sim/presets/presets';
import {
  runShortcut,
  runStateLabel,
  shortcutForEvent,
} from '../../src/ui/controls/SimulationControls';

function makeHost(running = false): SimulationHost {
  return new SimulationHost({
    seed: 42,
    settings: DEFAULT_GENESIS_SETTINGS,
    condition: BALANCED_CONDITION,
    running,
    requestFrame: () => 1,
    cancelFrame: () => undefined,
    now: () => 0,
  });
}

describe('shortcutForEvent', () => {
  it('maps Space to toggle and R/r to reset', () => {
    expect(shortcutForEvent({ key: ' ', target: { tagName: 'BODY' } })).toBe('toggle');
    expect(shortcutForEvent({ key: 'r' })).toBe('reset');
    expect(shortcutForEvent({ key: 'R' })).toBe('reset');
  });

  it('ignores keys typed into inputs, textareas, selects and editable elements', () => {
    for (const tagName of ['INPUT', 'TEXTAREA', 'SELECT']) {
      expect(shortcutForEvent({ key: ' ', target: { tagName } })).toBeNull();
      expect(shortcutForEvent({ key: 'r', target: { tagName } })).toBeNull();
    }
    expect(shortcutForEvent({ key: 'r', target: { tagName: 'DIV', isContentEditable: true } })).toBeNull();
  });

  it('ignores modifier combos, repeats, other keys, and Space on buttons', () => {
    expect(shortcutForEvent({ key: 'r', ctrlKey: true })).toBeNull();
    expect(shortcutForEvent({ key: 'r', repeat: true })).toBeNull();
    expect(shortcutForEvent({ key: 'x' })).toBeNull();
    expect(shortcutForEvent({ key: ' ', target: { tagName: 'BUTTON' } })).toBeNull();
  });
});

describe('runShortcut and state label', () => {
  it('toggles pause/resume and reset keeps the active seed', () => {
    const host = makeHost(true);
    expect(runStateLabel(host.getSnapshot())).toBe('Running');
    runShortcut(host, 'toggle');
    expect(host.getSnapshot().running).toBe(false);
    expect(runStateLabel(host.getSnapshot())).toBe('Paused');
    runShortcut(host, 'toggle');
    expect(host.getSnapshot().running).toBe(true);
    runShortcut(host, 'reset');
    expect(host.getSnapshot().seed).toBe(42);
    expect(host.getSnapshot().tick).toBe(0);
    host.dispose();
  });

  it('labels extinction', () => {
    expect(runStateLabel({ running: false, extinct: true })).toBe('Extinct (paused)');
  });
});
