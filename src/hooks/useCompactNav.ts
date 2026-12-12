import { useEffect, useState } from 'react';

/** Keep navigation reachable while freeing space during downward scrolling. */
export function useCompactNav(route: string, menuOpen: boolean) {
  const [compact, setCompact] = useState(false);
  useEffect(() => {
    setCompact(false);
    let previous = Math.max(0, window.scrollY);
    let travelled = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const onScroll = () => {
      const current = Math.max(0, window.scrollY);
      const delta = current - previous;
      previous = current;
      if (delta === 0) return;
      travelled = Math.sign(delta) === Math.sign(travelled) ? travelled + delta : delta;
      if (current < 48 || travelled < -6) setCompact(false);
      else if (travelled > 10 && !menuOpen) setCompact(true);
      clearTimeout(timer);
      timer = setTimeout(() => { setCompact(false); travelled = 0; }, 700);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      clearTimeout(timer);
    };
  }, [route, menuOpen]);
  return compact && !menuOpen;
}
