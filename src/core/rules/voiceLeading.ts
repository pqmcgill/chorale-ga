import { VOICE_NAMES } from '../types';
import { ic, isPerfectClass, leadingTonePc, pc } from '../theory';
import type { RuleFn, Violation } from './types';

const PAIRS: [number, number][] = [
  [0, 1], [0, 2], [0, 3], [1, 2], [1, 3], [2, 3],
];
const ADJACENT: [number, number][] = [[0, 1], [1, 2], [2, 3]];

const sounding = (m: number) => m >= 0;

export const parallelPerfects: RuleFn = ({ slices }) => {
  const out: Violation[] = [];
  for (let i = 1; i < slices.length; i++) {
    const prev = slices[i - 1];
    const cur = slices[i];
    for (const [a, b] of PAIRS) {
      if (![prev.midi[a], prev.midi[b], cur.midi[a], cur.midi[b]].every(sounding)) continue;
      const p1 = isPerfectClass(prev.midi[a], prev.midi[b]);
      const p2 = isPerfectClass(cur.midi[a], cur.midi[b]);
      const bothMoved = cur.midi[a] !== prev.midi[a] && cur.midi[b] !== prev.midi[b];
      if (p1 && p2 && p1 === p2 && bothMoved) {
        out.push({
          rule: 'parallelPerfects', slice: i, voices: [a, b], amount: 1,
          note: `parallel ${p1} between ${VOICE_NAMES[a]} and ${VOICE_NAMES[b]}`,
        });
      }
    }
  }
  return out;
};

export const hiddenPerfects: RuleFn = ({ slices }) => {
  const out: Violation[] = [];
  for (let i = 1; i < slices.length; i++) {
    const prev = slices[i - 1];
    const cur = slices[i];
    if (![prev.midi[0], prev.midi[3], cur.midi[0], cur.midi[3]].every(sounding)) continue;
    const dS = cur.midi[0] - prev.midi[0];
    const dB = cur.midi[3] - prev.midi[3];
    const p2 = isPerfectClass(cur.midi[0], cur.midi[3]);
    const p1 = isPerfectClass(prev.midi[0], prev.midi[3]);
    const similar = dS !== 0 && dB !== 0 && Math.sign(dS) === Math.sign(dB);
    if (p2 && similar && Math.abs(dS) > 2 && p1 !== p2) {
      out.push({
        rule: 'hiddenPerfects', slice: i, voices: [0, 3], amount: 1,
        note: `hidden ${p2} in outer voices with soprano leap`,
      });
    }
  }
  return out;
};

export const voiceCrossing: RuleFn = ({ slices }) => {
  const out: Violation[] = [];
  slices.forEach((sl, i) => {
    for (const [hi, lo] of ADJACENT) {
      if (!sounding(sl.midi[hi]) || !sounding(sl.midi[lo])) continue;
      if (sl.midi[hi] < sl.midi[lo]) {
        out.push({
          rule: 'voiceCrossing', slice: i, voices: [hi, lo], amount: 1,
          note: `${VOICE_NAMES[hi]} below ${VOICE_NAMES[lo]}`,
        });
      }
    }
  });
  return out;
};

export const voiceOverlap: RuleFn = ({ slices }) => {
  const out: Violation[] = [];
  for (let i = 1; i < slices.length; i++) {
    const prev = slices[i - 1];
    const cur = slices[i];
    for (const [hi, lo] of ADJACENT) {
      if (![prev.midi[hi], prev.midi[lo], cur.midi[hi], cur.midi[lo]].every(sounding)) continue;
      if (cur.moved[lo] && cur.midi[lo] > prev.midi[hi]) {
        out.push({
          rule: 'voiceOverlap', slice: i, voices: [lo], amount: 1,
          note: `${VOICE_NAMES[lo]} overlaps above previous ${VOICE_NAMES[hi]}`,
        });
      }
      if (cur.moved[hi] && cur.midi[hi] < prev.midi[lo]) {
        out.push({
          rule: 'voiceOverlap', slice: i, voices: [hi], amount: 1,
          note: `${VOICE_NAMES[hi]} overlaps below previous ${VOICE_NAMES[lo]}`,
        });
      }
    }
  }
  return out;
};

