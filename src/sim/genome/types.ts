import type { BrainWeights } from '../brain/types';

/** Heritable physical traits (Requirement 4.1). */
export interface GeneticTraits {
  bodySize: number;
  maxSpeed: number;
  sensorRange: number;
}

/** Inclusive [min, max] per trait. */
export interface TraitBounds {
  bodySize: [number, number];
  maxSpeed: [number, number];
  sensorRange: [number, number];
}

/** A genome is the Brain parameters plus the Genetic_Traits. */
export interface Genome {
  brain: BrainWeights;
  traits: GeneticTraits;
}

/** Canonical trait order, shared by mutation and any future crossover. */
export const TRAIT_KEYS = ['bodySize', 'maxSpeed', 'sensorRange'] as const;
