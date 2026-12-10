import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { dataService } from '../services/dataService';
import type { UserProfile } from '../types/domain';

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
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<UserProfile | null>(null);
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
    await dataService.signOut();
    setUser(null);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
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
