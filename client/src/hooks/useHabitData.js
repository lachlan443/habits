import { useCallback, useEffect, useRef, useState } from 'react';
import { habitService } from '../services/habitService';
import { completionService } from '../services/completionService';
import { useAuth } from '../context/AuthContext';
import { withStatus } from '../utils/habitDayUtils';

// How long a "couldn't save" message stays up after a failed change.
export const ACTION_ERROR_MS = 4000;

/**
 * Active habits plus their completions between fromStr and toStr
 * (YYYY-MM-DD), with optimistic status changes for the phone screens.
 *
 * `error` is set when loading failed, so screens can show an error instead
 * of an empty list. A failed reload keeps the data already shown.
 * `actionError` is a short message after a change failed to save; the change
 * is rolled back on screen.
 */
export function useHabitData(fromStr, toStr, { includeArchived = false } = {}) {
  const { masterKey } = useAuth();
  const [habits, setHabits] = useState([]);
  const [completions, setCompletions] = useState([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [actionError, setActionError] = useState(null);
  const requestId = useRef(0);
  const actionTimer = useRef(null);
  // Latest completions, to know a cell's previous status for a rollback.
  const completionsRef = useRef(completions);
  completionsRef.current = completions;

  const statusOf = (habitId, dateStr) =>
    completionsRef.current.find(c => c.habit_id === habitId && c.date === dateStr)?.status ?? null;

  useEffect(() => () => clearTimeout(actionTimer.current), []);

  const failAction = useCallback((message) => {
    clearTimeout(actionTimer.current);
    setActionError(message);
    actionTimer.current = setTimeout(() => setActionError(null), ACTION_ERROR_MS);
  }, []);

  const load = useCallback(async () => {
    const id = ++requestId.current;
    try {
      const [h, c, t] = await Promise.all([
        habitService.getHabits(masterKey, includeArchived),
        completionService.getCompletions(fromStr, toStr),
        completionService.getTotalCompletions()
      ]);
      if (id !== requestId.current) return;
      setHabits(h);
      setCompletions(c);
      setTotal(t);
      setError(null);
    } catch (err) {
      if (id !== requestId.current) return;
      setError(err);
    } finally {
      if (id === requestId.current) setLoading(false);
    }
  }, [masterKey, fromStr, toStr, includeArchived]);

  useEffect(() => {
    load();
  }, [load]);

  /** Set one habit's status for one day: 'completed', 'skipped' or null. */
  const setStatus = useCallback(async (habitId, dateStr, status) => {
    requestId.current++; // drop any load already in flight: it predates this change
    const before = statusOf(habitId, dateStr);
    setCompletions(prev => withStatus(prev, habitId, dateStr, status));
    try {
      if (status) {
        await completionService.createCompletion({ habit_id: habitId, date: dateStr, status });
      } else {
        await completionService.deleteCompletionByDate(habitId, dateStr);
      }
    } catch {
      setCompletions(prev => withStatus(prev, habitId, dateStr, before));
      failAction("Couldn't save. Check your connection and try again.");
    }
    // Streaks and the total come from the server, so refresh after each change
    // (and after a failure, in case the change did reach the server).
    await load();
  }, [load, failAction]);

  /** Mark several habits skipped for one day in one go. */
  const skipAll = useCallback(async (habitIds, dateStr) => {
    requestId.current++;
    const before = habitIds.map(id => [id, statusOf(id, dateStr)]);
    setCompletions(prev => habitIds.reduce((acc, id) => withStatus(acc, id, dateStr, 'skipped'), prev));
    try {
      await Promise.all(habitIds.map(id =>
        completionService.createCompletion({ habit_id: id, date: dateStr, status: 'skipped' })
      ));
    } catch {
      // Some skips may have saved: show the old state now, then the server's.
      setCompletions(prev => before.reduce((acc, [id, status]) => withStatus(acc, id, dateStr, status), prev));
      failAction("Couldn't skip. Check your connection and try again.");
    }
    await load();
  }, [load, failAction]);

  return { habits, completions, total, loading, error, actionError, reload: load, setStatus, skipAll };
}