export const spacing: RuleFn = ({ slices }) => {
  const out: Violation[] = [];
  slices.forEach((sl, i) => {
    for (const [hi, lo] of [[0, 1], [1, 2]] as const) {
      if (!sounding(sl.midi[hi]) || !sounding(sl.midi[lo])) continue;
      if (sl.midi[hi] - sl.midi[lo] > 12) {
        out.push({
          rule: 'spacing', slice: i, voices: [hi, lo], amount: 1,
          note: `${VOICE_NAMES[hi]}-${VOICE_NAMES[lo]} wider than an octave`,
        });
      }
    }
  });
  return out;
};

export const melodicLeaps: RuleFn = ({ slices }) => {
  const out: Violation[] = [];
  for (let v = 0; v < 4; v++) {
    for (let i = 1; i < slices.length; i++) {
      const a = slices[i - 1].midi[v];
      const b = slices[i].midi[v];
      if (!sounding(a) || !sounding(b) || !slices[i].moved[v]) continue;
      const d = Math.abs(b - a);
      if (d > 12) {
        out.push({ rule: 'melodicLeaps', slice: i, voices: [v], amount: 2, note: `${VOICE_NAMES[v]} leaps beyond an octave` });
      } else if (d > 9 && d !== 12) {
        out.push({ rule: 'melodicLeaps', slice: i, voices: [v], amount: 1, note: `${VOICE_NAMES[v]} leaps a seventh` });
      }
      if (i >= 2) {
        const p = slices[i - 2].midi[v];
        if (!sounding(p)) continue;
        const leap = a - p;
        const next = b - a;
        if (Math.abs(leap) >= 5 && Math.abs(next) > 0 && Math.abs(next) <= 2 && Math.sign(next) === -Math.sign(leap)) {
          out.push({ rule: 'melodicLeaps', slice: i, voices: [v], amount: -0.5, note: `${VOICE_NAMES[v]} leap recovered by step` });
        }
      }
    }
  }
  return out;
};

const SEVENTH_OFFSET: Record<string, number> = {
  dom7: 10, min7: 10, halfdim7: 10, maj7: 11, dim7: 9,
};

export const tendencyResolution: RuleFn = ({ slices, anns, key }) => {
  const out: Violation[] = [];
  const lt = leadingTonePc(key);
  for (let i = 1; i < slices.length; i++) {
    const prevAnn = anns[i - 1];
    const curAnn = anns[i];
    if (!prevAnn || prevAnn.nonharmonic || curAnn.nonharmonic) continue;
    if (!(prevAnn.degree === 5 || prevAnn.degree === 7) || curAnn.degree !== 1) continue;
    for (let v = 0; v < 4; v++) {
      const a = slices[i - 1].midi[v];
      const b = slices[i].midi[v];
      if (!sounding(a) || !sounding(b)) continue;
      if (pc(a) === lt && b - a !== 1) {
        out.push({ rule: 'tendencyResolution', slice: i, voices: [v], amount: 1, note: `leading tone in ${VOICE_NAMES[v]} does not resolve up` });
      }
      const off = prevAnn.quality ? SEVENTH_OFFSET[prevAnn.quality] : undefined;
      if (off !== undefined && prevAnn.root !== null && pc(a) === ic(prevAnn.root + off)) {
        const d = b - a;
        if (!(d <= -1 && d >= -2)) {
          out.push({ rule: 'tendencyResolution', slice: i, voices: [v], amount: 1, note: `chordal seventh in ${VOICE_NAMES[v]} does not resolve down` });
        }
      }
    }
  }
  return out;
};
