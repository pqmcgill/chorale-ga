import { expect, test } from 'bun:test';
import { groupedRules } from '../src/ui/weightControls';
import { RULES } from '../src/core/rules';

test('groupedRules buckets every rule exactly once, groups in order', () => {
  const groups = groupedRules(RULES);
  expect([...groups.keys()]).toEqual(['voiceLeading', 'harmony', 'form', 'melody']);
  const total = [...groups.values()].reduce((n, arr) => n + arr.length, 0);
  expect(total).toBe(RULES.length);
});
