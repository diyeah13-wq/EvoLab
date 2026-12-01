# Milestone 1 report

Status: complete and approved. Commit `b719f88` holds the implementation. Nothing here is a claim about evolved behavior. These are engineering measurements.

## Final test and build results

- `npm run test`: 31 files, 160 tests passed. Two consecutive runs gave identical results (about 33 s each).
- `npm run build`: passes (`tsc --noEmit`, `tsc --noEmit -p tests`, `vite build`).
- `npm run test:calibration`: no calibration tests exist yet (task 13.1). It exits 0 only because of `--passWithNoTests`.

## Final benchmark (`npm run bench`, seeds 1 to 3, headless, after the brain forward-pass unrolling)

The unrolling keeps summation order, so results are bit-identical. This was checked on 14 worlds (7 seeds, 60 and 400 organisms, 500 ticks) by hashing the serialized world state before and after.

| Measure | Run A | Run B |
|---|---|---|
| 60 organisms, mean ticks/s | 2415 | 2531 |
| 400 organisms, mean ticks/s | 549 | 532 |
| 400 organisms, step ms/tick (mean / p95) | 1.82 / 3.05 | 1.89 / 3.14 |
| 1x frame, share of the 33.3 ms budget | 5.7% | 6.1% |
| 5x frame, mean / p95 ms | 9.2 / 15.6 | 9.6 / 16.1 |
| 5x frame, share of the 33.3 ms budget | 27.6% | 28.7% |

Before the speedup, 400 organisms ran at about 450 ticks/s (2.3 ms/tick). An earlier single run of 5.2 ms/tick was taken under load and should be disregarded.

Smoke run (Balanced defaults, seeds 1 to 5, 6000 ticks): no extinction, first reproduction at tick 301 on every seed, maximum generation 7 to 9, population 52 to 142, food-limited.

## Known limitations

- The benchmark is headless. Draw cost counts only canvas calls issued to a no-op context. It excludes real rasterization, React work, and slower machines.
- 10x speed at 400 organisms was not benchmarked. Extrapolation says it is marginal (p95 near 30 ms).
- Calibration targets are not yet verified by a test (task 13.1).
- One mutation strength applies to every genome value in its own units. At 0.15, sensor range (60 to 200) barely moves. Per-trait scaling is scheduled for calibration (task 13.2).
- `foragingEfficiency` can overflow to Infinity when energy spent is a denormal tiny value. The simulation cannot produce such values. The property test excludes spent below 1e-6.
- Obstacles must stay at least 18 px from walls and from each other. `createWorld` enforces this. Any later obstacle source (drag-to-draw, task 23.6) must enforce it too.
- The first render shows the status line one frame late (the host is created in an effect for StrictMode safety).
- Layouts for a given seed changed when obstacle placement was fixed. Seeds are not stable across that change.
- Predators, interventions, metrics, lineage and the inspector are not implemented yet (Milestone 2).

## Dependency audit (`npm audit`, run before the Milestone 2 start)

Production: `npm audit --omit=dev` reports 0 vulnerabilities. The runtime dependencies are react, react-dom and recharts. The 6 findings below are in the development toolchain only and are not shipped in the built bundle.

Totals: 6 (3 moderate, 1 high, 2 critical).

| Advisory | Package | Severity | Impact in this project |
|---|---|---|---|
| GHSA-5gmw-xhrv-c9v3, GHSA-85c8-ppgw-ccpr (prototype pollution leading to RCE through worker options) | tinypool (via vitest) | critical | Test runner only. Needs an attacker controlling worker options. Tests here run trusted local code. |
| GHSA-82fw-gwwq-j7x9, GHSA-qxg6-89mg-rqv8 (path traversal, code injection through mocks) | @vitest/mocker (via vitest) | moderate | Test runner only. No mocks are loaded from untrusted input. |
| GHSA-67mh-4wv8-2f99 (any website can send requests to the dev server and read responses) | esbuild <= 0.24.2 (via vite, vite-node) | moderate | Applies only while `npm run dev` is running. Do not browse untrusted sites in the same browser during that time. |

Transitive packages flagged: vitest, vite, vite-node. Fixes need `npm audit fix --force`, which installs vitest 5.x and vite 8.x (breaking). That was deliberately not run. Upgrading is a decision for after the hackathon deliverable is stable.
