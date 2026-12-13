import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadHabits, saveHabits, exportHabits, parseHabitsFile, STORAGE_KEY, MAX_IMPORT_BYTES } from '../src/storage.js';

function fakeStore(initial = {}) {
  const data = { ...initial };
  return {
    getItem: (k) => (k in data ? data[k] : null),
    setItem: (k, v) => { data[k] = String(v); },
    data,
  };
}

const habit = { id: '1', name: 'Read', goal: '20 min', color: 'green', createdAt: '2026-12-01', doneDates: ['2026-12-02'] };

test('saves and loads habits', () => {
  const store = fakeStore();
  assert.equal(saveHabits([habit], store), true);
  assert.deepEqual(loadHabits(store), [habit]);
});

test('empty store gives an empty list', () => {
  assert.deepEqual(loadHabits(fakeStore()), []);
});

test('broken JSON gives an empty list instead of crashing', () => {
  assert.deepEqual(loadHabits(fakeStore({ [STORAGE_KEY]: '{oops' })), []);
});

test('invalid entries are dropped and missing fields get defaults', () => {
  const raw = JSON.stringify({ habits: [{ id: '2', name: 'Run', doneDates: ['2026-12-03', '2026-12-02', '2026-12-02', 'nope', 7] }, { id: 3 }, null] });
  const [h, ...rest] = loadHabits(fakeStore({ [STORAGE_KEY]: raw }));
  assert.equal(rest.length, 0);
  assert.deepEqual(h, { id: '2', name: 'Run', goal: '', color: 'blue', createdAt: '', doneDates: ['2026-12-02', '2026-12-03'] });
});

test('save returns false when storage refuses', () => {
  const store = { getItem: () => null, setItem: () => { throw new Error('full'); } };
  assert.equal(saveHabits([habit], store), false);
});

test('an unknown color becomes blue and long text is cut', () => {
  const raw = JSON.stringify({ habits: [{ id: '5', name: 'x'.repeat(100), goal: 'y'.repeat(200), color: 'hotpink', doneDates: [] }] });
  const [h] = loadHabits(fakeStore({ [STORAGE_KEY]: raw }));
  assert.equal(h.color, 'blue');
  assert.equal(h.name.length, 60);
  assert.equal(h.goal.length, 80);
});

test('export then import gives the same habits', () => {
  const text = exportHabits([habit], '2026-12-14T10:00:00.000Z');
  assert.equal(JSON.parse(text).exportedAt, '2026-12-14T10:00:00.000Z');
  assert.deepEqual(parseHabitsFile(text), { ok: true, habits: [habit] });
});

test('import accepts a plain list of habits too', () => {
  assert.deepEqual(parseHabitsFile(JSON.stringify([habit])), { ok: true, habits: [habit] });
});

test('import skips invalid habits and repeated ids', () => {
  const text = JSON.stringify({ habits: [habit, { ...habit, name: 'Copy' }, { id: 9 }, 'text', null] });
  const result = parseHabitsFile(text);
  assert.equal(result.ok, true);
  assert.deepEqual(result.habits, [habit]);
});

test('import rejects files that are not habit files', () => {
  for (const bad of ['', '{oops', '42', '{"habits": 5}', '{"habits": []}', '[{"id": 1}]', null, undefined]) {
    assert.equal(parseHabitsFile(bad).ok, false, `should reject ${String(bad)}`);
  }
  assert.equal(parseHabitsFile('x'.repeat(MAX_IMPORT_BYTES + 1)).ok, false);
});

test('blocked browser storage gives an empty list and a failed save, without crashing', () => {
  Object.defineProperty(globalThis, 'localStorage', { get() { throw new Error('blocked'); }, configurable: true });
  try {
    assert.deepEqual(loadHabits(), []);
    assert.equal(saveHabits([habit]), false);
  } finally {
    delete globalThis.localStorage;
  }
});
