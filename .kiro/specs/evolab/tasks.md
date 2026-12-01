# Implementation Plan: EvoLab

## Overview

EvoLab is built in TypeScript (React + Vite, Canvas, Recharts, Vitest, fast-check) following the approved design. The plan is split into four milestones that match the requirement tiers.

- **Milestone 1 (Tier 1, vertical slice):** a running browser app with a seeded canvas world where neural-controlled organisms move, eat, reproduce and die. Rendering comes right after `createWorld`, and engine behaviour is then added piece by piece so each step is visible.
- **Milestone 2 (Tier 1, completion):** interventions, predators, disasters, metrics, lineage, Genesis, God Mode, Brain Inspector, Analytics, calibration and tuning.
- **Milestone 3 (Tier 2):** presets, polished Genesis, glow rendering, experiments, Evolution Showdown, Hall of Fame, README and demo script.
- **Milestone 4 (Tier 3, optional):** stretch features, all optional and limited to Requirements 23 to 29.

Approved design decisions reflected here: Mulberry32 with three independent streams (world, genome, mutation); an 8-8-2 Brain with 90 parameters; `Map`-based entity storage iterated in ascending ID order; pre-rendered glow sprites with no inter-tick interpolation at first; numeric parameters tuned only after the engine exists and is benchmarked; lineage pruning every 300 ticks that never removes the ancestry (at least 50 generations) of living organisms.

## Tasks

### Milestone 1: Playable vertical slice (Tier 1)

- [x] 1. Project scaffolding and repository setup
  - [x] 1.1 Scaffold the Vite + React + TypeScript (strict) project
    - Create `package.json`, `tsconfig.json` (strict), `vite.config.ts`, `index.html`, `src/main.tsx`, and the folder layout from the design (`src/sim`, `src/host`, `src/ui`, `src/app`, `tests`)
    - Dependencies limited to react, react-dom, typescript, vite, recharts, vitest, fast-check and their type/tooling packages (ESLint optional)
    - Add scripts: `dev`, `build`, `test` (`vitest run`), `test:calibration`
    - Add a trivial passing Vitest test so `npm run test` runs and exits
    - _Requirements: 14.2, 14.5, 14.8, 14.13_
  - [x] 1.2 Initialize Git with a `.gitignore`
    - Run `git init`, add `.gitignore` (node_modules, dist, coverage, logs, OS files)
    - Do not commit yet; the first commit happens at the Milestone 1 checkpoint
    - _Requirements: 14.8_

- [x] 2. Seeded PRNG and streams
  - [x] 2.1 Implement Mulberry32, `RngStream`, and `deriveStreams`
    - `src/sim/prng/mulberry32.ts`, `rngStream.ts` (`next`, `nextInt`, `nextGaussian` with cached Box-Muller spare, `clone`, serializable state), `streams.ts` (world, genome, mutation streams via distinct seed-mixing constants)
    - _Requirements: 4.8, 5.1_
  - [x] 2.2 Write property test for PRNG reproducibility and range
    - **Property 18: PRNG reproducibility and range**
    - Also add unit tests: fixed seed gives fixed first N outputs, and the Gaussian spare is used and cleared correctly
    - **Validates: Requirements 14.4.11, 5.1**

- [x] 3. Brain and Genome
  - [x] 3.1 Implement the 8-8-2 Brain
    - `src/sim/brain/types.ts` (topology, `BRAIN_PARAM_COUNT = 90`), `forward.ts` (pure tanh forward pass), `init.ts` (random weights from the genome stream only)
    - _Requirements: 2.1, 2.4, 2.7, 2.8, 4.5, 4.7_
  - [x] 3.2 Write property test for Brain output boundedness and determinism
    - **Property 7: Brain output boundedness and determinism**
    - Add a hand-computed forward-pass unit test
    - **Validates: Requirements 2.4, 2.7, 2.8, 14.4.8**
  - [x] 3.3 Implement Genome types and mutation
    - `src/sim/genome/types.ts` (traits, `TraitBounds`), `mutate.ts` (fixed value order, Gaussian perturbation from the mutation stream, trait clamping, exact copy when rate is 0)
    - _Requirements: 4.1, 4.2, 4.3, 4.4, 4.6_
  - [x] 3.4 Write property tests for mutation
    - **Property 5: Mutation identity at zero rate**
    - **Property 6: Trait bounds preserved under mutation**
    - **Validates: Requirements 4.3, 4.4, 14.4.6, 14.4.7**

