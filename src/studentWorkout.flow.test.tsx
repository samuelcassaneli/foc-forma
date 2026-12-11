import { beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { ToastProvider } from './components/ToastProvider';
import { AppRoutes } from './App';
import { dataService } from './services/dataService';
import { todayIsoLocal } from './lib/dates';
import type { Exercise, Student, UserProfile, WorkoutCheckin, WorkoutPlan } from './types/domain';

// Treino do aluno (SIMPLIFICACAO-SPEC itens 5 e 6): Começar -> modo foco -> Concluir treino.

const USER: UserProfile = {
  id: 'al-1',
  role: 'aluno',
  fullName: 'Ana Aluna',
  email: 'ana@x.com',
  birthDate: '1995-01-01',
  sex: 'F',
};

const STUDENT: Student = {
  id: 'st-1',
  userId: 'al-1',
  trainerId: 'tr-1',
  fullName: 'Ana Aluna',
  email: 'ana@x.com',
  phone: '',
  birthDate: '1995-01-01',
  sex: 'F',
  status: 'ativo',
  planName: 'x',
  frequencyPerWeek: 3,
  goal: 'x',
  nextAssessmentDue: '2027-01-01',
  inviteStatus: 'ativo',
  lgpdHealthConsent: true,
  lgpdPhotoConsent: false,
  onboardingCompleted: true,
  createdAt: '2026-12-01',
};

function exercise(id: string, name: string): Exercise {
  return {
    id,
    namePt: name,
    muscleGroup: 'Peito',
    equipment: 'Halteres',
    animationPattern: 'press',
    stepsPt: ['Passo 1'],
    commonMistakesPt: ['Erro 1'],
  } as unknown as Exercise;
}

const PLAN = {
  id: 'pl-1',
  studentId: 'st-1',
  title: 'Ficha',
  objective: 'Força',
  active: true,
  days: [
    {
      id: 'd-a',
      code: 'A',
      name: 'Peito',
      weekdayHint: 'Segunda',
      exercises: [
        { id: 'w-1', exerciseId: 'e-1', sets: 2, reps: '10', loadKg: 20, restSeconds: 0, notes: '' },
        { id: 'w-2', exerciseId: 'e-2', sets: 2, reps: '12', loadKg: 10, restSeconds: 0, notes: '' },
      ],
    },
  ],
} as unknown as WorkoutPlan;

function renderPage() {
  cleanup();
  vi.spyOn(dataService, 'getSessionUser').mockResolvedValue(USER);
  return render(
    <ToastProvider>
      <AuthProvider>
        <MemoryRouter initialEntries={['/app/aluno']}>
          <AppRoutes />
        </MemoryRouter>
      </AuthProvider>
    </ToastProvider>
  );
}

beforeEach(() => {
  vi.restoreAllMocks();
  window.localStorage.clear();
  window.sessionStorage.clear();
  vi.spyOn(dataService, 'isSupabaseReady').mockReturnValue(true);
  vi.spyOn(dataService, 'listStudents').mockResolvedValue([STUDENT]);
  vi.spyOn(dataService, 'listExercises').mockResolvedValue([
    exercise('e-1', 'Supino reto'),
    exercise('e-2', 'Crucifixo'),
  ]);
  vi.spyOn(dataService, 'listWorkoutPlans').mockResolvedValue([PLAN]);
  vi.spyOn(dataService, 'listCheckins').mockResolvedValue([]);
  vi.spyOn(dataService, 'getFailedCheckins').mockReturnValue([]);
  vi.spyOn(dataService, 'notifyEvent').mockResolvedValue(undefined as never);
  vi.spyOn(dataService, 'upsertCheckin').mockImplementation(
    async (_actor, input) =>
      ({ ...input, id: `c-${input.workoutExerciseId}`, createdAt: '2026-12-11' }) as WorkoutCheckin
  );
});

describe('Treino do aluno — Começar, modo foco e Concluir treino', () => {
  it('Começar abre o modo foco, marcar série grava e Concluir treino mostra o resumo', async () => {
    renderPage();
    expect(await screen.findByRole('heading', { name: /Meu Treino de Hoje/i })).toBeInTheDocument();
    // Lista curta antes de começar
    expect(screen.getByText('Supino reto')).toBeInTheDocument();
    expect(screen.getByText('Crucifixo')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /^Começar$/ }));
    expect(await screen.findByRole('heading', { name: 'Supino reto' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Crucifixo' })).toBeNull();

    // 1 toque = 1 série gravada
    fireEvent.click(screen.getByRole('button', { name: 'S1' }));
    await waitFor(() => expect(dataService.upsertCheckin).toHaveBeenCalledTimes(1));
    expect(vi.mocked(dataService.upsertCheckin).mock.calls[0][1]).toMatchObject({
      workoutExerciseId: 'w-1',
      setsCompleted: 1,
      completed: false,
      performedDate: todayIsoLocal(),
    });
    fireEvent.click(screen.getByRole('button', { name: 'S2' }));
    await waitFor(() => expect(dataService.upsertCheckin).toHaveBeenCalledTimes(2));

    fireEvent.click(screen.getByRole('button', { name: /Próximo/ }));
    expect(await screen.findByRole('heading', { name: 'Crucifixo' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'S1' })); // parcial no 2º exercício
    await waitFor(() => expect(dataService.upsertCheckin).toHaveBeenCalledTimes(3));

    vi.mocked(dataService.upsertCheckin).mockClear();
    fireEvent.click(screen.getByRole('button', { name: /Concluir treino/ }));
    expect(await screen.findByRole('heading', { name: 'Treino concluído' })).toBeInTheDocument();

    const calls = vi.mocked(dataService.upsertCheckin).mock.calls.map((c) => c[1]);
    expect(calls).toHaveLength(2);
    expect(calls.find((c) => c.workoutExerciseId === 'w-1')).toMatchObject({
      completed: true,
      setsCompleted: 2,
    });
    expect(calls.find((c) => c.workoutExerciseId === 'w-2')).toMatchObject({
      completed: false,
      setsCompleted: 1,
    });
    expect(dataService.notifyEvent).toHaveBeenCalledWith('treino_finalizado');
    expect(screen.getByRole('button', { name: /Compartilhar treino/i })).toBeInTheDocument();
  });
});
