import { addDays, formatDate } from './dateUtils';
import { isHabitApplicable } from './frequencyUtils';

export const DAY_LETTERS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
export const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
export const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/** Key used for completion lookups: one entry per habit per day. */
export function completionKey(habitId, dateStr) {
  return `${habitId}|${dateStr}`;
}

/** Map of completionKey -> 'completed' | 'skipped'. */
export function buildStatusMap(completions) {
  const map = new Map();
  completions.forEach(c => map.set(completionKey(c.habit_id, c.date), c.status));
  return map;
}

/** Tap order used everywhere on the board: empty -> done -> skipped -> empty. */
export function nextStatus(current) {
  if (!current) return 'completed';
  if (current === 'completed') return 'skipped';
  return null;
}

/** Replace (or remove, when status is null) one habit's entry for one day. */
export function withStatus(completions, habitId, dateStr, status) {
  const rest = completions.filter(c => !(c.habit_id === habitId && c.date === dateStr));
  return status ? [...rest, { habit_id: habitId, date: dateStr, status }] : rest;
}

/** True when the date is before the day the habit was created. */
export function beforeCreated(habit, dateStr) {
  const created = typeof habit.created_at === 'string' ? habit.created_at.slice(0, 10) : '';
  return created !== '' && dateStr < created;
}

/**
 * How many habits were due, done and skipped on a date. A habit isn't due
 * before it was created, unless it was checked off that day anyway.
 */
export function dayCounts(habits, statusMap, date) {
  const dateStr = formatDate(date);
  let due = 0;
  let done = 0;
  let skipped = 0;
  habits.forEach(h => {
    if (!isHabitApplicable(h, date)) return;
    const s = statusMap.get(completionKey(h.id, dateStr));
    if (!s && beforeCreated(h, dateStr)) return;
    due++;
    if (s === 'completed') done++;
    else if (s === 'skipped') skipped++;
  });
  return { due, done, skipped, left: due - done - skipped };
}

/** Monday of the week containing date, at midnight. */
export function startOfWeekMonday(date) {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return d;
}

/** Whole days from b back to a (a - b), ignoring time of day and DST. */
export function daysBetween(a, b) {
  const ua = Date.UTC(a.getFullYear(), a.getMonth(), a.getDate());
  const ub = Date.UTC(b.getFullYear(), b.getMonth(), b.getDate());
  return Math.round((ua - ub) / 86400000);
}

/**
 * The seven days shown in the Day view's strip. While the selected day is
 * in the last week the strip ends on today; older days sit in the middle.
 */
export function dayStrip(selected, today) {
  const back = daysBetween(today, selected);
  let end = back <= 6 ? today : addDays(selected, 3);
  if (daysBetween(today, end) < 0) end = today;
  const days = [];
  for (let i = 6; i >= 0; i--) days.push(addDays(end, -i));
  return days;
}

/** Calendar cells for a month, Monday first: nulls for leading blanks. */
export function monthCells(year, month) {
  const first = new Date(year, month, 1);
  const cells = [];
  for (let i = 0; i < (first.getDay() + 6) % 7; i++) cells.push(null);
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  for (let n = 1; n <= daysInMonth; n++) cells.push(new Date(year, month, n));
  return cells;
}

/**
 * Heatmap level for the all-habits view: 'none' when nothing was due,
 * 'skipped' when every due habit was skipped, else 0-4 by share done.
 * Skipped habits don't count against the day.
 */
export function heatLevel({ due, done, skipped }) {
  if (due === 0) return 'none';
  if (skipped === due) return 'skipped';
  const r = done / (due - skipped);
  if (r === 0) return 0;
  if (r <= 0.34) return 1;
  if (r <= 0.67) return 2;
  if (r < 1) return 3;
  return 4;
}

/** Totals for the all-habits Progress view over the given dates. */
export function rangeStats(habits, statusMap, dates) {
  let done = 0;
  let due = 0;
  let skipped = 0;
  let perfectDays = 0;
  let skippedDays = 0;
  dates.forEach(date => {
    const c = dayCounts(habits, statusMap, date);
    done += c.done;
    due += c.due;
    skipped += c.skipped;
    if (c.due > 0 && c.skipped === c.due) skippedDays++;
    else if (c.due > 0 && c.done === c.due - c.skipped) perfectDays++;
  });
  const rate = due - skipped > 0 ? Math.round((done / (due - skipped)) * 100) : 0;
  return { checkIns: done, rate, perfectDays, skippedDays };
}

/** Black or white, whichever reads better on the given hex colour. */
export function inkOn(hex) {
  const lin = [1, 3, 5].map(i => {
    const v = parseInt(hex.substr(i, 2), 16) / 255;
    return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  });
  const L = 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2];
  return 1.05 / (L + 0.05) >= (L + 0.05) / 0.05 ? '#FFFFFF' : '#1B1B1B';
}

/** Diagonal stripes in a habit's colour: the "skipped" fill. */
export function hatch(color) {
  return `repeating-linear-gradient(135deg, ${color} 0 2.5px, #FFFFFF 2.5px 6px)`;
}
