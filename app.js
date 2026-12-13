// Connects the logic, storage and motion modules to the page.

import {
  COLORS, toKey, fromKey, validateHabitInput, createHabit, updateHabit, removeHabit, insertHabit,
  toggleDone, isDone, parseGoal, mergeHabits, currentStreak, bestStreak, weekSummary, todayProgress, weekTotals,
} from './logic.js';
import { loadHabits, saveHabits, newId, exportHabits, parseHabitsFile } from './storage.js';
import { animateSpring, prefersReducedMotion } from './motion.js';
import { createSheet } from './sheet.js';

const $ = (selector, root = document) => root.querySelector(selector);

const state = {
  habits: loadHabits(),
  tab: 'today',
  today: toKey(),
  editingId: null,
};

const view = $('#view');
const root = document.documentElement;

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  return node;
}

const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

function commit(next) {
  state.habits = next;
  saveHabits(next);
}

function buzz() {
  navigator.vibrate?.(8);
}

const FLAME =
  '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.5c.5 3-1.8 4.6-3.2 6.7C7.700 10.800 7 12.400 7 14a5 5 0 0 0 10 0c0-2.200-1-4-2.200-5.300-.3 1.400-1 2.300-1.900 2.700.6-3.200-.1-6.500-1.900-8.900z"/></svg>';

let mounted = null;
let refs = {};
const ring = { p: 0, ctl: null };
const pops = new WeakMap();

function mountToday() {
  mounted = 'today';
  view.innerHTML = `
    <p class="eyebrow" id="date"></p>
    <h1>Today</h1>
    <section class="summary" id="summary" aria-live="polite">
      <div class="ring-wrap">
        <svg class="ring" viewBox="0 0 64 64" aria-hidden="true"><circle class="ring-bg" cx="32" cy="32" r="26"/><circle class="ring-fg" cx="32" cy="32" r="26"/></svg>
        <span class="ring-label" id="ring-label"></span>
      </div>
      <div><p class="summary-title" id="summary-title"></p><p class="summary-sub" id="summary-sub"></p></div>
    </section>
    <ul class="list" id="list"></ul>
    <section class="empty" id="empty">
      <svg viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="26"/><path d="M21 33l8 8 15-17"/></svg>
      <h2>Build a good habit</h2>
      <p>Add something small, like reading or a short walk, and check it off each day.</p>
      <button type="button" class="primary" data-add>Add your first habit</button>
    </section>
    <section class="backup" aria-label="Your data">
      <p>Your habits are saved on this device. Keep a copy as a file, or load one.</p>
      <div><button type="button" id="export-btn">Export</button><button type="button" id="import-btn">Import</button></div>
    </section>`;
  refs = {
    date: $('#date'), summary: $('#summary'), list: $('#list'), empty: $('#empty'),
    ringFg: $('.ring-fg'), ringLabel: $('#ring-label'),
    title: $('#summary-title'), sub: $('#summary-sub'),
  };
  refs.ringFg.style.strokeDashoffset = String(2 * Math.PI * 26);
  ring.p = 0;
}

function createRow() {
  const li = el('li', 'row');
  li.innerHTML = `
    <button type="button" class="check"><svg class="check-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.500l4.500 4.500L19 7.500"/></svg></button>
    <button type="button" class="row-main"><span class="row-name"></span><span class="row-goal"></span></button>
    <div class="streak">${FLAME}<span class="streak-n"></span></div>`;
  return li;
}

function syncRow(li, habit) {
  const done = isDone(habit, state.today);
  const streak = currentStreak(habit, state.today);
  li.dataset.id = habit.id;
  li.style.setProperty('--c', `var(--${habit.color})`);
  li.classList.toggle('done', done);
  const check = $('.check', li);
  check.setAttribute('aria-pressed', String(done));
  check.setAttribute('aria-label', `${habit.name}${habit.goal ? `, ${habit.goal}` : ''}: ${done ? 'done today' : 'not done today'}`);
  $('.row-name', li).textContent = habit.name;
  $('.row-goal', li).textContent = habit.goal;
  $('.row-main', li).setAttribute('aria-label', `Edit ${habit.name}`);
  const s = $('.streak', li);
  s.classList.toggle('on', streak > 0);
  s.setAttribute('aria-label', `${plural(streak, 'day')} streak`);
  $('.streak-n', li).textContent = String(streak);
}

