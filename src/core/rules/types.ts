import type { Key } from '../types';
import type { Slice } from '../slicer';
import type { Annotation } from '../annotate';

export interface Violation {
  rule: string;
  slice: number;   // index into slices
  voices: number[];
  amount: number;  // penalty units; negative = reward
  note: string;
}

export interface RuleInput {
  slices: Slice[];
  anns: Annotation[];
  key: Key;
}

export type RuleFn = (input: RuleInput) => Violation[];
