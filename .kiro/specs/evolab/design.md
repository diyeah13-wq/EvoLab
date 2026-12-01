# Design Document

## Overview

EvoLab is a single-page React + TypeScript application built with Vite. It has two strictly separated halves:

- **Simulation core** (`src/sim/**`): pure TypeScript, no React/DOM imports, no `Math.random`/`Date.now`/`performance.now`. It owns the World, the PRNG streams, the Brain/Genome/mutation logic, the spatial grid, the tick pipeline, the Intervention Log, the Metrics Sampler, the Hall of Fame logic, and the Experiment Runner / Evolution Showdown. It is designed to be movable into a Web Worker (Tier 3) without changing its public interface.
- **UI layer** (`src/ui/**`, `src/app/**`): React components that read from a `SimulationHost` via `useSyncExternalStore`, render the Canvas, and let the user drive Genesis, God Mode, the Brain Inspector, Analytics, Experiments/Showdown, and the Hall of Fame.

A thin **host/controller** (`src/host/SimulationHost.ts`) bridges the two: it owns the engine instance, runs the `requestAnimationFrame` loop, converts wall-clock time into a bounded number of ticks (budgeted with `performance.now`, only here, never inside `src/sim`), and exposes a minimal external store so React re-renders are throttled and decoupled from tick rate.

This design targets the hackathon priorities directly: reliability (determinism properties + fast-check), genuine neuroevolution (no scripted behavior, Fitness is reporting-only), visual impact (canvas glow rendering, Genesis seeding animation, Evolution Showdown), and a tight, truthful three-minute demo (Calibration Targets, honest-copy rules).

## Architecture

### Folder layout

```
evolab/
  src/
    sim/                        # pure TS core — no react/dom imports, no Math.random/Date.now/performance.now
      prng/
        mulberry32.ts           # base PRNG algorithm
        rngStream.ts            # RngStream wrapper: uniform(), int(), gaussian() with Box-Muller spare
        streams.ts              # deriveStreams(seed) -> { worldStream, genomeStream, mutationStream }
      brain/
        types.ts                # BrainTopology, BrainWeights
        forward.ts              # pure forward(weights, topology, inputs) -> outputs
        init.ts                 # randomBrainWeights(stream, topology)
      genome/
        types.ts                # Genome, GeneticTraits, TraitBounds
        mutate.ts               # mutate(genome, rate, strength, bounds, stream) -> Genome
        crossover.ts            # (Tier 3 stub) crossover(a, b, stream) -> Genome
      entities/
        types.ts                # Organism, Predator, FoodItem, Obstacle
        sensors.ts              # buildSensorInputVector(org, world, grid)
        actions.ts              # applyActionOutputVector(org, output, dt)
      spatial/
        grid.ts                 # UniformGrid: insert/query/nearest, brute-force reference for tests
      world/
        types.ts                # World, Condition/Preset types
        init.ts                 # createWorld(seed, settings, condition) — THE shared init function
        energy.ts               # metabolicCost(), temperatureScale(), foraging accounting
        reproduction.ts         # canReproduce(), reproduce()
        tick.ts                 # step(world, dtTicks) — the tick pipeline, pure & deterministic
      interventions/
        types.ts                # Intervention union, InterventionLog
        apply.ts                # applyIntervention(world, intervention)
        replay.ts               # replayLog(seed, settings, log, uptoTick) -> World
      metrics/
        sampler.ts              # MetricsSampler: record(), ring buffer, null handling
        aggregate.ts            # aggregateAcrossSeeds(values) -> {mean, n, noData}
      hallOfFame/
        hallOfFame.ts           # insert(entry), top5 by fitness/id tie-break
        storage.ts              # safe localStorage load/save with schema version
      experiment/
        runner.ts               # ExperimentRunner: runs Conditions x Seeds headlessly, cooperative yielding
        showdown.ts              # buildShowdownConditions(), evaluateShowdown()
      presets/
        presets.ts              # the 4 Preset_Environment Condition objects
      calibration/
        targets.ts              # CALIBRATION_TARGETS, calibration seeds
      engine.ts                 # SimulationEngine façade: createWorld/step/getState — the Worker-compatible contract
    host/
      SimulationHost.ts         # owns engine instance + rAF loop + tick budget + external store
      clock.ts                  # injectable clock (performance.now wrapper), host-only
    ui/
      canvas/
        Renderer.tsx            # <canvas> component, draws World via sim/engine snapshot
        draw.ts                 # pure draw functions (organisms, food, obstacles, predators, fx)
      genesis/GenesisForm.tsx
      genesis/SeedingAnimation.tsx
      godmode/GodModePanel.tsx
      inspector/BrainInspector.tsx
      inspector/BrainDiagram.tsx
      analytics/AnalyticsDashboard.tsx
      experiment/ExperimentPanel.tsx
      experiment/ShowdownPanel.tsx
      hallOfFame/HallOfFamePanel.tsx
      about/AboutPanel.tsx
      controls/SimulationControls.tsx
      theme/tokens.ts            # color/typography tokens
    app/
      App.tsx
      useSimStore.ts             # useSyncExternalStore wiring to SimulationHost
    main.tsx
  tests/
    sim/*.test.ts                # vitest unit tests
    sim/*.property.test.ts       # fast-check property tests
    sim/noNondeterminism.test.ts # grep-style lint test over src/sim
    calibration/calibration.test.ts
  README.md
  vite.config.ts
  package.json
```

### Module dependency rule

`src/sim/**` MUST NOT import from `react`, `react-dom`, `src/ui/**`, `src/host/**`, or the global `window`/`document`. This is enforced by:
1. Code review discipline (single developer).
2. A Vitest test (`tests/sim/noNondeterminism.test.ts`) that greps every file under `src/sim` for `Math.random`, `Date.now`, `performance.now`, `window.`, `document.`, and `from 'react'` and fails if found (Requirement 5.2, 14.1).

### High-level architecture

```mermaid
flowchart TB
    subgraph Core["src/sim (pure TS, no React/DOM)"]
        PRNG[PRNG Streams]
        Brain[Brain]
        Genome[Genome + Mutation]
        Grid[Spatial Grid]
        World[World + Tick Pipeline]
        Interventions[Intervention Log]
        Metrics[Metrics Sampler]
        HoF[Hall of Fame]
        Runner[Experiment Runner]
        Engine[SimulationEngine facade]
        PRNG --> World
        Brain --> World
        Genome --> World
        Grid --> World
        Interventions --> World
        World --> Metrics
        World --> HoF
        World --> Engine
        Runner --> World
    end

    subgraph Host["src/host"]
        SimHost[SimulationHost]
        Clock[Clock performance.now wrapper]
        Clock --> SimHost
    end

    subgraph UI["src/ui + src/app (React)"]
        Canvas[Renderer]
        Controls[SimulationControls]
        God[GodModePanel]
        Inspector[BrainInspector]
        Analytics[AnalyticsDashboard]
        Experiment[ExperimentPanel/ShowdownPanel]
        HallPanel[HallOfFamePanel]
        Genesis[GenesisForm]
    end

    Engine --> SimHost
    SimHost -->|useSyncExternalStore snapshot| Canvas
    SimHost --> Controls
    SimHost --> God
    SimHost --> Inspector
    SimHost --> Analytics
    SimHost --> HallPanel
    Genesis --> SimHost
    Runner --> Experiment
```

### Simulation host: loop, budgeting, and the React bridge

`SimulationHost` is the only place that calls `performance.now()` and `requestAnimationFrame`. On each rAF callback it:

1. Computes elapsed wall-clock time since the last frame.
2. Converts elapsed time × speed multiplier into a number of pending ticks (`pendingTicks += elapsedMs * speed / tickDurationMs`).
3. Executes `Math.floor(pendingTicks)` whole ticks via `engine.step()`, but stops early if the wall-clock time spent in this frame exceeds a configurable budget (default 16 ms at 1x, more at higher speeds — Requirement 7.6), carrying remaining pending ticks to the next frame so no ticks are skipped, only delayed.
4. Notifies subscribers (`useSyncExternalStore` listeners) at most once per animation frame, not once per tick — this keeps React re-renders bounded even at 10x speed with hundreds of ticks/frame.

