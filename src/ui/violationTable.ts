import { RULES, type RuleDef } from '../core/rules';

export function violationRowsHtml(byRule: Record<string, number>, rules: RuleDef[]): string {
  return rules
    .map((r) => ({ rule: r, value: byRule[r.id] ?? 0 }))
    .filter((e) => e.value !== 0)
    .sort((a, b) => Math.abs(b.value) - Math.abs(a.value))
    .map((e) => `<tr><td>${e.rule.label}</td><td>${e.value.toFixed(1)}</td></tr>`)
    .join('');
}

export function renderViolationTable(el: HTMLElement, byRule: Record<string, number>): void {
  el.innerHTML = `<table><thead><tr><th>Rule</th><th>Penalty</th></tr></thead><tbody>${violationRowsHtml(byRule, RULES)}</tbody></table>`;
}