- [x] 4. Spatial grid, world types, and `createWorld`
  - [x] 4.1 Implement the uniform spatial grid
    - `src/sim/spatial/grid.ts` with `rebuild`, `nearest` (lowest-ID tie-break), `queryRadius`, plus `bruteForceNearest` reference
    - _Requirements: 14.11, 14.12_
  - [x] 4.2 Write property test for spatial lookup equivalence
    - **Property 19: Spatial lookup equivalence**
    - **Validates: Requirements 14.4.14, 14.12**
  - [x] 4.3 Define entity and world types and the default Balanced Condition
    - `src/sim/entities/types.ts`, `src/sim/world/types.ts` (`World` with `Map` stores, `Condition`, `GenesisSettings`), `src/sim/world/energy.ts` constants (initial placeholder values, `REPRODUCTION_WEIGHT = 100`), and `src/sim/presets/presets.ts` with the Balanced preset only
    - Defaults: 60 organisms, 120 food, 8 obstacles, population cap 400
    - Numeric values are placeholders until the benchmarking tuning task
    - _Requirements: 1.1, 1.2, 1.8, 9.1, 9.2, 16.2_
  - [x] 4.4 Implement the shared `createWorld`
    - `src/sim/world/init.ts`: places obstacles, food, and organisms using only the world and genome streams; the mutation stream is untouched
    - Entities get stable ascending IDs
    - _Requirements: 4.7, 4.9, 5.8, 5.9_
  - [x] 4.5 Write property test for mutation-independent Tick 0
    - **Property 4: Mutation-rate-independent Tick 0**
    - **Validates: Requirements 4.9, 4.10, 14.4.5, 18.11**

- [x] 5. First visible result: app, host, and canvas rendering
  - [x] 5.1 Create the engine facade and tick skeleton
    - `src/sim/engine.ts` (`createWorld`, `step`, `getState` / snapshot view) and `src/sim/world/tick.ts` with the fixed 12-phase order laid out as named empty phases and `world.tick += 1`
    - _Requirements: 5.3, 14.1, 14.6_
  - [x] 5.2 Implement `SimulationHost` and clock
    - `src/host/clock.ts`, `src/host/SimulationHost.ts`: rAF loop, speed multiplier, per-frame time budget with carried remainder, one subscriber notification per frame, `pause`/`resume`/`reset`/`setSpeed`
    - `performance.now` is used only here
    - _Requirements: 5.3, 7.1, 7.2, 7.4, 7.5, 7.6, 7.8_
  - [x] 5.3 Wire React with `useSyncExternalStore`
    - `src/app/useSimStore.ts`, `src/app/App.tsx`; start with a default seed
    - _Requirements: 5.6, 14.9_
  - [x] 5.4 Implement the basic Canvas Renderer
    - `src/ui/canvas/Renderer.tsx` and `draw.ts`: HiDPI sizing, draw obstacles, food, organisms (simple circles with heading marker), predators; draws from a per-frame snapshot
    - Simple flat drawing first; glow sprites come in Milestone 3
    - _Requirements: 1.3, 21.3_
  - [x] 5.5 Implement `SimulationControls`
    - Pause/resume, reset, speed selector (0.5x, 1x, 2x, 5x, 10x), tick count and seed display
    - Reset calls the shared `createWorld` with the active seed and settings
    - _Requirements: 5.6, 5.7, 7.1, 7.2, 7.3, 7.4, 7.7_

- [x] 6. Make organisms live: behaviour pipeline
  - [x] 6.1 Implement sensors and actions
    - `src/sim/entities/sensors.ts` (8-value vector, absent target gives distance 1 and angle 0) and `actions.ts` (turn/thrust to heading and speed, scaled by max speed and max turn rate)
    - No steering rules outside the Brain output
    - _Requirements: 2.2, 2.3, 2.5, 2.6_
  - [x]* 6.2 Write property test for sensor range absence encoding
    - **Property 9: Sensor range absence encoding**
    - **Validates: Requirements 2.2, 2.3**
  - [x] 6.3 Implement sensing, brain, movement, and collision phases in `tick.ts`
    - Spatial grids rebuilt each tick, organisms iterated in ascending ID, positions clamped to world bounds and pushed outside obstacles
    - Store `lastInputs`/`lastOutputs` for the inspector
    - _Requirements: 1.6, 1.7, 2.5, 5.8, 14.11_
  - [x] 6.4 Write property test for obstacle and boundary containment
    - **Property 8: Obstacle and boundary containment**
    - **Validates: Requirements 1.6, 1.7, 14.4.10**
  - [x] 6.5 Implement metabolism and eating
    - `energy.ts`: `temperatureScale`, `metabolicCost`; tick phases for food contact, capped energy credit, and `energyGained`/`energySpent`/`foodsConsumed` accounting
    - _Requirements: 3.1, 3.2, 8.3, 9.4_
  - [x]* 6.6 Write property test for metabolic cost monotonicity
    - **Property 10: Metabolic cost monotonicity**
    - **Validates: Requirements 3.1, 8.3**
  - [x] 6.7 Write property test for food consumption energy cap
    - **Property 11: Food consumption energy cap**
    - **Validates: Requirements 3.2, 14.4.9**
  - [x] 6.8 Implement reproduction, death, and extinction
    - `src/sim/world/reproduction.ts` (threshold and age check, cost, transfer fraction, generation + 1, deferral at population cap, mutation from the mutation stream), death by energy or lifespan with `DeathRecord` (fitness, foraging efficiency, cause), and `world.extinct` flag that the host uses to pause
    - No parent selection by fitness anywhere
    - _Requirements: 3.3, 3.4, 3.5, 3.6, 3.7, 3.8, 3.9, 4.1, 4.2, 4.6, 9.1, 9.3, 9.5, 9.6_
  - [x]* 6.9 Write property test for reproduction offspring correctness
    - **Property 12: Reproduction offspring correctness**
    - **Validates: Requirements 3.3, 3.4**
  - [x]* 6.10 Write property test for reproduction deferral at population cap
    - **Property 13: Reproduction deferral at population cap**
    - **Validates: Requirements 3.9**
  - [x]* 6.11 Write property test for Foraging Efficiency well-formedness
    - **Property 14: Foraging Efficiency well-formedness**
    - **Validates: Requirements 9.5, 9.6, 9.7, 9.8, 14.4.12**
  - [x]* 6.12 Write property test for the fitness formula
    - **Property 15: Fitness formula**
    - **Validates: Requirements 9.1**
  - [x]* 6.13 Write unit tests for energy accounting, reproduction, death, and extinction
    - One concrete scenario each; extinction sets `world.extinct` and the host pauses
    - _Requirements: 3.1, 3.5, 3.6, 3.8, 14.3_
  - [x] 6.14 Implement food spawning and finalize the pipeline
    - Rate-limited food spawn from the world stream up to the cap; confirm all phases run in the design's fixed order; `step(world, n)` loops single ticks
    - _Requirements: 1.4, 1.5, 5.3, 5.8_
  - [x] 6.15 Add a headless benchmark script
    - `scripts/bench.ts` run via an npm script: reports ticks per second for 60 and 400 organisms over fixed seeds, and a 400-organism per-frame step-plus-draw budget estimate
    - Output is used for tuning in later checkpoints
    - _Requirements: 1.9, 13.12_