```ts
// src/host/SimulationHost.ts (shape)
interface SimulationHostSnapshot {
  world: WorldSnapshot;        // cheap readonly view used by Renderer/panels
  tick: number;
  running: boolean;
  speed: SpeedMultiplier;
  seed: number;
  interventionLog: ReadonlyArray<Intervention>;
}

class SimulationHost {
  subscribe(listener: () => void): () => void;   // useSyncExternalStore
  getSnapshot(): SimulationHostSnapshot;
  pause(): void; resume(): void; reset(settings: GenesisSettings): void;
  setSpeed(speed: SpeedMultiplier): void;
  applyIntervention(i: Omit<Intervention, 'tick'>): void; // stamps current tick, forwards to engine
  selectOrganism(id: number | null): void;
}
```

React components call `useSyncExternalStore(host.subscribe, host.getSnapshot)` (via `src/app/useSimStore.ts`) and never touch the engine directly. This avoids any extra state-management library per the stack constraint.

### Why this split

- Keeps `src/sim` trivially unit-testable with fast-check (no DOM mocking) and trivially movable into a Web Worker later (Tier 3 Requirement 28) — the engine façade (`createWorld`, `step`, `getState`) is message-passable as-is.
- `useSyncExternalStore` avoids pulling in Redux/Zustand, honoring the "no state libraries unless essential" constraint, while still giving React a correct, tear-free subscription model for a store that mutates outside React's render cycle.

## Components and Interfaces

### PRNG and streams

**Algorithm choice: mulberry32.** It is a single `uint32` state, 1 multiply + a few xorshifts, passes practical randomness tests for this use case, and is trivial to implement deterministically in pure TypeScript without a library (consistent with "no other runtime dependencies"). `sfc32` was considered (slightly better statistical quality, 4-word state) but mulberry32's smaller state and simplicity win for a hackathon timeline; quality is more than sufficient for visual/ecological randomness.

```ts
// src/sim/prng/mulberry32.ts
export type RngState = { s: number };               // uint32 state
export function nextUint32(state: RngState): number; // mutates state, returns [0, 2^32)

// src/sim/prng/rngStream.ts
export interface RngStream {
  readonly state: RngState;                    // serializable for snapshots/replay
  next(): number;                               // uniform [0, 1)
  nextInt(maxExclusive: number): number;        // uniform integer [0, max)
  nextGaussian(mean: number, stddev: number): number; // Box-Muller, see below
  clone(): RngStream;                           // for property tests comparing branches
}
```

**Gaussian generation (Box-Muller with cached spare):** Box-Muller produces two independent normal values per pair of uniform draws. To stay deterministic and not waste draws, the stream stores an optional cached spare value as part of its serializable state:

```ts
interface RngStreamState { s: number; spare: number | null }
```

`nextGaussian()` returns the cached spare if present (clearing it), otherwise draws two uniforms, computes both Box-Muller outputs, returns one, and caches the other. This makes the stream's *entire* observable state (`s`, `spare`) part of what must be identical for the determinism properties (Requirement 5.4, 5.5) to hold — both are included in any snapshot/serialization.

**Three streams, one seed:**

```ts
// src/sim/prng/streams.ts
export interface Streams {
  worldStream: RngStream;    // placement, food spawn, predator behavior, disaster draws
  genomeStream: RngStream;   // initial genome weights & traits
  mutationStream: RngStream; // all mutation draws
}
export function deriveStreams(seed: number): Streams;
```

`deriveStreams` mixes the 32-bit seed with three fixed distinct constants (domain-separation, e.g. `seed ^ 0x9E3779B9`, `seed ^ 0x85EBCA6B`, `seed ^ 0xC2B2AE35`) before seeding three independent mulberry32 states. This guarantees:
- Same seed ⇒ same three streams, always (Requirement 4.8, 5.1).
- The streams are independent sequences — mutation draws never perturb world/genome draws and vice versa.
- Because `createWorld` uses only `worldStream` and `genomeStream` to build the initial population and world (Requirement 4.9), and `mutationStream` is untouched until the first reproduction, **Tick 0 world state is bit-for-bit identical regardless of `Mutation_Rate`/`Mutation_Strength`** — those parameters are not consulted until `mutate()` is called during reproduction, which happens strictly after tick 0. This is the mechanism behind the Evolution Showdown's paired mutation-on/off runs sharing an identical starting point (Requirement 4.10, 18.11).

### Brain

**Topology:** 8 sensor inputs → 1 hidden layer of 8 units → 2 outputs (turn, thrust). This matches the 8 named sensor values in Requirement 2.2 exactly and keeps the weight count small and fast: `8*8 + 8 (hidden bias) + 8*2 + 2 (output bias) = 64 + 8 + 16 + 2 = 90` parameters per Brain. Topology is a documented constant, not user-configurable in Tier 1/2 (Requirement 4.5 — fixed topology per Run).

```ts
// src/sim/brain/types.ts
export interface BrainTopology { inputSize: 8; hiddenSize: 8; outputSize: 2 }
export interface BrainWeights {
  w1: Float32Array; // [hiddenSize * inputSize] = 64
  b1: Float32Array; // [hiddenSize] = 8
  w2: Float32Array; // [outputSize * hiddenSize] = 16
  b2: Float32Array; // [outputSize] = 2
}
export const BRAIN_PARAM_COUNT = 90;

// src/sim/brain/forward.ts
export function forward(weights: BrainWeights, inputs: Float32Array /* len 8 */): Float32Array /* len 2, each in (-1,1) */;
```

`forward` is a pure function: `hidden[j] = tanh(b1[j] + Σ_i w1[j*8+i] * input[i])`, `output[k] = tanh(b2[k] + Σ_j w2[k*8+j] * hidden[j])`. `tanh` bounds every output strictly inside `(-1, 1)` for any finite input/weights (Requirement 2.4, 2.8), and calling it twice with the same arguments returns the same array contents (Requirement 2.7) because it has no hidden state.

`Float32Array` is used for weights (not plain `number[]`) to keep memory bounded and predictable for up to 400 organisms × 90 params, and because it serializes cleanly to/from JSON (`Array.from`) for Tier 3 Snapshot/Genome export.

### Genome and mutation

```ts
// src/sim/genome/types.ts
export interface GeneticTraits { bodySize: number; maxSpeed: number; sensorRange: number }
export interface TraitBounds { bodySize: [number, number]; maxSpeed: [number, number]; sensorRange: [number, number] }
export interface Genome { brain: BrainWeights; traits: GeneticTraits }

// src/sim/genome/mutate.ts
export function mutate(genome: Genome, rate: number, strength: number, bounds: TraitBounds, stream: RngStream): Genome;
```

`mutate` iterates every brain weight/bias scalar and every trait scalar in a **fixed, stable order** (w1, b1, w2, b2, bodySize, maxSpeed, sensorRange), drawing one uniform `[0,1)` from `mutationStream` per value to decide "does this value mutate" (`< rate`), and if so one Gaussian draw (`stddev = strength`) added to the value. Trait results are clamped to `bounds` immediately after perturbation (Requirement 4.3). When `rate === 0`, no uniform draw can be `< 0`, so the function is guaranteed to return a value-for-value copy equal to the input (Requirement 4.4) — this is enforced structurally (short-circuit `if (rate <= 0) return structuredClone(genome)`), not left to probability, so the property holds exactly rather than "almost surely."

### Entities, sensors, actions

```ts
// src/sim/entities/types.ts
export interface Vec2 { x: number; y: number }
export interface Organism {
  id: number; pos: Vec2; heading: number; speed: number;
  energy: number; age: number; genome: Genome;
  parentId: number | null; generation: number;
  energyGained: number; energySpent: number; foodsConsumed: number; offspringCount: number;
  lastInputs: Float32Array; lastOutputs: Float32Array; // for Brain Inspector live view
}
export interface Predator { id: number; pos: Vec2; heading: number; cooldownTicks: number }
export interface FoodItem { id: number; pos: Vec2; energyValue: number }
export interface Obstacle { id: number; x: number; y: number; width: number; height: number }
```

