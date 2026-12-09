import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ToastProvider } from './components/ToastProvider';
import { AppShell } from './components/AppShell';
import { AuthPage } from './pages/AuthPage';
import { StudentInvitePage } from './pages/StudentInvitePage';
import { FindTrainerDirectoryPage } from './pages/FindTrainerDirectoryPage';
import { TrainerDashboardPage } from './pages/trainer/TrainerDashboardPage';
import { StudentsPage } from './pages/trainer/StudentsPage';
import { WorkoutsBuilderPage } from './pages/trainer/WorkoutsBuilderPage';
import { ExercisesLibraryPage } from './pages/trainer/ExercisesLibraryPage';
import { StudentWorkoutPage } from './pages/student/StudentWorkoutPage';
import { StudentPrivacyPage } from './pages/student/StudentPrivacyPage';
import { AssessmentsPage } from './pages/AssessmentsPage';
import { EvolutionPage } from './pages/EvolutionPage';
import { PaymentsPage } from './pages/PaymentsPage';
import { CommunityPage } from './pages/CommunityPage';
import { HomeWorkoutsPage } from './pages/HomeWorkoutsPage';
import { PublicProfileSettingsPage } from './pages/trainer/PublicProfileSettingsPage';
import { PublicTrainerProfilePage } from './pages/PublicTrainerProfilePage';
import { AdminDashboardPage } from './pages/admin/AdminDashboardPage';
import type { UserRole } from './types/domain';
import type { ReactNode } from 'react';

function homePathForRole(role: UserRole): string {
  if (role === 'admin') return '/admin';
  if (role === 'personal') return '/personal';
  return '/aluno';
}

function RoleRoute({
  allowedRole,
  children,
}: {
  allowedRole: UserRole;
  children: ReactNode;
}) {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-[#f7f8f7] text-sm text-[#4a5058]">
        Carregando FOC Forma...
      </div>
    );
  }
  if (!user) {
    return <Navigate to="/entrar" replace />;
  }
  if (user.role !== allowedRole) {
    return <Navigate to={homePathForRole(user.role)} replace />;
  }
  return <AppShell>{children}</AppShell>;
}

function RootRedirect() {
  const { user, loading } = useAuth();
  if (loading) return null;
  if (!user) return <Navigate to="/entrar" replace />;
  return <Navigate to={homePathForRole(user.role)} replace />;
}

export function AppRoutes() {
  return (
    <Routes>
      <Route path="/" element={<RootRedirect />} />
      <Route path="/entrar" element={<AuthPage />} />
      <Route path="/convite/:token" element={<StudentInvitePage />} />
      <Route path="/personais" element={<FindTrainerDirectoryPage />} />
      <Route path="/p/:slug" element={<PublicTrainerProfilePage />} />

      {/* Rota exclusiva do Dono / Admin (RBAC frontend + RLS backend) */}
      <Route
        path="/admin"
        element={
          <RoleRoute allowedRole="admin">
            <AdminDashboardPage />
          </RoleRoute>
        }
      />

      {/* Rotas exclusivas do Personal Trainer */}
      <Route
        path="/personal"
        element={
          <RoleRoute allowedRole="personal">
            <TrainerDashboardPage />
          </RoleRoute>
        }
      />
      <Route
        path="/personal/alunos"
        element={
          <RoleRoute allowedRole="personal">
            <StudentsPage />
          </RoleRoute>
        }
      />
      <Route
        path="/personal/treinos"
        element={
          <RoleRoute allowedRole="personal">
            <WorkoutsBuilderPage />
          </RoleRoute>
        }
      />
      <Route
        path="/personal/exercicios"
        element={
          <RoleRoute allowedRole="personal">
            <ExercisesLibraryPage />
          </RoleRoute>
        }
      />
      <Route
        path="/personal/avaliacoes"
        element={
          <RoleRoute allowedRole="personal">
            <AssessmentsPage />
          </RoleRoute>
        }
      />
      <Route
        path="/personal/evolucao"
        element={
          <RoleRoute allowedRole="personal">
            <EvolutionPage />
          </RoleRoute>
        }
      />
      <Route
        path="/personal/pagamentos"
        element={
          <RoleRoute allowedRole="personal">
            <PaymentsPage />
          </RoleRoute>
        }
      />
      <Route
        path="/personal/comunidade"
        element={
          <RoleRoute allowedRole="personal">
            <CommunityPage />
          </RoleRoute>
        }
      />
      <Route
        path="/personal/em-casa"
        element={
          <RoleRoute allowedRole="personal">
            <HomeWorkoutsPage />
          </RoleRoute>
        }
      />
      <Route
        path="/personal/perfil-publico"
        element={
          <RoleRoute allowedRole="personal">
            <PublicProfileSettingsPage />
          </RoleRoute>
        }
      />

      {/* Rotas exclusivas do Aluno */}
      <Route
        path="/aluno"
        element={
          <RoleRoute allowedRole="aluno">
            <StudentWorkoutPage />
          </RoleRoute>
        }
      />
      <Route
        path="/aluno/avaliacoes"
        element={
          <RoleRoute allowedRole="aluno">
            <AssessmentsPage />
          </RoleRoute>
        }
      />
      <Route
        path="/aluno/evolucao"
        element={
          <RoleRoute allowedRole="aluno">
            <EvolutionPage />
          </RoleRoute>
        }
      />
      <Route
        path="/aluno/pagamentos"
        element={
          <RoleRoute allowedRole="aluno">
            <PaymentsPage />
          </RoleRoute>
        }
      />
      <Route
        path="/aluno/comunidade"
        element={
          <RoleRoute allowedRole="aluno">
            <CommunityPage />
          </RoleRoute>
        }
      />
      <Route
        path="/aluno/em-casa"
        element={
          <RoleRoute allowedRole="aluno">
            <HomeWorkoutsPage />
          </RoleRoute>
        }
      />
      <Route
        path="/aluno/privacidade"
        element={
          <RoleRoute allowedRole="aluno">
            <StudentPrivacyPage />
          </RoleRoute>
        }
      />

      <Route path="*" element={<RootRedirect />} />
    </Routes>
  );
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
