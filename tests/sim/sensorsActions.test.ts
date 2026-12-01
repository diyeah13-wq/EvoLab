import { describe, expect, it } from 'vitest';
import { applyActions, headingDelta, speedFromThrust } from '../../src/sim/entities/actions';
import {
  buildSensorInputs,
  createObstacleHit,
  nearestObstacle,
  wrapAngle,
} from '../../src/sim/entities/sensors';
import type { FoodItem, Obstacle, Organism, Predator } from '../../src/sim/entities/types';
import { UniformGrid } from '../../src/sim/spatial/grid';
import { MAX_ENERGY, MAX_TURN_RATE } from '../../src/sim/world/energy';

const W = 1000;
const H = 1000;

function makeOrg(over: Partial<Organism> = {}, sensorRange = 100, maxSpeed = 2): Organism {
  return {
    id: 1,
    x: 500,
    y: 500,
    heading: 0,
    speed: 0,
    energy: MAX_ENERGY / 2,
    age: 0,
    genome: {
      brain: {} as never,
      traits: { bodySize: 5, maxSpeed, sensorRange },
    },
    parentId: null,
    generation: 0,
    energyGained: 0,
    energySpent: 0,
    foodsConsumed: 0,
    offspringCount: 0,
    lastInputs: new Float32Array(8),
    lastOutputs: new Float32Array(2),
    ...over,
  };
}

function setup(food: FoodItem[], preds: Predator[]) {
  const fg = new UniformGrid<FoodItem>(100, W, H);
  const pg = new UniformGrid<Predator>(100, W, H);
  fg.rebuild(food);
  pg.rebuild(preds);
  return { fg, pg };
}

const f = (id: number, x: number, y: number): FoodItem => ({ id, x, y, energyValue: 10 });

describe('buildSensorInputs', () => {
  it('food straight ahead: angle 0, distance normalised by range', () => {
    const org = makeOrg();
    const { fg, pg } = setup([f(1, 550, 500)], []);
    const out = new Float32Array(8);
    buildSensorInputs(out, org, fg, pg, [], createObstacleHit());
    expect(out[0]).toBeCloseTo(0.5);
    expect(out[1]).toBe(0);
    expect(out[7]).toBe(1);
    expect(out[6]).toBeCloseTo(0.5);
  });

  it('absent targets (or out of range) give distance 1 and angle 0', () => {
    const org = makeOrg();
    const { fg, pg } = setup([f(1, 700, 500)], []);
    const out = [9, 9, 9, 9, 9, 9, 9, 9];
    buildSensorInputs(out, org, fg, pg, [], createObstacleHit());
    expect(out.slice(0, 6)).toEqual([1, 0, 1, 0, 1, 0]);
  });

  it('angle is relative to heading, wraps, and is scaled to [-1, 1]', () => {
    const { fg, pg } = setup([f(1, 500, 550)], []); // directly +y of the organism
    const out = new Float32Array(8);
    const hit = createObstacleHit();
    buildSensorInputs(out, makeOrg({ heading: 0 }), fg, pg, [], hit);
    expect(out[1]).toBeCloseTo(0.5); // +90 deg
    buildSensorInputs(out, makeOrg({ heading: Math.PI / 2 }), fg, pg, [], hit);
    expect(out[1]).toBeCloseTo(0);
    // Heading -3pi/4: target at +pi/2 => raw diff 5pi/4, wraps to -3pi/4 => -0.75
    buildSensorInputs(out, makeOrg({ heading: -3 * Math.PI / 4 }), fg, pg, [], hit);
    expect(out[1]).toBeCloseTo(-0.75);
  });

  it('predator sensing and obstacle distance measured to the rectangle edge', () => {
    const org = makeOrg();
    const pred: Predator = { id: 1, x: 500, y: 450, heading: 0, cooldownTicks: 0 };
    const { fg, pg } = setup([], [pred]);
    const obs: Obstacle[] = [{ id: 1, x: 600, y: 500, width: 40, height: 40 }]; // left edge x=580
    const out = new Float32Array(8);
    buildSensorInputs(out, org, fg, pg, obs, createObstacleHit());
    expect(out[2]).toBeCloseTo(0.8);
    expect(out[3]).toBeCloseTo(0);
    expect(out[4]).toBeCloseTo(0.5);
    expect(out[5]).toBeCloseTo(-0.5);
  });

  it('values stay within bounds', () => {
    const org = makeOrg({ energy: 1e9 });
    const { fg, pg } = setup([f(1, 500, 500)], []);
    const out = new Float32Array(8);
    buildSensorInputs(out, org, fg, pg, [], createObstacleHit());
    expect(out[0]).toBe(0);
    expect(out[1]).toBe(0);
    expect(out[6]).toBe(1);
  });
});

describe('nearestObstacle', () => {
  it('returns 0 distance inside, picks closest, respects range', () => {
    const obs: Obstacle[] = [
      { id: 2, x: 300, y: 300, width: 20, height: 20 },
      { id: 1, x: 500, y: 500, width: 100, height: 100 },
    ];
    const hit = createObstacleHit();
    expect(nearestObstacle(obs, 510, 510, 50, hit)).toBe(true);
    expect(hit.distance).toBe(0);
    expect(nearestObstacle(obs, 0, 0, 50, hit)).toBe(false);
  });
});

describe('wrapAngle', () => {
  it('wraps into [-pi, pi]', () => {
    expect(wrapAngle(3 * Math.PI)).toBeCloseTo(Math.PI);
    expect(wrapAngle(-3 * Math.PI / 2)).toBeCloseTo(Math.PI / 2);
    expect(wrapAngle(0.5)).toBe(0.5);
  });
});

describe('actions', () => {
  it('maps turn to heading change by MAX_TURN_RATE and clamps', () => {
    expect(headingDelta(1)).toBe(MAX_TURN_RATE);
    expect(headingDelta(-0.5)).toBeCloseTo(-MAX_TURN_RATE / 2);
    expect(headingDelta(5)).toBe(MAX_TURN_RATE);
  });

  it('maps thrust to speed scaled by maxSpeed; negative reverses; clamped', () => {
    expect(speedFromThrust(1, 3)).toBe(3);
    expect(speedFromThrust(-0.5, 2)).toBe(-1);
    expect(speedFromThrust(0, 2)).toBe(0);
    expect(speedFromThrust(-9, 2)).toBe(-2);
  });

  it('applyActions updates heading and speed only', () => {
    const org = makeOrg({ heading: 1 }, 100, 2);
    applyActions(org, [1, 0.5]);
    expect(org.heading).toBeCloseTo(1 + MAX_TURN_RATE);
    expect(org.speed).toBeCloseTo(1);
    expect(org.x).toBe(500);
    expect(org.y).toBe(500);
  });
});