- [x] 7. Determinism guarantees
  - [x] 7.1 Write property test for determinism from seed
    - **Property 1: Determinism from seed**
    - Small worlds (5 to 30 organisms, at most 200 ticks), `numRuns` of at least 100
    - **Validates: Requirements 5.1, 5.4, 5.8, 14.4.1**
  - [x] 7.2 Write property test for pause/resume invariance
    - **Property 2: Pause/resume invariance**
    - Compare batched `step` calls against a single call on one engine instance, without snapshots
    - **Validates: Requirements 5.5, 14.4.2**
  - [x] 7.3 Write the no-nondeterminism source scan test
    - `tests/sim/noNondeterminism.test.ts`: fail on `Math.random`, `Date.now`, `performance.now`, `new Date(`, `window.`, `document.`, or a React import in `src/sim`
    - _Requirements: 5.2, 14.1_

- [x] 8. Checkpoint - Milestone 1 (visible slice)
  - [x]* 8.1 Run the app and check it visually (user-run)
    - The user runs `npm run dev` in their own terminal (the agent must not start the dev server) and confirms organisms move, eat, reproduce and die on the canvas, and that pause, reset, and speed controls work
    - _Requirements: 1.3, 7.1, 7.2, 7.3_
  - [x]* 8.2 Run the test suite once
    - Run `npm run test` (single run, no watch) and fix failures; ask the user if questions arise
    - _Requirements: 14.5_
  - [x]* 8.3 Run the benchmark and record results
    - Run the benchmark script, note ticks per second at 60 and 400 organisms and the 400-organism frame budget, and adjust placeholder numeric parameters in `energy.ts` and `presets.ts` if organisms starve or explode
    - _Requirements: 1.9, 13.11, 13.12_
  - [-]* 8.4 Commit Milestone 1 to Git
    - Stage specific files by name (not `git add -A`), then commit with a message such as `feat: Milestone 1 vertical slice with seeded neuroevolution world and canvas rendering`
    - No force operations
    - _Requirements: 14.8_

### Milestone 2: Complete the Playable Core (Tier 1)

- [ ] 9. Interventions and replay
  - [ ] 9.1 Implement intervention types, application, and the log
    - `src/sim/interventions/types.ts`, `apply.ts` for `setParam` and `setPredatorCount` with range validation; soft cap on log size per run
    - _Requirements: 6.1, 6.5, 8.1, 8.2, 8.13, 8.15, 14.10_
  - [ ] 9.2 Apply due interventions at the start of each tick
    - Phase 1 of `step` applies log entries for the current tick; `SimulationHost.applyIntervention` stamps the tick and appends to the log; reset starts an empty log
    - _Requirements: 6.2, 6.3, 6.4, 6.9_
  - [ ] 9.3 Implement log replay
    - `src/sim/interventions/replay.ts`: `createWorld` then step tick by tick using the same phase-1 code path
    - _Requirements: 6.6, 6.7_
  - [ ] 9.4 Write property test for intervention log replay fidelity
    - **Property 3: Intervention Log replay fidelity**
    - Covers same seed and log giving the same state, and live versus replayed interventions giving the same state
    - **Validates: Requirements 6.6, 6.7, 5.4, 14.4.3, 14.4.4**
  - [ ]* 9.5 Write unit tests for intervention recording and range rejection
    - One example per intervention type; paused-and-resumed tick numbers unchanged
    - _Requirements: 6.1, 6.4, 8.13, 14.3_

