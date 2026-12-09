import {
  createContext,
  useCallback,
  useContext,
  useState,
  type ReactNode,
} from 'react';
import { AlertTriangle, CheckCircle2, Info, X, XCircle } from 'lucide-react';

type ToastTone = 'success' | 'warning' | 'error' | 'info';

interface ToastItem {
  id: string;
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
}

const ToastContext = createContext<ToastContextValue | null>(null);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);

  const dismiss = useCallback((id: string) => {
    setItems((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const notify = useCallback(
    (toast: Omit<ToastItem, 'id'>) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setItems((prev) => [...prev.slice(-3), { ...toast, id }]);
      window.setTimeout(() => {
        setItems((prev) => prev.filter((item) => item.id !== id));
      }, 5000);
    },
    []
  );

  const value: ToastContextValue = {
    notify,
    success: (title, description) => notify({ tone: 'success', title, description }),
    warning: (title, description) => notify({ tone: 'warning', title, description }),
    error: (title, description) => notify({ tone: 'error', title, description }),
    info: (title, description) => notify({ tone: 'info', title, description }),
  };

  const styles: Record<ToastTone, { box: string; icon: typeof CheckCircle2; iconColor: string }> = {
    success: {
      box: 'border-[#bde4d0] bg-[#f3fbf6] text-[#16181C]',
      icon: CheckCircle2,
      iconColor: 'text-[#157F4C]',
    },
    warning: {
      box: 'border-[#f2d6a6] bg-[#fff9ef] text-[#16181C]',
      icon: AlertTriangle,
      iconColor: 'text-[#9A5B00]',
    },
    error: {
      box: 'border-[#f4c6c5] bg-[#fff4f4] text-[#16181C]',
      icon: XCircle,
      iconColor: 'text-[#B92B27]',
    },
    info: {
      box: 'border-[#b7e6ec] bg-[#f2fafb] text-[#16181C]',
      icon: Info,
      iconColor: 'text-[#0E7482]',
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
            <div
              key={item.id}
              role={item.tone === 'error' ? 'alert' : 'status'}
              className={`pointer-events-auto flex w-full items-start gap-3 rounded-xl border p-3.5 shadow-md ${cfg.box}`}
            >
              <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${cfg.iconColor}`} aria-hidden="true" />
              <div className="min-w-0 flex-1 text-xs">
                <p className="font-semibold text-[#16181C]">{item.title}</p>
                {item.description && (
                  <p className="mt-0.5 leading-relaxed text-[#4a5058]">{item.description}</p>
                )}
              </div>
              <button
                type="button"
                onClick={() => dismiss(item.id)}
                aria-label="Fechar aviso"
                className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-[#4a5058] hover:bg-black/5"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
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
      notify: () => {},
      success: () => {},
      warning: () => {},
      error: () => {},
      info: () => {},
    };
  }
  return ctx;
}
