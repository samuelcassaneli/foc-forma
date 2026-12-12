import { useEffect, useState } from 'react';
import { Button } from './ui';

/** Open PWA tabs retain old JavaScript even after a new worker takes control. */
export function AppUpdateNotice() {
  const [available, setAvailable] = useState(false);
  useEffect(() => {
    if (!import.meta.env.PROD) return;
    let active = true;
    const check = async () => {
      try {
        const response = await fetch('/version.json', { cache: 'no-store' });
        if (!response.ok) return;
        const version = await response.json();
        if (active && version.build !== __APP_BUILD__) setAvailable(true);
        const registration = await navigator.serviceWorker?.getRegistration();
        await registration?.update();
      } catch { /* Offline: keep the current app and unsaved work. */ }
    };
    void check();
    const onVisible = () => { if (!document.hidden) void check(); };
    document.addEventListener('visibilitychange', onVisible);
    const timer = window.setInterval(check, 300_000);
    return () => { active = false; clearInterval(timer); document.removeEventListener('visibilitychange', onVisible); };
  }, []);
  if (!available) return null;
  return <div role="status" className="flex flex-wrap items-center justify-between gap-3 border-b border-brand-line bg-brand-soft px-4 py-3 text-sm text-brand-ink">
    <span>Nova versão disponível. Salve seu trabalho antes de atualizar.</span>
    <Button variant="secondary" onClick={() => window.location.reload()}>Atualizar agora</Button>
  </div>;
}