Plain objects (not struct-of-arrays) are used for all entities. **Justification:** at the stated cap of 400 organisms, a struct-of-arrays layout would reduce GC pressure and improve cache locality, but it substantially complicates the code (every field becomes a parallel typed array, indices must stay in sync across spawn/death/compaction) for a one-developer hackathon timeline. Plain objects in a `Map<number, Organism>` keyed by stable ID, iterated in **ascending ID order** every tick (Requirement 5.8), is simple, directly matches the data model names in requirements.md, and is fast enough at this scale in V8. If profiling during calibration (Requirement 13.12) shows this is the bottleneck at 400 organisms, the fallback is to hoist only the hot per-tick numeric fields (`pos.x`, `pos.y`, `energy`) into typed arrays while keeping the object API — documented here as the escape hatch, not built up front (YAGNI).

```ts
// src/sim/entities/sensors.ts
export function buildSensorInputVector(org: Organism, world: World, grid: UniformGrid): Float32Array; // len 8

// src/sim/entities/actions.ts
export function applyActionOutputVector(org: Organism, output: Float32Array /* [turn, thrust] */, dtSeconds: number, maxSpeed: number, maxTurnRate: number): void;
```

**Sensor encoding (Requirement 2.2, 2.3):** for each of {Food, Obstacle, Predator} the nearest instance within `org.genome.traits.sensorRange` is found via the spatial grid. For each found target:
- `distance = clamp(dist(org.pos, target.pos), 0, sensorRange) / sensorRange` → normalized to `[0, 1]`.
- `angle = normalizeAngle(atan2(target.pos.y - org.pos.y, target.pos.x - org.pos.x) - org.heading)` scaled from `[-π, π]` to `[-1, 1]`.

When nothing of that kind is within range: `distance = 1` (maximum, i.e. the normalized max) and `angle = 0`, exactly as required (Requirement 2.3). The remaining two inputs are `energy / maxEnergy` (`[0,1]`) and a constant bias input of `1`. Vector order is fixed: `[foodDist, foodAngle, obstacleDist, obstacleAngle, predatorDist, predatorAngle, energyFrac, bias]`.

**Action application:** `turn ∈ [-1,1]` scales heading change by `maxTurnRate * dtSeconds`; `thrust ∈ [-1,1]` scales speed by `maxSpeed` (negative thrust allowed = reverse, clamped so resulting speed magnitude ≤ `maxSpeed`). Heading/position update happens in the movement step of the tick pipeline (below), which also resolves obstacle and boundary collisions (Requirement 1.6, 1.7) by clamping the proposed new position back to the nearest legal point outside obstacles / inside world bounds.

### Spatial grid

```ts
// src/sim/spatial/grid.ts
export class UniformGrid<T extends { id: number; pos: Vec2 }> {
  constructor(cellSize: number, worldWidth: number, worldHeight: number);
  rebuild(entities: readonly T[]): void;               // called once per tick per entity kind
  nearest(point: Vec2, maxRange: number): T | null;    // deterministic tie-break by lowest id
  queryRadius(point: Vec2, radius: number): T[];        // used for Meteor Strike, contact checks
}
export function bruteForceNearest<T extends { id: number; pos: Vec2 }>(entities: readonly T[], point: Vec2, maxRange: number): T | null; // reference implementation for property tests
```

Cell size defaults to the maximum possible `sensorRange` trait bound, so a nearest-neighbor query only ever needs to scan the query point's cell and its 8 neighbors to guarantee correctness within `maxRange`. `nearest` breaks distance ties by lowest entity `id` (documented, deterministic — Requirement 14.4.14/14.12). Separate grid instances are kept per entity kind (food, obstacles, predators, organisms) since each is queried independently and rebuilt from a possibly-different-sized collection each tick.

### World, tick pipeline

```ts
// src/sim/world/types.ts
export interface World {
  width: number; height: number; tick: number;
  organisms: Map<number, Organism>;
  predators: Map<number, Predator>;
  food: Map<number, FoodItem>;
  obstacles: Obstacle[];
  streams: Streams;
  condition: Condition;           // live, mutable parameters (food rate, mutationRate, temperature, ...)
  interventionLog: InterventionLog;
  nextEntityId: number;
  famineTicksRemaining: number;
  disasterEvents: Array<{ type: DisasterType; tick: number; pos?: Vec2 }>; // for Analytics event log
}

// src/sim/world/init.ts
export function createWorld(seed: number, settings: GenesisSettings, condition: Condition): World; // THE shared init function

// src/sim/world/tick.ts
export function step(world: World, nTicks: number): void; // mutates world in place, nTicks times
```

`createWorld` is used by Genesis, Reset, the Experiment Runner, and Reseed — all per Requirement 5.9 — guaranteeing they can never drift apart in behavior.

**Tick pipeline order (fixed every tick, Requirement 6.2):**

```mermaid
flowchart LR
    A[1. Apply due Interventions\nfrom log at this tick] --> B[2. Rebuild spatial grids]
    B --> C[3. Sense: build Sensor_Input_Vector\nper organism]
    C --> D[4. Brain forward pass\nper organism]
    D --> E[5. Apply actions: heading/speed,\nresolve obstacle & bounds collision]
    E --> F[6. Predator update\n pursue/random move, contact damage]
    F --> G[7. Eating: food collisions,\nenergy credit up to cap]
    G --> H[8. Metabolism: subtract\nbase+movement+size, temp-scaled]
    H --> I[9. Reproduction: threshold+age\ncheck, deferred at cap]
    I --> J[10. Death: energy<=0 or\nage>=maxLifespan, record stats]
    J --> K[11. Spawn food up to cap,\nrate-limited, from World_Stream]
    K --> L[12. Metrics sample\nif tick % interval == 0]
    L --> M[world.tick += 1]
```

Each phase iterates organisms/entities by ascending ID (Requirement 5.8). Phase 1 applies every Intervention whose recorded tick equals `world.tick`, **before** any other phase runs that tick, so an Intervention is visible starting with that same tick's sensing/behavior (Requirement 6.2). Any phase requiring randomness (predator movement, plague selection, food respawn position) draws exclusively from `world.streams.worldStream`; phase 9 (reproduction mutation) draws exclusively from `world.streams.mutationStream`. No phase calls `Math.random`, `Date.now`, or `performance.now` — `step` receives no wall-clock input at all, only `nTicks`, which is how pause/resume invariance (Requirement 5.5) and fixed-tick-rate independence from frame rate (Requirement 5.3) both hold: calling `step(world, 1)` five times produces the exact same `world` as `step(world, 5)` once, because each call is a pure function of current `world` state plus stream state, nothing else.

**Metabolism and Temperature (Requirement 3.1, 8.3):**

```ts
export function temperatureScale(temperature: number): number {
  // documented linear function: 1.0 at temperature = baseline (e.g. 20), increasing above it
  return 1 + Math.max(0, temperature - BASELINE_TEMPERATURE) * TEMPERATURE_COST_SLOPE;
}
export function metabolicCost(org: Organism, condition: Condition): number {
  const base = BASE_METABOLIC_COST;
  const movement = MOVEMENT_COST_COEFFICIENT * org.speed;
  const size = SIZE_COST_COEFFICIENT * org.genome.traits.bodySize;
  return (base + movement + size) * temperatureScale(condition.temperature);
}
```

This is a monotonic, documented formula: cost is non-decreasing in `speed`, `bodySize`, and `temperature` — the basis for the metamorphic correctness property below.

**Foraging accounting (Requirement 9.4–9.8):** `energyGained` accumulates the *actually credited* amount each time food is eaten (`min(maxEnergy, energy + foodValue) - energy`, i.e. post-cap delta, never the raw food value if it would overflow the cap). `energySpent` accumulates `metabolicCost(...)` every tick (excluding reproduction cost and predator damage, per the glossary). `foragingEfficiency = energySpent > 0 ? energyGained / energySpent : 0`, computed on demand from these two non-negative running totals, so it is always finite and non-negative by construction, and is exactly `0` for any organism that has not eaten (`energyGained === 0`).

