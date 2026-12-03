import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import Header from '../common/Header';
import { MobileTitle, TrophyCount, Segmented, Chevron, IconButton, LoadingScreen, TopBar, useBack, Notice } from './MobileUI';
import BottomNav from './BottomNav';
import HabitEditModal from '../habit/HabitEditModal';
import { useAuth } from '../../context/AuthContext';
import { useHabitData } from '../../hooks/useHabitData';
import { ErrorState } from '../common/ErrorState';
import { habitService } from '../../services/habitService';
import { addDays, formatDate } from '../../utils/dateUtils';
import { getTodayInTimezone } from '../../utils/timezoneUtils';
import { isHabitApplicable, getFrequencyDisplayString } from '../../utils/frequencyUtils';
import {
  MONTH_SHORT, MONTH_NAMES,
  buildStatusMap, completionKey, dayCounts, heatLevel, rangeStats, monthCells,
  startOfWeekMonday, daysBetween, hatch, inkOn, beforeCreated
} from '../../utils/habitDayUtils';

const LEVELS = ['#EEEEEE', '#C8E6C9', '#81C784', '#2E7D32', '#1B5E20'];
const HATCH_ALL = 'repeating-linear-gradient(135deg, #8E8E8E 0 2px, #F2F2F2 2px 5px)';
const YEAR_WEEKS = 53;
const days = (n) => `${n} ${n === 1 ? 'day' : 'days'}`;

/**
 * Look of one day in the calendar or year graph: all habits use a green
 * ramp, a single habit uses its own colour. Skipped days are striped.
 */
function cellLook(habit, habits, statusMap, date, today) {
  if (daysBetween(today, date) < 0) return { future: true, bg: 'transparent', fg: '#BBBBBB', border: '1px solid #F0F0F0' };
  if (!habit) {
    const level = heatLevel(dayCounts(habits, statusMap, date));
    if (level === 'none') return { bg: '#F7F7F7', fg: '#9E9E9E', border: '0' };
    if (level === 'skipped') return { bg: HATCH_ALL, fg: '#1B1B1B', border: '0' };
    return { bg: LEVELS[level], fg: level >= 3 ? '#FFFFFF' : '#1B1B1B', border: '0' };
  }
  if (!isHabitApplicable(habit, date)) return { bg: 'transparent', fg: '#8A8A8A', border: '1px dashed #DDDDDD' };
  const s = statusMap.get(completionKey(habit.id, formatDate(date)));
  if (!s && beforeCreated(habit, formatDate(date))) return { bg: '#F7F7F7', fg: '#9E9E9E', border: '0' };
  if (s === 'completed') return { bg: habit.color, fg: inkOn(habit.color), border: '0' };
  if (s === 'skipped') return { bg: hatch(`${habit.color}80`), fg: '#1B1B1B', border: '0' };
  return { bg: '#EEEEEE', fg: '#1B1B1B', border: '0' };
}

/**
 * Phone Progress tab: month calendar or year graph, all habits or one.
 * With detailId it is a habit's own history screen (from the board or the
 * archive), with a back button and archived habits included.
 */
