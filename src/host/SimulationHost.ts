/**
 * SimulationHost: owns the live World, runs the frame loop, converts wall-clock time into
 * a bounded number of fixed ticks, and exposes a useSyncExternalStore-compatible store.
 *
 * - Fixed timestep: an accumulator of pending ticks grows by elapsedMs * speed / tickMs.
 * - Per-frame budget: ticking stops when the frame's time budget is spent; the remainder is
 *   carried to the next frame, but capped so a slow device cannot spiral.
 * - One notification per frame (not per tick), and only when the snapshot changed.
 * - The notification snapshot is a small status object whose identity only changes when a
 *   field changes. The renderer reads the live world through getWorld()/getWorldSnapshot().
 */
import { createWorld, getState, step, type WorldSnapshot } from '../sim/engine';
import { TICK_RATE } from '../sim/world/energy';
import { cloneCondition } from '../sim/presets/presets';
import type { Condition, GenesisSettings, World } from '../sim/world/types';
import {
  systemCancelFrame,
  systemNow,
  systemRequestFrame,
  type CancelFrameFn,
  type NowFn,
  type RequestFrameFn,
} from './clock';

export const SPEED_MULTIPLIERS = [0.5, 1, 2, 5, 10] as const;
export type SpeedMultiplier = (typeof SPEED_MULTIPLIERS)[number];

/** Base per-frame time budget (ms) for ticking at 1x. */
export const DEFAULT_FRAME_BUDGET_MS = 16;
/** Budget grows with speed (Requirement 7.6) but never beyond this factor. */
export const MAX_BUDGET_FACTOR = 3;
/** Elapsed time per frame is clamped (e.g. after a background tab) to this many ms. */
export const MAX_ELAPSED_MS = 250;
/** Pending ticks are capped at this many seconds of simulated time at the active speed. */
export const MAX_PENDING_SECONDS = 2;

export interface SimulationHostSnapshot {
  /** Increments each time any field below changes. */
  readonly version: number;
  readonly running: boolean;
  readonly speed: SpeedMultiplier;
  readonly tick: number;
  readonly seed: number;
  readonly extinct: boolean;
  readonly population: number;
  readonly foodCount: number;
  readonly predatorCount: number;
}

export interface SimulationHostOptions {
  seed: number;
  settings: GenesisSettings;
  condition: Condition;
  /** Start running immediately (default true). */
  running?: boolean;
  speed?: SpeedMultiplier;
  frameBudgetMs?: number;
  now?: NowFn;
  requestFrame?: RequestFrameFn;
  cancelFrame?: CancelFrameFn;
}

export function frameBudgetFor(baseMs: number, speed: number): number {
  return baseMs * Math.min(MAX_BUDGET_FACTOR, Math.max(1, speed));
}

export class SimulationHost {
  private world: World;
  private seed: number;
  private settings: GenesisSettings;
  private baseCondition: Condition;
  private running: boolean;
  private speed: SpeedMultiplier;
  private pausedByExtinction = false;
  private pendingTicks = 0;
  private lastTime = 0;
  private frameHandle: number | null = null;
  private snapshot: SimulationHostSnapshot;
  private readonly listeners = new Set<() => void>();

  private readonly frameBudgetMs: number;
  private readonly now: NowFn;
  private readonly requestFrame: RequestFrameFn;
  private readonly cancelFrame: CancelFrameFn;

  constructor(options: SimulationHostOptions) {
    this.now = options.now ?? systemNow;
    this.requestFrame = options.requestFrame ?? systemRequestFrame;
    this.cancelFrame = options.cancelFrame ?? systemCancelFrame;
    this.frameBudgetMs = options.frameBudgetMs ?? DEFAULT_FRAME_BUDGET_MS;
    this.seed = options.seed;
    this.settings = { ...options.settings };
    this.baseCondition = cloneCondition(options.condition);
    this.speed = options.speed ?? 1;
    this.running = options.running ?? true;
    this.world = createWorld(this.seed, this.settings, this.baseCondition);
    this.snapshot = this.buildSnapshot(0);
    if (this.running) this.startLoop();
  }

  // --- external store (useSyncExternalStore) -------------------------------------------

  /** Arrow properties so they can be passed to useSyncExternalStore unbound. */
  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  getSnapshot = (): SimulationHostSnapshot => this.snapshot;

  /** Live world for the renderer; callers must not mutate it. */
  getWorld(): World {
    return this.world;
  }

