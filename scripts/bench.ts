/**
 * Headless benchmark. Run with `npm run bench` (vite-node, no extra dependencies).
 * Wall-clock timing via performance.now is allowed here, never in src/sim.
 *
 * Reports: (1) ticks/second at 60 and ~400 organisms, (2) a 400-organism per-frame
 * budget estimate for step + draw-call issuing at 30 fps. Draw cost is the CPU cost of
 * issuing canvas calls against a recording no-op context. It excludes real rasterization.
 */
import { performance } from 'node:perf_hooks';
import { createWorld, step, getState } from '../src/sim/engine';
import { BALANCED_CONDITION, DEFAULT_GENESIS_SETTINGS, cloneCondition } from '../src/sim/presets/presets';
import { computeView, drawWorld } from '../src/ui/canvas/draw';
import type { World } from '../src/sim/world/types';

const SEEDS = [1, 2, 3];
const FPS = 30;
const FRAME_BUDGET_MS = 1000 / FPS;
const HEADROOM_FRACTION = 0.5; // "fits with headroom" = uses at most half the frame budget

interface Scenario {
  label: string;
  setup: () => World;
  warmupTicks: number;
  measureTicks: number;
}

/**
 * 60 organisms: the default Balanced settings, unchanged.
 * ~400 organisms: organismCount 400 and populationCap 400, so the population starts at the cap
 * and reproduction can only refill slots freed by deaths. To keep it near 400 instead of
 * collapsing, food is made abundant (initial 800, foodMax 1500, spawn 60/s). This is a
 * stress scenario, not the calibrated Balanced condition. The mean population actually
 * observed during measurement is printed so the claim can be checked.
 */
function scenario60(seed: number): World {
  return createWorld(seed, { ...DEFAULT_GENESIS_SETTINGS }, cloneCondition(BALANCED_CONDITION));
}
function scenario400(seed: number): World {
  const settings = {
    ...DEFAULT_GENESIS_SETTINGS,
    organismCount: 400,
    populationCap: 400,
    foodCount: 800,
  };
  const cond = { ...cloneCondition(BALANCED_CONDITION), foodMax: 1500, foodSpawnRate: 60 };
  return createWorld(seed, settings, cond);
}

function mean(xs: number[]): number {
  return xs.length === 0 ? 0 : xs.reduce((a, b) => a + b, 0) / xs.length;
}
function percentile(xs: number[], p: number): number {
  const s = [...xs].sort((a, b) => a - b);
  return s.length === 0 ? 0 : s[Math.min(s.length - 1, Math.floor(p * s.length))];
}
const f1 = (n: number) => n.toFixed(1);
const f3 = (n: number) => n.toFixed(3);

interface SeedResult {
  seed: number;
  ticksPerSec: number;
  msPerTick: number;
  meanPop: number;
  endPop: number;
  extinct: boolean;
  tickTimes: number[];
  world: World;
}

function runSeed(seed: number, sc: Scenario): SeedResult {
  const world = sc.setup();
  step(world, sc.warmupTicks);
  const tickTimes: number[] = [];
  const pops: number[] = [];
  const t0 = performance.now();
  for (let i = 0; i < sc.measureTicks; i++) {
    const a = performance.now();
    step(world, 1);
    tickTimes.push(performance.now() - a);
    pops.push(world.organisms.size);
  }
  const total = performance.now() - t0;
  return {
    seed,
    ticksPerSec: (sc.measureTicks / total) * 1000,
    msPerTick: total / sc.measureTicks,
    meanPop: mean(pops),
    endPop: world.organisms.size,
    extinct: world.extinct,
    tickTimes,
    world,
  };
}

function runScenario(name: string, make: (seed: number) => World, warmup: number, measure: number) {
  const results = SEEDS.map((seed) => runSeed(seed, { label: name, setup: () => make(seed), warmupTicks: warmup, measureTicks: measure }));
  console.log(`\n${name}  (warm-up ${warmup} ticks, measured ${measure} ticks per seed)`);
  for (const r of results) {
    console.log(
      `  seed ${r.seed}: ${f1(r.ticksPerSec).padStart(9)} ticks/s  ${f3(r.msPerTick)} ms/tick  ` +
        `population mean ${f1(r.meanPop)}, end ${r.endPop}${r.extinct ? ' (EXTINCT)' : ''}`,
    );
  }
  const tps = mean(results.map((r) => r.ticksPerSec));
  console.log(`  mean:   ${f1(tps).padStart(9)} ticks/s  (mean population ${f1(mean(results.map((r) => r.meanPop)))})`);
  return results;
}

