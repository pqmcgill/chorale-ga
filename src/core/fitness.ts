import type { Chorale } from './types';
import { sliceChorale } from './slicer';
import { annotateSlices } from './annotate';
import { RULES } from './rules';
import type { Violation } from './rules/types';

export interface Evaluation {
  score: number; // lower is better
  violations: Violation[];
  byRule: Record<string, number>; // weighted contribution per rule id
}

export function evaluate(c: Chorale, weights: Record<string, number>): Evaluation {
  const slices = sliceChorale(c);
  const anns = annotateSlices(slices, c.key);
  const input = { slices, anns, key: c.key };
  const violations: Violation[] = [];
  const byRule: Record<string, number> = {};
  let score = 0;
  for (const rule of RULES) {
    const w = weights[rule.id] ?? rule.defaultWeight;
    if (w === 0) {
      byRule[rule.id] = 0;
      continue;
    }
    const vs = rule.fn(input);
    const contribution = w * vs.reduce((sum, v) => sum + v.amount, 0);
    byRule[rule.id] = contribution;
    score += contribution;
    violations.push(...vs);
  }
  return { score, violations, byRule };
}
