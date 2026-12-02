import { useEffect, useState } from 'react';

// Below Tailwind's `sm` breakpoint the app uses the phone layout
// (bottom tabs, Day/Week board). At 640px and up it's the desktop board.
const QUERY = '(max-width: 639.98px)';

function matches() {
  return typeof window !== 'undefined' && !!window.matchMedia && window.matchMedia(QUERY).matches;
}

export function useIsMobile() {
  const [isMobile, setIsMobile] = useState(matches);

  useEffect(() => {
    if (!window.matchMedia) return undefined;
    const mql = window.matchMedia(QUERY);
    const onChange = () => setIsMobile(mql.matches);
    onChange();
    mql.addEventListener('change', onChange);
    return () => mql.removeEventListener('change', onChange);
  }, []);

  return isMobile;
}