**Fitness (Requirement 9.1):** computed once at death: `fitness = ageAtDeath + offspringCount * REPRODUCTION_WEIGHT` (`REPRODUCTION_WEIGHT = 100`, documented in `src/sim/world/energy.ts` and the README). It is stored on the death record only — the live `Organism` object has no `fitness` field used by any other subsystem, which is how Requirement 9.3 ("reporting only, never used for selection") stays structurally true: no reproduction/survival code path reads a fitness value at all.

### Interventions and Intervention Log

```ts
// src/sim/interventions/types.ts
export type Intervention =
  | { type: 'setParam'; tick: number; param: keyof Condition; value: number }
  | { type: 'setPredatorCount'; tick: number; count: number }
  | { type: 'famine'; tick: number; durationTicks: number }
  | { type: 'meteor'; tick: number; pos: Vec2; radius: number }
  | { type: 'plague'; tick: number; fraction: number };
export type InterventionLog = Intervention[]; // append-only, bounded per Run (see Performance section)

// src/sim/interventions/apply.ts
export function applyIntervention(world: World, intervention: Intervention): void;

// src/sim/interventions/replay.ts
export function replayLog(seed: number, settings: GenesisSettings, condition: Condition, log: InterventionLog, uptoTick: number): World;
```

`world.interventionLog` records every applied intervention with its exact tick (Requirement 6.1). The host's `applyIntervention(partial)` call stamps `tick = world.tick` (the *next* tick to be executed) and pushes to the log before the engine's own tick-start phase consumes it — so "live" interventions and "replayed from log" interventions are literally the same code path (`applyIntervention` called from phase 1 of `step`), which is what makes Requirement 6.7 (live == replay) hold by construction rather than by coincidence. `replayLog` simply calls `createWorld` then `step`s tick-by-tick, relying on phase 1 picking up due log entries — it does not duplicate any application logic.

### Metrics Sampler

```ts
// src/sim/metrics/sampler.ts
export interface MetricsSample {
  tick: number;
  population: number; foodCount: number;
  meanEnergy: number; meanAge: number; meanForagingEfficiency: number;
  meanTraits: GeneticTraits;
  meanFitness: number | null;     // null when no deaths this interval — never 0
  meanLifespan: number | null;    // null when no deaths this interval — never 0
  maxGeneration: number; meanGeneration: number;
}
export class MetricsSampler {
  constructor(intervalTicks: number, maxSamples: number); // defaults 30, 2000
  recordIfDue(world: World, deathsSinceLast: DeathRecord[]): void;
  samples(): readonly MetricsSample[]; // ring buffer, oldest discarded first beyond maxSamples
}
```

`recordIfDue` computes `meanFitness`/`meanLifespan` strictly from `deathsSinceLast`; if that array is empty, both fields (and any other death-based mean) are set to `null`, never `0` (Requirement 11.3.1). The ring buffer keeps at most `maxSamples` (default 2000) entries, dropping the oldest when full (Requirement 11.8).

### Aggregation across seeds

```ts
// src/sim/metrics/aggregate.ts
export interface Aggregate { mean: number | null; n: number } // n = contributing (non-null) count
export function aggregateAcrossSeeds(values: ReadonlyArray<number | null>): Aggregate;
```

`aggregateAcrossSeeds` filters out `null`s, averages the rest, returns `{ mean: null, n: 0 }` if nothing contributes (Requirement 17.15). The Experiment Runner and Evolution Showdown call this per metric per sample tick.

### Hall of Fame

```ts
// src/sim/hallOfFame/hallOfFame.ts
export interface HallOfFameEntry { organismId: number; genome: Genome; generation: number; fitness: number; foragingEfficiency: number }
export function insert(current: readonly HallOfFameEntry[], candidate: HallOfFameEntry): HallOfFameEntry[]; // returns new top-5, desc fitness, ties by asc id

// src/sim/hallOfFame/storage.ts
export interface HallOfFameStorageSchema { version: 1; entries: HallOfFameEntry[] }
export function saveToLocalStorage(entries: readonly HallOfFameEntry[]): void; // swallows errors
export function loadFromLocalStorage(): HallOfFameEntry[]; // returns [] on any parse/schema/version failure
```

`insert` is a pure incremental update (append candidate, sort by `fitness` desc then `id` asc, slice to 5) kept deliberately simple rather than a specialized data structure — 5 elements never justifies more machinery. `loadFromLocalStorage` wraps `JSON.parse` and schema/version checks in try/catch, returning `[]` on any failure (corrupt JSON, wrong shape, unsupported version) and never throwing (Requirement 19.10).

### Experiment Runner and Evolution Showdown

```ts
// src/sim/experiment/runner.ts
export interface ExperimentConfig { conditions: Condition[]; seeds: number[]; tickCount: number; settings: GenesisSettings }
export interface RunResult { conditionIndex: number; seed: number; samples: MetricsSample[]; finalPopulation: number; maxGeneration: number }
export interface ExperimentRunner {
  run(config: ExperimentConfig, onProgress: (done: number, total: number) => void, clock: { now(): number }): Promise<RunResult[]>;
  cancel(): void;
}
```

The runner is instantiated and driven from `src/host` (or an experiment-specific host-side wrapper), which supplies the `clock` (wrapping `performance.now`) — **the core `run()` loop itself never calls a wall-clock API**; it receives `clock.now()` results as plain numbers from its caller-supplied object, satisfying "injectable clock" while keeping `src/sim` free of time APIs. Internally it loops `for condition × seed`, calls `createWorld` then `step`s in chunks (e.g. 200 ticks at a time), checking elapsed time via the injected clock after each chunk and yielding to the event loop (`await new Promise(r => setTimeout(r, 0))` or `MessageChannel`) whenever a chunk has consumed more than ~50 ms, satisfying Requirement 17.4. `cancel()` sets a flag checked between chunks.

```ts
// src/sim/experiment/showdown.ts
export function buildShowdownConditions(base: Condition): [mutationOn: Condition, mutationOff: Condition]; // mutationOff.mutationRate = 0, everything else identical
export const SHOWDOWN_DEFAULT = { seeds: 5, tickCount: 6000 };
export const SHOWDOWN_DEMO = { seeds: 3, tickCount: 1500 }; // benchmarked; raised if needed, within 30s budget — see Risks
```

Because both Showdown conditions are run with the **same seed list** and `createWorld` ignores `mutationRate`/`mutationStrength` when building tick-0 state (see PRNG section), each paired run starts from an identical world — the runner does not need any special-case logic to guarantee this, it falls out of the general `createWorld` contract. Result reporting uses neutral, non-predictive wording templates (e.g. "Mutation-enabled: mean fitness X ± Y across N seeds; Mutation-disabled: mean fitness X′ ± Y′") defined once in `src/ui/experiment/ShowdownPanel.tsx` and reused for both directions of outcome (Requirement 18.6, 18.7). A small-sample notice renders whenever `seeds.length < 3` (Requirement 17.14, 18.8).

### Presets and Condition

```ts
// src/sim/world/types.ts (Condition)
export interface Condition {
  foodSpawnRate: number; foodMax: number; predatorCount: number;
  temperature: number; mutationRate: number; mutationStrength: number;
}
// src/sim/presets/presets.ts
export const PRESETS: Record<'balanced'|'scarcity'|'predatorPressure'|'extremeHeat', Condition>;
```

Numeric values live in one file so the README table and the implementation can never disagree (`presets.ts` is the single source the README generation/documentation step references).

### Genesis flow and animation

