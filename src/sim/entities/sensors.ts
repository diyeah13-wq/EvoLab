/**
 * Sensor input vector (Requirements 2.2, 2.3).
 *
 * Fixed order: [foodDist, foodAngle, obstacleDist, obstacleAngle,
 *               predatorDist, predatorAngle, energyFraction, bias].
 *
 * Distances are normalised by the organism's sensorRange trait to [0, 1]. Angles are
 * relative to the heading, wrapped to [-pi, pi] and scaled to [-1, 1] (positive = target
 * is counter-clockwise of the heading). Nothing within range => distance 1, angle 0.
 *
 * Pure and allocation-free: results are written into a caller-provided buffer.
 */
import type { UniformGrid } from '../spatial/grid';
import { MAX_ENERGY } from '../world/energy';
import type { FoodItem, Obstacle, Organism, Predator } from './types';

export const SENSOR_INPUT_COUNT = 8;

export const SENSOR_INDEX = {
  foodDist: 0,
  foodAngle: 1,
  obstacleDist: 2,
  obstacleAngle: 3,
  predatorDist: 4,
  predatorAngle: 5,
  energyFraction: 6,
  bias: 7,
} as const;

const TWO_PI = Math.PI * 2;

/** Wraps an angle in radians to [-pi, pi]. */
export function wrapAngle(a: number): number {
  let r = a % TWO_PI; // in (-2pi, 2pi)
  if (r > Math.PI) r -= TWO_PI;
  else if (r < -Math.PI) r += TWO_PI;
  return r;
}

/** Result slot for `nearestObstacle`; reuse one instance to avoid allocation. */
export interface ObstacleHit {
  /** Distance from the point to the nearest point of the rectangle (0 if inside). */
  distance: number;
  /** World coordinates of that nearest point. */
  px: number;
  py: number;
}

export function createObstacleHit(): ObstacleHit {
  return { distance: 0, px: 0, py: 0 };
}

/**
 * Nearest obstacle to (x, y) measured to the rectangle's edge (closest point on the
 * rectangle; 0 when the point is inside). Only obstacles with distance <= maxRange count.
 * Ties go to the lowest id. Writes into `out` and returns true if one was found.
 */
export function nearestObstacle(
  obstacles: readonly Obstacle[],
  x: number,
  y: number,
  maxRange: number,
  out: ObstacleHit,
): boolean {
  let found = false;
  let bestD2 = 0;
  let bestId = 0;
  const r2 = maxRange * maxRange;
  for (let i = 0; i < obstacles.length; i++) {
    const o = obstacles[i];
    const hw = o.width / 2;
    const hh = o.height / 2;
    const cx = x < o.x - hw ? o.x - hw : x > o.x + hw ? o.x + hw : x;
    const cy = y < o.y - hh ? o.y - hh : y > o.y + hh ? o.y + hh : y;
    const dx = cx - x;
    const dy = cy - y;
    const d2 = dx * dx + dy * dy;
    if (d2 > r2) continue;
    if (!found || d2 < bestD2 || (d2 === bestD2 && o.id < bestId)) {
      found = true;
      bestD2 = d2;
      bestId = o.id;
      out.distance = Math.sqrt(d2);
      out.px = cx;
      out.py = cy;
    }
  }
  return found;
}

function writeTarget(
  out: ArrayLike<number> & { [i: number]: number },
  distIndex: number,
  org: Organism,
  tx: number,
  ty: number,
  range: number,
  distance: number,
): void {
  const d = distance / range;
  out[distIndex] = d < 0 ? 0 : d > 1 ? 1 : d;
  // Target exactly on the organism has no direction: angle 0.
  out[distIndex + 1] =
    distance === 0 ? 0 : wrapAngle(Math.atan2(ty - org.y, tx - org.x) - org.heading) / Math.PI;
}

/**
 * Fills `out[0..7]` with the Sensor_Input_Vector for `org`. `out` may be a Float32Array
 * or number[] of length >= 8. Returns `out`.
 */
export function buildSensorInputs<B extends { [i: number]: number }>(
  out: B,
  org: Organism,
  foodGrid: UniformGrid<FoodItem>,
  predatorGrid: UniformGrid<Predator>,
  obstacles: readonly Obstacle[],
  hit: ObstacleHit,
): B {
  const range = org.genome.traits.sensorRange;
  const o = out as unknown as ArrayLike<number> & { [i: number]: number };

  const food = foodGrid.nearest(org.x, org.y, range);
  if (food !== null) {
    const dx = food.x - org.x;
    const dy = food.y - org.y;
    writeTarget(o, SENSOR_INDEX.foodDist, org, food.x, food.y, range, Math.sqrt(dx * dx + dy * dy));
  } else {
    o[SENSOR_INDEX.foodDist] = 1;
    o[SENSOR_INDEX.foodAngle] = 0;
  }

  if (nearestObstacle(obstacles, org.x, org.y, range, hit)) {
    writeTarget(o, SENSOR_INDEX.obstacleDist, org, hit.px, hit.py, range, hit.distance);
  } else {
    o[SENSOR_INDEX.obstacleDist] = 1;
    o[SENSOR_INDEX.obstacleAngle] = 0;
  }

  const pred = predatorGrid.nearest(org.x, org.y, range);
  if (pred !== null) {
    const dx = pred.x - org.x;
    const dy = pred.y - org.y;
    writeTarget(o, SENSOR_INDEX.predatorDist, org, pred.x, pred.y, range, Math.sqrt(dx * dx + dy * dy));
  } else {
    o[SENSOR_INDEX.predatorDist] = 1;
    o[SENSOR_INDEX.predatorAngle] = 0;
  }

  const e = org.energy / MAX_ENERGY;
  o[SENSOR_INDEX.energyFraction] = e < 0 ? 0 : e > 1 ? 1 : e;
  o[SENSOR_INDEX.bias] = 1;
  return out;
}
