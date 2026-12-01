import type { Condition } from '../world/types';

/**
 * Intervention union, as specified in design.md. Application and validation come later
 * (task 9); the type exists now so `World.interventionLog` can be typed.
 */
export type Intervention =
  | { type: 'setParam'; tick: number; param: keyof Condition; value: number }
  | { type: 'setPredatorCount'; tick: number; count: number }
  | { type: 'famine'; tick: number; durationTicks: number }
  | { type: 'meteor'; tick: number; x: number; y: number; radius: number }
  | { type: 'plague'; tick: number; fraction: number };

export type InterventionLog = Intervention[];
