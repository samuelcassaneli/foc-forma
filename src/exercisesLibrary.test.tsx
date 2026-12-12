import { beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { ToastProvider } from './components/ToastProvider';
import { AppRoutes } from './App';
import { dataService } from './services/dataService';
import type { Exercise, UserProfile } from './types/domain';

const PERSONAL: UserProfile = {
  id: 'tr-1',
  role: 'personal',
  fullName: 'Paula Lima',
  email: 'paula@x.com',
  trainerOnboardingCompleted: true,
  cpfRegistered: true,
};

function ex(over: Partial<Exercise>): Exercise {
  return {
    id: 'e',
    namePt: 'Exercício',
    muscleGroup: 'Peito',
    secondaryMuscles: [],
    equipment: 'Barra',
    mediaType: 'svg_fallback',
    isCustomUpload: false,
    stepsPt: ['Passo um'],
    commonMistakesPt: ['Erro um'],
    animationPattern: 'press',
    ...over,
  };
}

const LIST: Exercise[] = [
  ex({ id: 'e1', namePt: 'Supino Reto', muscleGroup: 'Peito', equipment: 'Barra', mediaUrl: '/exercises/a.gif', mediaType: 'gif' }),
  ex({ id: 'e2', namePt: 'Remada Curvada', muscleGroup: 'Costas', equipment: 'Halteres', mediaUrl: '/v/remada.mp4', mediaType: 'video' }),
  ex({ id: 'e3', namePt: 'Agachamento Livre', muscleGroup: 'Pernas', equipment: 'Barra' }),
];

function renderPage() {
  cleanup();
  vi.spyOn(dataService, 'getSessionUser').mockResolvedValue(PERSONAL);
  return render(
    <ToastProvider>
      <AuthProvider>
        <MemoryRouter initialEntries={['/app/personal/exercicios']}>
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
  vi.spyOn(dataService, 'listStudents').mockResolvedValue([]);
  vi.spyOn(dataService, 'listTrainingRequests').mockResolvedValue([]);
  vi.spyOn(dataService, 'listConsultorias').mockResolvedValue([]);
  vi.spyOn(dataService, 'getMyTrainerSummary').mockResolvedValue(null);
  vi.spyOn(dataService, 'getFailedCheckins').mockReturnValue([]);
  vi.spyOn(dataService, 'subscribeCheckinsRealtime').mockReturnValue(() => {});
  vi.spyOn(dataService, 'listExercises').mockResolvedValue(LIST);
});

const openers = () => within(screen.getByRole('list')).getAllByRole('button', { name: /^Abrir / });

describe('biblioteca de exercícios', () => {
  it('deduplica exercícios repetidos (mesmo exercisedbId ou nome), preferindo o do personal', async () => {
    vi.spyOn(dataService, 'listExercises').mockResolvedValue([
      ex({ id: 'g1', trainerId: 'outro', namePt: 'Supino Reto', exercisedbId: 'X1' }),
      ex({ id: 'm1', trainerId: 'tr-1', namePt: 'Supino Reto', exercisedbId: 'X1', mediaUrl: '/a.gif', mediaType: 'gif' }),
      ex({ id: 'g2', trainerId: undefined, namePt: 'supino  reto ' }),
      ex({ id: 'a1', trainerId: 'tr-1', namePt: 'Agachamento Livre' }),
    ]);
    renderPage();
    await screen.findByRole('button', { name: 'Abrir Agachamento Livre' }, { timeout: 8000 });
    expect(openers()).toHaveLength(2);
    expect(screen.getByText('2 exercícios')).toBeInTheDocument();
  });

  it('mostra a grade com contador e filtra por busca', async () => {
    renderPage();
    await screen.findByRole('button', { name: 'Abrir Supino Reto' }, { timeout: 8000 });
    expect(openers()).toHaveLength(3);
    expect(screen.getByText('3 exercícios')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Buscar exercício'), { target: { value: 'remada' } });
    expect(openers()).toHaveLength(1);
    expect(screen.getByText('1 exercício')).toBeInTheDocument();
  });

  it('filtra por grupo e por equipamento e limpa tudo', async () => {
    renderPage();
    await screen.findByRole('button', { name: 'Abrir Supino Reto' }, { timeout: 8000 });
    const groups = screen.getByRole('group', { name: /grupo muscular/i });
    fireEvent.click(within(groups).getByRole('button', { name: 'Costas' }));
    expect(openers()).toHaveLength(1);
    fireEvent.click(within(groups).getByRole('button', { name: 'Todos' }));
    const equip = screen.getByRole('group', { name: /equipamento/i });
    fireEvent.click(within(equip).getByRole('button', { name: 'Barra' }));
    expect(openers()).toHaveLength(2);
    fireEvent.change(screen.getByLabelText('Buscar exercício'), { target: { value: 'zzz' } });
    expect(screen.getByText(/Nenhum exercício encontrado/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Limpar filtros' }));
    expect(openers()).toHaveLength(3);
  });

  it('abre o player grande com o nome e fecha com Esc', async () => {
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: 'Abrir Supino Reto' }, { timeout: 8000 }));
    const dialog = await screen.findByRole('dialog');
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(within(dialog).getByRole('heading', { name: 'Supino Reto' })).toBeInTheDocument();
    expect(within(dialog).getByText('Passo um')).toBeInTheDocument();
    fireEvent.keyDown(document, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('exercício sem mídia mostra placeholder e nenhuma imagem quebrada', async () => {
    renderPage();
    const card = await screen.findByRole('button', { name: 'Abrir Agachamento Livre' }, { timeout: 8000 });
    expect(within(card).getByTestId('exercise-thumb-placeholder')).toBeInTheDocument();
    expect(card.querySelector('img')).toBeNull();
    expect(card.querySelector('video')).toBeNull();
  });

  it('vídeo usa <video> muted com 1º quadro na miniatura', async () => {
    renderPage();
    const card = await screen.findByRole('button', { name: 'Abrir Remada Curvada' }, { timeout: 8000 });
    const video = card.querySelector('video');
    expect(video).not.toBeNull();
    expect(video?.muted).toBe(true);
  });
});