- [ ] 10. Predators and disasters
  - [ ] 10.1 Implement predators in the tick pipeline
    - Predator add/remove (deterministic order), pursue nearest organism in range or random walk from the world stream, contact damage with cooldown
    - _Requirements: 8.4, 8.5, 8.6, 8.7_
  - [ ]* 10.2 Write unit tests for predator behaviour
    - Contact damage, cooldown, deterministic removal order
    - _Requirements: 8.5, 8.6, 8.7_
  - [ ] 10.3 Implement Famine, Meteor Strike, and Plague
    - In `apply.ts`: famine removes food and zeroes spawn for a duration, meteor removes organisms and food in a radius, plague removes a fraction chosen from the world stream; record disaster events in a capped event log
    - _Requirements: 6.3, 8.8, 8.9, 8.10, 8.11, 8.12_
  - [ ]* 10.4 Write property test for disaster effect correctness
    - **Property 20: Disaster effect correctness**
    - **Validates: Requirements 8.9, 8.10, 8.11**

- [ ] 11. Metrics and lineage
  - [ ] 11.1 Implement the Metrics Sampler
    - `src/sim/metrics/sampler.ts`: sample every 30 ticks by default, all required fields, death-based means null when no deaths, ring buffer of 2000; wire into tick phase 12
    - _Requirements: 9.9, 11.1, 11.2, 11.3, 11.4, 11.8_
  - [ ] 11.2 Write property test for null death-based means
    - **Property 16: Missing death-based means are null**
    - Add a unit test for the same behaviour
    - **Validates: Requirements 11.3.1, 11.3.4, 14.4.13**
  - [ ]* 11.3 Write property test for the metrics ring buffer bound
    - **Property 17: Metrics ring buffer bound**
    - **Validates: Requirements 11.8**
  - [ ] 11.4 Implement the lineage table with pruning every 300 ticks
    - `src/sim/world/lineage.ts`: entry per organism (`parentId`, `generation`); sweep every 300 ticks that prunes only entries with no living descendant and more than 50 generations behind, so the ancestry (at least 50 generations) of every living organism is always kept
    - _Requirements: 10.6, 10.10, 14.10_
  - [ ]* 11.5 Write unit tests for lineage pruning
    - Ancestors of living organisms within 50 generations survive the sweep; truncation stops gracefully
    - _Requirements: 10.6, 10.10_
  - [ ] 11.6 Expose metrics, deaths, and events through the host snapshot
    - Add samples, summary totals (births, deaths), selected organism, extinction flag, and disaster events to the host snapshot, updated once per frame
    - _Requirements: 3.8, 11.7, 11.9_

- [ ] 12. Tier 1 UI panels
  - [ ] 12.1 Implement the basic Genesis form
    - Organism count and Seed inputs with allowed ranges shown, field-named validation errors that keep the previous value, randomize seed from a UI-side source, create the world through `createWorld`, start the simulation
    - _Requirements: 12.1, 12.2, 12.3, 12.4, 12.5_
  - [ ] 12.2 Implement `GodModePanel`
    - Controls for food spawn rate, mutation rate, mutation strength, temperature, predator count, with ranges displayed; Famine and Plague buttons; Meteor Strike with a position input for now (canvas click comes in Milestone 3)
    - _Requirements: 8.1, 8.2, 8.8, 8.13, 8.14_
  - [ ] 12.3 Implement `BrainInspector` and `BrainDiagram`
    - Canvas click selects the nearest organism within tolerance, empty click clears; highlight in the renderer; weight-sign colored and magnitude-scaled connections; live activations each frame; labeled input and output nodes; stats and lineage list; dead-organism display with age and cause of death
    - _Requirements: 10.1, 10.2, 10.3, 10.4, 10.5, 10.6, 10.7, 10.8, 10.9_
  - [ ] 12.4 Implement `AnalyticsDashboard` with Recharts
    - Charts for population, mean fitness, mean lifespan, mean foraging efficiency, mean traits, max generation; null values drawn as gaps (`connectNulls={false}`); "no data" for missing summaries; disaster markers; summary values
    - _Requirements: 11.3.2, 11.3.3, 11.5, 11.6, 11.7, 11.9_
  - [ ] 12.5 Assemble layout, shortcuts, and honest-language copy
    - Canvas-dominant layout with openable and closable panels, `Space` and `R` shortcuts listed in the UI, extinction banner, `src/ui/theme/copy.ts` holding all metric labels (mean fitness, mean lifespan, foraging efficiency, adaptation) and a note that adaptation is not guaranteed
    - _Requirements: 3.8, 11.10, 13.9, 21.5, 21.6, 21.8_
  - [ ]* 12.6 Write a UI copy test for banned terms
    - Scan `src/ui` for "intelligence", "smart", "learning", "understands", "conscious", "thinks" in displayed text, with an allowlist for this test file
    - _Requirements: 11.10, 22.4_
  - [ ]* 12.7 Write unit tests for Genesis and God Mode input validation
    - Out-of-range values are rejected, the field is named, and the previous value is kept
    - _Requirements: 8.13, 12.4_

