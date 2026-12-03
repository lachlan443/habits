import React, { useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import BottomNav from './BottomNav';
import { MobileTitle, TrophyCount, Segmented, HabitCircle, Chevron, IconButton, LoadingScreen } from './MobileUI';
import HabitCreateModal from '../habit/HabitCreateModal';
import { ErrorState, Toast } from '../common/ErrorState';
import { useAuth } from '../../context/AuthContext';
import { useHabitData } from '../../hooks/useHabitData';
import { addDays, formatDate } from '../../utils/dateUtils';
import { getTodayInTimezone } from '../../utils/timezoneUtils';
import { isHabitApplicable, getFrequencyDisplayString } from '../../utils/frequencyUtils';
import {
  DAY_LETTERS, DAY_NAMES, MONTH_SHORT, MONTH_NAMES,
  buildStatusMap, completionKey, nextStatus, dayCounts, dayStrip, daysBetween,
  startOfWeekMonday, inkOn
} from '../../utils/habitDayUtils';

const VIEW_KEY = 'habits.mobileView';
const SKIP_BAR = 'repeating-linear-gradient(135deg, #2E7D32 0 2px, #C8E6C9 2px 5px)';

function parseDate(str) {
  if (!str || !/^\d{4}-\d{2}-\d{2}$/.test(str)) return null;
  const [y, m, d] = str.split('-').map(Number);
  return new Date(y, m - 1, d);
}

function readView() {
  try { return localStorage.getItem(VIEW_KEY) === 'week' ? 'week' : 'day'; } catch { return 'day'; }
}

function statusWord(status) {
  if (status === 'completed') return 'done';
  if (status === 'skipped') return 'skipped';
  return 'not done';
}

/** Phone home screen: one Habits tab with a Day | Week toggle. */
function MobileHabits() {
  const { timezone } = useAuth();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const [view, setViewState] = useState(readView);
  const [weeksBack, setWeeksBack] = useState(0);
  const [showCreate, setShowCreate] = useState(false);

  const today = useMemo(() => getTodayInTimezone(timezone), [timezone]);
  const todayStr = formatDate(today);
  const picked = parseDate(params.get('date'));
  const selected = picked && daysBetween(today, picked) >= 0 ? picked : today;
  const selectedStr = formatDate(selected);

  const strip = dayStrip(selected, today);
  const weekStart = addDays(startOfWeekMonday(today), -7 * weeksBack);
  const fromDate = strip[0] < weekStart ? strip[0] : weekStart;

  const { habits, completions, total, loading, error, actionError, reload, setStatus, skipAll } =
    useHabitData(formatDate(fromDate), todayStr);
  const statusMap = useMemo(() => buildStatusMap(completions), [completions]);

  const setView = (v) => {
    setViewState(v);
    try { localStorage.setItem(VIEW_KEY, v); } catch { /* private mode */ }
  };
  const selectDay = (d) => {
    const s = formatDate(d);
    setParams(s === todayStr ? {} : { date: s }, { replace: true });
  };
  const openHabit = (habit) => navigate(`/habit/${habit.id}`);
  const cycle = (habit, dateStr) => setStatus(habit.id, dateStr, nextStatus(statusMap.get(completionKey(habit.id, dateStr))));

  const isToday = selectedStr === todayStr;
  const back = daysBetween(today, selected);
  let title;
  let kicker;
  if (view === 'day') {
    title = back === 0 ? 'Today' : (back === 1 ? 'Yesterday' : DAY_NAMES[selected.getDay()]);
    kicker = `${DAY_NAMES[selected.getDay()]}, ${selected.getDate()} ${MONTH_NAMES[selected.getMonth()]}`;
  } else {
    title = weeksBack === 0 ? 'This week' : (weeksBack === 1 ? 'Last week' : `${weeksBack} weeks ago`);
    kicker = `Week of ${weekStart.getDate()} ${MONTH_NAMES[weekStart.getMonth()]}`;
  }

  const right = (
    <div className="flex items-center gap-2">
      {view === 'day' && !isToday && (
        <button type="button" onClick={() => selectDay(today)} className="h-9 px-3 rounded-full border-0 bg-[#1B1B1B] text-white text-[13px] font-semibold cursor-pointer">
          Today
        </button>
      )}
      <TrophyCount count={total} />
    </div>
  );

  return (
    <div className="min-h-screen bg-[#FFFFFF] text-[#1B1B1B]">
      <MobileTitle kicker={kicker} title={title} right={right}>
        <Segmented
          label="View"
          value={view}
          onChange={setView}
          options={[{ value: 'day', label: 'Day' }, { value: 'week', label: 'Week' }]}
        />
      </MobileTitle>

      <Toast>{actionError}</Toast>
      <main className="px-4 pb-28">
        {loading ? <LoadingScreen /> : error && habits.length === 0 ? (
          <ErrorState onRetry={reload} />
        ) : habits.length === 0 ? (
          <EmptyState onCreate={() => setShowCreate(true)} />
        ) : view === 'day' ? (
          <DayView
            habits={habits}
            statusMap={statusMap}
            strip={strip}
            selected={selected}
            selectedStr={selectedStr}
            isToday={isToday}
            onSelectDay={selectDay}
            onCycle={cycle}
            onOpen={openHabit}
            onSkipRest={(ids) => skipAll(ids, selectedStr)}
          />
        ) : (
          <WeekView
            habits={habits}
            statusMap={statusMap}
            weekStart={weekStart}
            today={today}
            weeksBack={weeksBack}
            onPrev={() => setWeeksBack(weeksBack + 1)}
            onNext={() => setWeeksBack(Math.max(0, weeksBack - 1))}
            onCycle={cycle}
            onOpen={openHabit}
          />
        )}
        {!loading && habits.length > 0 && <Legend />}
      </main>

      <button
        type="button"
        aria-label="New habit"
        onClick={() => setShowCreate(true)}
        className="fixed right-5 bottom-[calc(84px+env(safe-area-inset-bottom))] z-[1400] w-14 h-14 rounded-full border-0 bg-[#2E7D32] text-white flex items-center justify-center shadow-[0_6px_16px_rgba(27,94,32,0.3)] cursor-pointer p-0"
      >
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>
      </button>

      <BottomNav />

      {showCreate && (
        <HabitCreateModal
          onClose={() => setShowCreate(false)}
          onCreated={async () => { setShowCreate(false); await reload(); }}
        />
      )}
    </div>
  );
}

function DayView({ habits, statusMap, strip, selected, selectedStr, isToday, onSelectDay, onCycle, onOpen, onSkipRest }) {
  const counts = dayCounts(habits, statusMap, selected);
  const pct = (n) => (counts.due ? (n / counts.due) * 100 : 0);
  const unchecked = habits.filter(h =>
    isHabitApplicable(h, selected) && !statusMap.get(completionKey(h.id, selectedStr))
  );

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-2 px-1">
        <div className="flex justify-between items-center text-[13px] text-[#6B6B6B] min-h-7">
          <span>
            <strong className="text-[#1B1B1B] font-semibold">{counts.done} done</strong> · {counts.skipped} skipped · {counts.left} to go
          </span>
          {unchecked.length > 0 && (
            <button
              type="button"
              onClick={() => onSkipRest(unchecked.map(h => h.id))}
              className="border-0 bg-transparent py-1 px-0 text-[13px] font-semibold text-[#2E7D32] cursor-pointer underline underline-offset-[3px]"
            >
              Skip rest of day
            </button>
          )}
        </div>
        <div className="h-2 bg-[#E5E5E5] rounded overflow-hidden flex" aria-hidden="true">
          <div className="h-full bg-[#2E7D32] transition-[width] duration-200" style={{ width: `${pct(counts.done)}%` }} />
          <div className="h-full transition-[width] duration-200" style={{ width: `${pct(counts.skipped)}%`, background: SKIP_BAR }} />
        </div>
      </div>

      <div className="grid grid-cols-7 gap-1">
        {strip.map(d => {
          const ds = formatDate(d);
          const on = ds === selectedStr;
          const c = dayCounts(habits, statusMap, d);
          const allSkipped = c.due > 0 && c.skipped === c.due;
          return (
            <button
              key={ds}
              type="button"
              onClick={() => onSelectDay(d)}
              aria-pressed={on}
              aria-label={`${DAY_NAMES[d.getDay()]} ${d.getDate()}${allSkipped ? ', skipped day' : `, ${c.done} done, ${c.skipped} skipped, of ${c.due}`}`}
              className={`h-16 border-0 rounded-[14px] flex flex-col items-center justify-center gap-1 cursor-pointer p-0 ${on ? 'bg-[#1B1B1B] text-white' : 'bg-transparent text-[#1B1B1B]'}`}
            >
              <span className="text-[11px] font-semibold opacity-80">{DAY_LETTERS[d.getDay()]}</span>
              <span className="text-[17px] font-bold">{d.getDate()}</span>
              <span className={`w-6 h-1 rounded-sm overflow-hidden flex ${on ? 'bg-[#555555]' : 'bg-[#E5E5E5]'}`}>
                <span className={`block h-full ${on ? 'bg-white' : 'bg-[#2E7D32]'}`} style={{ width: `${c.due ? (c.done / c.due) * 100 : 0}%` }} />
                <span
                  className="block h-full"
                  style={{
                    width: `${c.due ? (c.skipped / c.due) * 100 : 0}%`,
                    background: on ? 'repeating-linear-gradient(135deg, #FFFFFF 0 2px, #555555 2px 4px)' : SKIP_BAR
                  }}
                />
              </span>
            </button>
          );
        })}
      </div>

      <ul className="m-0 p-0 list-none flex flex-col gap-2">
        {habits.map(h => {
          const applicable = isHabitApplicable(h, selected);
          const status = applicable ? statusMap.get(completionKey(h.id, selectedStr)) : undefined;
          let sub;
          if (!applicable) sub = 'Rest day';
          else if (status === 'skipped') sub = 'Skipped · streak kept';
          else if (isToday && h.current_streak > 0) sub = `${h.current_streak}-day streak`;
          else sub = getFrequencyDisplayString(h);
          return (
            <li key={h.id} className={`flex items-center gap-1 py-1.5 pl-1.5 pr-3 bg-white border border-[#E5E5E5] rounded-2xl ${applicable ? '' : 'opacity-50'}`}>
              <button
                type="button"
                onClick={() => onOpen(h)}
                className="flex-1 min-w-0 min-h-14 px-2 flex items-center gap-3.5 border-0 bg-transparent text-left text-[#1B1B1B] rounded-xl cursor-pointer"
              >
                <span className="w-1.5 h-10 rounded-sm flex-shrink-0" style={{ background: h.color }} />
                <span className="flex flex-col gap-[3px] min-w-0">
                  <span className="text-base font-semibold truncate">{h.name}</span>
                  <span className="text-[13px] text-[#6B6B6B]">{sub}</span>
                </span>
              </button>
              <HabitCircle
                color={h.color}
                ink={inkOn(h.color)}
                status={status}
                applicable={applicable}
                disabled={!applicable}
                onClick={() => onCycle(h, selectedStr)}
                label={`${h.name}: ${statusWord(status)}`}
              />
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function WeekView({ habits, statusMap, weekStart, today, weeksBack, onPrev, onNext, onCycle, onOpen }) {
  const days = [];
  for (let i = 0; i < 7; i++) days.push(addDays(weekStart, i));
  const weekEnd = days[6];
  const todayStr = formatDate(today);

  let weekDone = 0;
  let weekSkipped = 0;
  const cards = habits.map(h => {
    let done = 0;
    let skipped = 0;
    let due = 0;
    const cells = days.map(d => {
      const ds = formatDate(d);
      const future = daysBetween(today, d) < 0;
      const scheduled = isHabitApplicable(h, d);
      const applicable = scheduled && !future;
      const status = applicable ? statusMap.get(completionKey(h.id, ds)) : undefined;
      if (applicable) {
        due++;
        if (status === 'completed') done++;
        if (status === 'skipped') skipped++;
      }
      return { d, ds, future, scheduled, applicable, status };
    });
    weekDone += done;
    weekSkipped += skipped;
    return { h, cells, summary: `${done}/${due}${skipped ? ` · ${skipped} skipped` : ''}` };
  });

  return (
    <div className="flex flex-col gap-2.5">
      <div className="flex items-center gap-0.5">
        <IconButton label="Previous week" onClick={onPrev} className="-ml-2"><Chevron dir="left" /></IconButton>
        <span className="text-[15px] font-semibold min-w-28 text-center">
          {weekStart.getDate()} {MONTH_SHORT[weekStart.getMonth()]} – {weekEnd.getDate()} {MONTH_SHORT[weekEnd.getMonth()]}
        </span>
        <IconButton label="Next week" onClick={onNext} disabled={weeksBack === 0}><Chevron dir="right" /></IconButton>
        <span className="ml-auto pr-1 text-[13px] text-[#6B6B6B]">
          <strong className="text-[#1B1B1B] font-semibold">{weekDone}</strong> done · {weekSkipped} skipped
        </span>
      </div>

      {cards.map(({ h, cells, summary }) => (
        <article key={h.id} className="bg-white border border-[#E5E5E5] rounded-[18px] pt-2 px-2 pb-3 flex flex-col gap-1.5">
          <button
            type="button"
            onClick={() => onOpen(h)}
            className="flex items-center gap-2.5 min-h-10 px-2 border-0 bg-transparent text-left text-[#1B1B1B] cursor-pointer"
          >
            <span className="w-2.5 h-2.5 rounded-full flex-shrink-0" style={{ background: h.color }} />
            <span className="flex-1 min-w-0 text-base font-semibold truncate">{h.name}</span>
            <span className="text-[13px] font-medium text-[#6B6B6B]">{summary}</span>
          </button>
          <div className="grid grid-cols-7 gap-0.5">
            {cells.map(({ d, ds, future, scheduled, applicable, status }) => {
              const isToday = ds === todayStr;
              const word = future ? 'upcoming' : (!scheduled ? 'not scheduled' : statusWord(status));
              return (
                <div key={ds} className="flex flex-col items-center gap-1.5">
                  <span className={`text-[11px] font-semibold ${isToday ? 'text-[#1B1B1B]' : (applicable ? 'text-[#6B6B6B]' : 'text-[#9E9E9E]')}`}>
                    {DAY_LETTERS[d.getDay()]}
                  </span>
                  <HabitCircle
                    color={h.color}
                    ink={inkOn(h.color)}
                    status={status}
                    applicable={applicable}
                    future={future && scheduled}
                    isToday={isToday}
                    disabled={!applicable}
                    onClick={() => onCycle(h, ds)}
                    label={`${h.name}, ${DAY_NAMES[d.getDay()]} ${d.getDate()}: ${word}`}
                  />
                </div>
              );
            })}
          </div>
        </article>
      ))}
    </div>
  );
}

function Legend() {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 mt-[18px] mx-1 text-xs text-[#6B6B6B]">
      <span className="flex items-center gap-1.5"><span className="w-4 h-4 rounded-full box-border border-2 border-[#CCCCCC] bg-white" />To do</span>
      <span className="flex items-center gap-1.5"><span className="w-4 h-4 rounded-full bg-[#2E7D32]" />Done</span>
      <span className="flex items-center gap-1.5">
        <span className="w-4 h-4 rounded-full box-border border-2 border-[#2E7D32]" style={{ background: 'repeating-linear-gradient(135deg, #2E7D32 0 2px, #FFFFFF 2px 4.5px)' }} />
        Skipped, streak kept
      </span>
      <span className="w-full">Tap a circle: done, then skipped, then clear. Tap a name for its history.</span>
    </div>
  );
}

function EmptyState({ onCreate }) {
  return (
    <div className="bg-white border border-[#E5E5E5] rounded-[18px] p-6 flex flex-col items-center gap-3 text-center">
      <p className="m-0 text-base font-semibold">No habits yet</p>
      <p className="m-0 text-sm text-[#6B6B6B]">Add the first thing you want to do every day.</p>
      <button type="button" onClick={onCreate} className="h-11 px-5 rounded-xl border-0 bg-[#2E7D32] text-white text-[15px] font-semibold cursor-pointer">
        New habit
      </button>
    </div>
  );
}

export default MobileHabits;
