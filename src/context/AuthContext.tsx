import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { dataService } from '../services/dataService';
import type { UserProfile } from '../types/domain';

/** Conta dupla: modo de tela da mesma conta (o papel no banco não muda). */
export type AccessMode = 'personal' | 'aluno';

type SignUpResult = { user: UserProfile | null; emailConfirmationRequired: boolean };

interface AuthContextValue {
  user: UserProfile | null;
  loading: boolean;
  isSupabaseReady: boolean;
  isOnline: boolean;
  signIn: (email: string, password: string) => Promise<UserProfile>;
  signUpPersonal: (
    input: Parameters<typeof dataService.signUpPersonal>[0]
  ) => Promise<SignUpResult>;
  signUpStudentFree: (
    input: Parameters<typeof dataService.signUpStudentFree>[0]
  ) => Promise<SignUpResult>;
  acceptStudentInviteSignUp: (
    input: Parameters<typeof dataService.acceptStudentInviteSignUp>[0]
  ) => Promise<SignUpResult>;
  refreshSession: () => Promise<UserProfile | null>;
  signOut: () => Promise<void>;
  /** Usuário realmente logado (no modo Ver como, `user` é o perfil visualizado). */
  realUser: UserProfile | null;
  /** Modo "Ver como" do admin: perfil visualizado, somente leitura. */
  viewAs: UserProfile | null;
  startViewAs: (target: UserProfile) => void;
  stopViewAs: () => void;
  /** Conta dupla: personal/admin com ficha de aluno vinculada (escolhe o modo ao entrar). */
  isDualAccount: boolean;
  /** Modo atual da conta dupla (null = ainda não escolheu neste aparelho). */
  accessMode: AccessMode | null;
  /** Troca o modo sem deslogar e lembra a escolha neste aparelho. */
  switchAccessMode: (mode: AccessMode) => void;
}

const ACCESS_MODE_PREFIX = 'foc_access_mode:';

function readStoredAccessMode(userId: string): AccessMode | null {
  try {
    const raw = window.localStorage.getItem(`${ACCESS_MODE_PREFIX}${userId}`);
    return raw === 'aluno' || raw === 'personal' ? raw : null;
  } catch {
    return null;
  }
}

/** Mesma conta vista como aluno: só contexto de tela; o RLS continua sendo a barreira. */
export function asStudentMode(account: UserProfile): UserProfile {
  return {
    ...account,
    role: 'aluno',
    accountRole: account.role,
    studentRecordId: account.ownStudentRecordId,
    selfCoached: account.ownStudentTrainerId === account.id,
  };
}

const VIEW_AS_KEY = 'foc_view_as';

function readStoredViewAs(): UserProfile | null {
  try {
    const raw = window.sessionStorage.getItem(VIEW_AS_KEY);
    return raw ? (JSON.parse(raw) as UserProfile) : null;
  } catch {
    return null;
  }
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [viewAsTarget, setViewAsTarget] = useState<UserProfile | null>(() => readStoredViewAs());
  // Só o admin pode usar "Ver como"; para qualquer outro papel o modo é ignorado
  const viewAs = user?.role === 'admin' ? viewAsTarget : null;

  useEffect(() => {
    dataService.setViewAsReadOnly(Boolean(viewAs));
  }, [viewAs]);

  const startViewAs = useCallback(
    (target: UserProfile) => {
      if (user?.role !== 'admin' || target.role === 'admin') return;
      try {
        window.sessionStorage.setItem(VIEW_AS_KEY, JSON.stringify(target));
      } catch {
        // segue só em memória
      }
      dataService.setViewAsReadOnly(true);
      setViewAsTarget(target);
    },
    [user?.role]
  );

  const stopViewAs = useCallback(() => {
    try {
      window.sessionStorage.removeItem(VIEW_AS_KEY);
    } catch {
      // ignora
    }
    dataService.setViewAsReadOnly(false);
    setViewAsTarget(null);
  }, []);
  const isDualAccount = Boolean(user && user.role !== 'aluno' && user.ownStudentRecordId);
  const [modeChoice, setModeChoice] = useState<{ userId: string; mode: AccessMode | null } | null>(
    null
  );
  const accessMode: AccessMode | null =
    isDualAccount && user
      ? modeChoice?.userId === user.id
        ? modeChoice.mode
        : readStoredAccessMode(user.id)
      : null;

  const switchAccessMode = useCallback(
    (mode: AccessMode) => {
      if (!user) return;
      try {
        window.localStorage.setItem(`${ACCESS_MODE_PREFIX}${user.id}`, mode);
      } catch {
        // segue só em memória
      }
      setModeChoice({ userId: user.id, mode });
    },
    [user]
  );

  // Memorizado: telas com useEffect([user]) não podem receber objeto novo a cada render
  const studentModeUser = useMemo(
    () => (isDualAccount && accessMode === 'aluno' && user ? asStudentMode(user) : null),
    [isDualAccount, accessMode, user]
  );

  const [loading, setLoading] = useState(true);
  const [isOnline, setIsOnline] = useState(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  useEffect(() => {
    let active = true;
    dataService
      .getSessionUser()
      .then((sessionUser) => {
        if (active) setUser(sessionUser);
      })
      .catch(() => {
        if (active) setUser(null);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    // Sessão encerrada por qualquer caminho (outra aba, token revogado): limpa o cache offline
    const unsubscribeAuth = dataService.onSignedOut(() => {
      if (active) setUser(null);
    });

    // Rede voltou: revalida a sessão em segundo plano (sem pedir login) e envia a fila offline
    const handleOnline = () => {
      setIsOnline(true);
      void dataService
        .getSessionUser()
        .then((sessionUser) => {
          if (active && sessionUser) setUser(sessionUser);
        })
        .catch(() => {});
    };
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      active = false;
      unsubscribeAuth();
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  const signIn = useCallback(async (email: string, password: string) => {
    const logged = await dataService.signIn(email, password);
    setUser(logged);
    return logged;
  }, []);

  const signUpPersonal = useCallback(
    async (input: Parameters<typeof dataService.signUpPersonal>[0]) => {
      const result = await dataService.signUpPersonal(input);
      if (result.user) {
        setUser(result.user);
      }
      return result;
    },
    []
  );

  const signUpStudentFree = useCallback(
    async (input: Parameters<typeof dataService.signUpStudentFree>[0]) => {
      const result = await dataService.signUpStudentFree(input);
      if (result.user) {
        setUser(result.user);
      }
      return result;
    },
    []
  );

  const acceptStudentInviteSignUp = useCallback(
    async (input: Parameters<typeof dataService.acceptStudentInviteSignUp>[0]) => {
      const result = await dataService.acceptStudentInviteSignUp(input);
      if (result.user) {
        setUser(result.user);
      }
      return result;
    },
    []
  );

  const refreshSession = useCallback(async () => {
    const refreshed = await dataService.getSessionUser();
    setUser(refreshed);
    return refreshed;
  }, []);

  const signOut = useCallback(async () => {
    stopViewAs();
    await dataService.signOut();
    setUser(null);
  }, [stopViewAs]);

  return (
    <AuthContext.Provider
      value={{
        user: viewAs ?? studentModeUser ?? user,
        realUser: user,
        viewAs,
        startViewAs,
        stopViewAs,
        isDualAccount,
        accessMode,
        switchAccessMode,
        loading,
        isSupabaseReady: dataService.isSupabaseReady(),
        isOnline,
        signIn,
        signUpPersonal,
        signUpStudentFree,
        acceptStudentInviteSignUp,
        refreshSession,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth deve ser usado dentro de AuthProvider.');
  return ctx;
}