- [ ] 13. Calibration, tuning, and initial README
  - [ ] 13.1 Implement the calibration targets and test
    - `src/sim/calibration/targets.ts` (`CALIBRATION_SEEDS`, at least 5 seeds) and `tests/calibration/calibration.test.ts`: first reproduction by tick 2400, generation 3 or higher by tick 10800, and population above zero through tick 10800; failures report the seed and the missed target
    - _Requirements: 13.2, 13.3, 13.4, 13.5, 13.6, 13.10_
  - [ ] 13.2 Tune numeric parameters using benchmark results
    - Adjust only physics, energy, cost constants, and initial conditions to meet the targets; no scripted outcomes, hidden bonuses, or pre-trained weights; adjust a target only if the benchmark shows it cannot be met
    - Record measured values for the README
    - _Requirements: 13.7, 13.8, 13.11, 13.12_
  - [ ] 13.3 Write the initial README
    - Architecture overview, run/build/test commands, simulation rules, tick rate, reproduction weight, definitions of fitness, foraging efficiency, energy gained, energy spent, foods consumed, calibration targets and benchmark results, memory caps, honesty statement
    - _Requirements: 9.2, 9.11, 13.1, 13.9, 14.10, 22.1, 22.4_

- [ ] 14. Checkpoint - Milestone 2 (Tier 1 complete)
  - [ ]* 14.1 Run the app and check it visually (user-run)
    - The user runs `npm run dev` themselves and checks Genesis, God Mode changes and disasters, selecting an organism in the Brain Inspector, and the Analytics charts including gaps
    - _Requirements: 8.2, 10.1, 11.5, 12.3_
  - [ ]* 14.2 Run the test suite once
    - Run `npm run test` (single run) and `npm run test:calibration`; fix failures; ask the user if questions arise
    - _Requirements: 13.6, 14.5_
  - [ ]* 14.3 Run the benchmark and validate calibration
    - Re-run the benchmark: headless ticks per second and the 400-organism frame budget at 30 fps; confirm calibration targets hold and update the README with measured values
    - _Requirements: 1.9, 13.12_
  - [ ]* 14.4 Commit Milestone 2 to Git
    - Stage specific files by name, commit with a message such as `feat: complete Tier 1 core with interventions, predators, metrics, inspector, analytics, calibration`
    - No force operations
    - _Requirements: 14.8_

### Milestone 3: Competition differentiators (Tier 2)

- [ ] 15. Preset environments
  - [ ] 15.1 Implement the four presets and wire them into Genesis and God Mode
    - Balanced, Scarcity (lower food spawn rate), Predator Pressure (more predators), Extreme Heat (higher temperature) in `presets.ts`; God Mode preset selection records `setParam` interventions and keeps every parameter adjustable
    - Values are calibrated using the Milestone 2 benchmark process
    - _Requirements: 16.1, 16.2, 16.3, 16.4, 16.5, 16.6, 16.8, 16.9, 16.10_
  - [ ]* 15.2 Write unit tests for preset relationships
    - Scarcity food rate is below Balanced, Predator Pressure predator count is above, Extreme Heat temperature is above
    - _Requirements: 16.3, 16.4, 16.5_

- [ ] 16. Polished Genesis
  - [ ] 16.1 Extend the Genesis form with presets and a seed display
    - Add preset choice; the world is created through `createWorld` before the animation starts
    - _Requirements: 15.1, 15.2, 15.8_
  - [ ] 16.2 Implement `SeedingAnimation`
    - Presentation-only animation of at most 10 seconds using UI-side timing, with a skip button and a static path under `prefers-reduced-motion`; simulation always starts at tick 0 of the pre-built world
    - _Requirements: 15.3, 15.4, 15.5, 15.6, 15.7, 15.9, 15.10_

- [ ] 17. Visual polish
  - [ ] 17.1 Implement glow-sprite rendering
    - Pre-rendered radial-gradient sprites per color bucket blitted with `drawImage`, no `shadowBlur`, no interpolation; radius from body size, color from energy, visible heading marker, distinct shapes for predators (triangle), food (diamond), obstacles (rounded rectangle); glow animation disabled under reduced motion
    - _Requirements: 1.9, 21.1, 21.2, 21.3, 21.4, 21.9, 21.12_
  - [ ] 17.2 Implement disaster effects and Meteor click targeting
    - Presentation-only effects (no PRNG use, no world mutation), static markers under reduced motion, canvas click chooses the meteor position, God Mode shows remaining famine ticks
    - _Requirements: 20.1, 20.2, 20.3, 20.4, 20.5_
  - [ ] 17.3 Finalize theme tokens and the About panel
    - `src/ui/theme/tokens.ts` dark palette with text contrast of at least 4.5:1, accessible names on all controls, About panel text using honest wording, layout usable at 1280 px and above
    - _Requirements: 21.1, 21.6, 21.7, 21.10, 21.11, 22.4_

