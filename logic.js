// Habit rules. Pure functions: no page, no storage. Dates are local "YYYY-MM-DD" strings.

export const NAME_MAX = 60;
export const GOAL_UNITS = ['seconds', 'minutes', 'hours'];
const UNIT_SECONDS = { seconds: 1, minutes: 60, hours: 3600 };
const DAY_SECONDS = 86400;
export const COLORS = ['blue', 'green', 'orange', 'pink', 'purple', 'teal'];

const pad = (n) => String(n).padStart(2, '0');

export function toKey(date = new Date()) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function fromKey(key) {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function addDays(key, n) {
  const d = fromKey(key);
  d.setDate(d.getDate() + n);
  return toKey(d);
}

export function formatGoal(amount, unit) {
  return `${amount} ${amount === 1 ? unit.slice(0, -1) : unit}`;
}

// A goal is a whole number plus a time unit, for example 20 minutes. Nothing else is accepted.
export function validateGoal(amount, unit) {
  const text = String(amount ?? '').trim();
  if (!/^\d+$/.test(text)) return { ok: false, error: 'Enter your goal as a whole number, like 20.' };
  if (!GOAL_UNITS.includes(unit)) return { ok: false, error: 'Choose seconds, minutes or hours.' };
  const n = Number(text);
  if (n < 1) return { ok: false, error: 'The goal must be at least 1.' };
  if (n * UNIT_SECONDS[unit] > DAY_SECONDS) return { ok: false, error: 'A daily goal cannot be longer than 24 hours.' };
  return { ok: true, goal: formatGoal(n, unit) };
}

// Turns a saved goal like "20 minutes" back into { amount, unit }. Returns null if it is not valid.
export function parseGoal(text) {
  const match = /^(\d+) (second|minute|hour)s?$/.exec(String(text ?? '').trim());
  if (!match) return null;
  const unit = `${match[2]}s`;
  return validateGoal(match[1], unit).ok ? { amount: Number(match[1]), unit } : null;
}

export function validateHabitInput({ name, amount, unit, color } = {}) {
  const cleanName = String(name ?? '').trim().replace(/\s+/g, ' ');
  if (!cleanName) return { ok: false, field: 'name', error: 'Give your habit a name.' };
  if (cleanName.length > NAME_MAX) return { ok: false, field: 'name', error: `Keep the name under ${NAME_MAX} characters.` };
  const goal = validateGoal(amount, unit);
  if (!goal.ok) return { ok: false, field: 'goal', error: goal.error };
  return {
    ok: true,
    value: { name: cleanName, goal: goal.goal, color: COLORS.includes(color) ? color : COLORS[0] },
  };
}

export function createHabit(value, id, todayKey) {
  return { id, name: value.name, goal: value.goal, color: value.color, createdAt: todayKey, doneDates: [] };
}

export function updateHabit(habits, id, value) {
  return habits.map((h) => (h.id === id ? { ...h, name: value.name, goal: value.goal, color: value.color } : h));
}

export function removeHabit(habits, id) {
  return habits.filter((h) => h.id !== id);
}

// Imported habits replace habits with the same id and are added at the end if they are new.
export function mergeHabits(current, incoming) {
  const byId = new Map(incoming.map((h) => [h.id, h]));
  const merged = current.map((h) => byId.get(h.id) ?? h);
  const known = new Set(current.map((h) => h.id));
  return [...merged, ...incoming.filter((h) => !known.has(h.id))];
}

export function insertHabit(habits, habit, index) {
  const copy = habits.slice();
  copy.splice(Math.min(Math.max(index, 0), copy.length), 0, habit);
  return copy;
}

export function isDone(habit, key) {
  return habit.doneDates.includes(key);
}

export function toggleDone(habits, id, key) {
  return habits.map((h) => {
    if (h.id !== id) return h;
    const doneDates = isDone(h, key)
      ? h.doneDates.filter((d) => d !== key)
      : [...h.doneDates, key].sort();
    return { ...h, doneDates };
  });
}

// A streak stays alive until the end of today, so if today is not done yet, count back from yesterday.
export function currentStreak(habit, today) {
  let key = isDone(habit, today) ? today : addDays(today, -1);
  let count = 0;
  while (isDone(habit, key)) {
    count += 1;
    key = addDays(key, -1);
  }
  return count;
}

export function bestStreak(habit) {
  const dates = [...new Set(habit.doneDates)].sort();
  let best = 0;
  let run = 0;
  let prev = null;
  for (const d of dates) {
    run = prev && addDays(prev, 1) === d ? run + 1 : 1;
    best = Math.max(best, run);
    prev = d;
  }
  return best;
}

export function weekSummary(habit, today) {
  const days = [];
  for (let i = 6; i >= 0; i -= 1) {
    const key = addDays(today, -i);
    days.push({ key, done: isDone(habit, key), isToday: i === 0 });
  }
  return { days, done: days.filter((d) => d.done).length, total: 7 };
}

export function todayProgress(habits, today) {
  return { done: habits.filter((h) => isDone(h, today)).length, total: habits.length };
}

export function weekTotals(habits, today) {
  let done = 0;
  for (const h of habits) done += weekSummary(h, today).done;
  return { done, total: habits.length * 7 };
}
