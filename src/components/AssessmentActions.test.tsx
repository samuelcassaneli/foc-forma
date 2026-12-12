import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { AssessmentActions } from './AssessmentActions';
import { ToastProvider } from './ToastProvider';
import { dataService } from '../services/dataService';
import type { PhysicalAssessment, Student, UserProfile } from '../types/domain';
vi.mock('../services/dataService', () => ({ dataService: { updateStudent: vi.fn(), sendAssessmentEmail: vi.fn() } }));
const actor = { id: 'trainer', role: 'personal', fullName: 'Personal QA' } as UserProfile;
const student = { id: 'student', fullName: 'Aluno QA', email: '' } as Student;
const current = { id: 'assessment', assessedAt: '2026-12-12' } as PhysicalAssessment;
// PDF generation already has document tests; this suite covers interaction and persistence boundaries.
vi.mock('../services/pdfReport', () => ({ buildAssessmentPdfDocument: () => ({ output: () => 'data:application/pdf;base64,JVBERi0xLjM=', save: vi.fn() }) }));
afterEach(() => vi.clearAllMocks());
function mount(s = student) { render(<ToastProvider><AssessmentActions actor={actor} student={s} current={current} onStudentUpdated={() => {}} /></ToastProvider>); }
it('pergunta e valida o e-mail; salva antes de enviar somente o ID e PDF', async () => {
 vi.mocked(dataService.updateStudent).mockResolvedValue({ ...student, email: 'qa@example.invalid' });
 vi.mocked(dataService.sendAssessmentEmail).mockResolvedValue(undefined);
 mount(); fireEvent.click(screen.getByRole('button', { name: 'Enviar por e-mail' }));
 fireEvent.click(screen.getByRole('button', { name: 'Confirmar envio' }));
 expect(await screen.findByRole('alert')).toHaveTextContent('e-mail válido');
 expect(dataService.sendAssessmentEmail).not.toHaveBeenCalled();
 fireEvent.change(screen.getByLabelText('Qual o e-mail do aluno?'), { target: { value: 'QA@example.invalid' } });
 fireEvent.click(screen.getByRole('button', { name: 'Confirmar envio' }));
 await waitFor(() => expect(dataService.sendAssessmentEmail).toHaveBeenCalledWith('assessment', 'JVBERi0xLjM='));
 expect(dataService.updateStudent).toHaveBeenCalledWith(actor, 'student', { email: 'qa@example.invalid' });
 expect(await screen.findByText('Avaliação enviada por e-mail')).toBeInTheDocument();
});
it('falha ao salvar impede envio e mantém formulário para correção', async () => {
 vi.mocked(dataService.updateStudent).mockRejectedValue(new Error('Falha ao salvar'));
 mount(); fireEvent.click(screen.getByRole('button', { name: 'Enviar por e-mail' }));
 fireEvent.change(screen.getByLabelText('Qual o e-mail do aluno?'), { target: { value: 'qa@example.invalid' } });
 fireEvent.click(screen.getByRole('button', { name: 'Confirmar envio' }));
 expect(await within(screen.getByRole('dialog')).findByRole('alert')).toHaveTextContent('Falha ao salvar');
 expect(dataService.sendAssessmentEmail).not.toHaveBeenCalled();
});
it('e-mail existente exige confirmação e permite edição', async () => {
 mount({ ...student, email: 'qa@example.invalid' });
 fireEvent.click(screen.getByRole('button', { name: 'Enviar por e-mail' }));
 expect(screen.getByLabelText('E-mail do aluno')).toHaveValue('qa@example.invalid');
 expect(dataService.sendAssessmentEmail).not.toHaveBeenCalled();
 fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
 expect(dataService.updateStudent).not.toHaveBeenCalled();
});
it('preserva o e-mail de login de uma conta ativa', () => {
 mount({ ...student, email: 'qa@example.invalid', userId: 'active' });
 fireEvent.click(screen.getByRole('button', { name: 'Enviar por e-mail' }));
 expect(screen.getByLabelText('E-mail do aluno')).toBeDisabled();
 expect(screen.getByText(/aluno precisa atualizar/)).toBeInTheDocument();
});
it('falha de envio mantém endereço salvo e permite tentar novamente', async () => {
 vi.mocked(dataService.updateStudent).mockResolvedValue({ ...student, email: 'qa@example.invalid' });
 vi.mocked(dataService.sendAssessmentEmail).mockRejectedValue(new Error('Falha no envio'));
 mount(); fireEvent.click(screen.getByRole('button', { name: 'Enviar por e-mail' }));
 fireEvent.change(screen.getByLabelText('Qual o e-mail do aluno?'), { target: { value: 'qa@example.invalid' } });
 fireEvent.click(screen.getByRole('button', { name: 'Confirmar envio' }));
 expect(await within(screen.getByRole('dialog')).findByRole('alert')).toHaveTextContent('E-mail salvo na ficha. Falha no envio');
 expect(screen.getByRole('button', { name: 'Confirmar envio' })).toBeEnabled();
});
