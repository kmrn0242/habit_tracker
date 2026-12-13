// Saves and loads habits in localStorage, and turns habits into a JSON file and back.

export const STORAGE_KEY = 'habit-tracker:v1';
export const MAX_IMPORT_BYTES = 1000000;

const COLORS = ['blue', 'green', 'orange', 'pink', 'purple', 'teal'];
const DATE_KEY = /^\d{4}-\d{2}-\d{2}$/;

function defaultStore() {
  try {
    return globalThis.localStorage;
  } catch {
    return null; // some browsers throw just for looking at blocked storage
  }
}

function isValidHabit(h) {
  return (
    h &&
    typeof h.id === 'string' &&
    typeof h.name === 'string' &&
    h.name.trim() !== '' &&
    Array.isArray(h.doneDates)
  );
}

function normalize(h) {
  return {
    id: h.id,
    name: h.name.trim().slice(0, 60),
    goal: typeof h.goal === 'string' ? h.goal.trim().slice(0, 80) : '',
    color: COLORS.includes(h.color) ? h.color : 'blue',
    createdAt: typeof h.createdAt === 'string' ? h.createdAt : '',
    doneDates: [...new Set(h.doneDates.filter((d) => typeof d === 'string' && DATE_KEY.test(d)))].sort(),
  };
}

export function loadHabits(store = defaultStore()) {
  try {
    const raw = store.getItem(STORAGE_KEY);
    if (!raw) return [];
    const data = JSON.parse(raw);
    if (!data || !Array.isArray(data.habits)) return [];
    return data.habits.filter(isValidHabit).map(normalize);
  } catch {
    return [];
  }
}

export function saveHabits(habits, store = defaultStore()) {
  try {
    store.setItem(STORAGE_KEY, JSON.stringify({ version: 1, habits }));
    return true;
  } catch {
    return false;
  }
}

export function exportHabits(habits, exportedAt = new Date().toISOString()) {
  return JSON.stringify({ app: 'habit-tracker', version: 1, exportedAt, habits }, null, 2);
}

// Reads the text of a habits file. Invalid habits and repeated ids are skipped.
export function parseHabitsFile(text) {
  if (typeof text !== 'string' || text.length > MAX_IMPORT_BYTES) {
    return { ok: false, error: 'That file is too big to be a habits file.' };
  }
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    return { ok: false, error: 'That file is not a valid habits file.' };
  }
  const list = Array.isArray(data) ? data : data?.habits;
  if (!Array.isArray(list)) return { ok: false, error: 'That file has no habits in it.' };
  const seen = new Set();
  const habits = [];
  for (const item of list) {
    if (!isValidHabit(item) || seen.has(item.id)) continue;
    seen.add(item.id);
    habits.push(normalize(item));
  }
  if (habits.length === 0) return { ok: false, error: 'That file has no habits in it.' };
  return { ok: true, habits };
}

export function newId() {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}
