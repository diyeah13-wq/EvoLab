import { createRngStream, type RngStream } from './rngStream';

export interface Streams {
  worldStream: RngStream; // placement, food spawn, predator behavior, disaster draws
  genomeStream: RngStream; // initial genome weights and traits
  mutationStream: RngStream; // all mutation draws
}

const WORLD_MIX = 0x9e3779b9;
const GENOME_MIX = 0x85ebca6b;
const MUTATION_MIX = 0xc2b2ae35;

export function deriveStreams(seed: number): Streams {
  const base = seed >>> 0;
  const make = (mix: number): RngStream => createRngStream({ s: (base ^ mix) >>> 0, spare: null });
  return {
    worldStream: make(WORLD_MIX),
    genomeStream: make(GENOME_MIX),
    mutationStream: make(MUTATION_MIX),
  };
}
