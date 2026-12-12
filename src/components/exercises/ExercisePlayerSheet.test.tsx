import { StrictMode, useState } from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BASE_EXERCISES_CATALOG } from '../../data/exercisesCatalog';
import { ExercisePlayerSheet } from './ExercisePlayerSheet';

function Preview() {
  const [open, setOpen] = useState(false);
  return <><button onClick={() => setOpen(true)}>Miniatura</button>{open && <ExercisePlayerSheet exercise={BASE_EXERCISES_CATALOG[0]} onClose={() => setOpen(false)} />}</>;
}

describe('direct native fullscreen', () => {
  beforeEach(() => {
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue();
    vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {});
  });
  afterEach(() => {
    delete (HTMLElement.prototype as Partial<HTMLElement>).requestFullscreen;
    vi.restoreAllMocks();
  });

  it('requests the entire dialog once on the opening click, including in StrictMode', () => {
    const request = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(HTMLElement.prototype, 'requestFullscreen', { configurable: true, value: request });
    render(<StrictMode><Preview /></StrictMode>);
    fireEvent.click(screen.getByRole('button', { name: 'Miniatura' }));
    expect(request).toHaveBeenCalledTimes(1);
    expect(request.mock.contexts[0]).toBe(screen.getByRole('dialog'));
    fireEvent.click(screen.getByRole('button', { name: 'Lento' }));
    expect(screen.getByRole('dialog').querySelector('video')!.playbackRate).toBe(0.5);
    expect(request).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: 'Fechar' }));
    fireEvent.click(screen.getByRole('button', { name: 'Miniatura' }));
    expect(request).toHaveBeenCalledTimes(2);
  });

  it.each(['unsupported', 'rejected', 'throws'])('keeps usable preview when fullscreen is %s', async mode => {
    Object.defineProperty(HTMLElement.prototype, 'requestFullscreen', { configurable: true, value:
      mode === 'unsupported' ? undefined : mode === 'rejected' ? vi.fn().mockRejectedValue(new Error('denied')) : () => { throw new Error('denied'); } });
    render(<Preview />);
    fireEvent.click(screen.getByRole('button', { name: 'Miniatura' }));
    await waitFor(() => expect(screen.getByRole('dialog')).toBeVisible());
    fireEvent.click(screen.getByRole('button', { name: 'Lento' }));
    const video = screen.getByRole('dialog').querySelector('video')!;
    expect(video.playbackRate).toBe(0.5);
    fireEvent.click(screen.getByRole('button', { name: 'Normal' }));
    expect(video.playbackRate).toBe(1);
    fireEvent.click(screen.getByRole('button', { name: 'Fechar' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});
