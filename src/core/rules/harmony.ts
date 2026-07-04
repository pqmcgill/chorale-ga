import { ic, leadingTonePc, pc } from '../theory';
import type { RuleFn, Violation } from './types';

const ALLOWED_NEXT: Record<number, number[]> = {
  1: [1, 2, 3, 4, 5, 6, 7],
  2: [2, 5, 7],
  3: [3, 4, 6],
  4: [4, 1, 2, 5, 7],
  5: [5, 1, 6],
  6: [6, 2, 3, 4, 5],
  7: [7, 1, 5],
};

export const nonharmonicSonority: RuleFn = ({ anns }) =>
  anns.flatMap((a, i): Violation[] =>
    a.nonharmonic
      ? [{ rule: 'nonharmonicSonority', slice: i, voices: [0, 1, 2, 3], amount: 1, note: 'no diatonic chord matches this sonority' }]
      : [],
  );

export const badDoubling: RuleFn = ({ slices, anns, key }) => {
  const out: Violation[] = [];
  const lt = leadingTonePc(key);
  anns.forEach((a, i) => {
    if (a.nonharmonic || a.root === null || a.quality === null) return;
    const pcs = slices[i].midi.filter((m) => m >= 0).map(pc);
    const count = (p: number) => pcs.filter((x) => x === p).length;
    if (count(lt) >= 2) {
      out.push({ rule: 'badDoubling', slice: i, voices: [], amount: 2, note: 'doubled leading tone' });
    }
    const thirdPc = ic(a.root + (a.quality.startsWith('maj') || a.quality === 'dom7' || a.quality === 'aug' ? 4 : 3));
    if (thirdPc !== lt && count(thirdPc) >= 2) {
      out.push({ rule: 'badDoubling', slice: i, voices: [], amount: 0.5, note: 'doubled third' });
    }
  });
  return out;
};

export const incompleteTriad: RuleFn = ({ slices, anns }) => {
  const out: Violation[] = [];
  anns.forEach((a, i) => {
    if (a.nonharmonic || a.root === null || a.quality === null) return;
    const thirdPc = ic(a.root + (a.quality.startsWith('maj') || a.quality === 'dom7' || a.quality === 'aug' ? 4 : 3));
    const fifthPc = ic(a.root + (a.quality === 'dim' || a.quality === 'halfdim7' || a.quality === 'dim7' ? 6 : a.quality === 'aug' ? 8 : 7));
    const pcs = new Set(slices[i].midi.filter((m) => m >= 0).map(pc));
    if (!pcs.has(thirdPc)) {
      out.push({ rule: 'incompleteTriad', slice: i, voices: [], amount: 1, note: 'chord missing its third' });
    }
    if (!pcs.has(fifthPc)) {
      out.push({ rule: 'incompleteTriad', slice: i, voices: [], amount: 0.5, note: 'chord missing its fifth' });
    }
  });
  return out;
};

export const retrogression: RuleFn = ({ anns }) => {
  const out: Violation[] = [];
  for (let i = 1; i < anns.length; i++) {
    const a = anns[i - 1];
    const b = anns[i];
    if (a.degree === null || b.degree === null) continue;
    if (!ALLOWED_NEXT[a.degree].includes(b.degree)) {
      out.push({ rule: 'retrogression', slice: i, voices: [], amount: 1, note: `weak progression ${a.roman} -> ${b.roman}` });
    }
  }
  return out;
};

export const sixFourMisuse: RuleFn = ({ anns }) => {
  const out: Violation[] = [];
  anns.forEach((a, i) => {
    if (a.nonharmonic || a.inversion !== 2 || a.quality === null || a.quality.endsWith('7')) return;
    const next = anns[i + 1];
    const cadential = a.degree === 1 && next !== undefined && next.degree === 5;
    if (!cadential) {
      out.push({ rule: 'sixFourMisuse', slice: i, voices: [3], amount: 1, note: 'second-inversion chord outside cadential 6-4' });
    }
  });
  return out;
};