function setRing(p, animate) {
  const circumference = 2 * Math.PI * 26;
  ring.ctl?.stop();
  const draw = (v) => { ring.p = v; refs.ringFg.style.strokeDashoffset = String(circumference * (1 - v)); };
  if (!animate) { draw(p); return; }
  ring.ctl = animateSpring({ from: ring.p, to: p, dampingRatio: 1, response: 0.5, precision: 0.001, onUpdate: draw });
}

function updateSummary(animate) {
  const { done, total } = todayProgress(state.habits, state.today);
  refs.summary.hidden = total === 0;
  refs.empty.hidden = total !== 0;
  refs.ringLabel.textContent = `${done}/${total}`;
  refs.title.textContent = total === 0 ? '' : done === total ? 'All done today' : `${done} of ${total} done`;
  refs.sub.textContent =
    done === total ? 'Nice work. See you tomorrow.' : done === 0 ? 'A good day starts with one.' : `${total - done} to go`;
  setRing(total ? done / total : 0, animate);
}

function enter(li) {
  const frames = prefersReducedMotion()
    ? [{ opacity: 0 }, { opacity: 1 }]
    : [{ opacity: 0, transform: 'translateY(10px) scale(0.98)' }, { opacity: 1, transform: 'none' }];
  li.animate(frames, { duration: 320, easing: 'cubic-bezier(0.2, 0.9, 0.3, 1)' });
}

function refreshToday({ animateNew = false } = {}) {
  if (mounted !== 'today') mountToday();
  refs.date.textContent = fromKey(state.today).toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' });
  const existing = new Map([...refs.list.children].map((li) => [li.dataset.id, li]));
  state.habits.forEach((habit, i) => {
    let li = existing.get(habit.id);
    const isNew = !li;
    if (isNew) li = createRow();
    syncRow(li, habit);
    const at = refs.list.children[i];
    if (at !== li) refs.list.insertBefore(li, at || null);
    existing.delete(habit.id);
    if (isNew && animateNew) enter(li);
  });
  existing.forEach((li) => li.remove());
  updateSummary(false);
}

function pop(node) {
  pops.get(node)?.stop();
  pops.set(node, animateSpring({
    from: 0.6, to: 1, dampingRatio: 0.5, response: 0.4, precision: 0.001,
    onUpdate: (v) => { node.style.transform = `scale(${v})`; },
  }));
}

function toggle(id) {
  commit(toggleDone(state.habits, id, state.today));
  const habit = state.habits.find((h) => h.id === id);
  const li = refs.list.querySelector(`[data-id="${CSS.escape(id)}"]`);
  if (!habit || !li) return;
  syncRow(li, habit);
  if (isDone(habit, state.today)) pop($('.check-icon', li));
  buzz();
  updateSummary(true);
}

function renderWeek() {
  mounted = 'week';
  const { habits, today } = state;
  const totals = weekTotals(habits, today);
  view.replaceChildren();
  view.append(el('p', 'eyebrow', 'Last 7 days'), el('h1', '', 'This week'));

  if (habits.length === 0) {
    const empty = el('section', 'empty');
    empty.append(el('h2', '', 'Nothing to show yet'), el('p', '', 'Add a habit and your week will appear here.'));
    const btn = el('button', 'primary', 'Add a habit');
    btn.type = 'button';
    btn.dataset.add = '';
    empty.append(btn);
    view.append(empty);
    return;
  }

  const overall = el('section', 'summary block');
  overall.append(
    el('p', 'summary-title', `${totals.done} of ${totals.total} check-ins`),
    el('p', 'summary-sub', totals.done === 0 ? 'Your first check-in starts the week.' : `${Math.round((totals.done / totals.total) * 100)}% of the week so far`),
  );
  const bar = el('div', 'bar');
  const fill = el('i');
  fill.style.transform = 'scaleX(0)';
  bar.append(fill);
  overall.append(bar);
  view.append(overall);
  requestAnimationFrame(() => requestAnimationFrame(() => { fill.style.transform = `scaleX(${totals.done / totals.total})`; }));

  const list = el('ul', 'list');
  for (const habit of habits) {
    const week = weekSummary(habit, today);
    const card = el('li', 'wcard');
    card.style.setProperty('--c', `var(--${habit.color})`);

    const top = el('div', 'wtop');
    const text = el('div', 'wtext');
    text.append(el('span', 'row-name', habit.name), el('span', 'row-goal', habit.goal));
    const count = el('span', 'wcount', String(week.done));
    count.append(el('small', '', '/7'));
    count.setAttribute('aria-label', `${week.done} of 7 days`);
    top.append(text, count);

    const days = el('div', 'days');
    days.setAttribute('role', 'img');
    days.setAttribute('aria-label', week.days.map((d) => `${fromKey(d.key).toLocaleDateString(undefined, { weekday: 'long' })} ${d.done ? 'done' : 'not done'}`).join(', '));
    for (const d of week.days) {
      const day = el('div', 'day');
      day.append(
        el('span', `dl${d.isToday ? ' today' : ''}`, fromKey(d.key).toLocaleDateString(undefined, { weekday: 'narrow' })),
        el('span', `dot${d.done ? ' done' : ''}${d.isToday ? ' today' : ''}`),
      );
      days.append(day);
    }

    const streak = currentStreak(habit, today);
    card.append(top, days, el('p', 'wmeta', `Streak ${plural(streak, 'day')} · Best ${plural(bestStreak(habit), 'day')}`));
    list.append(card);
  }
  view.append(list);
}

