import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { PasswordInput } from './PasswordInput';
import { resolveActiveNav } from '../AppShell';

const items = ['/app/aluno', '/app/aluno/evolucao', '/app/personal', '/app/personal/evolucao'].map(
  (to) => ({ to, label: to, shortLabel: to, icon: (() => null) as never })
);

describe('resolveActiveNav', () => {
  it('só um item ativo por rota (maior prefixo)', () => {
    expect(resolveActiveNav('/app/aluno/evolucao', items)).toBe('/app/aluno/evolucao');
    expect(resolveActiveNav('/app/aluno', items)).toBe('/app/aluno');
    expect(resolveActiveNav('/app/personal/evolucao/', items)).toBe('/app/personal/evolucao');
    expect(resolveActiveNav('/app/personal/x', items)).toBe('/app/personal');
  });
});

describe('PasswordInput', () => {
  it('botão alterna o type do input', () => {
    render(
      <>
        <label htmlFor="p">Senha</label>
        <PasswordInput id="p" />
      </>
    );
    const input = screen.getByLabelText(/^Senha$/i);
    expect(input).toHaveAttribute('type', 'password');
    fireEvent.click(screen.getByRole('button', { name: 'Mostrar senha' }));
    expect(input).toHaveAttribute('type', 'text');
    expect(screen.getByRole('button', { name: 'Ocultar senha' })).toHaveAttribute('aria-pressed', 'true');
  });
});
