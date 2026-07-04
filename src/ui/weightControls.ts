import type { RuleDef } from '../core/rules';

export function groupedRules(rules: RuleDef[]): Map<string, RuleDef[]> {
  const groups = new Map<string, RuleDef[]>();
  for (const r of rules) {
    if (!groups.has(r.group)) groups.set(r.group, []);
    groups.get(r.group)!.push(r);
  }
  return groups;
}

const GROUP_LABELS: Record<string, string> = {
  voiceLeading: 'Voice leading',
  harmony: 'Harmony',
  form: 'Form',
  melody: 'Melody',
};

export function initWeightControls(
  root: HTMLElement,
  rules: RuleDef[],
  initial: Record<string, number>,
  onChange: (w: Record<string, number>) => void,
): void {
  const weights = { ...initial };
  root.textContent = '';
  for (const [group, defs] of groupedRules(rules)) {
    const h = document.createElement('h3');
    h.textContent = GROUP_LABELS[group] ?? group;
    root.appendChild(h);
    for (const def of defs) {
      const row = document.createElement('div');
      row.className = 'weight-row';
      const label = document.createElement('span');
      label.textContent = def.label;
      const slider = document.createElement('input');
      slider.type = 'range';
      slider.min = '0';
      slider.max = String(def.maxWeight);
      slider.step = '0.5';
      slider.value = String(weights[def.id]);
      slider.setAttribute('aria-label', def.label);
      const readout = document.createElement('span');
      readout.textContent = String(weights[def.id]);
      slider.oninput = () => {
        weights[def.id] = Number(slider.value);
        readout.textContent = slider.value;
        onChange({ ...weights });
      };
      row.append(label, slider, readout);
      root.appendChild(row);
    }
  }
}