const tabs = [...document.querySelectorAll('.tab')];
const thumb = $('.thumb');
let thumbP = 0;
let thumbCtl = null;
let enterCtl = null;

function moveThumb(to, animate) {
  thumbCtl?.stop();
  const draw = (v) => { thumbP = v; thumb.style.transform = `translate3d(${v * 100}%, 0, 0)`; };
  if (!animate) { draw(to); return; }
  thumbCtl = animateSpring({ from: thumbP, to, dampingRatio: 1, response: 0.32, precision: 0.001, onUpdate: draw });
}

function enterAnimation(direction) {
  enterCtl?.stop();
  if (prefersReducedMotion()) {
    view.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 150 });
    return;
  }
  const distance = 28;
  enterCtl = animateSpring({
    from: direction * distance, to: 0, dampingRatio: 1, response: 0.4, precision: 0.01,
    onUpdate: (x) => {
      view.style.transform = x === 0 ? '' : `translate3d(${x}px, 0, 0)`;
      view.style.opacity = String(1 - Math.min(Math.abs(x) / distance, 1) * 0.9);
    },
    onDone: () => { view.style.transform = ''; view.style.opacity = ''; },
  });
}

function setTab(tab) {
  if (tab === state.tab) return;
  const direction = tab === 'week' ? 1 : -1;
  state.tab = tab;
  tabs.forEach((t) => (t.dataset.tab === tab ? t.setAttribute('aria-current', 'page') : t.removeAttribute('aria-current')));
  moveThumb(tab === 'week' ? 1 : 0, true);
  $('#topbar-title').textContent = tab === 'week' ? 'This week' : 'Today';
  window.scrollTo(0, 0);
  render();
  enterAnimation(direction);
}

tabs.forEach((t) => t.addEventListener('click', () => setTab(t.dataset.tab)));

function render() {
  state.today = toKey();
  if (state.tab === 'today') refreshToday();
  else renderWeek();
}

const sheetEl = $('#sheet');
const form = $('#habit-form');
const nameInput = $('#f-name');
const amountInput = $('#f-amount');
const errorEl = $('#f-error');
const deleteBtn = $('#f-delete');
let afterClose = null;

const sheet = createSheet({
  layer: $('#sheet-layer'),
  sheet: sheetEl,
  scrim: $('#scrim'),
  handle: $('#sheet-head'),
  appRoot: $('#app'),
  onClosed: () => {
    render();
    if (afterClose) { const fn = afterClose; afterClose = null; fn(); }
  },
});

const swatches = $('#swatches');
for (const color of COLORS) {
  const label = el('label', 'swatch');
  label.style.setProperty('--c', `var(--${color})`);
  label.innerHTML = `<input type="radio" name="color" value="${color}" aria-label="${color}"><i></i>`;
  swatches.append(label);
}
const setColor = (color) => {
  const input = swatches.querySelector(`input[value="${color}"]`);
  if (input) input.checked = true;
};

function openEditor(id = null, from = null) {
  const habit = id ? state.habits.find((h) => h.id === id) : null;
  state.editingId = habit ? habit.id : null;
  $('#sheet-title').textContent = habit ? 'Edit habit' : 'New habit';
  nameInput.value = habit?.name ?? '';
  const goal = parseGoal(habit?.goal);
  amountInput.value = goal ? String(goal.amount) : '';
  form.elements.unit.value = goal ? goal.unit : 'minutes';
  nameInput.removeAttribute('aria-invalid');
  amountInput.removeAttribute('aria-invalid');
  errorEl.textContent = '';
  setColor(habit?.color ?? COLORS[state.habits.length % COLORS.length]);
  deleteBtn.hidden = !habit;
  sheet.open({ from, focusSelector: habit ? null : '#f-name' });
}