`GenesisForm` collects `GenesisSettings` and an optional `Preset_Environment`. On confirm: `createWorld(seed, settings, condition)` runs **immediately and synchronously**, producing the real World at tick 0; the result is handed to `SimulationHost` but the host does not start ticking yet. `SeedingAnimation` then plays a purely presentational animation (organism sprites fade/scale in at their already-decided positions) driven by its own `requestAnimationFrame` loop using `Date.now`-free relative elapsed time from a local `performance.now()` call **inside the UI layer only** (never inside `src/sim`) — this satisfies Requirement 15.7/15.8 because the World was already fully constructed before the animation starts; the animation cannot and does not touch `world` or any stream. Skip (button) or `prefers-reduced-motion` both short-circuit straight to `host.resume()` at the already-created tick-0 world, so the Tick count at which simulation starts is unaffected by whether the animation played (Requirement 15.9, 15.10).

### Rendering

`Renderer` draws from a cheap `WorldSnapshot` (arrays of plain position/visual-state records, not the live mutable `Organism` objects) taken once per animation frame from the host. Layering, back to front: background → obstacles → food → organisms → predators → selection highlight → disaster/particle FX → HUD text. For up to 400 glowing organisms at 30+ fps, pre-rendered radial-gradient sprites (one small offscreen canvas per distinct color bucket, blitted with `drawImage`) are used instead of per-organism `shadowBlur`, because `shadowBlur` is a well-known main-thread cost spike per draw call at this entity count; `drawImage` blits are cheap and GPU-accelerated in most browsers. HiDPI is handled by sizing the canvas backing store to `clientWidth * devicePixelRatio` and scaling the drawing context once per resize. No inter-tick interpolation is attempted for Tier 1/2 (ticks run at 30 Hz, which reads as smooth at normal demo speed; adding interpolation is a pure visual-polish stretch not required by any acceptance criterion, so it is deliberately deferred). Predators/food/obstacles use distinct shapes (triangle, diamond, rounded rectangle respectively) in addition to color, satisfying the "distinguishable without color alone" requirement (21.4). `prefers-reduced-motion` disables glow pulsing, particle emission, and the seeding/disaster animations, replacing them with static equivalents (Requirement 15.6, 20.3, 21.9).

### UI/UX design

**Layout:** Canvas fills the dominant central area. A left or right dock holds collapsible panels (God Mode, Brain Inspector, Analytics, Experiments/Showdown, Hall of Fame, About) implemented as simple toggle-controlled `<section>`s — no new dependency for a tabs/accordion library. `SimulationControls` is a persistent top bar: play/pause, reset, speed selector, tick counter, seed display.

**Visual language:** dark background (`#0a0e14`), bioluminescent accent palette (cyan `#4de8d4`, magenta `#ff4de0`, amber `#ffcb4d` for energy/warning states), all text/background pairs checked to ≥ 4.5:1 contrast (Requirement 21.7). Typography: a single monospace-leaning sans (e.g. system UI stack) for a "lab readout" feel without adding a font dependency. Tokens centralized in `src/ui/theme/tokens.ts` so contrast and palette stay consistent and auditable.

```mermaid
flowchart LR
    subgraph Layout
        Canvas["Canvas (dominant)"] 
        Top["SimulationControls (top bar)"]
        Dock["Collapsible dock:\nGod Mode | Brain Inspector |\nAnalytics | Experiments | Hall of Fame | About"]
    end
```

**Brain Inspector diagram:** `BrainDiagram` draws 8 input nodes, 8 hidden nodes, 2 output nodes as columns of circles; each connection is a line colored by weight sign (cyan positive, magenta negative) with stroke width proportional to `|weight|` (clamped to a max visual width); node fill opacity reflects the most recent activation magnitude, redrawn every animation frame while an organism is selected (Requirement 10.3, 10.4), reading `org.lastInputs`/`org.lastOutputs` captured by the engine each tick.

**Keyboard shortcuts:** `Space` toggles pause/resume, `R` triggers reset, both listed in a small legend in `SimulationControls` (Requirement 21.8).

**About panel / honesty copy rules:** a static panel stating organisms are small neural networks shaped by simulated selection, and that observed behavior is adaptation *within this simulation* — never "intelligence", "learning", or "understanding". These banned terms are centralized as a lint-by-convention list in `src/ui/theme/copy.ts` with a comment referencing Requirement 10 (Analytics labels) and 21 (About panel), and the Analytics Dashboard labels (`meanFitness`, `meanLifespan`, `foragingEfficiency`, `adaptation`) are defined once there and reused everywhere a metric name is displayed, so there is a single place to audit for banned words.

## Data Models

```ts
// Condition / Preset (restated for clarity)
interface Condition {
  foodSpawnRate: number; foodMax: number; predatorCount: number;
  temperature: number; mutationRate: number; mutationStrength: number;
}

interface GenesisSettings { initialOrganismCount: number; seed: number; presetId?: PresetId }

interface DeathRecord {
  organismId: number; ageAtDeath: number; offspringCount: number;
  fitness: number; foodsConsumed: number; foragingEfficiency: number;
  causeOfDeath: 'starvation' | 'oldAge' | 'predator' | 'disaster';
  tick: number;
}

interface LineageEntry { organismId: number; parentId: number | null; generation: number }
// Bounded lineage table: Map<organismId, LineageEntry>, capped (see Lineage section)

interface ExperimentResultRow {
  conditionIndex: number; conditionLabel: string;
  finalMeanPopulation: Aggregate; finalMeanFitness: Aggregate;
  finalMeanLifespan: Aggregate; finalMeanForagingEfficiency: Aggregate;
  maxGeneration: number; stddevAcrossSeeds: Partial<Record<string, number>>;
}
```

`World`, `Organism`, `Genome`, `BrainWeights`, `Predator`, `FoodItem`, `Obstacle`, `Intervention`, `InterventionLog`, `MetricsSample`, `HallOfFameEntry` are defined above in their owning module sections; this section exists to collect the remaining cross-cutting types not tied to one module.

## Lineage storage (bounded memory)

Each `Organism` stores only `parentId` and `generation` (O(1) per organism). A separate append-only `Map<organismId, LineageEntry>` (`src/sim/world/lineage.ts`, owned by `World`) lets the Brain Inspector walk back through ancestors by following `parentId` pointers. To satisfy "store ancestor records for at least the most recent 50 generations of each living Organism" (Requirement 10.10) while bounding memory:

- Every organism's own entry is kept as long as it is alive or has at least one living descendant within 50 generations.
- On death, if an organism has no living descendants and its generation is more than 50 generations behind the current maximum generation in the population, its lineage entry is pruned.
- Pruning runs opportunistically every N ticks (e.g. every 300 ticks) as a cheap sweep, not every tick, to keep the hot tick loop simple.
- The Brain Inspector's lineage walk stops gracefully at the oldest ancestor still present, per Requirement 10.6 ("or back to the oldest ancestor still stored if truncated") — this is the documented, allowed truncation behavior, not a bug.

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system—essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

### Property 1: Determinism from seed

For any seed, Condition, Intervention Log, and tick count, running the Simulation Engine twice with identical inputs produces identical World states (including organisms, genomes, positions, and all three stream states).

**Validates: Requirements 5.1, 5.4, 5.8**

### Property 2: Pause/resume invariance

For any seed and any way of splitting N ticks into sub-batches (e.g. 1+1+3 vs 5), running those batches sequentially on one engine instance produces the same final World state as running N ticks in a single call, without using Snapshots.

**Validates: Requirements 5.5**

### Property 3: Intervention Log replay fidelity

For any seed, initial settings, Condition, and Intervention Log, replaying the log from scratch up to tick N produces a World state identical to the state of the original run at tick N; and applying the same interventions live produces a World state identical to applying them via log replay.

**Validates: Requirements 6.6, 6.7**

### Property 4: Mutation-rate-independent Tick 0

For any seed and initial settings, creating a World with `mutationRate = 0` and creating a World with `mutationRate > 0` (all else equal) produces identical World states at Tick 0.

**Validates: Requirements 4.9, 4.10, 18.11**

### Property 5: Mutation identity at zero rate

For any Genome, mutating it with `mutationRate = 0` produces a Genome with values identical to the original.

**Validates: Requirements 4.4**

### Property 6: Trait bounds preserved under mutation

For any Genome, mutation rate, and mutation strength, every Genetic_Trait of the mutated Genome lies within its configured minimum and maximum bounds.

