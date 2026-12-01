import { describe, expect, it } from 'vitest';
import { SimulationHost, type SimulationHostOptions } from '../../src/host/SimulationHost';
import { DEFAULT_GENESIS_SETTINGS, BALANCED_CONDITION } from '../../src/sim/presets/presets';

/** Fake clock and manual frame queue: no browser, no real time. */
function harness(overrides: Partial<SimulationHostOptions> = {}) {
  let t = 0;
  const clock = {
    autoStep: 0,
    now: () => {
      const v = t;
      t += clock.autoStep;
      return v;
    },
    set: (v: number) => {
      t = v;
    },
  };
  let pending: (() => void) | null = null;
  let nextHandle = 1;
  const host = new SimulationHost({
    seed: 42,
    settings: { ...DEFAULT_GENESIS_SETTINGS, organismCount: 5 },
    condition: BALANCED_CONDITION,
    now: clock.now,
    requestFrame: (cb) => {
      pending = cb;
      return nextHandle++;
    },
    cancelFrame: () => {
      pending = null;
    },
    ...overrides,
  });
  /** Advances the clock by `ms` then runs the queued frame (if any). */
  const frame = (ms: number) => {
    clock.set(clock.now() + ms);
    const cb = pending;
    pending = null;
    cb?.();
  };
  return { host, clock, frame, hasFrame: () => pending !== null };
}

describe('SimulationHost', () => {
  it('runs ticks proportional to elapsed time at 1x (30 ticks/s)', () => {
    const { host, frame } = harness();
    frame(100);
    expect(host.getSnapshot().tick).toBe(3);
  });

  it('speed multiplier changes ticks per frame', () => {
    const ticksAt = (speed: 0.5 | 1 | 2 | 5 | 10) => {
      const { host, frame } = harness({ speed });
      frame(100);
      return host.getSnapshot().tick;
    };
    expect(ticksAt(0.5)).toBe(1);
    expect(ticksAt(1)).toBe(3);
    expect(ticksAt(2)).toBe(6);
    expect(ticksAt(5)).toBe(15);
    expect(ticksAt(10)).toBe(30);
  });

  it('setSpeed applies to subsequent frames', () => {
    const { host, frame } = harness();
    host.setSpeed(10);
    frame(100);
    expect(host.getSnapshot().speed).toBe(10);
    expect(host.getSnapshot().tick).toBe(30);
  });

  it('pause stops ticks and the frame loop; resume does not replay paused time', () => {
    const { host, frame, hasFrame } = harness();
    frame(100);
    host.pause();
    expect(host.getSnapshot().running).toBe(false);
    expect(hasFrame()).toBe(false);
    frame(1000);
    expect(host.getSnapshot().tick).toBe(3);
    host.resume();
    expect(hasFrame()).toBe(true);
    frame(100);
    expect(host.getSnapshot().tick).toBe(6);
  });

  it('reset restores tick 0 with the same seed, and accepts a new seed', () => {
    const { host, frame } = harness();
    frame(200);
    expect(host.getSnapshot().tick).toBeGreaterThan(0);
    const before = host.getWorld();
    host.reset();
    expect(host.getSnapshot().tick).toBe(0);
    expect(host.getSnapshot().seed).toBe(42);
    expect(host.getWorld()).not.toBe(before);
    expect(host.getWorld().seed).toBe(42);
    host.reset(7);
    expect(host.getSnapshot().seed).toBe(7);
    host.reset();
    expect(host.getSnapshot().seed).toBe(7);
  });

  it('per-frame budget limits ticks and carries the remainder', () => {
    const { host, clock, frame } = harness({ frameBudgetMs: 1.5 });
    clock.autoStep = 1; // each now() call costs 1 ms
    frame(100); // 3 ticks due, budget allows 2
    expect(host.getSnapshot().tick).toBe(2);
    frame(0); // carried remainder runs next frame
    expect(host.getSnapshot().tick).toBe(3);
  });

  it('caps runaway accumulation after a long stall', () => {
    const { host, frame } = harness();
    frame(60_000);
    // elapsed is clamped to 250 ms => 7 ticks at 1x
    expect(host.getSnapshot().tick).toBe(7);
  });

  it('notifies once per frame, not per tick', () => {
    const { host, frame } = harness({ speed: 10 });
    let calls = 0;
    host.subscribe(() => calls++);
    frame(100); // 30 ticks
    expect(calls).toBe(1);
  });

  it('keeps snapshot identity stable unless something changed', () => {
    const { host, frame } = harness();
    const a = host.getSnapshot();
    expect(host.getSnapshot()).toBe(a);
    host.setSpeed(1); // unchanged
    expect(host.getSnapshot()).toBe(a);
    frame(100);
    const b = host.getSnapshot();
    expect(b).not.toBe(a);
    expect(b.version).toBeGreaterThan(a.version);
    expect(host.getSnapshot()).toBe(b);
  });

  it('unsubscribe stops notifications', () => {
    const { host, frame } = harness();
    let calls = 0;
    const off = host.subscribe(() => calls++);
    off();
    frame(100);
    expect(calls).toBe(0);
  });

  it('pauses on extinction and resumes after reset', () => {
    const { host, frame, hasFrame } = harness();
    frame(50);
    host.getWorld().extinct = true;
    frame(100);
    expect(host.getSnapshot().running).toBe(false);
    expect(host.getSnapshot().extinct).toBe(true);
    expect(hasFrame()).toBe(false);
    host.resume(); // cannot resume an extinct world
    expect(host.getSnapshot().running).toBe(false);
    host.reset();
    expect(host.getSnapshot().extinct).toBe(false);
    expect(host.getSnapshot().running).toBe(true);
    expect(hasFrame()).toBe(true);
  });

  it('exposes the live world', () => {
    const { host, frame } = harness();
    const w = host.getWorldSnapshot();
    frame(100);
    expect(w.tick).toBe(3);
  });
});
