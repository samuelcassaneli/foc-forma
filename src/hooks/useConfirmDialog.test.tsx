import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { useConfirmDialog } from './useConfirmDialog';

afterEach(() => vi.useRealTimers());
it('only executes the confirmed action after exit; cancellation and unmount never execute it', async () => {
  vi.useFakeTimers();
  const execute = vi.fn();
  function Example() {
    const { confirm, dialog } = useConfirmDialog();
    return <>{dialog}<button onClick={async () => { if (await confirm('Remover item fictício?')) execute(); }}>Remover</button></>;
  }
  const { unmount } = render(<Example />);
  fireEvent.click(screen.getByRole('button', { name: 'Remover' }));
  fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
  await act(async () => { vi.advanceTimersByTime(150); });
  expect(execute).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'Remover' }));
  fireEvent.click(screen.getByRole('button', { name: 'Confirmar' }));
  expect(execute).not.toHaveBeenCalled();
  await act(async () => { vi.advanceTimersByTime(150); });
  expect(execute).toHaveBeenCalledTimes(1);
  fireEvent.click(screen.getByRole('button', { name: 'Remover' }));
  unmount();
  await act(async () => { vi.advanceTimersByTime(150); });
  expect(execute).toHaveBeenCalledTimes(1);
});
