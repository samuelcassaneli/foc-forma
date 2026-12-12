import { Presence, motionExitMs } from './Motion';
import {
  createContext,
  useCallback,
  useContext,
  useState,
  useEffect,
  useRef,
  type ReactNode,
} from 'react';
import { AlertTriangle, CheckCircle2, Info, X, XCircle } from 'lucide-react';
import { ICON_STROKE } from './ui';

type ToastTone = 'success' | 'warning' | 'error' | 'info';

interface ToastItem {
  id: string;
  closing?: boolean;
  tone: ToastTone;
  title: string;
  description?: string;
}

interface ToastContextValue {
  notify: (toast: Omit<ToastItem, 'id'>) => void;
  success: (title: string, description?: string) => void;
  warning: (title: string, description?: string) => void;
  error: (title: string, description?: string) => void;
  info: (title: string, description?: string) => void;
  clear: () => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const timers = useRef(new Set<number>());
  useEffect(() => () => {
    timers.current.forEach(timer => window.clearTimeout(timer));
    timers.current.clear();
  }, []);

  const dismiss = useCallback((id: string) => {
    setItems(prev => prev.map(item => item.id === id ? { ...item, closing: true } : item));
    const timer = window.setTimeout(() => {
      timers.current.delete(timer);
      setItems(prev => prev.filter(item => item.id !== id));
    }, motionExitMs());
    timers.current.add(timer);
  }, []);

  const notify = useCallback(
    (toast: Omit<ToastItem, 'id'>) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setItems((prev) => [...prev.slice(-3), { ...toast, id }]);
      const timer = window.setTimeout(() => {
        timers.current.delete(timer);
        dismiss(id);
      }, 5000);
      timers.current.add(timer);
    },
    [dismiss]
  );

  const value: ToastContextValue = {
    notify,
    clear: () => items.forEach(item => dismiss(item.id)),
    success: (title, description) => notify({ tone: 'success', title, description }),
    warning: (title, description) => notify({ tone: 'warning', title, description }),
    error: (title, description) => notify({ tone: 'error', title, description }),
    info: (title, description) => notify({ tone: 'info', title, description }),
  };

  const styles: Record<ToastTone, { box: string; icon: typeof CheckCircle2; iconColor: string }> = {
    success: {
      box: 'border-success-line bg-success-soft text-ink',
      icon: CheckCircle2,
      iconColor: 'text-success',
    },
    warning: {
      box: 'border-warning-line bg-warning-soft text-ink',
      icon: AlertTriangle,
      iconColor: 'text-warning',
    },
    error: {
      box: 'border-danger-line bg-danger-soft text-ink',
      icon: XCircle,
      iconColor: 'text-danger',
    },
    info: {
      box: 'border-brand-line bg-brand-soft text-ink',
      icon: Info,
      iconColor: 'text-brand-ink',
    },
  };

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div
        aria-live="polite"
        aria-label="Notificações do sistema"
        className="pointer-events-none fixed inset-x-4 bottom-20 z-50 flex flex-col items-end gap-2 md:inset-x-auto md:bottom-6 md:right-6 md:w-96"
      >
        {items.map((item) => {
          const cfg = styles[item.tone];
          const Icon = cfg.icon;
          return (
            <Presence key={item.id} open={!item.closing} kind="toast">
            <div
              role={item.tone === 'error' ? 'alert' : 'status'}
              className={`pointer-events-auto flex w-full items-start gap-3 rounded-card border p-3.5 shadow-raised ${cfg.box}`}
            >
              <Icon className={`mt-0.5 h-5 w-5 shrink-0 ${cfg.iconColor}`} strokeWidth={ICON_STROKE} aria-hidden="true" />
              <div className="min-w-0 flex-1 text-sm">
                <p className="font-semibold text-ink">{item.title}</p>
                {item.description && (
                  <p className="mt-0.5 leading-relaxed text-ink-secondary">{item.description}</p>
                )}
              </div>
              <button
                type="button"
                onClick={() => dismiss(item.id)}
                aria-label="Fechar aviso"
                className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-control text-ink-secondary hover:bg-surface-subtle hover:text-ink"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
            </Presence>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    // Fallback seguro para testes isolados sem ToastProvider
    return {
      clear: () => {},
      notify: () => {},
      success: () => {},
      warning: () => {},
      error: () => {},
      info: () => {},
    };
  }
  return ctx;
}