  /** Read-only live view of the world (same object as getWorld()). */
  getWorldSnapshot(): WorldSnapshot {
    return getState(this.world);
  }

  // --- controls --------------------------------------------------------------------------

  pause(): void {
    if (!this.running) return;
    this.running = false;
    this.stopLoop();
    this.publish();
  }

  resume(): void {
    if (this.running || this.world.extinct) return;
    this.pausedByExtinction = false;
    this.running = true;
    this.startLoop();
    this.publish();
  }

  setSpeed(speed: SpeedMultiplier): void {
    if (!SPEED_MULTIPLIERS.includes(speed) || speed === this.speed) return;
    this.speed = speed;
    this.capPending();
    this.publish();
  }

  /**
   * Rebuilds the world through the shared createWorld at tick 0. Uses the active seed,
   * settings and base condition unless new ones are given (which then become active).
   * A run that was paused only by extinction starts running again.
   */
  reset(seed?: number, settings?: GenesisSettings, condition?: Condition): void {
    if (seed !== undefined) this.seed = seed;
    if (settings) this.settings = { ...settings };
    if (condition) this.baseCondition = cloneCondition(condition);
    this.world = createWorld(this.seed, this.settings, this.baseCondition);
    this.pendingTicks = 0;
    if (this.pausedByExtinction) {
      this.pausedByExtinction = false;
      this.running = true;
      this.startLoop();
    } else if (this.running) {
      this.lastTime = this.now();
    }
    this.publish(true);
  }

  /** Stops the loop and drops all listeners. */
  dispose(): void {
    this.running = false;
    this.stopLoop();
    this.listeners.clear();
  }

  // --- loop ---------------------------------------------------------------------------------

  private startLoop(): void {
    this.lastTime = this.now();
    this.pendingTicks = 0;
    this.scheduleFrame();
  }

  private stopLoop(): void {
    if (this.frameHandle !== null) {
      this.cancelFrame(this.frameHandle);
      this.frameHandle = null;
    }
  }

  private scheduleFrame(): void {
    if (this.frameHandle !== null) return;
    this.frameHandle = this.requestFrame(() => {
      this.frameHandle = null;
      this.onFrame();
    });
  }

  private capPending(): void {
    const cap = TICK_RATE * this.speed * MAX_PENDING_SECONDS;
    if (this.pendingTicks > cap) this.pendingTicks = cap;
  }

  private onFrame(): void {
    if (!this.running) return;
    const frameStart = this.now();
    const elapsed = Math.min(MAX_ELAPSED_MS, Math.max(0, frameStart - this.lastTime));
    this.lastTime = frameStart;

    this.pendingTicks += (elapsed * this.speed * TICK_RATE) / 1000;
    this.capPending();

    const budget = frameBudgetFor(this.frameBudgetMs, this.speed);
    let executed = 0;
    while (this.pendingTicks >= 1) {
      // Always run at least one tick per frame so progress is guaranteed.
      if (executed > 0 && this.now() - frameStart >= budget) break;
      step(this.world, 1);
      this.pendingTicks -= 1;
      executed++;
      if (this.world.extinct) break;
    }
    this.capPending();

    if (this.world.extinct) {
      this.running = false;
      this.pausedByExtinction = true;
      this.pendingTicks = 0;
    } else {
      this.scheduleFrame();
    }
    this.publish();
  }

  // --- store ---------------------------------------------------------------------------------

  private buildSnapshot(version: number): SimulationHostSnapshot {
    return {
      version,
      running: this.running,
      speed: this.speed,
      tick: this.world.tick,
      seed: this.seed,
      extinct: this.world.extinct,
      population: this.world.organisms.size,
      foodCount: this.world.food.size,
      predatorCount: this.world.predators.size,
    };
  }

  /** Replaces the snapshot only if a field changed, then notifies listeners once. */
  private publish(force = false): void {
    const prev = this.snapshot;
    const next = this.buildSnapshot(prev.version + 1);
    const changed =
      force ||
      prev.running !== next.running ||
      prev.speed !== next.speed ||
      prev.tick !== next.tick ||
      prev.seed !== next.seed ||
      prev.extinct !== next.extinct ||
      prev.population !== next.population ||
      prev.foodCount !== next.foodCount ||
      prev.predatorCount !== next.predatorCount;
    if (!changed) return;
    this.snapshot = next;
    for (const l of Array.from(this.listeners)) l();
  }
}
