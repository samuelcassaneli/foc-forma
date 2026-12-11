import { useEffect, useState, type ReactNode } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useParams } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ToastProvider } from './components/ToastProvider';
import { AppShell } from './components/AppShell';
import { TrainerPaywallGate } from './components/TrainerPaywallGate';
import { StudentBasicDataStep } from './components/StudentBasicDataStep';
import { AccessModeChooser } from './components/AccessModeSwitch';
import { SubscriptionAccessContext } from './context/SubscriptionAccessContext';
import { LandingPage } from './pages/LandingPage';
import { SubscribePage } from './pages/SubscribePage';
import { AuthPage } from './pages/AuthPage';
import { StudentSignUpPage } from './pages/StudentSignUpPage';
import { SubscriptionPage } from './pages/trainer/SubscriptionPage';
import { StudentInvitePage } from './pages/StudentInvitePage';
import { FindTrainerDirectoryPage } from './pages/FindTrainerDirectoryPage';
import { TrainerDashboardPage } from './pages/trainer/TrainerDashboardPage';
import { StudentsPage } from './pages/trainer/StudentsPage';
import { StudentDetailPage } from './pages/trainer/StudentDetailPage';
import { WorkoutsBuilderPage } from './pages/trainer/WorkoutsBuilderPage';
import { ExercisesLibraryPage } from './pages/trainer/ExercisesLibraryPage';
import { StudentWorkoutPage } from './pages/student/StudentWorkoutPage';
import { StudentPrivacyPage } from './pages/student/StudentPrivacyPage';
import { AssessmentsPage } from './pages/AssessmentsPage';
import { EvolutionPage } from './pages/EvolutionPage';
import { PaymentsPage } from './pages/PaymentsPage';
import { CommunityPage } from './pages/CommunityPage';
import { HomeWorkoutsPage } from './pages/HomeWorkoutsPage';
import { ConsultoriasPage } from './pages/ConsultoriasPage';
import { PublicProfileSettingsPage } from './pages/trainer/PublicProfileSettingsPage';
import { PublicTrainerProfilePage } from './pages/PublicTrainerProfilePage';
import { AdminDashboardPage } from './pages/admin/AdminDashboardPage';
import { ResetPasswordPage } from './pages/ResetPasswordPage';
import { TrainerActivationPage } from './pages/trainer/TrainerActivationPage';
import { ChangePasswordPage } from './pages/account/ChangePasswordPage';
import { appPath } from './lib/appBase';
import { isOwnerExempt } from './lib/ownerBypass';
import { dataService } from './services/dataService';
import type { TrainerSubscriptionAccess, UserRole } from './types/domain';

function homePathForRole(role: UserRole): string {
  if (role === 'admin') return appPath('/admin');
  if (role === 'personal') return appPath('/personal');
  return appPath('/aluno');
}

function RoleRoute({
  allowedRole,
  requireActiveSubscription = false,
  children,
}: {
  allowedRole: UserRole;
  requireActiveSubscription?: boolean;
  children: ReactNode;
}) {
  const { user, loading, viewAs, isDualAccount, accessMode } = useAuth();
  const [subAccess, setSubAccess] = useState<TrainerSubscriptionAccess | null>(null);

  // Todo personal (exceto o dono/admin) carrega o status da assinatura; o bloqueio só vale
  // nas rotas com requireActiveSubscription (a área "Minha Assinatura" fica sempre acessível).
  // "Ver como" do admin: sem paywall (a assinatura consultada seria a do próprio admin)
  const needsPaywallCheck =
    Boolean(user) && user?.role === 'personal' && !isOwnerExempt(user) && !viewAs;

  const checkSubscription = async () => {
    if (!user || !needsPaywallCheck) return;
    try {
      const status = await dataService.getMySubscriptionStatus(user);
      setSubAccess(status);
    } catch (err) {
      // M14: sem rede e sem status recente em cache não dá para saber — não bloqueia o personal
      // por falta de internet (o servidor continua exigindo a assinatura para gravar)
      if (err instanceof Error && err.name === 'OfflineError') {
        setSubAccess({
          isExempt: false,
          hasAccess: true,
          status: 'sem_assinatura',
          planCode: 'personal_ilimitado',
          monthlyAmountCents: 3990,
          offlineUnknown: true,
        });
        return;
      }
      setSubAccess({
        isExempt: false,
        hasAccess: false,
        status: 'sem_assinatura',
        planCode: 'personal_ilimitado',
        monthlyAmountCents: 3990,
      });
    } finally {
    }
  };

  useEffect(() => {
    if (!needsPaywallCheck) {
      setSubAccess(null);
      return;
    }
    void checkSubscription();
  }, [user?.id, user?.email, user?.role, needsPaywallCheck]);

  if (loading) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-[#f7f8f7] text-sm text-[#4a5058]">
        Carregando FOC Forma...
      </div>
    );
  }
  if (!user) {
    return <Navigate to={appPath('/entrar')} replace />;
  }
  // Conta dupla (personal/admin que também é aluno): escolhe o modo antes de entrar
  if (isDualAccount && !viewAs && !accessMode) {
    return <AccessModeChooser />;
  }
  if (user.role !== allowedRole) {
    return <Navigate to={homePathForRole(user.role)} replace />;
  }

  // Hard Paywall para Personal sem assinatura ativa (Dono / Admin têm bypass total)
  if (needsPaywallCheck) {
    // Loader só na 1ª consulta: rechecagens não desmontam a tela atual
    if (!subAccess) {
      return (
        <div className="flex min-h-dvh items-center justify-center bg-[#f7f8f7] text-sm text-[#4a5058]">
          Verificando status da assinatura...
        </div>
      );
    }
    if (requireActiveSubscription && !subAccess.hasAccess) {
      return <TrainerPaywallGate access={subAccess} onRecheck={checkSubscription} />;
    }
  }

  // F5: aluno sem personal informa nascimento e sexo antes de usar o app (nada inventado)
  const needsBasicData =
    user.role === 'aluno' && !viewAs && !user.studentRecordId && (!user.birthDate || !user.sex);

  return (
    <SubscriptionAccessContext.Provider value={{ access: subAccess, refresh: checkSubscription }}>
      <AppShell>{needsBasicData ? <StudentBasicDataStep /> : children}</AppShell>
    </SubscriptionAccessContext.Provider>
  );
}

