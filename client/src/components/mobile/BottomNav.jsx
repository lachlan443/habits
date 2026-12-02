import React, { useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';

const TABS = [
  {
    to: '/',
    label: 'Habits',
    icon: <><circle cx="12" cy="12" r="9" /><path d="M8 12.5l2.8 2.8L16.5 9.5" /></>
  },
  {
    to: '/progress',
    label: 'Progress',
    icon: <><rect x="3" y="3" width="5" height="5" rx="1" /><rect x="9.5" y="3" width="5" height="5" rx="1" /><rect x="16" y="3" width="5" height="5" rx="1" /><rect x="3" y="9.5" width="5" height="5" rx="1" /><rect x="9.5" y="9.5" width="5" height="5" rx="1" /><rect x="3" y="16" width="5" height="5" rx="1" /></>
  },
  {
    to: '/you',
    label: 'You',
    icon: <><circle cx="12" cy="8" r="4" /><path d="M4 21v-1a6 6 0 0 1 6-6h4a6 6 0 0 1 6 6v1" /></>
  }
];

/** Which tab a path belongs to: settings and archive live under You. */
export function tabForPath(pathname) {
  if (pathname.startsWith('/progress') || pathname.startsWith('/habit/')) return '/progress';
  if (pathname.startsWith('/you') || pathname.startsWith('/settings') || pathname.startsWith('/archive')) return '/you';
  return '/';
}

function BottomNav() {
  const { pathname } = useLocation();
  const active = tabForPath(pathname);

  // Keep page content clear of the fixed bar (see .has-bottom-nav in index.css).
  useEffect(() => {
    document.body.classList.add('has-bottom-nav');
    return () => document.body.classList.remove('has-bottom-nav');
  }, []);

  return (
    <nav
      aria-label="Main"
      className="fixed left-0 right-0 bottom-0 z-[1500] bg-white border-t border-[#E4E4DE] grid grid-cols-3 pb-[env(safe-area-inset-bottom)]"
    >
      {TABS.map(t => {
        const on = t.to === active;
        return (
          <Link
            key={t.to}
            to={t.to}
            aria-current={on ? 'page' : undefined}
            className={`h-16 flex flex-col items-center justify-center gap-1 text-[11px] no-underline ${on ? 'text-[#1B5E20] font-bold' : 'text-[#5F5F5A] font-medium'}`}
          >
            <span className={`w-14 h-[30px] rounded-full flex items-center justify-center ${on ? 'bg-[#E8F5E9]' : ''}`}>
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                {t.icon}
              </svg>
            </span>
            {t.label}
          </Link>
        );
      })}
    </nav>
  );
}

export default BottomNav;
