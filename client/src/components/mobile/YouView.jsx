import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import Header from '../common/Header';
import { MobileTitle } from './MobileUI';
import { APP_VERSION } from '../../config/version';
import { useAuth } from '../../context/AuthContext';
import { habitService } from '../../services/habitService';
import { completionService } from '../../services/completionService';
import { isBiometricAvailable, biometricLabel } from '../../services/deviceUnlock';

function Row({ to, label, value, last, danger }) {
  return (
    <Link
      to={to}
      className={`flex items-center gap-3 min-h-[52px] px-4 no-underline ${danger ? 'text-[#C62828]' : 'text-[#1B1B1B]'} ${last ? '' : 'border-b border-[#EEEEEE]'}`}
    >
      <span className="flex-1 text-[15px] font-medium">{label}</span>
      {value !== undefined && <span className="text-sm text-[#6B6B6B] truncate max-w-[50%]">{value}</span>}
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#6B6B6B" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M9 6l6 6-6 6" /></svg>
    </Link>
  );
}

function Section({ title, children }) {
  return (
    <section className="flex flex-col gap-2">
      <h2 className="m-0 mx-1 text-[13px] font-semibold text-[#6B6B6B]">{title}</h2>
      <div className="bg-white border border-[#E5E5E5] rounded-2xl overflow-hidden">{children}</div>
    </section>
  );
}

/** Phone You tab: account, archived habits and settings in one place. */
function YouView() {
  const { user, masterKey, timezone, logout, deviceMode } = useAuth();
  const [archivedCount, setArchivedCount] = useState(null);
  const [total, setTotal] = useState(null);
  const [faceId, setFaceId] = useState(false);

  useEffect(() => { isBiometricAvailable().then(setFaceId).catch(() => setFaceId(false)); }, []);

  useEffect(() => {
    habitService.getHabits(masterKey, true)
      .then(hs => setArchivedCount(hs.filter(h => h.archived).length))
      .catch(err => console.error('Failed to load habits:', err));
    completionService.getTotalCompletions()
      .then(setTotal)
      .catch(err => console.error('Failed to load total completions:', err));
  }, [masterKey]);

  const name = user?.username || '';

  return (
    <div className="min-h-screen bg-[#FFFFFF] text-[#1B1B1B]">
      <Header />
      <div className="max-w-xl mx-auto">
        <MobileTitle kicker="Account and settings" title="You" />
        <main className="px-4 pb-28 flex flex-col gap-[22px]">
          <div className="flex items-center gap-3.5 bg-white border border-[#E5E5E5] rounded-[18px] p-4">
            <span className="w-12 h-12 rounded-full bg-[#E8F5E9] text-[#1B5E20] flex items-center justify-center text-xl font-bold" aria-hidden="true">
              {name.charAt(0).toUpperCase()}
            </span>
            <span className="flex flex-col gap-0.5 min-w-0">
              <span className="text-base font-semibold truncate">{name}</span>
              {total !== null && <span className="text-[13px] text-[#6B6B6B]">{total} check-ins since joining</span>}
            </span>
          </div>

          <Section title="Habits">
            <Row to="/archive" label="Archived habits" value={archivedCount ?? undefined} last />
          </Section>

          <Section title="Account">
            <Row to="/you/username" label="Username" value={name} />
            <Row to="/you/timezone" label="Timezone" value={timezone.replace(/_/g, ' ')} />
            <Row to="/you/password" label="Password" last />
          </Section>

          {faceId && (
            <Section title="This device">
              <Row
                to="/you/face-id"
                label={`${biometricLabel()} unlock`}
                value={deviceMode === 'prf' || deviceMode === 'lock' ? 'On' : 'Off'}
                last
              />
            </Section>
          )}

          <button
            type="button"
            onClick={logout}
            className="h-[52px] rounded-2xl border border-[#E5E5E5] bg-white text-[15px] font-semibold text-[#1B1B1B] cursor-pointer"
          >
            Log out
          </button>

          <div className="bg-white border border-[#E5E5E5] rounded-2xl overflow-hidden">
            <Row to="/you/delete-account" label="Delete account" danger last />
          </div>

          <p className="m-0 mx-1 flex gap-2 items-start text-xs leading-normal text-[#6B6B6B]">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="flex-shrink-0 mt-px"><rect x="5" y="11" width="14" height="10" rx="2" /><path d="M8 11V7a4 4 0 0 1 8 0v4" /></svg>
            Habit names are encrypted on this device before they're saved. The server never sees them.
          </p>

          <p className="m-0 text-center text-xs text-[#6B6B6B]">Habits v{APP_VERSION}</p>
        </main>
      </div>
    </div>
  );
}

export default YouView;
