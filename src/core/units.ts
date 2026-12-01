import type { Units } from './types';

export const METERS_PER_YARD = 0.9144;
const LB_PER_KG = 2.2046226218;

export function toYards(meters: number): number {
  return Math.round((meters / METERS_PER_YARD) * 100) / 100;
}

export function fromYards(yards: number): number {
  return Math.round(yards * METERS_PER_YARD * 10_000) / 10_000;
}

/** Converted weights are rounded to the step, since that is what can be loaded. */
export function convertWeight(weight: number, from: Units, to: Units, step: number): number {
  if (from === to) return weight;
  const converted = from === 'kg' ? weight * LB_PER_KG : weight / LB_PER_KG;
  return Math.round((Math.round(converted / step) * step) * 100) / 100;
}
