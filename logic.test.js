import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  addDays, toKey, validateHabitInput, createHabit, updateHabit, removeHabit, insertHabit,
  toggleDone, mergeHabits, isDone, validateGoal, parseGoal, formatGoal, currentStreak, bestStreak, weekSummary, todayProgress, weekTotals,
} from '../src/logic.js';

const TODAY = '2026-12-09';
const make = (id, doneDates = []) => ({ ...createHabit({ name: id, goal: '', color: 'blue' }, id, TODAY), doneDates });

test('addDays crosses month and year ends', () => {
  assert.equal(addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(addDays('2026-03-01', -1), '2026-02-28');
  assert.equal(addDays('2024-03-01', -1), '2024-02-29');
});

test('toKey pads month and day', () => {
  assert.equal(toKey(new Date(2026, 0, 5)), '2026-01-05');
});

test('validate trims the name and builds the goal text', () => {
  const ok = validateHabitInput({ name: '  Read   books ', amount: '20', unit: 'minutes', color: 'pink' });
  assert.deepEqual(ok, { ok: true, value: { name: 'Read books', goal: '20 minutes', color: 'pink' } });
  assert.equal(validateHabitInput({ name: 'Run', amount: '1', unit: 'hours' }).value.goal, '1 hour');
});

test('validate rejects an empty or too long name', () => {
  assert.deepEqual(validateHabitInput({ name: '   ', amount: '20', unit: 'minutes' }).field, 'name');
  assert.equal(validateHabitInput({ name: 'x'.repeat(61), amount: '20', unit: 'minutes' }).ok, false);
});

test('goal accepts whole numbers with seconds, minutes or hours', () => {
  assert.deepEqual(validateGoal('30', 'seconds'), { ok: true, goal: '30 seconds' });
  assert.deepEqual(validateGoal(' 020 ', 'minutes'), { ok: true, goal: '20 minutes' });
  assert.deepEqual(validateGoal('2', 'hours'), { ok: true, goal: '2 hours' });
  assert.deepEqual(validateGoal('1440', 'minutes'), { ok: true, goal: '1440 minutes' });
});

test('goal rejects anything that is not a whole number', () => {
  for (const bad of ['', '  ', 'abc', 'twenty', '1.5', '-5', '2e3', '20 min', '0x10', '१२']) {
    assert.equal(validateGoal(bad, 'minutes').ok, false, `should reject "${bad}"`);
  }
  assert.equal(validateHabitInput({ name: 'Read', amount: 'lots', unit: 'minutes' }).field, 'goal');
  assert.equal(validateHabitInput({ name: 'Read', unit: 'minutes' }).ok, false);
});

test('goal rejects zero, a bad unit, and more than 24 hours', () => {
  assert.equal(validateGoal('0', 'minutes').ok, false);
  assert.equal(validateGoal('20', 'days').ok, false);
  assert.equal(validateGoal('20', undefined).ok, false);
  assert.equal(validateGoal('25', 'hours').ok, false);
  assert.equal(validateGoal('1441', 'minutes').ok, false);
  assert.equal(validateGoal('86401', 'seconds').ok, false);
  assert.equal(validateGoal('24', 'hours').ok, true);
});

test('parseGoal turns saved text back into amount and unit', () => {
  assert.deepEqual(parseGoal('20 minutes'), { amount: 20, unit: 'minutes' });
  assert.deepEqual(parseGoal('1 hour'), { amount: 1, unit: 'hours' });
  assert.deepEqual(parseGoal('1 second'), { amount: 1, unit: 'seconds' });
  assert.equal(parseGoal('read a lot'), null);
  assert.equal(parseGoal(''), null);
  assert.equal(parseGoal(undefined), null);
  assert.equal(formatGoal(1, 'minutes'), '1 minute');
});

test('validate falls back to the first color for an unknown color', () => {
  assert.equal(validateHabitInput({ name: 'a', amount: '5', unit: 'minutes', color: 'nope' }).value.color, 'blue');
});

test('create, update, remove and insert do not mutate the input', () => {
  const a = make('a');
  const list = Object.freeze([a]);
  const edited = updateHabit(list, 'a', { name: 'New', goal: 'g', color: 'teal' });
  assert.equal(edited[0].name, 'New');
  assert.equal(list[0].name, 'a');
  assert.deepEqual(removeHabit(list, 'a'), []);
  const b = make('b');
  assert.deepEqual(insertHabit([a], b, 0).map((h) => h.id), ['b', 'a']);
  assert.deepEqual(insertHabit([a], b, 99).map((h) => h.id), ['a', 'b']);
});

test('toggleDone marks and unmarks a day, keeping dates sorted', () => {
  let list = [make('a', ['2026-12-08'])];
  list = toggleDone(list, 'a', TODAY);
  assert.deepEqual(list[0].doneDates, ['2026-12-08', TODAY]);
  assert.equal(isDone(list[0], TODAY), true);
  list = toggleDone(list, 'a', TODAY);
  assert.deepEqual(list[0].doneDates, ['2026-12-08']);
});

test('current streak counts days in a row ending today', () => {
  assert.equal(currentStreak(make('a', ['2026-12-07', '2026-12-08', TODAY]), TODAY), 3);
});

test('streak stays alive until the end of today', () => {
  assert.equal(currentStreak(make('a', ['2026-12-07', '2026-12-08']), TODAY), 2);
});

test('streak is zero after a missed day', () => {
  assert.equal(currentStreak(make('a', ['2026-12-06']), TODAY), 0);
  assert.equal(currentStreak(make('a'), TODAY), 0);
});

test('a gap breaks the streak', () => {
  assert.equal(currentStreak(make('a', ['2026-12-05', '2026-12-08', TODAY]), TODAY), 2);
});

test('best streak finds the longest run', () => {
  const h = make('a', ['2026-11-01', '2026-11-02', '2026-11-03', '2026-11-10', '2026-11-11']);
  assert.equal(bestStreak(h), 3);
  assert.equal(bestStreak(make('a')), 0);
});

test('week summary covers the last 7 days, oldest first', () => {
  const s = weekSummary(make('a', ['2026-12-03', '2026-12-09', '2026-11-01']), TODAY);
  assert.equal(s.days.length, 7);
  assert.equal(s.days[0].key, '2026-12-03');
  assert.equal(s.days[6].key, TODAY);
  assert.equal(s.days[6].isToday, true);
  assert.equal(s.done, 2); // 2026-11-01 is outside the window
});

test('today progress and week totals', () => {
  const list = [make('a', [TODAY]), make('b', ['2026-12-08']), make('c')];
  assert.deepEqual(todayProgress(list, TODAY), { done: 1, total: 3 });
  assert.deepEqual(weekTotals(list, TODAY), { done: 2, total: 21 });
});

test('mergeHabits replaces habits with the same id and adds new ones at the end', () => {
  const a = make('a', ['2026-12-01']);
  const b = make('b');
  const newA = { ...a, name: 'A from file', doneDates: ['2026-12-02'] };
  const c = make('c');
  const merged = mergeHabits(Object.freeze([a, b]), [c, newA]);
  assert.deepEqual(merged.map((h) => h.id), ['a', 'b', 'c']);
  assert.equal(merged[0].name, 'A from file');
  assert.equal(merged[1], b);
});
