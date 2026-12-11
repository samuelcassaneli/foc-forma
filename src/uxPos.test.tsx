import { beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { ToastProvider } from './components/ToastProvider';
import { AppRoutes } from './App';
import { dataService } from './services/dataService';
import type { UserProfile } from './types/domain';

// UX-POS-SIMPLIFICACAO-SPEC: itens 1 (pular configuração lembrado) e 5 (Mais agrupado).

const NEW_TRAINER: UserProfile = {
  id: 'tr-new',
  role: 'personal',
  fullName: 'Personal Novo',
  email: 'novo@x.com',
  trainerOnboardingCompleted: false,
  cpfRegistered: true,
};

function renderAs(user: UserProfile, path: string) {
  cleanup();
  vi.spyOn(dataService, 'getSessionUser').mockResolvedValue(user);
  return render(
    <ToastProvider>
      <AuthProvider>
        <MemoryRouter initialEntries={[path]}>
          <AppRoutes />
        </MemoryRouter>
      </AuthProvider>
    </ToastProvider>
  );
}

beforeEach(() => {
  vi.restoreAllMocks();
  window.localStorage.clear();
  vi.spyOn(dataService, 'isSupabaseReady').mockReturnValue(true);
  vi.spyOn(dataService, 'getMySubscriptionStatus').mockResolvedValue({
    isExempt: false,
    hasAccess: true,
    status: 'ativo',
    planCode: 'personal_ilimitado',
    monthlyAmountCents: 3990,
  });
  for (const m of ['listStudents', 'listTrainingRequests', 'listWorkoutPlans', 'listCheckins', 'listAssessments', 'listPayments', 'listConsultorias', 'listExercises'] as const) {
    vi.spyOn(dataService, m).mockResolvedValue([] as never);
  }
  vi.spyOn(dataService, 'subscribeCheckinsRealtime').mockReturnValue(() => {});
});

describe('configuração inicial do personal', () => {
  it('"Pular" não volta ao reabrir o Início, mesmo se o servidor não gravou (Ver como / sem rede)', async () => {
    vi.spyOn(dataService, 'markTrainerOnboardingDone').mockRejectedValue(new Error('somente leitura'));
    vi.spyOn(dataService, 'getSessionUser').mockResolvedValue(NEW_TRAINER);
    renderAs(NEW_TRAINER, '/app/personal');
    fireEvent.click(await screen.findByRole('button', { name: /Pular configuração inicial/i }));
    expect(await screen.findByRole('heading', { name: /Painel do Personal/i })).toBeInTheDocument();

    // Volta ao Início (remonta a tela, perfil ainda sem a marca no servidor)
    renderAs(NEW_TRAINER, '/app/personal');
    expect(await screen.findByRole('heading', { name: /Painel do Personal/i })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Pular configuração inicial/i })).toBeNull();
  });

  it('marca é por usuário: outro personal novo ainda vê a configuração', async () => {
    window.localStorage.setItem('foc_trainer_onboarding_done_tr-new', '1');
    renderAs({ ...NEW_TRAINER, id: 'tr-outro' }, '/app/personal');
    expect(await screen.findByRole('button', { name: /Pular configuração inicial/i })).toBeInTheDocument();
  });
});

describe('menu Mais agrupado', () => {
  it('personal: seções Meu negócio, Conteúdo e Conta com todos os itens', async () => {
    renderAs({ ...NEW_TRAINER, trainerOnboardingCompleted: true }, '/app/personal');
    const bottom = await screen.findByRole('navigation', { name: /Navegação inferior/i });
    fireEvent.click(within(bottom).getByRole('button', { name: /Mais/i }));
    const menu = await screen.findByRole('navigation', { name: /Menu completo/i });
    const negocio = within(menu).getByRole('region', { name: 'Meu negócio' });
    expect(within(negocio).getAllByRole('link').map((a) => a.textContent)).toEqual([
      'Pagamentos',
      'Perfil Público',
      'Minha Assinatura',
    ]);
    expect(within(within(menu).getByRole('region', { name: 'Conteúdo' })).getAllByRole('link')).toHaveLength(5);
    expect(within(within(menu).getByRole('region', { name: 'Conta' })).getByRole('link', { name: /Alterar senha/i })).toBeInTheDocument();
  });
});