**Validates: Requirements 4.3**

### Property 7: Brain output boundedness and determinism

For any finite Brain weights and any finite Sensor_Input_Vector, the Action_Output_Vector has every value strictly within -1 to 1; and calling the Brain forward pass twice with the same weights and inputs produces identical outputs.

**Validates: Requirements 2.4, 2.7, 2.8**

### Property 8: Obstacle and boundary containment

For any World, Obstacle layout, and sequence of organism movements, every Organism's and Predator's position after movement resolution lies within World bounds and outside every Obstacle.

**Validates: Requirements 1.6, 1.7**

### Property 9: Sensor range absence encoding

For any Organism and World in which no target of a given kind (Food, Obstacle, or Predator) lies within sensor range, the corresponding Sensor_Input_Vector distance value equals its maximum (normalized 1) and the corresponding angle value equals 0.

**Validates: Requirements 2.2, 2.3**

### Property 10: Metabolic cost monotonicity

For any two Organisms differing only in speed, body size, or Temperature, the Organism with the higher speed, body size, or Temperature has a metabolic cost greater than or equal to the other's.

**Validates: Requirements 3.1, 8.3**

### Property 11: Food consumption energy cap

For any Organism energy level and Food_Item energy value, consuming the Food_Item results in the Organism's energy equal to the minimum of (prior energy plus food value) and the maximum energy, and the Food_Item is removed from the World.

**Validates: Requirements 3.2**

### Property 12: Reproduction offspring correctness

For any Organism meeting the reproduction energy threshold and minimum age, reproducing deducts the reproduction cost from the parent's energy, and produces exactly one offspring with initial energy equal to the reproduction cost multiplied by the energy transfer fraction, and with Generation_Number equal to the parent's Generation_Number plus one.

**Validates: Requirements 3.3, 3.4**

### Property 13: Reproduction deferral at population cap

For any World whose Organism population equals the configured maximum, no new offspring is created during a tick, even if an Organism otherwise meets the reproduction conditions.

**Validates: Requirements 3.9**

### Property 14: Foraging Efficiency well-formedness

For any Organism's recorded Energy_Gained and Energy_Spent history, the computed Foraging_Efficiency is non-negative and finite; it equals 0 when Energy_Spent is 0; and it equals 0 for any Organism that has consumed no Food_Item.

**Validates: Requirements 9.5, 9.6, 9.7, 9.8**

### Property 15: Fitness formula

For any Organism's age at death and offspring count, its recorded Fitness equals the age in Ticks plus the offspring count multiplied by the Reproduction_Weight.

**Validates: Requirements 9.1**

### Property 16: Missing death-based means are null

For any sampling interval in which no Organism died, every death-based mean in the recorded Metrics sample (including mean Fitness and mean lifespan) is null, never 0.

**Validates: Requirements 11.3.1, 11.3.4**

### Property 17: Metrics ring buffer bound

For any sequence of recorded Metrics samples exceeding the configured maximum count, the sampler retains at most that maximum, always discarding the oldest samples first.

**Validates: Requirements 11.8**

### Property 18: PRNG reproducibility and range

For any seed, drawing a sequence of values from a derived stream twice (from the same seed) produces identical sequences; and every uniform draw lies within [0, 1).

**Validates: Requirements 14.4.11**

### Property 19: Spatial lookup equivalence

For any set of entity positions and any query point and range, the uniform grid's nearest-neighbor and radius-query results are equal to a brute-force linear-scan reference, including tie-breaking by lowest ID.

**Validates: Requirements 14.4.14, 14.12**

### Property 20: Disaster effect correctness

For any World, Meteor Strike position, and radius, every Organism and Food_Item within the radius is removed and none outside it is removed; and for any Plague fraction, the number of Organisms removed matches the configured fraction of the population at the time it is triggered.

**Validates: Requirements 8.9, 8.10, 8.11**

### Property 21: Cross-seed aggregation correctness

For any list of per-seed metric values that may include missing (null) entries, the aggregate mean equals the mean of the non-null values, the reported contributing count equals the number of non-null values, and the aggregate reports "no data" when no value contributes.

**Validates: Requirements 17.15**

### Property 22: Hall of Fame ranking correctness

For any sequence of (Fitness, Organism ID) records inserted one at a time, the resulting Hall of Fame equals the top 5 records by Fitness, ties broken by lower Organism ID, matching a sort-and-slice reference implementation.

**Validates: Requirements 19.1**

### Property 23: Reseed population composition

For any selected Hall of Fame Genome, seed, and initial Organism count, the resulting World's initial population contains exactly one Organism with a Genome identical to the selected Genome, and every other initial Organism is a mutated variant of it.

**Validates: Requirements 19.5**

### Property 24: Hall of Fame storage safety

For any malformed, corrupt, or version-mismatched serialized Hall of Fame payload, loading it does not throw and falls back to an empty or existing in-memory Hall of Fame.

**Validates: Requirements 19.10**

### Redundancy Review

The prework identified several additional candidate properties that were merged or dropped before finalizing the list above:

- Stable deterministic iteration order (Requirement 5.8) is folded into **Property 1**: any divergence in iteration order would itself produce a divergent World state across repeated runs, so a separate order-only property adds no additional detection power.
- Live-intervention application timing (Requirement 6.2) is not independently observable; it is exercised by, and would be caught by, **Property 3** (replay fidelity / live-vs-replay equivalence), since both rely on interventions being applied at the correct point in the tick.
- God Mode parameter changes applying without restart and being logged (Requirement 8.2) is a `setParam`-typed Intervention and is already covered by **Property 3** using that intervention variant, so no separate property was written.
- The Showdown's "identical initial world" requirement (18.11) is the same claim as **Property 4** applied to the Showdown's two specific Conditions, so it was not duplicated.
- Mutation value-level draw behavior (Requirement 4.2) is subsumed by **Property 5** (identity at rate 0) and **Property 6** (bounds preserved at any rate); a separate "draws come only from Mutation_Stream" property would not be independently testable without re-stating Property 1's determinism mechanism.
- "No explicit parent selection by fitness" (3.7) and "no pretrained weights" (4.7) are structural/architectural constraints with no runtime input/output to quantify over — they are enforced by code structure (no code path reads Fitness for selection; `createWorld` only ever calls `genomeStream.next()`/`nextGaussian()` for weights) and checked by code review, not by a property test.

## Error Handling

- **Invalid Genesis / God Mode inputs**: every numeric input (Organism count, Seed, God Mode parameters) is validated against a documented `[min, max]` range before being applied. On failure, the previous value is kept, the invalid field is named in an inline message, and the allowed range is displayed alongside the control (Requirements 8.13, 8.14, 12.4, 12.5).
- **Invalid Experiment configuration**: fewer than two Conditions, an empty Seed list, or a non-positive tick count is rejected by `ExperimentRunner.run` before any Run starts, surfacing a message naming the invalid field (Requirement 17.11).
- **Extinction**: when `world.organisms.size === 0` after the death phase, `step` sets a `world.extinct = true` flag; the host observes this and calls `pause()`, and the UI shows an "Extinction" banner (Requirement 3.8). The flag is cleared on the next `createWorld`.
- **Hall of Fame storage failures**: `loadFromLocalStorage`/`saveToLocalStorage` never throw past their own boundary; any `JSON.parse` error, schema mismatch, or unsupported version results in falling back to `[]` (load) or silently skipping the write (save, e.g. quota exceeded), per Requirement 19.10.
- **Experiment cancellation**: `ExperimentRunner.cancel()` sets an internal flag checked between tick chunks and between Runs; the in-flight `run()` promise resolves with whatever `RunResult[]` completed so far rather than rejecting, and the UI marks the experiment as cancelled rather than failed.
- **Corrupt/invalid file imports (Tier 3 Snapshot/Genome)**: out of scope for Tier 1/2 implementation; design note only — both importers are specified (Requirements 23, 24) to validate JSON shape and schema version before touching any live World state, rejecting with a reason message on any mismatch, mirroring the Hall of Fame storage pattern above.

## Performance and bounded memory