function ProgressView({ detailId = null }) {
  const isDetail = detailId !== null;
  const { timezone, masterKey } = useAuth();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const [range, setRange] = useState('month');
  const [monthsBack, setMonthsBack] = useState(0);
  const [editing, setEditing] = useState(false);
  const [habitStats, setHabitStats] = useState(null);
  const [flash, setFlash] = useState('');
  const [flashError, setFlashError] = useState('');
  const back = useBack(isDetail ? '/' : '/progress');

  const today = useMemo(() => getTodayInTimezone(timezone), [timezone]);
  const yearStart = addDays(startOfWeekMonday(today), -7 * (YEAR_WEEKS - 1));
  const monthFirst = new Date(today.getFullYear(), today.getMonth() - monthsBack, 1);
  const monthLast = new Date(monthFirst.getFullYear(), monthFirst.getMonth() + 1, 0);
  const from = range === 'year' ? yearStart : monthFirst;
  const to = range === 'year' || monthLast > today ? today : monthLast;

  const { habits, completions, total, loading, error, reload } = useHabitData(formatDate(from), formatDate(to), { includeArchived: isDetail });
  const statusMap = useMemo(() => buildStatusMap(completions), [completions]);
  const habitId = isDetail ? detailId : (Number(params.get('habit')) || null);
  const habit = habits.find(h => h.id === habitId) || null;

  // A single habit's streaks and rate come from the server, over its whole history.
  useEffect(() => {
    let cancelled = false;
    setHabitStats(null);
    if (habitId) {
      habitService.getHabitStats(habitId)
        .then(s => { if (!cancelled) setHabitStats(s); })
        .catch(err => console.error('Failed to load habit stats:', err));
    }
    return () => { cancelled = true; };
  }, [habitId, completions]);

  const pickHabit = (id) => setParams(id ? { habit: String(id) } : {}, { replace: true });
  const openDay = (d) => navigate(formatDate(d) === formatDate(today) ? '/' : `/?date=${formatDate(d)}`);
  const setArchived = async (archived) => {
    setFlashError('');
    try {
      await habitService.updateHabit(masterKey, habit.id, { archived });
      if (isDetail) {
        await reload();
        setFlash(archived ? 'Archived. It no longer shows on the board.' : 'Restored to the board.');
      } else {
        pickHabit(null);
        setFlash(`Archived ${habit.name}. Restore it from You › Archived habits.`);
        await reload();
      }
    } catch {
      setFlash('');
      setFlashError("Couldn't save. Check your connection and try again.");
    }
  };

  const shownDates = [];
  for (let d = new Date(from); daysBetween(to, d) >= 0; d = addDays(d, 1)) shownDates.push(d);

  let stats;
  if (habit) {
    stats = [
      { label: 'Current streak', value: habitStats ? days(habitStats.current_streak) : '–' },
      { label: 'Longest streak', value: habitStats ? days(habitStats.longest_streak) : '–' },
      { label: 'Total', value: habitStats ? String(habitStats.total_completions) : '–' },
      { label: 'Rate', value: habitStats ? `${habitStats.completion_rate}%` : '–' }
    ];
  } else {
    const r = rangeStats(habits, statusMap, shownDates);
    stats = [
      { label: 'Check-ins', value: String(r.checkIns) },
      { label: 'Completion rate', value: `${r.rate}%` },
      { label: 'Perfect days', value: String(r.perfectDays) },
      { label: 'Skipped days', value: String(r.skippedDays) }
    ];
  }

  const chips = [{ id: null, label: 'All habits', color: '#1B1B1B' }]
    .concat(habits.filter(h => !h.archived).map(h => ({ id: h.id, label: h.name, color: h.color })));

  return (
    <div className="min-h-screen bg-[#FFFFFF] text-[#1B1B1B]">
      {isDetail ? <TopBar title="" fallback="/" /> : <Header />}
      <div className="max-w-xl mx-auto">
        {isDetail ? (
          habit && (
            <div className="px-5 pt-5 pb-4 flex items-center gap-3">
              <span className="w-3 h-10 rounded-sm flex-shrink-0" style={{ background: habit.color }} />
              <div className="flex flex-col gap-0.5 min-w-0">
                <h2 className="m-0 text-[24px] font-bold tracking-[-0.02em] truncate">{habit.name}</h2>
                <span className="text-[13px] text-[#6B6B6B]">
                  {getFrequencyDisplayString(habit)}{habit.archived ? ' · Archived' : ''}
                </span>
              </div>
            </div>
          )
        ) : (
          <MobileTitle
            kicker={habit ? getFrequencyDisplayString(habit) : 'All habits'}
            title={habit ? habit.name : 'Progress'}
            right={<span className="sm:hidden"><TrophyCount count={total} /></span>}
          />
        )}

        <main className="px-4 pb-28 flex flex-col gap-3.5">
          <Segmented
            label="Range"
            value={range}
            onChange={setRange}
            options={[{ value: 'month', label: 'Month' }, { value: 'year', label: 'Year' }]}
          />

          <Notice kind="success">{flash}</Notice>
          <Notice kind="error">{flashError}</Notice>

          {!isDetail && <div className="flex gap-2 overflow-x-auto -mx-4 px-4 pb-0.5" role="group" aria-label="Habit">
            {chips.map(ch => {
              const on = ch.id === (habit ? habit.id : null);
              return (
                <button
                  key={ch.id ?? 'all'}
                  type="button"
                  onClick={() => pickHabit(ch.id)}
                  aria-pressed={on}
                  className={`flex-shrink-0 h-9 pl-3 pr-3.5 rounded-full border-[1.5px] flex items-center gap-2 text-sm font-semibold cursor-pointer whitespace-nowrap ${on ? 'bg-[#1B1B1B] text-white border-[#1B1B1B]' : 'bg-white text-[#1B1B1B] border-[#DDDDDD]'}`}
                >
                  <span className="w-2.5 h-2.5 rounded-full" style={{ background: on && ch.id === null ? '#FFFFFF' : ch.color }} />
                  {ch.label}
                </button>
              );
            })}
          </div>}

          {loading ? <LoadingScreen /> : error && (habits.length === 0 || (isDetail && !habit)) ? (
            <ErrorState onRetry={reload} />
          ) : isDetail && !habit ? (
            <p className="m-0 text-[15px] text-[#6B6B6B]">This habit doesn't exist any more.</p>
          ) : (
            <>
              {range === 'month' ? (
                <MonthCalendar
                  monthFirst={monthFirst}
                  monthsBack={monthsBack}
                  onPrev={() => setMonthsBack(monthsBack + 1)}
                  onNext={() => setMonthsBack(Math.max(0, monthsBack - 1))}
                  look={(d) => cellLook(habit, habits, statusMap, d, today)}
                  today={today}
                  onOpenDay={openDay}
                />
              ) : (
                <YearGraph
                  yearStart={yearStart}
                  look={(d) => cellLook(habit, habits, statusMap, d, today)}
                  label={`Daily check-ins for the last 12 months${habit ? ` for ${habit.name}` : ''}`}
                />
              )}

              <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1.5 px-1 text-xs text-[#6B6B6B]">
                <span className="flex items-center gap-1">
                  Less
                  {(habit ? ['#EEEEEE', habit.color] : LEVELS).map(c => (
                    <span key={c} className="w-3 h-3 rounded-[3px]" style={{ background: c }} />
                  ))}
                  More
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-3 h-3 rounded-[3px]" style={{ background: habit ? hatch(`${habit.color}80`) : HATCH_ALL }} />
                  {habit ? 'Skipped' : 'Skipped day'}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                {stats.map(s => (
                  <div key={s.label} className="bg-white border border-[#E5E5E5] rounded-2xl py-3.5 px-4 flex flex-col gap-1">
                    <span className="text-xs font-medium text-[#6B6B6B]">{s.label}</span>
                    <span className="text-[26px] font-bold tracking-[-0.02em]">{s.value}</span>
                  </div>
                ))}
              </div>

              {habit && (
                <div className="grid grid-cols-2 gap-2.5">
                  <button type="button" onClick={() => setEditing(true)} className="h-12 rounded-[14px] border-[1.5px] border-[#DDDDDD] bg-white text-[15px] font-semibold text-[#1B1B1B] flex items-center justify-center gap-2 cursor-pointer">
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16v4Z" /></svg>
                    Edit habit
                  </button>
                  <button type="button" onClick={() => setArchived(!habit.archived)} className="h-12 rounded-[14px] border-[1.5px] border-[#DDDDDD] bg-white text-[15px] font-semibold text-[#1B1B1B] flex items-center justify-center gap-2 cursor-pointer">
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="5" rx="1" /><path d="M5 9v10a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V9" /><path d="M10 13h4" /></svg>
                    {habit.archived ? 'Restore' : 'Archive'}
                  </button>
                </div>
              )}
            </>
          )}
        </main>
      </div>

      {editing && habit && (
        <HabitEditModal
          habit={habit}
          onClose={() => setEditing(false)}
          onUpdated={async () => { setEditing(false); await reload(); }}
          onDeleted={async () => { setEditing(false); if (isDetail) back(); else { pickHabit(null); await reload(); } }}
        />
      )}
      {isDetail && <BottomNav />}
    </div>
  );
}

function MonthCalendar({ monthFirst, monthsBack, onPrev, onNext, look, today, onOpenDay }) {
  const cells = monthCells(monthFirst.getFullYear(), monthFirst.getMonth());
  const todayStr = formatDate(today);
  return (
    <section className="bg-white border border-[#E5E5E5] rounded-[18px] pt-1.5 px-2.5 pb-3.5 flex flex-col gap-2">
      <div className="flex items-center justify-between">
        <IconButton label="Previous month" onClick={onPrev}><Chevron dir="left" /></IconButton>
        <h2 className="m-0 text-base font-bold">{MONTH_NAMES[monthFirst.getMonth()]} {monthFirst.getFullYear()}</h2>
        <IconButton label="Next month" onClick={onNext} disabled={monthsBack === 0}><Chevron dir="right" /></IconButton>
      </div>
      <div className="grid grid-cols-7 gap-1.5">
        {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((l, i) => (
          <span key={i} className="text-center text-[11px] font-semibold text-[#6B6B6B]" aria-hidden="true">{l}</span>
        ))}
        {cells.map((d, i) => {
          if (!d) return <span key={`b${i}`} />;
          const c = look(d);
          const isToday = formatDate(d) === todayStr;
          return (
            <button
              key={formatDate(d)}
              type="button"
              disabled={!!c.future}
              onClick={() => onOpenDay(d)}
              aria-label={`${d.getDate()} ${MONTH_NAMES[d.getMonth()]}${c.future ? ', upcoming' : ''}`}
              className="h-11 rounded-[10px] box-border text-[13px] font-semibold p-0 cursor-pointer disabled:cursor-default"
              style={{ background: c.bg, color: c.fg, border: isToday ? '2px solid #1B1B1B' : (c.border === '0' ? '0' : c.border) }}
            >
              {d.getDate()}
            </button>
          );
        })}
      </div>
    </section>
  );
}

function YearGraph({ yearStart, look, label }) {
  // Newest week first in a row-reverse scroller, so it opens on this week.
  const weeks = [];
  for (let w = YEAR_WEEKS - 1; w >= 0; w--) {
    const days = [];
    let monthLabel = '';
    for (let i = 0; i < 7; i++) {
      const d = addDays(yearStart, w * 7 + i);
      if (d.getDate() === 1) monthLabel = MONTH_SHORT[d.getMonth()];
      days.push(d);
    }
    weeks.push({ key: formatDate(days[0]), days, monthLabel });
  }
  return (
    <section className="bg-white border border-[#E5E5E5] rounded-[18px] py-3.5 px-3 flex flex-col gap-2.5">
      <div className="flex justify-between items-baseline">
        <h2 className="m-0 text-base font-bold">Last 12 months</h2>
        <span className="text-xs text-[#6B6B6B]">Scroll for earlier months</span>
      </div>
      <div className="flex gap-1.5">
        <div className="grid [grid-template-rows:14px_repeat(7,13px)] gap-y-[3px] text-[10px] text-[#6B6B6B] flex-shrink-0" aria-hidden="true">
          <span /><span>M</span><span /><span>W</span><span /><span>F</span><span /><span>S</span>
        </div>
        <div role="img" aria-label={label} className="flex flex-row-reverse gap-[3px] overflow-x-auto flex-1 min-w-0 pb-1 pr-5">
          {weeks.map(w => (
            <div key={w.key} className="grid [grid-template-rows:14px_repeat(7,13px)] gap-y-[3px] flex-shrink-0 w-[13px]">
              <span className="text-[10px] text-[#6B6B6B] whitespace-nowrap overflow-visible">{w.monthLabel}</span>
              {w.days.map(d => {
                const c = look(d);
                return (
                  <span
                    key={formatDate(d)}
                    className="w-[13px] h-[13px] rounded-[3px] box-border"
                    style={{ background: c.future ? 'transparent' : c.bg, border: c.future || c.border === '0' ? '0' : c.border }}
                  />
                );
              })}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

export default ProgressView;
