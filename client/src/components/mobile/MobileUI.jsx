import React from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { hatch } from '../../utils/habitDayUtils';
import BottomNav from './BottomNav';

// Shared pieces of the phone layout. Plain values, no theme tokens, so each
// screen reads on its own.

export function TrophyCount({ count }) {
  return (
    <div className="flex items-center gap-1.5 px-3 py-2 bg-[#F2F2F2] rounded-full text-sm font-semibold text-[#1B1B1B] flex-shrink-0">
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#2E7D32" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M6 9a6 6 0 0 0 12 0V5H6v4Z" /><path d="M6 5H4a2 2 0 0 0 0 4h2" /><path d="M18 5h2a2 2 0 0 1 0 4h-2" /><path d="M9 15v4h6v-4" /><path d="M9 19h6v2H9z" />
      </svg>
      <span>{count}</span>
      <span className="sr-only">total check-ins</span>
    </div>
  );
}

/** Big title block at the top of each phone screen. */
export function MobileTitle({ kicker, title, right, children }) {
  return (
    <header className="px-5 pt-7 pb-4 flex flex-col gap-4">
      <div className="flex items-start justify-between gap-3">
        <div className="flex flex-col gap-0.5 min-w-0">
          <div className="text-[13px] font-medium text-[#6B6B6B]">{kicker}</div>
          <h1 className="m-0 text-[30px] leading-tight font-bold tracking-[-0.02em] text-[#1B1B1B] truncate">{title}</h1>
        </div>
        {right}
      </div>
      {children}
    </header>
  );
}

/** Two-option segmented control (Day | Week, Month | Year). */
export function Segmented({ label, options, value, onChange }) {
  return (
    <div role="tablist" aria-label={label} className="grid grid-cols-2 gap-0.5 h-11 p-[3px] box-border bg-[#F0F0F0] rounded-xl">
      {options.map(o => {
        const on = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            role="tab"
            aria-selected={on}
            onClick={() => onChange(o.value)}
            className={`border-0 rounded-[9px] text-sm font-semibold text-[#1B1B1B] cursor-pointer ${on ? 'bg-white shadow-[0_1px_3px_rgba(0,0,0,0.12)]' : 'bg-transparent'}`}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

const CHECK = <path d="M5 12.5l4.5 4.5L19 7.5" />;

/**
 * Round check button. Done fills with the habit colour, skipped fills with
 * its stripes, a day the habit isn't scheduled gets a dashed outline.
 */
export function HabitCircle({ color, ink, status, applicable, future, isToday, onClick, label, disabled }) {
  const style = {
    borderStyle: applicable || future ? 'solid' : 'dashed',
    borderColor: future ? '#EEEEEE' : (!applicable ? '#DDDDDD' : (status ? color : '#CCCCCC')),
    background: status === 'completed' ? color : (status === 'skipped' ? hatch(color) : (applicable ? '#FFFFFF' : 'transparent')),
    boxShadow: isToday ? '0 0 0 2px #FFFFFF, 0 0 0 4px #1B1B1B' : 'none'
  };
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      style={style}
      className="w-11 h-11 rounded-full box-border border-2 flex items-center justify-center p-0 flex-shrink-0 cursor-pointer transition-[background] duration-150 disabled:cursor-default"
    >
      {status === 'completed' && (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke={ink} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{CHECK}</svg>
      )}
    </button>
  );
}

export function Chevron({ dir }) {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={dir === 'left' ? 'M15 6l-6 6 6 6' : 'M9 6l6 6-6 6'} />
    </svg>
  );
}

export function IconButton({ label, onClick, disabled, children, className = '' }) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      disabled={disabled}
      className={`w-11 h-11 border-0 bg-transparent text-[#1B1B1B] flex items-center justify-center p-0 cursor-pointer disabled:opacity-30 disabled:cursor-default ${className}`}
    >
      {children}
    </button>
  );
}

export function LoadingScreen() {
  return <div className="flex justify-center items-center h-[60vh] text-[#6B6B6B]">Loading...</div>;
}

/**
 * Back that behaves like a native app: return to the previous screen when
 * there is one in this tab's history, else go to the parent screen.
 */
export function useBack(fallback) {
  const navigate = useNavigate();
  const location = useLocation();
  return () => {
    if (location.key !== 'default' && window.history.length > 1) navigate(-1);
    else navigate(fallback, { replace: true });
  };
}

/** Top bar for screens below a tab: back button, centred title. */
export function TopBar({ title, backLabel = 'Back', fallback, right }) {
  const back = useBack(fallback);
  return (
    <header className="sticky top-0 z-[1000] bg-white/95 backdrop-blur border-b border-[#EEEEEE] pt-[env(safe-area-inset-top)]">
      <div className="h-[52px] grid grid-cols-[1fr_auto_1fr] items-center px-1">
        <button
          type="button"
          onClick={back}
          className="justify-self-start h-11 pl-1 pr-3 flex items-center gap-0.5 border-0 bg-transparent text-[#2E7D32] text-[16px] font-medium cursor-pointer"
        >
          <Chevron dir="left" />
          {backLabel}
        </button>
        <h1 className="m-0 text-[16px] font-semibold text-[#1B1B1B] truncate max-w-[56vw]">{title}</h1>
        <div className="justify-self-end pr-2">{right}</div>
      </div>
    </header>
  );
}

/** Page frame for sub-screens. */
export function SubPage({ title, backLabel, fallback, right, children }) {
  return (
    <div className="min-h-screen bg-white text-[#1B1B1B]">
      <TopBar title={title} backLabel={backLabel} fallback={fallback} right={right} />
      <main className="px-4 pt-5 pb-28 flex flex-col gap-5 max-w-xl mx-auto">{children}</main>
      <BottomNav />
    </div>
  );
}

export function Field({ label, hint, children }) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="text-[13px] font-semibold text-[#6B6B6B]">{label}</span>
      {children}
      {hint && <span className="text-[12px] text-[#6B6B6B]">{hint}</span>}
    </label>
  );
}

export const inputClass = 'w-full h-12 px-3.5 rounded-xl border border-[#DDDDDD] bg-white text-base text-[#1B1B1B] box-border focus:outline-none focus:border-[#2E7D32] focus:ring-2 focus:ring-[#2E7D32]/20';

export function PrimaryButton({ children, disabled, type = 'submit', onClick, danger }) {
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      className={`h-12 w-full rounded-xl border-0 text-white text-[15px] font-semibold cursor-pointer disabled:opacity-50 disabled:cursor-default ${danger ? 'bg-[#C62828]' : 'bg-[#2E7D32]'}`}
    >
      {children}
    </button>
  );
}

export function SecondaryButton({ children, onClick, disabled, danger }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={`h-12 w-full rounded-xl border border-[#DDDDDD] bg-white text-[15px] font-semibold cursor-pointer disabled:opacity-50 ${danger ? 'text-[#C62828]' : 'text-[#1B1B1B]'}`}
    >
      {children}
    </button>
  );
}

export function Notice({ kind, children }) {
  if (!children) return null;
  const cls = kind === 'error' ? 'bg-[#FDECEA] text-[#B71C1C]' : 'bg-[#E8F5E9] text-[#1B5E20]';
  return <div role={kind === 'error' ? 'alert' : 'status'} className={`px-3.5 py-3 rounded-xl text-sm ${cls}`}>{children}</div>;
}
