import { REPRODUCTION_WEIGHT } from './energy';

/**
 * Fitness = age + offspringCount * REPRODUCTION_WEIGHT (Requirement 9.1). A reporting
 * metric only; it is never used to select parents or influence the simulation.
 */
export function fitness(age: number, offspringCount: number): number {
  return age + offspringCount * REPRODUCTION_WEIGHT;
}

/**
 * Foraging Efficiency = energyGained / energySpent, or 0 when nothing was spent
 * (Requirements 9.5, 9.6).
 */
export function foragingEfficiency(energyGained: number, energySpent: number): number {
  return energySpent > 0 ? energyGained / energySpent : 0;
}
