import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { SubPage, LoadingScreen, Notice } from './MobileUI';
import { useAuth } from '../../context/AuthContext';
import { habitService } from '../../services/habitService';
import { getFrequencyDisplayString } from '../../utils/frequencyUtils';
import { ErrorState } from '../common/ErrorState';

/** Phone archive: archived habits with restore, each opens its history. */
function ArchiveScreen() {
  const { masterKey } = useAuth();
  const [habits, setHabits] = useState([]);
  const [loading, setLoading] = useState(true);
  const [flash, setFlash] = useState('');
  const [error, setError] = useState(null);
  const [flashError, setFlashError] = useState('');

  const load = async () => {
    try {
      const all = await habitService.getHabits(masterKey, true);
      setHabits(all.filter(h => h.archived));
      setError(null);
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, [masterKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const restore = async (habit) => {
    setHabits(prev => prev.filter(h => h.id !== habit.id));
    try {
      await habitService.updateHabit(masterKey, habit.id, { archived: false });
      setFlash(`${habit.name} is back on the board.`);
    } catch {
      setFlash('');
      setFlashError(`Couldn't restore ${habit.name}. Check your connection and try again.`);
      await load();
    }
  };

  return (
    <SubPage title="Archived habits" backLabel="You" fallback="/you">
      <Notice kind="success">{flash}</Notice>
      <Notice kind="error">{flashError}</Notice>
      {loading ? <LoadingScreen /> : error && habits.length === 0 ? (
        <ErrorState onRetry={load} />
      ) : habits.length === 0 ? (
        <div className="text-center py-10 flex flex-col gap-1.5">
          <p className="m-0 text-base font-semibold">Nothing archived</p>
          <p className="m-0 text-sm text-[#6B6B6B]">Archive a habit from its history screen to hide it from the board without losing its streaks.</p>
        </div>
      ) : (
        <ul className="m-0 p-0 list-none bg-white border border-[#E5E5E5] rounded-2xl overflow-hidden">
          {habits.map((h, i) => (
            <li key={h.id} className={`flex items-center gap-2 pr-3 ${i < habits.length - 1 ? 'border-b border-[#EEEEEE]' : ''}`}>
              <Link to={`/habit/${h.id}`} className="flex-1 min-w-0 min-h-[60px] pl-4 flex items-center gap-3 no-underline text-[#1B1B1B]">
                <span className="w-2.5 h-2.5 rounded-full flex-shrink-0" style={{ background: h.color }} />
                <span className="flex flex-col gap-0.5 min-w-0">
                  <span className="text-[15px] font-semibold truncate">{h.name}</span>
                  <span className="text-[13px] text-[#6B6B6B]">
                    {getFrequencyDisplayString(h)} · {h.total_completions ?? 0} check-ins
                  </span>
                </span>
              </Link>
              <button
                type="button"
                onClick={() => restore(h)}
                className="h-9 px-3.5 rounded-full border border-[#DDDDDD] bg-white text-[14px] font-semibold text-[#2E7D32] cursor-pointer flex-shrink-0"
              >
                Restore
              </button>
            </li>
          ))}
        </ul>
      )}
    </SubPage>
  );
}

export default ArchiveScreen;
