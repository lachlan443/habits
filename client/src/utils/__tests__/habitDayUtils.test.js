import { describe, it, expect } from 'vitest';
import {
  nextStatus, withStatus, buildStatusMap, dayCounts, startOfWeekMonday,
  dayStrip, monthCells, heatLevel, rangeStats, daysBetween, inkOn
} from '../habitDayUtils';
import { formatDate } from '../dateUtils';

const daily = { id: 1, frequency_type: 'daily' };
const weekdays = { id: 2, frequency_type: 'custom', frequency_days: ['mon', 'tue', 'wed', 'thu', 'fri'] };
const wed = new Date(2026, 11, 2); // Wednesday 2 Dec 2026
const sat = new Date(2026, 11, 5);

describe('nextStatus', () => {
  it('cycles empty -> done -> skipped -> empty', () => {
    expect(nextStatus(undefined)).toBe('completed');
    expect(nextStatus('completed')).toBe('skipped');
    expect(nextStatus('skipped')).toBe(null);
  });
});

describe('withStatus', () => {
  it('replaces one habit-day and leaves the rest', () => {
    const list = [{ habit_id: 1, date: '2026-12-02', status: 'completed' }, { habit_id: 2, date: '2026-12-02', status: 'completed' }];
    expect(withStatus(list, 1, '2026-12-02', 'skipped')).toEqual([
      { habit_id: 2, date: '2026-12-02', status: 'completed' },
      { habit_id: 1, date: '2026-12-02', status: 'skipped' }
    ]);
    expect(withStatus(list, 1, '2026-12-02', null)).toEqual([{ habit_id: 2, date: '2026-12-02', status: 'completed' }]);
  });
});

describe('dayCounts', () => {
  const map = buildStatusMap([
    { habit_id: 1, date: '2026-12-02', status: 'completed' },
    { habit_id: 2, date: '2026-12-02', status: 'skipped' }
  ]);
  it('counts due, done, skipped and left', () => {
    expect(dayCounts([daily, weekdays], map, wed)).toEqual({ due: 2, done: 1, skipped: 1, left: 0 });
  });
  it("doesn't count a habit as due before it was created", () => {
    const fresh = { id: 3, frequency_type: 'daily', created_at: '2026-12-02 09:00:00' };
    expect(dayCounts([fresh], map, new Date(2026, 11, 1))).toEqual({ due: 0, done: 0, skipped: 0, left: 0 });
    expect(dayCounts([fresh], map, wed)).toEqual({ due: 1, done: 0, skipped: 0, left: 1 });
  });
  it('still counts a check-in made before the creation date', () => {
    const fresh = { id: 1, frequency_type: 'daily', created_at: '2026-12-05 09:00:00' };
    expect(dayCounts([fresh], map, wed)).toEqual({ due: 1, done: 1, skipped: 0, left: 0 });
  });
  it('ignores habits not scheduled that day', () => {
    expect(dayCounts([daily, weekdays], map, sat)).toEqual({ due: 1, done: 0, skipped: 0, left: 1 });
  });
});

describe('weeks and strips', () => {
  it('starts weeks on Monday', () => {
    expect(formatDate(startOfWeekMonday(wed))).toBe('2026-11-30');
    expect(formatDate(startOfWeekMonday(new Date(2026, 11, 6)))).toBe('2026-11-30'); // Sunday
  });
  it('ends the strip on today while the selected day is recent', () => {
    const s = dayStrip(new Date(2026, 10, 28), wed).map(formatDate);
    expect(s).toEqual(['2026-11-26', '2026-11-27', '2026-11-28', '2026-11-29', '2026-11-30', '2026-12-01', '2026-12-02']);
  });
  it('centres older days', () => {
    const s = dayStrip(new Date(2026, 10, 10), wed).map(formatDate);
    expect(s[3]).toBe('2026-11-10');
    expect(s).toHaveLength(7);
  });
  it('counts whole days across a DST change', () => {
    expect(daysBetween(new Date(2026, 3, 6), new Date(2026, 3, 4))).toBe(2);
  });
});

describe('monthCells', () => {
  it('pads to Monday and lists every day', () => {
    const cells = monthCells(2026, 11); // December 2026 starts on a Tuesday
    expect(cells[0]).toBe(null);
    expect(cells[1].getDate()).toBe(1);
    expect(cells.filter(Boolean)).toHaveLength(31);
  });
});

describe('heatLevel', () => {
  it('handles empty, fully skipped and partial days', () => {
    expect(heatLevel({ due: 0, done: 0, skipped: 0 })).toBe('none');
    expect(heatLevel({ due: 3, done: 0, skipped: 3 })).toBe('skipped');
    expect(heatLevel({ due: 3, done: 0, skipped: 0 })).toBe(0);
    expect(heatLevel({ due: 3, done: 1, skipped: 0 })).toBe(1);
    expect(heatLevel({ due: 4, done: 3, skipped: 0 })).toBe(3);
  });
  it("doesn't count skipped habits against the day", () => {
    expect(heatLevel({ due: 3, done: 2, skipped: 1 })).toBe(4);
  });
});

describe('rangeStats', () => {
  it('counts perfect and skipped days', () => {
    const map = buildStatusMap([
      { habit_id: 1, date: '2026-12-01', status: 'completed' },
      { habit_id: 2, date: '2026-12-01', status: 'skipped' },
      { habit_id: 1, date: '2026-12-02', status: 'skipped' },
      { habit_id: 2, date: '2026-12-02', status: 'skipped' }
    ]);
    const r = rangeStats([daily, weekdays], map, [new Date(2026, 11, 1), wed]);
    expect(r).toEqual({ checkIns: 1, rate: 100, perfectDays: 1, skippedDays: 1 });
  });
});

describe('inkOn', () => {
  it('picks a readable check colour', () => {
    expect(inkOn('#1565C0')).toBe('#FFFFFF');
    expect(inkOn('#FFEB3B')).toBe('#1B1B1B');
  });
});