- [ ] 18. Controlled experiment mode
  - [ ] 18.1 Implement cross-seed aggregation
    - `src/sim/metrics/aggregate.ts`: exclude nulls, report contributing count, report "no data" when nothing contributes
    - _Requirements: 17.15_
  - [ ]* 18.2 Write property test for cross-seed aggregation
    - **Property 21: Cross-seed aggregation correctness**
    - **Validates: Requirements 17.15**
  - [ ] 18.3 Implement the Experiment Runner
    - `src/sim/experiment/runner.ts`: validates config (at least two conditions, non-empty seeds, positive tick count), runs every condition on every seed headlessly through `createWorld`, steps in chunks with an injected clock and yielding at least every 50 ms, progress callback, `cancel()` that resolves with completed runs
    - _Requirements: 6.8, 17.1, 17.2, 17.3, 17.4, 17.5, 17.6, 17.7, 17.11_
  - [ ]* 18.4 Write unit tests for the runner
    - Config rejection with the field named, cancellation, and identical results for repeated runs of the same configuration
    - _Requirements: 17.11, 17.12_
  - [ ] 18.5 Implement `ExperimentPanel`
    - Condition and seed configuration, progress and cancel, comparison charts (mean across seeds), results table with standard deviation and contributing counts, seeds/ticks/parameters shown, neutral wording, small-sample notice below 3 seeds
    - _Requirements: 17.5, 17.8, 17.9, 17.10, 17.13, 17.14_

- [ ] 19. Evolution Showdown
  - [ ] 19.1 Implement Showdown conditions and configurations
    - `src/sim/experiment/showdown.ts`: paired conditions differing only in mutation rate (0 versus enabled), defaults of 5 seeds and 6000 ticks, Demo_Showdown starting at 3 seeds and 1500 ticks, sized later by benchmark
    - _Requirements: 18.1, 18.2, 18.3, 18.9, 18.11_
  - [ ] 19.2 Implement `ShowdownPanel`
    - Run, progress, cancel; report population, mean fitness, mean lifespan, foraging efficiency, max generation as means with standard deviations; neutral pre-written wording for both outcome directions; "no data" with contributing counts; small-sample notice
    - _Requirements: 18.4, 18.5, 18.6, 18.7, 18.8, 18.14_
  - [ ]* 19.3 Write unit tests for Showdown construction and identical Tick 0
    - Paired conditions differ only in mutation settings; Tick 0 worlds are identical per seed
    - _Requirements: 18.2, 18.11_

- [ ] 20. Hall of Fame and Reseed
  - [ ] 20.1 Implement Hall of Fame ranking
    - `src/sim/hallOfFame/hallOfFame.ts`: pure `insert` keeping the top 5 by fitness, ties by lower ID; updated from death records, used only for display and reseed
    - _Requirements: 19.1, 19.2, 19.4_
  - [ ]* 20.2 Write property test for Hall of Fame ranking
    - **Property 22: Hall of Fame ranking correctness**
    - **Validates: Requirements 19.1**
  - [ ] 20.3 Implement safe Hall of Fame storage
    - `src/sim/hallOfFame/storage.ts`: versioned localStorage save and load that never throw; the in-memory list persists across resets
    - _Requirements: 19.8, 19.9, 19.10_
  - [ ]* 20.4 Write property test and unit test for storage safety
    - **Property 24: Hall of Fame storage safety**
    - Unit test with a hand-made corrupt payload and an unavailable storage object
    - **Validates: Requirements 19.10, 19.11**
  - [ ] 20.5 Implement Reseed in the shared world initialization
    - One unmutated copy of the selected genome plus mutated variants drawn from the mutation stream of the chosen seed
    - _Requirements: 5.9, 19.5, 19.6_
  - [ ]* 20.6 Write property test for reseed population composition
    - **Property 23: Reseed population composition**
    - **Validates: Requirements 19.5**
  - [ ] 20.7 Implement `HallOfFamePanel` and wiring
    - Display entries, Reseed dialog (seed, count, mutation rate and strength), notice when mutation rate is 0
    - _Requirements: 19.3, 19.5, 19.7, 19.11_

- [ ] 21. Documentation
  - [ ] 21.1 Complete the README and demo script
    - Preset values, Showdown default and demo sizes with measured benchmark results, memory caps, Tier 3 feature list marked implemented or not, three-minute demo script stating the outcome is not scripted, honest-language statement
    - _Requirements: 16.7, 18.10, 18.12, 18.13, 22.1, 22.2, 22.3, 22.4, 22.5_