form.addEventListener('submit', (event) => {
  event.preventDefault();
  const result = validateHabitInput({
    name: nameInput.value,
    amount: amountInput.value,
    unit: form.elements.unit.value,
    color: form.elements.color.value,
  });
  if (!result.ok) {
    const field = result.field === 'goal' ? amountInput : nameInput;
    errorEl.textContent = result.error;
    field.setAttribute('aria-invalid', 'true');
    field.focus();
    return;
  }
  if (state.editingId) commit(updateHabit(state.habits, state.editingId, result.value));
  else commit([...state.habits, createHabit(result.value, newId(), state.today)]);
  const added = !state.editingId;
  afterClose = added ? () => { refreshToday({ animateNew: false }); } : null;
  sheet.close();
});

function clearError() {
  nameInput.removeAttribute('aria-invalid');
  amountInput.removeAttribute('aria-invalid');
  errorEl.textContent = '';
}
nameInput.addEventListener('input', clearError);
amountInput.addEventListener('input', () => {
  amountInput.value = amountInput.value.replace(/\D/g, '');
  clearError();
});
form.elements.unit.forEach((radio) => radio.addEventListener('change', clearError));

$('#sheet-cancel').addEventListener('click', () => sheet.close());

deleteBtn.addEventListener('click', () => {
  const index = state.habits.findIndex((h) => h.id === state.editingId);
  const habit = state.habits[index];
  if (!habit) return;
  commit(removeHabit(state.habits, habit.id));
  afterClose = () => showToast(`Deleted “${habit.name.length > 24 ? `${habit.name.slice(0, 24)}…` : habit.name}”`, () => {
    commit(insertHabit(state.habits, habit, index));
    render();
  });
  sheet.close();
});

const toast = $('#toast');
let toastTimer = 0;
let toastCtl = null;
let toastAction = null;

function hideToast() {
  clearTimeout(toastTimer);
  toastCtl?.stop();
  toastAction = null;
  toast.hidden = true;
}

function showToast(message, onUndo) {
  hideToast();
  $('#toast-text').textContent = message;
  $('#toast-action').hidden = !onUndo;
  toastAction = onUndo;
  toast.hidden = false;
  toastCtl = animateSpring({
    from: 90, to: 0, dampingRatio: 1, response: 0.4, precision: 0.2,
    onUpdate: (y) => { toast.style.transform = `translate3d(0, ${y}px, 0)`; toast.style.opacity = String(1 - Math.min(y / 90, 1)); },
  });
  toastTimer = setTimeout(hideToast, 6000);
}

$('#toast-action').addEventListener('click', () => {
  const fn = toastAction;
  hideToast();
  fn?.();
});

const importInput = el('input');
importInput.type = 'file';
importInput.accept = '.json,application/json';
importInput.hidden = true;
document.body.append(importInput);

function exportFile() {
  if (state.habits.length === 0) { showToast('Add a habit first, then export.', null); return; }
  const blob = new Blob([exportHabits(state.habits)], { type: 'application/json' });
  const link = el('a');
  link.href = URL.createObjectURL(blob);
  link.download = `habits-${state.today}.json`;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  showToast(`Exported ${plural(state.habits.length, 'habit')}`, null);
}

importInput.addEventListener('change', async () => {
  const file = importInput.files[0];
  importInput.value = '';
  if (!file) return;
  const result = parseHabitsFile(await file.text());
  if (!result.ok) { showToast(result.error, null); return; }
  const previous = state.habits;
  commit(mergeHabits(previous, result.habits));
  render();
  showToast(`Imported ${plural(result.habits.length, 'habit')}`, () => { commit(previous); render(); });
});

view.addEventListener('click', (event) => {
  if (event.target.closest('#export-btn')) { exportFile(); return; }
  if (event.target.closest('#import-btn')) { importInput.click(); return; }
  if (event.target.closest('[data-add]')) { openEditor(null, event.target.closest('[data-add]')); return; }
  const row = event.target.closest('.row');
  if (!row) return;
  if (event.target.closest('.check')) toggle(row.dataset.id);
  else if (event.target.closest('.row-main')) openEditor(row.dataset.id, event.target.closest('.row-main'));
});

$('#add').addEventListener('click', (event) => openEditor(null, event.currentTarget));

document.addEventListener('touchstart', () => {}, { passive: true });

addEventListener('scroll', () => {
  const s = Math.min(Math.max((scrollY - 28) / 24, 0), 1);
  root.style.setProperty('--s', String(s));
}, { passive: true });

function checkNewDay() {
  if (toKey() !== state.today && !sheet.isOpen) render();
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) checkNewDay(); });
addEventListener('focus', checkNewDay);

render();

if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
