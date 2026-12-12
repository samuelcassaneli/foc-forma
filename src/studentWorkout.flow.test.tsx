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
    expect(
      await screen.findByRole('heading', { name: /Meu Treino de Hoje/i }, { timeout: 8000 })
    ).toBeInTheDocument();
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
  }, 30000);

  it('mostra o selo de sequência quando há dias seguidos de treino', async () => {
    const d = (offset: number) => {
      const dt = new Date();
      dt.setDate(dt.getDate() - offset);
      return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
    };
    const mk = (offset: number): WorkoutCheckin =>
      ({
        id: `h-${offset}`,
        studentId: 'st-1',
        workoutDayId: 'd-a',
        workoutExerciseId: 'w-1',
        exerciseId: 'e-1',
        performedDate: d(offset),
        completed: true,
        actualLoadKg: 20,
        actualReps: '2x10',
        setsCompleted: 2,
        createdAt: d(offset),
      }) as unknown as WorkoutCheckin;
    vi.mocked(dataService.listCheckins).mockResolvedValue([mk(0), mk(1), mk(2)]);
    renderPage();
    expect(await screen.findByRole('heading', { name: /Meu Treino de Hoje/i })).toBeInTheDocument();
    expect(await screen.findByText(/dias seguidos/i)).toBeInTheDocument();
  });

  it('Marcar feita marca a série atual e mostra a última carga do histórico', async () => {
    const past = new Date();
    past.setDate(past.getDate() - 3);
    const pastIso = `${past.getFullYear()}-${String(past.getMonth() + 1).padStart(2, '0')}-${String(past.getDate()).padStart(2, '0')}`;
    vi.mocked(dataService.listCheckins).mockResolvedValue([
      {
        id: 'old-1',
        studentId: 'st-1',
        workoutDayId: 'd-a',
        workoutExerciseId: 'w-1',
        exerciseId: 'e-1',
        performedDate: pastIso,
        completed: true,
        actualLoadKg: 18,
        actualReps: '2x10',
        setsCompleted: 2,
        createdAt: pastIso,
      } as unknown as WorkoutCheckin,
    ]);
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: /^Começar$/ }));
    expect(await screen.findByRole('heading', { name: 'Supino reto' })).toBeInTheDocument();
    expect(screen.getByText(/Última carga: 18 kg/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Marcar feita' }));
    await waitFor(() => expect(dataService.upsertCheckin).toHaveBeenCalledTimes(1));
    expect(vi.mocked(dataService.upsertCheckin).mock.calls[0][1]).toMatchObject({
      workoutExerciseId: 'w-1',
      setsCompleted: 1,
      completed: false,
    });
    expect(screen.getByRole('button', { name: 'S1' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: 'Concluir treino' })).toBeInTheDocument();
  });
});

it('aluno alterna em um toque e grava no exercício da alternativa', async () => {
  const alternative = { ...PLAN.days[0], id: 'd-alt', code: 'A-alt', alternativeForCode: 'A', name: 'Alternativo', exercises: [{...PLAN.days[0].exercises[0], id:'w-alt',sets:1}] };
  vi.spyOn(dataService, 'listWorkoutPlans').mockResolvedValue([{...PLAN, days:[...PLAN.days,alternative]}]);
  vi.spyOn(dataService, 'listFeedbackReviews').mockResolvedValue([]);
  const save=vi.spyOn(dataService,'upsertCheckin').mockImplementation(async (_actor,input)=>({...input,id:'saved',createdAt:''}));
  renderPage();
  fireEvent.click(await screen.findByRole('button',{name:'Usar treino alternativo'}));
  expect(screen.getByRole('button',{name:'Voltar ao treino A'})).toHaveAttribute('aria-pressed','true');
  fireEvent.click(screen.getByRole('button',{name:'Começar'}));
  fireEvent.click(await screen.findByRole('button',{name:/Marcar feita/i}));
  await waitFor(()=>expect(save).toHaveBeenCalledWith(expect.anything(),expect.objectContaining({workoutDayId:'d-alt',workoutExerciseId:'w-alt'})));
});
