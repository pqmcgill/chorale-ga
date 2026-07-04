import type { Chorale } from '../core/types';

export const VOICE_COLORS = ['#e4572e', '#f3a712', '#76b041', '#17bebb'] as const;

const LO = 38;
const HI = 81;

export interface NoteRect {
  x: number;
  y: number;
  w: number;
  h: number;
  voice: number;
  midi: number;
}

export function noteRects(c: Chorale, width: number, height: number): NoteRect[] {
  const totalSlots = c.voices[0].length;
  const slotW = width / totalSlots;
  const rowH = height / (HI - LO + 1);
  const out: NoteRect[] = [];
  for (let v = 0; v < 4; v++) {
    let start = -1;
    let midi = -1;
    const flush = (end: number) => {
      if (start >= 0 && midi >= 0) {
        out.push({
          x: start * slotW,
          y: (HI - midi) * rowH,
          w: (end - start) * slotW,
          h: rowH,
          voice: v,
          midi,
        });
      }
      start = -1;
      midi = -1;
    };
    for (let s = 0; s < totalSlots; s++) {
      const slot = c.voices[v][s];
      if (slot.kind === 'onset') {
        flush(s);
        start = s;
        midi = slot.midi;
      } else if (slot.kind === 'rest') {
        flush(s);
      }
    }
    flush(totalSlots);
  }
  return out;
}

export function drawPianoRoll(canvas: HTMLCanvasElement, c: Chorale | null): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  if (!c) return;
  // beat gridlines
  ctx.strokeStyle = '#262b33';
  const totalSlots = c.voices[0].length;
  for (let s = 0; s <= totalSlots; s += c.slotsPerBeat) {
    const x = (s / totalSlots) * canvas.width;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, canvas.height);
    ctx.stroke();
  }
  for (const r of noteRects(c, canvas.width, canvas.height)) {
    ctx.fillStyle = VOICE_COLORS[r.voice];
    ctx.fillRect(r.x + 1, r.y, Math.max(2, r.w - 2), Math.max(2, r.h - 1));
  }
}
