import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { UniformGrid } from '../../src/sim/spatial/grid';
import {
  SENSOR_INDEX,
  SENSOR_INPUT_COUNT,
  buildSensorInputs,
  createObstacleHit,
} from '../../src/sim/entities/sensors';
import type { FoodItem, Obstacle, Organism, Predator } from '../../src/sim/entities/types';
import { MAX_ENERGY } from '../../src/sim/world/energy';

const W = 400;
const H = 300;

const pos = fc.record({
  x: fc.double({ min: 0, max: W, noNaN: true, noDefaultInfinity: true }),
  y: fc.double({ min: 0, max: H, noNaN: true, noDefaultInfinity: true }),
});

const scenario = fc.record({
  org: fc.record({
    x: fc.double({ min: 0, max: W, noNaN: true, noDefaultInfinity: true }),
    y: fc.double({ min: 0, max: H, noNaN: true, noDefaultInfinity: true }),
    heading: fc.double({ min: -20, max: 20, noNaN: true, noDefaultInfinity: true }),
    energy: fc.double({ min: 0, max: MAX_ENERGY, noNaN: true, noDefaultInfinity: true }),
    sensorRange: fc.oneof(
      fc.integer({ min: 5, max: 200 }),
      fc.double({ min: 5, max: 200, noNaN: true, noDefaultInfinity: true }),
    ),
  }),
  food: fc.array(pos, { maxLength: 25 }),
  predators: fc.array(pos, { maxLength: 8 }),
  obstacles: fc.array(
    fc.record({
      x: fc.double({ min: 0, max: W, noNaN: true, noDefaultInfinity: true }),
      y: fc.double({ min: 0, max: H, noNaN: true, noDefaultInfinity: true }),
      width: fc.double({ min: 2, max: 80, noNaN: true, noDefaultInfinity: true }),
      height: fc.double({ min: 2, max: 80, noNaN: true, noDefaultInfinity: true }),
    }),
    { maxLength: 8 },
  ),
});

function makeOrganism(o: (typeof scenario extends fc.Arbitrary<infer T> ? T : never)['org']): Organism {
  return {
    id: 1,
    x: o.x,
    y: o.y,
    heading: o.heading,
    speed: 0,
    energy: o.energy,
    age: 0,
    genome: {
      brain: {
        w1: new Float32Array(64),
        b1: new Float32Array(8),
        w2: new Float32Array(16),
        b2: new Float32Array(2),
      },
      traits: { bodySize: 5, maxSpeed: 3, sensorRange: o.sensorRange },
    },
    parentId: null,
    generation: 0,
    energyGained: 0,
    energySpent: 0,
    foodsConsumed: 0,
    offspringCount: 0,
    lastInputs: new Float32Array(SENSOR_INPUT_COUNT),
    lastOutputs: new Float32Array(2),
  };
}

/** Independent in-range test, using the same squared-distance rule as the grid. */
function pointInRange(px: number, py: number, o: Organism, range: number): boolean {
  const dx = px - o.x;
  const dy = py - o.y;
  return dx * dx + dy * dy <= range * range;
}

function obstacleInRange(ob: Obstacle, o: Organism, range: number): boolean {
  const hw = ob.width / 2;
  const hh = ob.height / 2;
  const cx = o.x < ob.x - hw ? ob.x - hw : o.x > ob.x + hw ? ob.x + hw : o.x;
  const cy = o.y < ob.y - hh ? ob.y - hh : o.y > ob.y + hh ? ob.y + hh : o.y;
  return pointInRange(cx, cy, o, range);
}

describe('Property 9: Sensor range absence encoding', () => {
  /** **Validates: Requirements 2.2, 2.3** */
  it('absent targets encode distance 1 / angle 0; present targets are normalised; all inputs finite', () => {
    fc.assert(
      fc.property(scenario, (s) => {
        const org = makeOrganism(s.org);
        const range = org.genome.traits.sensorRange;
        const food: FoodItem[] = s.food.map((p, i) => ({ id: i + 1, x: p.x, y: p.y, energyValue: 10 }));
        const preds: Predator[] = s.predators.map((p, i) => ({
          id: i + 1,
          x: p.x,
          y: p.y,
          heading: 0,
          cooldownTicks: 0,
        }));
        const obstacles: Obstacle[] = s.obstacles.map((o, i) => ({ id: i + 1, ...o }));

        const foodGrid = new UniformGrid<FoodItem>(40, W, H);
        const predGrid = new UniformGrid<Predator>(40, W, H);
        foodGrid.rebuild(food);
        predGrid.rebuild(preds);

        const out = new Float32Array(SENSOR_INPUT_COUNT);
        buildSensorInputs(out, org, foodGrid, predGrid, obstacles, createObstacleHit());

        const kinds: Array<[string, number, number, boolean]> = [
          ['food', SENSOR_INDEX.foodDist, SENSOR_INDEX.foodAngle, food.some((f) => pointInRange(f.x, f.y, org, range))],
          [
            'obstacle',
            SENSOR_INDEX.obstacleDist,
            SENSOR_INDEX.obstacleAngle,
            obstacles.some((ob) => obstacleInRange(ob, org, range)),
          ],
          [
            'predator',
            SENSOR_INDEX.predatorDist,
            SENSOR_INDEX.predatorAngle,
            preds.some((p) => pointInRange(p.x, p.y, org, range)),
          ],
        ];
        for (const [name, di, ai, present] of kinds) {
          if (!present) {
            expect(out[di], `${name} distance when absent`).toBe(1);
            expect(out[ai], `${name} angle when absent`).toBe(0);
          } else {
            expect(out[di], `${name} distance when present`).toBeGreaterThanOrEqual(0);
            expect(out[di], `${name} distance when present`).toBeLessThanOrEqual(1);
            expect(out[ai], `${name} angle when present`).toBeGreaterThanOrEqual(-1);
            expect(out[ai], `${name} angle when present`).toBeLessThanOrEqual(1);
          }
        }

        for (let i = 0; i < SENSOR_INPUT_COUNT; i++) expect(Number.isFinite(out[i])).toBe(true);
        expect(out[SENSOR_INDEX.energyFraction]).toBeGreaterThanOrEqual(0);
        expect(out[SENSOR_INDEX.energyFraction]).toBeLessThanOrEqual(1);
        expect(out[SENSOR_INDEX.energyFraction]).toBeCloseTo(org.energy / MAX_ENERGY, 5);
        expect(out[SENSOR_INDEX.bias]).toBe(1);
      }),
      { numRuns: 300 },
    );
  });

  /** **Validates: Requirements 2.2, 2.3** */
  it('with no targets at all, the vector is [1,0,1,0,1,0,energy fraction,1]', () => {
    fc.assert(
      fc.property(scenario, (s) => {
        const org = makeOrganism(s.org);
        const foodGrid = new UniformGrid<FoodItem>(40, W, H);
        const predGrid = new UniformGrid<Predator>(40, W, H);
        foodGrid.rebuild([]);
        predGrid.rebuild([]);
        const out = new Array<number>(SENSOR_INPUT_COUNT).fill(-9);
        buildSensorInputs(out, org, foodGrid, predGrid, [], createObstacleHit());
        expect(out.slice(0, 6)).toEqual([1, 0, 1, 0, 1, 0]);
        expect(out[7]).toBe(1);
      }),
      { numRuns: 100 },
    );
  });
});
