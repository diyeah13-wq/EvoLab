/**
 * Action output mapping (Requirements 2.5, 2.6).
 *
 * Output [turn, thrust], each in [-1, 1]:
 *  - heading changes by turn * MAX_TURN_RATE (rad/tick);
 *  - speed = thrust * maxSpeed (px/tick). Negative thrust means reverse (design.md),
 *    and |speed| never exceeds the maxSpeed trait.
 *
 * No steering rules exist outside the Brain output. Position integration and collision
 * resolution belong to the tick pipeline's movement phase.
 */
import { MAX_TURN_RATE } from '../world/energy';
import type { Organism } from './types';

export const ACTION_TURN = 0;
export const ACTION_THRUST = 1;

function clamp1(v: number): number {
  return v < -1 ? -1 : v > 1 ? 1 : v;
}

/** Heading change in radians for one tick. */
export function headingDelta(turn: number): number {
  return clamp1(turn) * MAX_TURN_RATE;
}

/** Signed speed in px/tick, within [-maxSpeed, maxSpeed]. */
export function speedFromThrust(thrust: number, maxSpeed: number): number {
  return clamp1(thrust) * maxSpeed;
}

/**
 * Applies `output` to the organism: updates `heading` and `speed` in place. Does not move
 * the organism.
 */
export function applyActions(org: Organism, output: ArrayLike<number>): void {
  org.heading += headingDelta(output[ACTION_TURN]);
  org.speed = speedFromThrust(output[ACTION_THRUST], org.genome.traits.maxSpeed);
}
