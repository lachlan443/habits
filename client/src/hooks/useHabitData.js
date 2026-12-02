import { useCallback, useEffect, useRef, useState } from 'react';
import { habitService } from '../services/habitService';
import { completionService } from '../services/completionService';
import { useAuth } from '../context/AuthContext';
import { withStatus } from '../utils/habitDayUtils';

/**
 * Active habits plus their completions between fromStr and toStr
 * (YYYY-MM-DD), with optimistic status changes for the phone screens.
 */
export function useHabitData(fromStr, toStr, { includeArchived = false } = {}) {
  const { masterKey } = useAuth();
  const [habits, setHabits] = useState([]);
  const [completions, setCompletions] = useState([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const requestId = useRef(0);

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
    } catch (error) {
      console.error('Failed to load habits:', error);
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
    setCompletions(prev => withStatus(prev, habitId, dateStr, status));
    try {
      if (status) {
        await completionService.createCompletion({ habit_id: habitId, date: dateStr, status });
      } else {
        await completionService.deleteCompletionByDate(habitId, dateStr);
      }
    } catch (error) {
      console.error('Failed to update completion:', error);
    }
    // Streaks and the total come from the server, so refresh after each change.
    await load();
  }, [load]);

  /** Mark several habits skipped for one day in one go. */
  const skipAll = useCallback(async (habitIds, dateStr) => {
    requestId.current++;
    setCompletions(prev => habitIds.reduce((acc, id) => withStatus(acc, id, dateStr, 'skipped'), prev));
    try {
      await Promise.all(habitIds.map(id =>
        completionService.createCompletion({ habit_id: id, date: dateStr, status: 'skipped' })
      ));
    } catch (error) {
      console.error('Failed to skip habits:', error);
    }
    await load();
  }, [load]);

  return { habits, completions, total, loading, reload: load, setStatus, skipAll };
}
