import { beforeEach, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { CommunityPage } from './pages/CommunityPage';
import { HomeWorkoutsPage } from './pages/HomeWorkoutsPage';
import { FindTrainerDirectoryPage } from './pages/FindTrainerDirectoryPage';
import { PublicTrainerProfilePage } from './pages/PublicTrainerProfilePage';
import { ToastProvider } from './components/ToastProvider';
import { dataService } from './services/dataService';
const auth = vi.hoisted(() => ({user: {id:'qa',role:'personal'}}));
vi.mock('./context/AuthContext', () => ({useAuth: () => auth}));
beforeEach(() => vi.restoreAllMocks());
it('distingue falha de rede de perfil público inexistente e permite tentar novamente', async () => {
  vi.spyOn(dataService,'getPublicTrainerProfile').mockRejectedValueOnce(new Error('Sem rede')).mockResolvedValue(null);
  render(<MemoryRouter><ToastProvider><PublicTrainerProfilePage /></ToastProvider></MemoryRouter>);
  expect(await screen.findByText('Não foi possível carregar o perfil.')).toBeInTheDocument();
  expect(screen.queryByText('Perfil profissional não encontrado')).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button',{name:'Tentar de novo'}));
  expect(await screen.findByText('Perfil profissional não encontrado')).toBeInTheDocument();
});
it.each([
  ['listCommunityPosts', CommunityPage, 'Não foi possível carregar a comunidade.'],
  ['listHomeSessions', HomeWorkoutsPage, 'Não foi possível carregar as aulas.'],
  ['listPublicTrainers', FindTrainerDirectoryPage, 'Não foi possível buscar personais.'],
] as const)('recupera falha de carregamento em %s', async (method, Page, message) => {
  vi.spyOn(dataService,'listChallenges').mockResolvedValue([]);
  const load = vi.spyOn(dataService,method).mockRejectedValueOnce(new Error('Falha de rede')).mockResolvedValue([]);
  render(<MemoryRouter><ToastProvider><Page /></ToastProvider></MemoryRouter>);
  expect(await screen.findByText(message)).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button',{name:'Tentar de novo'}));
  await screen.findByText(/Nenhum(a)? (desafio|aula|personal)/);
  expect(load).toHaveBeenCalledTimes(2);
});
it('mantém o horário local informado no cadastro da live', async () => {
  vi.spyOn(dataService,'listHomeSessions').mockResolvedValue([{id:'live',title:'Aula QA',description:'Teste',sessionType:'live',durationMinutes:30,level:'Todos',equipment:'Colchonete',scheduledAt:new Date(2026,11,12,22,30).toISOString(),trainerId:'qa',createdAt:'2026-12-01'}]);
  render(<MemoryRouter><ToastProvider><HomeWorkoutsPage /></ToastProvider></MemoryRouter>);
  expect(await screen.findByText('sáb., 12/12 às 22:30')).toBeInTheDocument();
});
it('não remove uma aula quando o personal cancela a confirmação', async () => {
  vi.spyOn(dataService,'listHomeSessions').mockResolvedValue([{id:'aula',title:'Aula QA',description:'Teste',sessionType:'gravado',durationMinutes:30,level:'Todos',equipment:'Colchonete',trainerId:'qa',createdAt:'2026-12-01'}]);
  const remove = vi.spyOn(dataService,'deleteHomeSession').mockResolvedValue();

  render(<MemoryRouter><ToastProvider><HomeWorkoutsPage /></ToastProvider></MemoryRouter>);
  fireEvent.click(await screen.findByRole('button',{name:'Remover Aula QA'}));
  fireEvent.click(await screen.findByRole('button',{name:'Cancelar'}));
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  expect(remove).not.toHaveBeenCalled();
  expect(screen.getByText('Aula QA')).toBeInTheDocument();
});
it('restaura aplausos e informa falha quando não consegue salvar', async () => {
  vi.spyOn(dataService,'listCommunityPosts').mockResolvedValue([{id:'post',trainerId:'qa',authorId:'qa',authorName:'QA',authorRole:'personal',content:'Conquista QA',category:'conquista',cheersCount:3,createdAt:'2026-12-01'}]);
  vi.spyOn(dataService,'listChallenges').mockResolvedValue([]);
  vi.spyOn(dataService,'cheerCommunityPost').mockRejectedValue(new Error('Sem rede'));
  render(<MemoryRouter><ToastProvider><CommunityPage /></ToastProvider></MemoryRouter>);
  fireEvent.click(await screen.findByRole('button',{name:'Aplaudir (3)'}));
  expect(await screen.findByText('Não foi possível aplaudir')).toBeInTheDocument();
  expect(screen.getByRole('button',{name:'Aplaudir (3)'})).toBeEnabled();
});