| Resource | Bound | Mechanism |
|---|---|---|
| Organism population | 400 (configurable) | Reproduction deferred at cap (Property 13) |
| Food items | configurable max (default 120) | Spawn phase stops at cap |
| Metrics samples | 2000 (configurable) | Ring buffer, oldest discarded (Property 17) |
| Intervention Log | unbounded per Run but Runs are bounded in tick count; documented soft cap (e.g. 10,000 entries) with oldest-trim warning logged to console for pathological manual spam | Appended only on user/experiment action, naturally low-frequency |
| Lineage table | pruned after 50 generations of no living descendant | Periodic sweep every ~300 ticks |
| Hall of Fame | 5 entries | Fixed-size by definition |
| Analytics disaster event log | capped at e.g. 200 entries, oldest discarded | Same ring-buffer pattern as Metrics |
| Per-frame tick budget | configurable ms (default 16 ms at 1x, higher at faster speeds) | `SimulationHost` measures via injected clock, carries remainder to next frame |

Hot-path allocation avoidance: `Float32Array` for brain weights and sensor/action vectors (reused buffers per organism where possible rather than allocated fresh every tick); the spatial grid's cell buckets are reused arrays cleared and refilled each `rebuild()` call rather than reallocated. These are implementation-level optimizations to revisit only if calibration/benchmarking (Requirement 13.12) shows 400 organisms cannot sustain 30 fps — not applied speculatively up front.

## Testing Strategy

**Unit tests** (Vitest) cover specific examples, edge cases, and integration points — not broad input ranges:
- PRNG: known seed → known first N outputs (regression-style fixed example); Gaussian spare caching behavior.
- Brain forward pass: hand-computed small example.
- Energy accounting: one concrete metabolism/eating/reproduction scenario.
- Intervention application: one example per intervention type (setParam, predator count, famine, meteor, plague).
- Extinction: force population to zero, assert `world.extinct` and that the host pauses (Requirement 3.8 — EXAMPLE per prework).
- Simulation speed vs tick duration: assert `tickDurationMs` constant across all 5 speed settings while ticks-per-frame varies (Requirement 7.5 — EXAMPLE per prework).
- Preset values: assert Scarcity's `foodSpawnRate` < Balanced's, Predator Pressure's `predatorCount` > Balanced's, Extreme Heat's `temperature` > Balanced's (Requirement 16.3–16.5 — EXAMPLE per prework).
- Hall of Fame: ranking unit test with a small fixed input list; storage safe-failure unit test with a hand-crafted corrupt payload.

**Property tests** (fast-check, ≥ 100 runs each, `numRuns: 100` minimum, small tick counts/entity counts to keep runtime reasonable — e.g. worlds of 5–30 organisms and 10–200 ticks per test, not 400×6000):

| Design Property | Test file | Arbitraries (sketch) |
|---|---|---|
| 1. Determinism from seed | `tests/sim/determinism.property.test.ts` | seed: `fc.integer({min:0,max:2**32-1})`, small Condition, small tickCount |
| 2. Pause/resume invariance | `tests/sim/pauseResume.property.test.ts` | seed + `fc.array(fc.integer({min:1,max:10}))` summing to N, run as batches vs whole |
| 3. Intervention replay/live fidelity | `tests/sim/interventionReplay.property.test.ts` | seed + generated small intervention sequences (`fc.array` of intervention arbitraries with increasing ticks) |
| 4. Mutation-independent Tick 0 | `tests/sim/tick0Identity.property.test.ts` | seed + settings, `mutationRate: fc.constantFrom(0, fc.float({min:0,max:1}))` |
| 5. Mutation identity at rate 0 | `tests/sim/mutateIdentity.property.test.ts` | genome arbitrary, `rate = 0` |
| 6. Trait bounds preserved | `tests/sim/mutateBounds.property.test.ts` | genome, `rate/strength: fc.float`, repeated mutation |
| 7. Brain boundedness/determinism | `tests/sim/brain.property.test.ts` | weights arbitrary (finite floats), input vector arbitrary |
| 8. Obstacle/boundary containment | `tests/sim/collision.property.test.ts` | obstacle layout + organism positions/velocities arbitraries |
| 9. Sensor range absence encoding | `tests/sim/sensors.property.test.ts` | world with all targets forced outside sensor range |
| 10. Metabolic cost monotonicity | `tests/sim/metabolism.property.test.ts` | pairs of organisms differing in one of speed/size/temperature |
| 11. Food consumption cap | `tests/sim/foodConsumption.property.test.ts` | energy level + food value arbitraries |
| 12. Reproduction correctness | `tests/sim/reproduction.property.test.ts` | organism state meeting threshold/age arbitraries |
| 13. Reproduction deferral at cap | `tests/sim/reproductionCap.property.test.ts` | world at population cap |
| 14. Foraging Efficiency well-formedness | `tests/sim/foragingEfficiency.property.test.ts` | energyGained/energySpent histories including zero cases |
| 15. Fitness formula | `tests/sim/fitness.property.test.ts` | age + offspring count arbitraries |
| 16. Null death-based means | `tests/sim/metricsNull.property.test.ts` | sampling interval with zero deaths forced |
| 17. Metrics ring buffer bound | `tests/sim/metricsRingBuffer.property.test.ts` | `fc.array` of sample counts > max |
| 18. PRNG reproducibility/range | `tests/sim/prng.property.test.ts` | seed arbitrary, draw sequence comparison |
| 19. Spatial lookup equivalence | `tests/sim/spatialGrid.property.test.ts` | random entity sets + query points vs `bruteForceNearest` |
| 20. Disaster correctness | `tests/sim/disasters.property.test.ts` | meteor position/radius, plague fraction, random world contents |
| 21. Cross-seed aggregation | `tests/sim/aggregate.property.test.ts` | `fc.array(fc.option(fc.float()))` including nulls |
| 22. Hall of Fame ranking | `tests/sim/hallOfFame.property.test.ts` | `fc.array` of (fitness, id) pairs vs sort-slice reference |
| 23. Reseed composition | `tests/sim/reseed.property.test.ts` | genome + seed + count arbitraries |
| 24. Hall of Fame storage safety | `tests/sim/hallOfFameStorage.property.test.ts` | `fc.string()`/malformed-object generators fed to loader |

Each property test file includes a comment tag in the format **Feature: evolab, Property N: \<property text\>** immediately above the `fc.assert` call, referencing the corresponding Correctness Property above.

**Additional required tests (not property/unit in the classic sense):**
- `tests/sim/noNondeterminism.test.ts`: greps every `.ts` file under `src/sim` for `Math.random`, `Date.now`, `performance.now`, `new Date(`, `window.`, `document.`, and `from 'react'`/`from "react"`; fails the test if any match is found (Requirement 5.2, 14.1).
- `tests/calibration/calibration.test.ts`: headless Vitest test running the Balanced Ecosystem defaults over at least 5 fixed calibration seeds (`CALIBRATION_SEEDS` in `src/sim/calibration/targets.ts`), asserting first reproduction ≤ tick 2400, an organism reaching generation ≥ 3 by tick 10800, and population > 0 through tick 10800 for every seed; on failure it reports which seed and which target was missed (Requirement 13.3–13.6, 13.10).

**Test runtime discipline:** property tests default to `numRuns: 100` but use small worlds (≤ 30 organisms) and short tick counts (≤ 200 ticks) wherever the property does not specifically require scale, keeping the full `npm run test` run well under a minute. The calibration test is the only test allowed to run thousands of ticks, and only across 5 fixed seeds (not randomized), keeping it fast and deterministic.

## Tiering and vertical slice

**Minimal vertical slice (must work and be tested before any Tier 2 work starts):**
- `src/sim`: `prng`, `brain`, `genome` (mutation only, no crossover), `spatial` grid, `entities`, `world` (`init`, `energy`, `reproduction`, `tick`), `interventions` (basic types + apply + log), `metrics/sampler`.
- `src/host`: `SimulationHost` with pause/resume/reset/speed.
- `src/ui`: `Renderer` (canvas drawing, no glow polish required yet), `SimulationControls`, a minimal `GenesisForm` (Requirement 12), a minimal `GodModePanel` (Requirement 8), `BrainInspector` (Requirement 10), a minimal `AnalyticsDashboard` (Requirement 11).
- Core tests: determinism, pause/resume, mutation, bounds, brain, collision, sensors, reproduction, death, foraging efficiency, fitness, null metrics, spatial equivalence, PRNG, the no-nondeterminism check, and the calibration test.