- [ ] 22. Checkpoint - Milestone 3 (Tier 2 complete)
  - [ ]* 22.1 Run the app and check it visually (user-run)
    - The user runs `npm run dev` themselves and checks presets, the seeding animation and skip, glow rendering, disaster effects, an experiment, the Showdown, and Hall of Fame reseeding
    - _Requirements: 15.3, 17.8, 18.5, 19.5_
  - [ ]* 22.2 Run the test suite once
    - Run `npm run test` (single run) and `npm run test:calibration`; fix failures; ask the user if questions arise
    - _Requirements: 14.5_
  - [ ]* 22.3 Run benchmarks and size the Showdown
    - Benchmark the Demo_Showdown (must finish in about 30 seconds or less), tune its tick count per Requirement 18, re-check the 400-organism frame budget with glow rendering, re-validate calibration targets for all presets, and record the results in the README
    - _Requirements: 1.9, 13.12, 18.9, 18.12, 18.13_
  - [ ]* 22.4 Commit Milestone 3 to Git
    - Stage specific files by name, commit with a message such as `feat: Tier 2 presets, experiments, evolution showdown, hall of fame, polish, README`
    - No force operations
    - _Requirements: 14.8_

### Milestone 4: Optional stretch (Tier 3)

- [ ] 23. Tier 3 optional features (start only after Milestones 1 to 3 are complete, the production build works, and the README is done)
  - [ ]* 23.1 Implement Snapshot export and import
    - Versioned JSON of world, seed, stream states, parameters, intervention log, tick; reject invalid or unsupported files with a reason and keep the current world; round-trip safe `Map` conversion
    - _Requirements: 23.1, 23.2, 23.3, 23.5, 23.6, 23.7_
  - [ ]* 23.2 Write tests for Snapshot validation and round trip
    - Unit tests for validation, and a fast-check property test that import followed by N ticks equals N ticks from the original world
    - _Requirements: 23.4, 23.8_
  - [ ]* 23.3 Implement Genome JSON export and import with tests
    - Versioned schema, topology mismatch rejection showing the expected topology, import feeds the Reseed path, round-trip test
    - _Requirements: 24.1, 24.2, 24.3, 24.4, 24.5_
  - [ ]* 23.4 Implement sexual reproduction and species tracking
    - `crossover.ts` per-value crossover before mutation, cluster assignment by genome distance, clusters charted and used for coloring, all behind opt-in flags
    - _Requirements: 25.1, 25.2, 25.3, 25.4_
  - [ ]* 23.5 Implement the lineage tree view and replay UI
    - Expandable ancestry tree in the Brain Inspector; replay to a chosen tick using the existing `replayLog`
    - _Requirements: 26.1, 26.2, 26.3_
  - [ ]* 23.6 Implement terrain zones and drawn obstacles
    - Per-zone food spawn multiplier; drag-to-draw obstacles recorded as a new intervention type
    - _Requirements: 27.1, 27.2_
  - [ ]* 23.7 Implement Web Worker execution
    - Thin `postMessage` wrapper in `src/host` around the engine facade, with a test that worker results equal main-thread results
    - _Requirements: 28.1, 28.2_
  - [ ]* 23.8 Implement CSV export of experiment results
    - Pure formatter with one row per run and sample, columns for condition name, seed, tick, and each metric
    - _Requirements: 29.1, 29.2_
  - [ ]* 23.9 Update the README Tier 3 checklist
    - Mark each Tier 3 feature as implemented or not implemented
    - _Requirements: 22.5_

- [ ] 24. Checkpoint - Milestone 4 (Tier 3, optional)
  - [ ]* 24.1 Run the app and check it visually (user-run)
    - The user runs `npm run dev` themselves and checks whichever Tier 3 features were built
    - _Requirements: 23.2, 26.2_
  - [ ]* 24.2 Run the test suite once
    - Run `npm run test` (single run); fix failures; ask the user if questions arise
    - _Requirements: 14.5_
  - [ ]* 24.3 Run benchmarks
    - Re-run the benchmark and confirm Tier 3 flags that are off do not change Tier 1 and Tier 2 performance or determinism
    - _Requirements: 14.7, 28.2_
  - [ ]* 24.4 Commit Milestone 4 to Git
    - Stage specific files by name, commit with a message such as `feat: optional Tier 3 stretch features`
    - No force operations
    - _Requirements: 14.8_

## Notes

