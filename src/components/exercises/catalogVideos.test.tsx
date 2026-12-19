import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { BASE_EXERCISES_CATALOG, CC0_VIDEO_IDS, withCatalogVideo } from '../../data/exercisesCatalog';
import { ExerciseMediaPlayer } from '../ExerciseMediaPlayer';
import { ExerciseThumb } from './ExerciseThumb';
import { existsSync } from 'node:fs';

describe('approved catalog videos', () => {
  beforeEach(() => {
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue();
    vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {});
  });
  it('ships all 44 videos with posters and preserves existing GIF fallback', () => {
    expect(BASE_EXERCISES_CATALOG).toHaveLength(44);
    for (const exercise of BASE_EXERCISES_CATALOG) {
      expect(exercise.mediaType).toBe('video');
      expect(existsSync(`public${exercise.mediaUrl}`)).toBe(true);
      expect(existsSync(`public${exercise.posterUrl}`)).toBe(true);
    }
    expect(BASE_EXERCISES_CATALOG[0].fallbackMediaUrl).toMatch(/\.gif$/);
  });
  it('serves 41 CC0 videos from v2 and keeps the 3 uncovered on v1', () => {
    expect(CC0_VIDEO_IDS.size).toBe(41);
    const uncovered = BASE_EXERCISES_CATALOG.filter((e) => e.mediaUrl?.includes('/v1/')).map((e) => e.id).sort();
    expect(uncovered).toEqual(['ex-agachamento-bulgaro', 'ex-crucifixo-cabo', 'ex-polichinelo-cardio']);
    for (const id of CC0_VIDEO_IDS) {
      const entry = BASE_EXERCISES_CATALOG.find((e) => e.id === id)!;
      expect(entry.mediaUrl).toBe(`/exercise-videos/v2/${id}.mp4`);
      expect(entry.posterUrl).toBe(`/exercise-videos/v2/${id}.jpg`);
    }
  });
  it('upgrades existing database rows without changing UUIDs or custom uploads', () => {
    const base = BASE_EXERCISES_CATALOG[0];
    const old = { ...base, id: 'database-uuid', mediaType: 'gif' as const, mediaUrl: base.fallbackMediaUrl };
    expect(withCatalogVideo(old)).toMatchObject({ id: 'database-uuid', mediaType: 'video', mediaUrl: base.mediaUrl });
    expect(withCatalogVideo({ ...old, isCustomUpload: true })).toEqual({ ...old, isCustomUpload: true });
  });
  it('library uses a lazy poster without downloading 44 videos', () => {
    const { container } = render(<ExerciseThumb exercise={BASE_EXERCISES_CATALOG[0]} />);
    expect(container.querySelector('video')).toBeNull();
    expect(container.querySelector('img')).toHaveAttribute('loading', 'lazy');
  });
  it('player keeps silent loop, speed control and GIF fallback on video failure', () => {
    const exercise = BASE_EXERCISES_CATALOG[0];
    const { container } = render(<ExerciseMediaPlayer exercise={exercise} />);
    const video = container.querySelector('video')!;
    expect(video.muted).toBe(true);
    expect(video.loop).toBe(true);
    expect(video).toHaveAttribute('poster', exercise.posterUrl);
    fireEvent.click(screen.getByRole('button', { name: 'Lento' }));
    expect(video.playbackRate).toBe(0.5);
    fireEvent.click(screen.getByRole('button', { name: 'Normal' }));
    expect(video.playbackRate).toBe(1);
    fireEvent.error(video);
    expect(container.querySelector('video')).toBeNull();
    expect(container.querySelector('img')).toHaveAttribute('src', exercise.fallbackMediaUrl);
  });
});
