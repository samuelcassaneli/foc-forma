import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Link, Route, Routes } from 'react-router-dom';
import { EvolutionPage } from './pages/EvolutionPage';
import { dataService } from './services/dataService';
import { useUnsavedChanges } from './hooks/useUnsavedChanges';
import { AttendanceCalendar } from './components/progress/AttendanceCalendar';
import { todayIsoLocal } from './lib/dates';
import type { Student, WorkoutCheckin } from './types/domain';
const auth = vi.hoisted(() => ({user: {id: 'qa-trainer', role: 'personal'}}));
vi.mock('./context/AuthContext', () => ({useAuth: () => auth}));
const students = [{id: 'own', userId: 'qa-trainer', fullName: 'Própria ficha'}, {id: 'client', userId: 'qa-client', fullName: 'Cliente QA'}] as Student[];
beforeEach(() => {
 vi.restoreAllMocks();
 vi.spyOn(dataService,'listStudents').mockResolvedValue(students);
 vi.spyOn(dataService,'listExercises').mockResolvedValue([]);
 vi.spyOn(dataService,'listAssessments').mockResolvedValue([]);
 vi.spyOn(dataService,'listCheckins').mockResolvedValue([]);
});
afterEach(cleanup);
it('evolução inicia no cliente e permite selecionar a própria ficha explicitamente', async () => {
 render(<MemoryRouter><EvolutionPage /></MemoryRouter>);
 const select = await screen.findByLabelText('Selecionar aluno');
 expect(select).toHaveValue('client');
 await waitFor(() => expect(dataService.listCheckins).toHaveBeenLastCalledWith(auth.user,'client'));
 fireEvent.change(select,{target:{value:'own'}});
 await waitFor(() => expect(dataService.listCheckins).toHaveBeenLastCalledWith(auth.user,'own'));
});
it('evolução não mostra zero enquanto dados estão pendentes nem aplica resposta antiga após trocar aluno', async () => {
 let resolveOld!: (rows: WorkoutCheckin[]) => void;
 vi.spyOn(dataService,'listCheckins').mockImplementation((_u,id) => id === 'client' ? new Promise(resolve => {resolveOld=resolve;}) : Promise.resolve([]));
 render(<MemoryRouter><EvolutionPage /></MemoryRouter>);
 const select = await screen.findByLabelText('Selecionar aluno');
 expect(screen.queryByText(/Sem avaliações registradas/)).toBeNull();
 fireEvent.change(select,{target:{value:'own'}});
 await screen.findByText('Sem avaliações registradas para gerar o gráfico.');
 resolveOld([{studentId:'client',completed:true,performedDate:todayIsoLocal()} as WorkoutCheckin]);
 await waitFor(() => expect(screen.getByLabelText('Selecionar aluno')).toHaveValue('own'));
 expect(screen.getByLabelText('Frequência mensal')).toHaveTextContent('Treinou 0 dias');
});
it('cancelar saída mantém alterações; confirmar permite navegar', async () => {
 function Editor() {useUnsavedChanges(true); return <Link to="/out">Sair do editor</Link>;}
 const confirm=vi.spyOn(window,'confirm').mockReturnValue(false);
 render(<MemoryRouter><Routes><Route path="/" element={<Editor/>}/><Route path="/out" element={<p>Destino</p>}/></Routes></MemoryRouter>);
 fireEvent.click(screen.getByText('Sair do editor'));
 expect(confirm).toHaveBeenCalled(); expect(screen.queryByText('Destino')).toBeNull();
 confirm.mockReturnValue(true); fireEvent.click(screen.getByText('Sair do editor'));
 expect(await screen.findByText('Destino')).toBeInTheDocument();
});
it('calendário distingue dias futuros de dias sem registro', () => {
 vi.useFakeTimers(); vi.setSystemTime(new Date('2026-12-12T15:00:00Z'));
 render(<AttendanceCalendar checkins={[]}/>);
 expect(screen.getByLabelText('13: dia futuro')).toBeInTheDocument();
 expect(screen.getByLabelText('11: sem treino registrado')).toBeInTheDocument();
 vi.useRealTimers();
});
it('erro no histórico não é apresentado como ausência de avaliações', async () => {
 vi.spyOn(dataService,'listAssessments').mockRejectedValue(new Error('Rede indisponível'));
 render(<MemoryRouter><EvolutionPage /></MemoryRouter>);
 expect(await screen.findByText('Não foi possível carregar a evolução.')).toBeInTheDocument();
 expect(screen.queryByText('Sem avaliações registradas para gerar o gráfico.')).toBeNull();
});

it('mantém o seletor visível e desabilitado durante a carga inicial', () => {
 vi.spyOn(dataService,'listStudents').mockReturnValue(new Promise(() => {}));
 render(<MemoryRouter><EvolutionPage /></MemoryRouter>);
 expect(screen.getByLabelText('Selecionar aluno')).toBeDisabled();
 expect(screen.getByRole('option', {name: 'Carregando alunos…'})).toBeInTheDocument();
});
