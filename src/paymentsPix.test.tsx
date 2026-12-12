import { beforeEach, afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { PaymentsPage } from './pages/PaymentsPage';
import { ToastProvider } from './components/ToastProvider';
import { dataService } from './services/dataService';
const state = vi.hoisted(() => ({ refreshSession: vi.fn().mockResolvedValue(null), user: { id: 'trainer', role: 'personal', fullName: 'Personal QA', pixKey: '', pixReceiverName: '' } }));
vi.mock('./context/AuthContext', () => ({ useAuth: () => state }));
beforeEach(() => {
  vi.restoreAllMocks();
  state.user = { id: 'trainer', role: 'personal', fullName: 'Personal QA', pixKey: '', pixReceiverName: '' };
  vi.spyOn(dataService, 'listStudents').mockResolvedValue([]);
  vi.spyOn(dataService, 'listPayments').mockResolvedValue([]);
});
afterEach(cleanup);
function show() { render(<MemoryRouter><ToastProvider><PaymentsPage /></ToastProvider></MemoryRouter>); }
it('mostra configuração Pix e os quatro totais mesmo sem alunos', async () => {
  show();
  await screen.findByText('Nenhum aluno cadastrado para controle financeiro');
  expect(screen.getByLabelText('Chave Pix')).toBeVisible();
  expect(screen.getByLabelText('Nome do recebedor')).toBeVisible();
  expect(screen.getByText('Recebido no mês')).toBeVisible();
});
it('salva configuração sem exigir aluno ou cobrança', async () => {
  const save = vi.spyOn(dataService, 'updatePixSettings').mockResolvedValue();
  show();
  fireEvent.change(screen.getByLabelText('Chave Pix'), { target: { value: 'qa@example.com' } });
  fireEvent.change(screen.getByLabelText('Nome do recebedor'), { target: { value: 'Personal QA' } });
  fireEvent.click(screen.getByRole('button', { name: 'Salvar Pix' }));
  await screen.findByText('Pix salvo');
  expect(save).toHaveBeenCalledWith(state.user, { pixKey: 'qa@example.com', pixReceiverName: 'Personal QA' });
});
it('aluno vê código com valor, QR Code e opção de copiar chave', async () => {
  state.user.role = 'aluno';
  vi.spyOn(dataService, 'listPayments').mockResolvedValue([{ id: 'p1', trainerId: 'tr', studentId: 'st', referenceMonth: '2026-12', description: 'Mensalidade', amountCents: 35099, dueDate: '2026-12-20', status: 'pendente', createdAt: '', pixKey: 'qa@example.com', pixReceiverName: 'Personal QA' }]);
  show();
  expect((await screen.findByLabelText('Pix copia e cola') as HTMLTextAreaElement).value).toContain('5406350.99');
  expect(await screen.findByAltText('QR Code Pix da mensalidade')).toBeVisible();
  expect(screen.getByRole('button', { name: 'Copiar chave Pix' })).toBeVisible();
});
it('mantém os campos preenchidos e informa falha ao salvar', async () => {
  vi.spyOn(dataService, 'updatePixSettings').mockRejectedValue(new Error('Sem conexão'));
  show();
  fireEvent.change(screen.getByLabelText('Chave Pix'), { target: { value: 'qa@example.com' } });
  fireEvent.click(screen.getByRole('button', { name: 'Salvar Pix' }));
  await screen.findByText('Não foi possível salvar o Pix');
  expect(screen.getByLabelText('Chave Pix')).toHaveValue('qa@example.com');
});
it('não oferece novo pagamento para mensalidade já confirmada', async () => {
  state.user.role = 'aluno';
  vi.spyOn(dataService, 'listPayments').mockResolvedValue([{ id: 'p1', trainerId: 'tr', studentId: 'st', referenceMonth: '2026-12', description: 'Mensalidade quitada', amountCents: 35099, dueDate: '2026-12-20', status: 'pago', createdAt: '', pixKey: 'qa@example.com', pixReceiverName: 'Personal QA' }]);
  show();
  await screen.findByText('Mensalidade quitada');
  expect(screen.queryByLabelText('Pix copia e cola')).toBeNull();
  expect(screen.queryByRole('button', { name: 'Já paguei' })).toBeNull();
});
it('explica por que a própria ficha não recebe cobranças, mantendo o Pix visível', async () => {
  vi.spyOn(dataService, 'listStudents').mockResolvedValue([{id:'own',userId:'trainer'} as never]);
  show();
  await screen.findByText('Nenhum aluno para cobrar');
  expect(screen.getByText(/Sua própria ficha não recebe cobranças/)).toBeVisible();
  expect(screen.getByLabelText('Chave Pix')).toBeVisible();
});
it('não apresenta totais zero enquanto cobranças carregam', async () => {
  vi.spyOn(dataService, 'listPayments').mockReturnValue(new Promise(() => {}));
  show();
  expect(screen.queryByLabelText('Resumo financeiro')).toBeNull();
  expect(screen.getByText('Carregando pagamentos...')).toBeInTheDocument();
});
