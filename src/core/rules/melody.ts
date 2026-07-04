import type { RuleFn, Violation } from './types';

export const sopranoDullness: RuleFn = ({ slices }) => {
  const out: Violation[] = [];
  const sop = slices.map((s) => s.midi[0]).filter((m) => m >= 0);
  for (let i = 1; i < slices.length; i++) {
    if (slices[i].moved[0] && slices[i].midi[0] >= 0 && slices[i].midi[0] === slices[i - 1].midi[0]) {
      out.push({ rule: 'sopranoDullness', slice: i, voices: [0], amount: 0.5, note: 'soprano repeats its note' });
    }
  }
  if (sop.length > 1) {
    const range = Math.max(...sop) - Math.min(...sop);
    if (range < 7) {
      out.push({ rule: 'sopranoDullness', slice: 0, voices: [0], amount: (7 - range) * 0.3, note: `soprano range is narrow (${range} semitones)` });
    }
  }
  return out;
};

export const sopranoShape: RuleFn = ({ slices }) => {
  const out: Violation[] = [];
  for (let i = 1; i < slices.length; i++) {
    const a = slices[i - 1].midi[0];
    const b = slices[i].midi[0];
    if (a < 0 || b < 0) continue;
    const d = Math.abs(b - a);
    if (d >= 1 && d <= 2) {
      out.push({ rule: 'sopranoShape', slice: i, voices: [0], amount: -0.1, note: 'stepwise soprano motion' });
    }
  }
  const sop = slices.map((s) => s.midi[0]).filter((m) => m >= 0);
  if (sop.length > 0) {
    const max = Math.max(...sop);
    const peaks = sop.filter((m) => m === max).length;
    if (peaks > 1) {
      out.push({ rule: 'sopranoShape', slice: 0, voices: [0], amount: 0.5 * (peaks - 1), note: 'melodic climax is repeated' });
    }
  }
  return out;
};
