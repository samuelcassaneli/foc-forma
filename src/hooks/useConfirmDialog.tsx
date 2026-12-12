import { useEffect, useRef, useState } from 'react';
import { ConfirmDialog } from '../components/admin/ConfirmDialog';
import { motionExitMs, PresenceBoundary } from '../components/Motion';

/** Same confirmation guard as before, with an accessible animated dialog. */
export function useConfirmDialog() {
  const [message, setMessage] = useState<string | null>(null);
  const resolver = useRef<((confirmed: boolean) => void) | null>(null);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => {
    window.clearTimeout(timer.current);
    resolver.current?.(false);
    resolver.current = null;
  }, []);
  const confirm = (description: string) => new Promise<boolean>(resolve => {
    // Ignore repeated requests while the same confirmation is open/closing.
    if (resolver.current) { resolve(false); return; }
    resolver.current = resolve;
    setMessage(description);
  });
  const finish = (confirmed: boolean) => {
    setMessage(null);
    timer.current = window.setTimeout(() => {
      resolver.current?.(confirmed);
      resolver.current = null;
    }, motionExitMs());
  };
  const dialog = <PresenceBoundary>{message && <ConfirmDialog
    title="Confirmar ação"
    description={<p className="whitespace-pre-line">{message}</p>}
    confirmLabel="Confirmar"
    tone="danger"
    onConfirm={() => finish(true)}
    onCancel={() => finish(false)}
  />}</PresenceBoundary>;
  return { confirm, dialog };
}
