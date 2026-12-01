/**
 * Collision resolution for circular bodies: world bounds and axis-aligned obstacles.
 * Pure, allocation-free, deterministic.
 */
import type { Obstacle } from '../entities/types';

/** Extra clearance so floating-point rounding never leaves a body overlapping by 1 ulp. */
export const COLLISION_EPSILON = 1e-4;

/** Mutable position used as in/out argument. */
export interface Point {
  x: number;
  y: number;
}

/** Clamps a circle's center so the whole body lies inside [0, width] x [0, height]. */
export function clampToBounds(p: Point, radius: number, width: number, height: number): void {
  const maxX = width - radius;
  const maxY = height - radius;
  p.x = p.x < radius ? radius : p.x > maxX ? maxX : p.x;
  p.y = p.y < radius ? radius : p.y > maxY ? maxY : p.y;
}

/**
 * Pushes a circle out of one rectangle (obstacle x/y is its center). Uses the minimal
 * displacement: along the normal to the closest rectangle point when the center is outside,
 * or along the shortest axis to the nearest edge when the center is inside. Exits that
 * would leave the world [0, width] x [0, height] are avoided when an in-bounds exit exists.
 * Returns true if the position changed.
 */
export function pushOutOfObstacle(
  p: Point,
  radius: number,
  o: Obstacle,
  width = Infinity,
  height = Infinity,
): boolean {
  const hw = o.width / 2;
  const hh = o.height / 2;
  const left = o.x - hw;
  const right = o.x + hw;
  const top = o.y - hh;
  const bottom = o.y + hh;

  const cx = p.x < left ? left : p.x > right ? right : p.x;
  const cy = p.y < top ? top : p.y > bottom ? bottom : p.y;
  const dx = p.x - cx;
  const dy = p.y - cy;
  const d2 = dx * dx + dy * dy;

  if (d2 > 0) {
    // Center outside the rectangle.
    const r = radius + COLLISION_EPSILON;
    if (d2 >= radius * radius) return false;
    const d = Math.sqrt(d2);
    const k = r / d;
    const nx = cx + dx * k;
    const ny = cy + dy * k;
    if (nx >= radius && nx <= width - radius && ny >= radius && ny <= height - radius) {
      p.x = nx;
      p.y = ny;
      return true;
    }
    // The normal push would leave the world (obstacle closer to a wall than one body
    // diameter), and the bounds clamp would put the body straight back into the obstacle.
    // Fall through to the side-exit selection below, which only picks in-bounds exits.
  }

  // Center inside (or on the edge of) the rectangle, or the normal exit is out of bounds:
  // exit via the nearest side. Moving one coordinate past a side by r clears the rectangle
  // regardless of the other coordinate, so these exits work from outside the rectangle too.
  const r = radius + COLLISION_EPSILON;
  const toLeft = p.x - left;
  const toRight = right - p.x;
  const toTop = p.y - top;
  const toBottom = bottom - p.y;
  // Prefer the nearest side whose exit point stays inside the world, so the bounds clamp
  // cannot push the body straight back into the obstacle (e.g. obstacle flush with a wall).
  const okLeft = left - r >= radius;
  const okRight = right + r <= width - radius;
  const okTop = top - r >= radius;
  const okBottom = bottom + r <= height - radius;
  let best = Infinity;
  let side = -1;
  if (okLeft && toLeft < best) { best = toLeft; side = 0; }
  if (okRight && toRight < best) { best = toRight; side = 1; }
  if (okTop && toTop < best) { best = toTop; side = 2; }
  if (okBottom && toBottom < best) { best = toBottom; side = 3; }
  if (side < 0) {
    // No feasible exit: fall back to the nearest side.
    best = toLeft;
    side = 0;
    if (toRight < best) { best = toRight; side = 1; }
    if (toTop < best) { best = toTop; side = 2; }
    if (toBottom < best) { best = toBottom; side = 3; }
  }
  if (side === 0) p.x = left - r;
  else if (side === 1) p.x = right + r;
  else if (side === 2) p.y = top - r;
  else p.y = bottom + r;
  return true;
}

/**
 * Resolves bounds and all obstacles together. Obstacle pushes can move a body out of
 * bounds (and the clamp can move it back into an obstacle), so this alternates a few passes
 * until stable. Obstacles are visited in the order given (ascending id).
 */
export function resolveCollisions(
  p: Point,
  radius: number,
  width: number,
  height: number,
  obstacles: readonly Obstacle[],
): void {
  clampToBounds(p, radius, width, height);
  for (let pass = 0; pass < 4; pass++) {
    let moved = false;
    for (let i = 0; i < obstacles.length; i++) {
      if (pushOutOfObstacle(p, radius, obstacles[i], width, height)) moved = true;
    }
    if (!moved) return;
    clampToBounds(p, radius, width, height);
  }
}
