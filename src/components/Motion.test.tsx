import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Collapse, motionDurationMs, Presence } from './Motion';
import { RowActionsMenu, MenuItemButton } from './trainer/students/RowActionsMenu';
import { Check } from 'lucide-react';

afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });
describe('motion lifecycle', () => {
  it('reads CSS durations in seconds after production minification', () => {
    const style = document.documentElement.style;
    style.setProperty('--motion-exit', '0.14s');
    expect(motionDurationMs('--motion-exit', 999)).toBe(140);
    style.setProperty('--motion-exit', '140ms');
    expect(motionDurationMs('--motion-exit', 999)).toBe(140);
    style.removeProperty('--motion-exit');
  });
  it('keeps an inert exiting surface and cancels removal when reopened quickly', () => {
    vi.useFakeTimers();
    const { rerender } = render(<Presence open><div role="menu">Ações</div></Presence>);
    rerender(<Presence open={false}><div role="menu">Ações</div></Presence>);
    expect(screen.queryByRole('menu')).toBeNull();
    expect(screen.getByRole('menu', { hidden: true })).toHaveAttribute('inert');
    act(() => vi.advanceTimersByTime(60));
    rerender(<Presence open><div role="menu">Ações</div></Presence>);
    act(() => vi.advanceTimersByTime(200));
    expect(screen.getByRole('menu')).not.toHaveAttribute('inert');
    rerender(<Presence open={false}><div role="menu">Ações</div></Presence>);
    act(() => vi.advanceTimersByTime(200));
    expect(screen.queryByText('Ações')).toBeNull();
  });
  it('unmounts immediately with reduced motion', () => {
    vi.stubGlobal('matchMedia', vi.fn(() => ({ matches: true })));
    const { rerender } = render(<Presence open><div>Menu</div></Presence>);
    rerender(<Presence open={false}><div>Menu</div></Presence>);
    expect(screen.queryByText('Menu')).toBeNull();
  });
  it('retains conditional content while collapsing and removes its focus targets', () => {
    vi.useFakeTimers();
    const { rerender } = render(<Collapse open><input aria-label="Detalhe" /></Collapse>);
    rerender(<Collapse open={false}>{null}</Collapse>);
    expect(screen.queryByRole('textbox')).toBeNull();
    expect(screen.getByLabelText('Detalhe')).toBeInTheDocument();
    act(() => vi.advanceTimersByTime(200));
    expect(screen.queryByLabelText('Detalhe')).toBeNull();
  });
  it('portals menus and restores trigger focus on Escape', () => {
    render(<RowActionsMenu>{close => <MenuItemButton icon={Check} onClick={close}>Escolher</MenuItemButton>}</RowActionsMenu>);
    const trigger = screen.getByRole('button', { name: 'Mais ações' });
    fireEvent.click(trigger);
    const menu = screen.getByRole('menu');
    expect(menu.parentElement).toBe(document.body);
    screen.getByRole('menuitem').focus();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(trigger).toHaveFocus();
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('menu')).toBeNull();
  });
});