- Tasks marked with `*` are optional. Tier 3 and the checkpoint sub-tasks that the user runs are marked this way, and optional test sub-tasks can be skipped for a faster MVP.
- The determinism, pause/resume, intervention-replay, zero-mutation, brain-range, and bounds properties (Properties 1 to 8, 11, 16, and 18) are not optional because reproducibility depends on them.
- Top-level tasks are never marked optional. Tier 3 optionality is expressed on all of its sub-tasks.
- Numeric parameters in `energy.ts` and `presets.ts` are placeholders until the benchmarking and tuning tasks (8.3, 13.2, 22.3). Tuning must never script or fabricate outcomes.
- Long-running commands such as `npm run dev` are started by the user, never by the agent.
- Tests run with `npm run test` (single run), never in watch mode.
- Each task references the requirement clauses it satisfies.
- This workflow only creates planning artifacts. To start, open this file and click "Start task" next to a task.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1"] },
    { "id": 1, "tasks": ["1.2"] },
    { "id": 2, "tasks": ["2.1"] },
    { "id": 3, "tasks": ["2.2", "3.1"] },
    { "id": 4, "tasks": ["3.2", "3.3"] },
    { "id": 5, "tasks": ["3.4", "4.1"] },
    { "id": 6, "tasks": ["4.2", "4.3"] },
    { "id": 7, "tasks": ["4.4"] },
    { "id": 8, "tasks": ["4.5", "5.1"] },
    { "id": 9, "tasks": ["5.2"] },
    { "id": 10, "tasks": ["5.3"] },
    { "id": 11, "tasks": ["5.4"] },
    { "id": 12, "tasks": ["5.5"] },
    { "id": 13, "tasks": ["6.1"] },
    { "id": 14, "tasks": ["6.2", "6.3"] },
    { "id": 15, "tasks": ["6.4", "6.5"] },
    { "id": 16, "tasks": ["6.6", "6.7", "6.8"] },
    { "id": 17, "tasks": ["6.9", "6.10", "6.11", "6.12", "6.13", "6.14"] },
    { "id": 18, "tasks": ["6.15", "7.1", "7.2", "7.3"] },
    { "id": 19, "tasks": ["8.1"] },
    { "id": 20, "tasks": ["8.2"] },
    { "id": 21, "tasks": ["8.3"] },
    { "id": 22, "tasks": ["8.4"] },
    { "id": 23, "tasks": ["9.1"] },
    { "id": 24, "tasks": ["9.2", "9.3"] },
    { "id": 25, "tasks": ["9.4", "9.5", "10.1"] },
    { "id": 26, "tasks": ["10.2", "10.3"] },
    { "id": 27, "tasks": ["10.4", "11.1"] },
    { "id": 28, "tasks": ["11.2", "11.3", "11.4"] },
    { "id": 29, "tasks": ["11.5", "11.6"] },
    { "id": 30, "tasks": ["12.1"] },
    { "id": 31, "tasks": ["12.2"] },
    { "id": 32, "tasks": ["12.3"] },
    { "id": 33, "tasks": ["12.4"] },
    { "id": 34, "tasks": ["12.5"] },
    { "id": 35, "tasks": ["12.6", "12.7", "13.1"] },
    { "id": 36, "tasks": ["13.2"] },
    { "id": 37, "tasks": ["13.3"] },
    { "id": 38, "tasks": ["14.1"] },
    { "id": 39, "tasks": ["14.2"] },
    { "id": 40, "tasks": ["14.3"] },
    { "id": 41, "tasks": ["14.4"] },
    { "id": 42, "tasks": ["15.1"] },
    { "id": 43, "tasks": ["15.2", "16.1"] },
    { "id": 44, "tasks": ["16.2"] },
    { "id": 45, "tasks": ["17.1"] },
    { "id": 46, "tasks": ["17.2"] },
    { "id": 47, "tasks": ["17.3"] },
    { "id": 48, "tasks": ["18.1"] },
    { "id": 49, "tasks": ["18.2", "18.3"] },
    { "id": 50, "tasks": ["18.4", "18.5"] },
    { "id": 51, "tasks": ["19.1"] },
    { "id": 52, "tasks": ["19.2", "19.3"] },
    { "id": 53, "tasks": ["20.1", "20.3"] },
    { "id": 54, "tasks": ["20.2", "20.4", "20.5"] },
    { "id": 55, "tasks": ["20.6", "20.7"] },
    { "id": 56, "tasks": ["21.1"] },
    { "id": 57, "tasks": ["22.1"] },
    { "id": 58, "tasks": ["22.2"] },
    { "id": 59, "tasks": ["22.3"] },
    { "id": 60, "tasks": ["22.4"] },
    { "id": 61, "tasks": ["23.1"] },
    { "id": 62, "tasks": ["23.2", "23.3"] },
    { "id": 63, "tasks": ["23.4", "23.5"] },
    { "id": 64, "tasks": ["23.6"] },
    { "id": 65, "tasks": ["23.7"] },
    { "id": 66, "tasks": ["23.8"] },
    { "id": 67, "tasks": ["23.9"] },
    { "id": 68, "tasks": ["24.1"] },
    { "id": 69, "tasks": ["24.2"] },
    { "id": 70, "tasks": ["24.3"] },
    { "id": 71, "tasks": ["24.4"] }
  ]
}
```
