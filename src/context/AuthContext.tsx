import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { dataService } from '../services/dataService';
import type { UserProfile } from '../types/domain';

interface AuthContextValue {
  user: UserProfile | null;
  loading: boolean;
  isSupabaseReady: boolean;
  isOnline: boolean;
  signIn: (email: string, password: string) => Promise<UserProfile>;
  signUpPersonal: (input: {
    fullName: string;
    email: string;
    password: string;
    cref?: string;
    phone?: string;
  }) => Promise<{ user: UserProfile | null; emailConfirmationRequired: boolean }>;
  acceptStudentInviteSignUp: (input: {
    inviteToken: string;
    password: string;
  }) => Promise<{ user: UserProfile | null; emailConfirmationRequired: boolean }>;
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
      .finally(() => {
        if (active) setLoading(false);
      });

    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      active = false;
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
    async (input: {
      fullName: string;
      email: string;
      password: string;
      cref?: string;
      phone?: string;
    }) => {
      const result = await dataService.signUpPersonal(input);
      if (result.user) {
        setUser(result.user);
      }
      return result;
    },
    []
  );

  const acceptStudentInviteSignUp = useCallback(
    async (input: { inviteToken: string; password: string }) => {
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