This matches Requirements 1–14 exactly (Tier 1, Playable Core) and the "Build order" section of requirements.md.

**Tier 2 (Requirements 15–22):** polished Genesis animation, the 4 named Presets, the Experiment Runner + controlled experiment UI, the Evolution Showdown, Disaster visual polish, full visual/UX polish pass, the About panel, README, demo script, and the Hall of Fame with Reseed. Recommended internal order, per requirements.md: Preset_Environments → polished Genesis → controlled experiment mode → Evolution_Showdown → Hall_of_Fame.

**Tier 3 (Requirements 23–29) — extension points only, no detailed design here, consistent with "must not delay submission":**
- *Snapshot import/export*: serialize `World` (including `streams` state and `interventionLog`) to JSON with a `schemaVersion`; the `World` type above is already a plain-data shape (`Map`s would need conversion to arrays for JSON — the only adaptation needed).
- *Genome JSON export/import*: serialize a single `Genome`; reuse the same Reseed code path (Requirement 24.2 explicitly says so).
- *Sexual reproduction/species clustering*: `src/sim/genome/crossover.ts` is already stubbed as an extension point; species clustering would add a `clusterId` field to `Organism` and a distance function over `Genome`, computed periodically, not every tick.
- *Lineage tree UI/replay*: `replayLog` already exists and is sufficient; the UI need only add a tree view over the existing bounded lineage table.
- *Terrain zones/drawn obstacles*: `Condition` would gain a per-zone multiplier map; `Obstacle` creation via click-drag reuses the existing `Intervention` log pattern (a new `addObstacle` intervention type).
- *Web Worker execution*: the `src/sim/engine.ts` façade (`createWorld`/`step`/`getState`) is deliberately message-passing-shaped already; moving it into a Worker means adding a thin `postMessage` wrapper in `src/host`, not changing `src/sim`.
- *CSV export*: a pure formatting function over existing `RunResult[]`/`MetricsSample[]` data, no new simulation logic.

No Tier 1 or Tier 2 module depends on any Tier 3 code; all the extension points above are additive.

## Build and deploy

- `npm run dev` — Vite dev server.
- `npm run build` — Vite production build, static output in `dist/`, deployable to any static host (Requirement 14.8).
- `npm run test` — `vitest run` (not watch mode) so CI/manual runs execute once and exit (Requirement 14.5).
- `npm run test:calibration` — runs only `tests/calibration/**` for faster iteration during tuning.
- Dependencies: `react`, `react-dom`, `typescript`, `vite`, `recharts`, `vitest`, `fast-check`, plus their required `@types/*`/tooling packages only (Requirement 14.13) — no state management, animation, or utility-belt libraries.
- README outline (to be written during Tier 2, Requirement 22): Architecture overview; how to run/build/test; simulation rules (sensors, brain, energy, reproduction, mutation); glossary of displayed metrics (Fitness, Foraging_Efficiency, Energy_Gained, Energy_Spent, Foods_Consumed); Tick_Rate and Reproduction_Weight constants; Preset_Environment value table; Calibration_Targets and benchmark results; Evolution_Showdown default/demo configuration; three-minute demo script; Tier 3 feature checklist (implemented/not implemented); honesty statement (no consciousness/understanding claims, adaptation not guaranteed).

## Risks and mitigations

| Risk | Mitigation |
|---|---|
| 400 organisms can't sustain 30 fps with naive object-based entities + `shadowBlur` glow | Sprite-blit rendering (not `shadowBlur`); plain-object entity escape hatch to typed arrays documented in advance; benchmark early (Requirement 1.9, 13.12) |
| Calibration targets (first reproduction by tick 2400, gen ≥3 by tick 10800) don't hold for the chosen default parameters | Calibration test run over 5 fixed seeds early in Tier 1; only physics/energy/initial-condition constants are tunable (never scripted outcomes); README documents any benchmark-driven adjustment per Requirement 13.12 |
| Population reaches extinction during the live demo | Calibration test's "population > 0 through tick 10800" target directly guards against this for the default seed/condition; extinction is still handled gracefully (pause + banner) rather than crashing if it happens live with a non-default configuration |
| Floating-point/iteration-order nondeterminism breaks seed reproducibility | Fixed ascending-ID iteration order everywhere (enforced by Property 1's test); all randomness funneled through the three named streams only; `noNondeterminism.test.ts` greps for forbidden APIs in `src/sim` |
| Recharts re-renders become expensive at high sample counts/speed | `AnalyticsDashboard` subscribes to the host at a throttled rate independent of tick rate (host only notifies once per animation frame); Metrics ring buffer caps data at 2000 points; `connectNulls={false}` lets Recharts skip null death-based means natively, avoiding manual gap-stitching logic |
| Evolution Showdown demo config (3 seeds × 1500 ticks) doesn't show both reproduction and a measurable mutation-on/off difference within 30s | Requirement 18.12/18.13 explicitly allow raising the Demo_Showdown tick count after benchmarking, within the 30s budget, and allow reporting the measured result as-is if both can't be achieved — documented in README rather than faked |
| Single developer, tight deadline — scope creep | Scope Freeze section of requirements.md is binding; this design explicitly marks Tier 3 as extension-point notes only, not implemented up front |

## Key design decisions and alternatives considered

- **Plain objects + `Map<id, Organism>` vs struct-of-arrays**: chose plain objects for development speed and direct correspondence with requirements.md terminology; documented typed-array escape hatch if 400-organism benchmarking shows it's needed. Alternative (full SoA from the start) rejected as premature optimization for a hackathon timeline.
- **mulberry32 vs sfc32/xorshift128**: chose mulberry32 for minimal state and implementation simplicity; statistical quality is sufficient for this use case (visual/ecological randomness, not cryptography or scientific Monte Carlo).
- **`useSyncExternalStore` vs a state library (Zustand/Redux)**: chose the native hook per the explicit "no state libraries unless essential" constraint; the single mutable `SimulationHost` with a throttled notify is a textbook fit for `useSyncExternalStore` and avoids a dependency.
- **Sprite-blit glow vs `shadowBlur`/WebGL**: chose canvas 2D sprite blitting as the middle ground — visually glowing, cheap enough for 400 entities, no WebGL pipeline to build under time pressure.
- **8-8-2 fixed Brain topology**: chosen to match the 8 documented sensor inputs exactly and keep the parameter count (90) small enough for fast mutation/forward passes and easy visualization in the Brain Inspector; not user-configurable in Tier 1/2 since Requirement 4.5 fixes topology per Run.
- **Lineage pruning after 50 generations with no living descendant**: chosen over keeping the full lineage forever, to bound memory over a long-running demo session while satisfying the literal "at least the most recent 50 generations" requirement and its documented truncation allowance (10.6).

## Scientific honesty: UI copy rules

- Never use "intelligence", "smart", "learning", "understands", "conscious", or "thinks" to describe Organism behavior, in the UI or README.
- Always describe measured change as "adaptation observed in this simulation" or by the specific metric name (mean Fitness, mean lifespan, Foraging_Efficiency) — never as a general claim about evolution "succeeding" or "proving" something beyond the simulated run.
- The About panel and README state explicitly that adaptation is not guaranteed in a short demo and that the UI does not promise it will occur (Requirement 13.9).
- Evolution Showdown results are reported with pre-written neutral templates for both possible directions of outcome (mutation-enabled better, or mutation-disabled equal/better) — the copy is written before the outcome is known and does not change based on which Condition "wins" (Requirement 18.6, 18.7).
- These rules are centralized in `src/ui/theme/copy.ts` (labels) and the About/README text (claims), giving a single place to audit before demo day.