function AppRootRedirect() {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-[#f7f8f7] text-sm text-[#4a5058]">
        Carregando FOC Forma...
      </div>
    );
  }
  if (!user) return <Navigate to={appPath('/entrar')} replace />;
  return <Navigate to={homePathForRole(user.role)} replace />;
}

function LegacyInviteRedirect() {
  const { token = '' } = useParams();
  return <Navigate to={appPath(`/convite/${token}`)} replace />;
}

function LegacyPublicProfileRedirect() {
  const { slug = '' } = useParams();
  return <Navigate to={appPath(`/p/${slug}`)} replace />;
}

export function AppRoutes() {
  return (
    <Routes>
      {/* Raiz: Landing Page de vendas e fluxo de assinatura do Personal */}
      <Route path="/" element={<LandingPage />} />
      <Route path="/assinar" element={<SubscribePage />} />

      {/* App PWA sob /app */}
      <Route path="/app" element={<AppRootRedirect />} />
      <Route path="/app/entrar" element={<AuthPage />} />
      <Route path="/app/redefinir-senha" element={<ResetPasswordPage />} />
      <Route path="/app/personal/ativar" element={<TrainerActivationPage />} />
      <Route path="/app/cadastro" element={<StudentSignUpPage />} />
      <Route path="/app/convite/:token" element={<StudentInvitePage />} />
      <Route path="/app/personais" element={<FindTrainerDirectoryPage />} />
      <Route path="/app/p/:slug" element={<PublicTrainerProfilePage />} />

      {/* Rota exclusiva do Dono / Admin (RBAC frontend + RLS backend) */}
      <Route
        path="/app/admin"
        element={
          <RoleRoute allowedRole="admin">
            <AdminDashboardPage />
          </RoleRoute>
        }
      />

      {/* Rotas exclusivas do Personal Trainer (Hard Paywall + Bypass do Dono) */}
      <Route
        path="/app/personal"
        element={
          <RoleRoute allowedRole="personal" requireActiveSubscription>
            <TrainerDashboardPage />
          </RoleRoute>
        }
      />
      <Route
        path="/app/personal/alunos"
        element={
          <RoleRoute allowedRole="personal" requireActiveSubscription>
            <StudentsPage />
          </RoleRoute>
        }
      />
      <Route
        path="/app/personal/alunos/:id"
        element={
          <RoleRoute allowedRole="personal" requireActiveSubscription>
            <StudentDetailPage />
          </RoleRoute>
        }
      />
      <Route
        path="/app/personal/treinos"
        element={
          <RoleRoute allowedRole="personal" requireActiveSubscription>
            <WorkoutsBuilderPage />
          </RoleRoute>
        }
      />
      <Route
        path="/app/personal/exercicios"
        element={
          <RoleRoute allowedRole="personal" requireActiveSubscription>
            <ExercisesLibraryPage />
          </RoleRoute>
        }
      />
      <Route
        path="/app/personal/avaliacoes"
        element={
          <RoleRoute allowedRole="personal" requireActiveSubscription>
            <AssessmentsPage />
          </RoleRoute>
        }
      />
      <Route
        path="/app/personal/evolucao"
        element={
          <RoleRoute allowedRole="personal" requireActiveSubscription>
            <EvolutionPage />
          </RoleRoute>
        }
      />
      <Route
        path="/app/personal/pagamentos"
        element={
          <RoleRoute allowedRole="personal" requireActiveSubscription>
            <PaymentsPage />
          </RoleRoute>
        }
      />
      <Route
        path="/app/personal/comunidade"
        element={
          <RoleRoute allowedRole="personal" requireActiveSubscription>
            <CommunityPage />
          </RoleRoute>
        }
      />
      <Route
        path="/app/personal/em-casa"
        element={
          <RoleRoute allowedRole="personal" requireActiveSubscription>
            <HomeWorkoutsPage />
          </RoleRoute>
        }
      />
      <Route
        path="/app/personal/consultorias"
        element={
          <RoleRoute allowedRole="personal" requireActiveSubscription>
            <ConsultoriasPage />
          </RoleRoute>
        }
      />
      <Route
        path="/app/personal/assinatura"
        element={
          <RoleRoute allowedRole="personal">
            <SubscriptionPage />
          </RoleRoute>
        }
      />
      <Route
        path="/app/personal/perfil-publico"
        element={
          <RoleRoute allowedRole="personal" requireActiveSubscription>
            <PublicProfileSettingsPage />
          </RoleRoute>
        }
      />

      {/* Rotas exclusivas do Aluno */}
      <Route
        path="/app/aluno"
        element={
          <RoleRoute allowedRole="aluno">
            <StudentWorkoutPage />
          </RoleRoute>
        }
      />
      <Route
        path="/app/aluno/avaliacoes"
        element={
          <RoleRoute allowedRole="aluno">
            <AssessmentsPage />
          </RoleRoute>
        }
      />
      <Route
        path="/app/aluno/evolucao"
        element={
          <RoleRoute allowedRole="aluno">
            <EvolutionPage />
          </RoleRoute>
        }
      />
      <Route
        path="/app/aluno/pagamentos"
        element={
          <RoleRoute allowedRole="aluno">
            <PaymentsPage />
          </RoleRoute>
        }
      />
      <Route
        path="/app/aluno/comunidade"
        element={
          <RoleRoute allowedRole="aluno">
            <CommunityPage />
          </RoleRoute>
        }
      />
      <Route
        path="/app/aluno/em-casa"
        element={
          <RoleRoute allowedRole="aluno">
            <HomeWorkoutsPage />
          </RoleRoute>
        }
      />
      <Route
        path="/app/aluno/consultorias"
        element={
          <RoleRoute allowedRole="aluno">
            <ConsultoriasPage />
          </RoleRoute>
        }
      />
      <Route
        path="/app/aluno/privacidade"
        element={
          <RoleRoute allowedRole="aluno">
            <StudentPrivacyPage />
          </RoleRoute>
        }
      />

      <Route
        path="/app/admin/senha"
        element={
          <RoleRoute allowedRole="admin">
            <ChangePasswordPage />
          </RoleRoute>
        }
      />
      <Route
        path="/app/personal/senha"
        element={
          <RoleRoute allowedRole="personal">
            <ChangePasswordPage />
          </RoleRoute>
        }
      />
      <Route
        path="/app/aluno/senha"
        element={
          <RoleRoute allowedRole="aluno">
            <ChangePasswordPage />
          </RoleRoute>
        }
      />

      {/* Compatibilidade com links antigos antes da divisão / e /app */}
      <Route path="/entrar" element={<Navigate to="/app/entrar" replace />} />
      <Route path="/redefinir-senha" element={<LegacyResetRedirect />} />
      <Route path="/personais" element={<Navigate to="/app/personais" replace />} />
      <Route path="/admin" element={<Navigate to="/app/admin" replace />} />
      <Route path="/personal" element={<Navigate to="/app/personal" replace />} />
      <Route path="/personal/*" element={<Navigate to="/app/personal" replace />} />
      <Route path="/aluno" element={<Navigate to="/app/aluno" replace />} />
      <Route path="/aluno/*" element={<Navigate to="/app/aluno" replace />} />
      <Route path="/convite/:token" element={<LegacyInviteRedirect />} />
      <Route path="/p/:slug" element={<LegacyPublicProfileRedirect />} />

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

/** Link antigo /redefinir-senha: preserva o token do endereço ao ir para /app/redefinir-senha. */
function LegacyResetRedirect() {
  if (typeof window !== 'undefined') {
    window.location.replace(`/app/redefinir-senha${window.location.search}${window.location.hash}`);
  }
  return null;
}

export default function App() {
  return (
    <ToastProvider>
      <AuthProvider>
        <BrowserRouter>
          <AppRoutes />
        </BrowserRouter>
      </AuthProvider>
    </ToastProvider>
  );
}