/** No-op CanvasRenderingContext2D that counts calls. Does not rasterize anything. */
function makeRecordingContext(): { ctx: CanvasRenderingContext2D; calls: () => number; reset: () => void } {
  let calls = 0;
  const noop = () => {
    calls++;
  };
  const ctx = {
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    lineCap: 'butt',
    setTransform: noop,
    fillRect: noop,
    strokeRect: noop,
    beginPath: noop,
    closePath: noop,
    moveTo: noop,
    lineTo: noop,
    arcTo: noop,
    arc: noop,
    fill: noop,
    stroke: noop,
  };
  return { ctx: ctx as unknown as CanvasRenderingContext2D, calls: () => calls, reset: () => (calls = 0) };
}

function main(): void {
  console.log('EvoLab headless benchmark');
  console.log(`Node ${process.version}, seeds ${SEEDS.join(', ')}`);
  console.log('Timing is wall clock on this machine; numbers vary between runs and machines.');

  runScenario('60 organisms (default Balanced settings)', scenario60, 300, 1500);
  const r400 = runScenario('~400 organisms (cap 400, abundant food to hold population near cap)', scenario400, 200, 600);

  // Frame budget for 400 organisms.
  const allTicks = r400.flatMap((r) => r.tickTimes);
  const stepMean = mean(allTicks);
  const stepP95 = percentile(allTicks, 0.95);

  const rec = makeRecordingContext();
  const view = computeView(1280, 720, r400[0].world.width, r400[0].world.height);
  const drawTimes: number[] = [];
  let callsPerFrame = 0;
  for (const r of r400) {
    const snap = getState(r.world);
    for (let i = 0; i < 20; i++) drawWorld(rec.ctx, snap, view); // JIT warm-up
    for (let i = 0; i < 200; i++) {
      rec.reset();
      const a = performance.now();
      drawWorld(rec.ctx, snap, view);
      drawTimes.push(performance.now() - a);
      callsPerFrame = rec.calls();
    }
  }
  const drawMean = mean(drawTimes);
  const drawP95 = percentile(drawTimes, 0.95);

  console.log(`\n400-organism per-frame budget estimate at ${FPS} fps (frame budget ${f1(FRAME_BUDGET_MS)} ms)`);
  console.log(`  step cost per tick:   mean ${f3(stepMean)} ms, p95 ${f3(stepP95)} ms (all seeds)`);
  console.log(`  draw-call cost:       mean ${f3(drawMean)} ms, p95 ${f3(drawP95)} ms (~${callsPerFrame} canvas calls/frame)`);
  console.log('  NOTE: draw cost is CPU time to issue canvas calls on a recording no-op context.');
  console.log('        It does NOT include real rasterization/GPU work, which can be larger in a browser.');

  const rows: Array<{ label: string; ticks: number }> = [
    { label: '1x (1 tick/frame)', ticks: 1 },
    { label: '5x (5 ticks/frame)', ticks: 5 },
  ];
  console.log('\n  speed                 step ms   draw-call ms   total (mean / p95)   % of budget   verdict');
  for (const row of rows) {
    const meanTotal = row.ticks * stepMean + drawMean;
    const p95Total = row.ticks * stepP95 + drawP95;
    const pct = (meanTotal / FRAME_BUDGET_MS) * 100;
    const verdict =
      p95Total > FRAME_BUDGET_MS
        ? 'OVER BUDGET'
        : meanTotal <= FRAME_BUDGET_MS * HEADROOM_FRACTION && p95Total <= FRAME_BUDGET_MS * HEADROOM_FRACTION
          ? 'fits with headroom'
          : 'fits, little headroom';
    console.log(
      `  ${row.label.padEnd(20)} ${f3(row.ticks * stepMean).padStart(8)} ${f3(drawMean).padStart(13)}   ` +
        `${f3(meanTotal).padStart(7)} / ${f3(p95Total).padStart(7)}   ${f1(pct).padStart(9)}%   ${verdict}`,
    );
  }
  console.log(
    `\n  "Headroom" here means mean and p95 total both use at most ${HEADROOM_FRACTION * 100}% of the ${f1(FRAME_BUDGET_MS)} ms frame.`,
  );
  console.log('  This is an estimate; it excludes rasterization, React work, and browser overhead.');
}

main();
