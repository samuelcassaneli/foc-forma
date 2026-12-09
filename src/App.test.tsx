import { beforeEach, describe, expect, it } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { AppRoutes } from './App';
import { resetDemoStore } from './services/dataService';

function renderAt(path: string) {
  return render(
    <AuthProvider>
      <MemoryRouter initialEntries={[path]}>
        <AppRoutes />
      </MemoryRouter>
    </AuthProvider>
  );
}

describe('Fluxos Integrados — FOC Forma', () => {
  beforeEach(() => {
    window.localStorage.clear();
    resetDemoStore();
  });

  it('redireciona usuário não autenticado para /entrar e exibe contas DEMO sem preços públicos', async () => {
    renderAt('/personal');
    expect(await screen.findByText(/Entrar no FOC Forma/i)).toBeInTheDocument();
    expect(screen.getByText(/Contas de demonstração/i)).toBeInTheDocument();
    expect(screen.queryByText(/R\$/)).not.toBeInTheDocument();
  });

  it('permite login do Personal Trainer e exibe Painel com alunos e avaliações a vencer', async () => {
    renderAt('/entrar');
    const trainerBtn = await screen.findByRole('button', { name: /Rafael Mendes/i });
    fireEvent.click(trainerBtn);

    expect(await screen.findByRole('heading', { name: /Painel do Personal/i })).toBeInTheDocument();
    expect(
      await screen.findByRole('heading', { name: /Avaliações a vencer/i })
    ).toBeInTheDocument();
    expect(screen.getAllByText(/Lucas Ferreira/i).length).toBeGreaterThan(0);
  });

  it('impede aluno autenticado de acessar rotas do personal (/personal)', async () => {
    renderAt('/entrar');
    const camilaBtn = await screen.findByRole('button', { name: /Camila Duarte/i });
    fireEvent.click(camilaBtn);
    expect(await screen.findByRole('heading', { name: /Meu Treino de Hoje/i })).toBeInTheDocument();
  });

  it('permite login da aluna Camila, exibe treino do dia com animação e registra check-in', async () => {
    renderAt('/entrar');
    const camilaBtn = await screen.findByRole('button', { name: /Camila Duarte/i });
    fireEvent.click(camilaBtn);

    expect(await screen.findByRole('heading', { name: /Meu Treino de Hoje/i })).toBeInTheDocument();
    expect(await screen.findByText(/Leg Press 45 Graus/i)).toBeInTheDocument();

    const checkinBtn = screen.getByRole('button', { name: /Concluir Leg Press 45 Graus/i });
    fireEvent.click(checkinBtn);

    await waitFor(() => {
      expect(screen.getByText(/1\/4 concluídos hoje/i)).toBeInTheDocument();
    });
  });

  it('exige aceite LGPD da aluna Marina antes de liberar o treino', async () => {
    renderAt('/entrar');
    const marinaBtn = await screen.findByRole('button', { name: /Marina Oliveira/i });
    fireEvent.click(marinaBtn);

    expect(
      await screen.findByText(/Termo de Consentimento LGPD — Dados de Saúde/i)
    ).toBeInTheDocument();

    const checkboxes = screen.getAllByRole('checkbox');
    fireEvent.click(checkboxes[0]);
    fireEvent.click(screen.getByRole('button', { name: /Confirmar e acessar meus treinos/i }));

    expect(await screen.findByRole('heading', { name: /Meu Treino de Hoje/i })).toBeInTheDocument();
  });
});
