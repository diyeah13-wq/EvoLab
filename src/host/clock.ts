/**
 * Host-only time and frame scheduling. This is the only module (with SimulationHost) that
 * may touch performance.now / requestAnimationFrame; src/sim never does. Both are
 * injectable so the host can be unit-tested without a browser.
 */

/** Monotonic wall-clock time in milliseconds. */
export type NowFn = () => number;

/** Schedules `cb` for the next frame and returns a handle for cancelFrame. */
export type RequestFrameFn = (cb: () => void) => number;
export type CancelFrameFn = (handle: number) => void;

export const systemNow: NowFn = () => performance.now();

export const systemRequestFrame: RequestFrameFn = (cb) =>
  typeof requestAnimationFrame === 'function'
    ? requestAnimationFrame(() => cb())
    : (setTimeout(cb, 16) as unknown as number);

export const systemCancelFrame: CancelFrameFn = (handle) => {
  if (typeof cancelAnimationFrame === 'function') cancelAnimationFrame(handle);
  else clearTimeout(handle);
};
