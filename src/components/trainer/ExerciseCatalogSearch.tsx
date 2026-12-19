import { PresenceBoundary } from '../Motion';
import { type ReactNode, useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { Check, Plus, Search, Star } from 'lucide-react';
import type { Exercise } from '../../types/domain';
import { equipmentTags, searchExercises } from '../../domain/exerciseSearch';
import { dedupeExercises, isVideoMedia } from '../exercises/exerciseMedia';
import { ExercisePlayerSheet } from '../exercises/ExercisePlayerSheet';
import { ExerciseThumb } from '../exercises/ExerciseThumb';
import { Button, Chip, IconButton, TextInput } from '../ui';

type Preferences = { favorites: string[]; recent: string[] };
function readPreferences(key: string): Preferences {
  try {
    const value = JSON.parse(localStorage.getItem(key) ?? '{}');
    const ids = (v: unknown) => Array.isArray(v) ? v.filter((id): id is string => typeof id === 'string').slice(0, 100) : [];
    return { favorites: ids(value.favorites), recent: ids(value.recent) };
  } catch { return { favorites: [], recent: [] }; }
}
function Preview({ exercise, active, onActivate, onOpen }: { exercise: Exercise; active: boolean; onActivate: (active: boolean) => void; onOpen: () => void }) {
  const ref = useRef<HTMLButtonElement>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!active || !ref.current || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(([entry]) => { if (!entry.isIntersecting) onActivate(false); });
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, [active, onActivate]);
  return <button ref={ref} type="button" aria-label={`Prévia de ${exercise.namePt}`} aria-haspopup="dialog"
    className="relative block w-full overflow-hidden rounded-control focus-visible:outline-2 focus-visible:outline-brand-ink"
    onPointerEnter={e => { if (e.pointerType === 'mouse' && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) onActivate(true); }}
    onPointerLeave={e => { if (e.pointerType === 'mouse') onActivate(false); }}
    onClick={() => { onActivate(false); onOpen(); }}>
    <ExerciseThumb exercise={exercise} />
    {active && !failed && isVideoMedia(exercise) && <video src={exercise.mediaUrl} poster={exercise.posterUrl} autoPlay muted playsInline loop preload="none" onError={() => setFailed(true)} className="absolute inset-0 h-full w-full bg-surface-subtle object-contain" />}
    {failed && <span className="absolute inset-x-0 bottom-0 bg-surface p-1 text-xs text-ink-secondary">Vídeo indisponível</span>}
  </button>;
}
export function ExerciseCatalogSearch({ exercises, ownerId, onAdd, counts, heading }: {
  exercises: Exercise[]; ownerId: string; onAdd: (id: string) => void; counts: Record<string, number>;
  /** Optional heading replacing the default "Encontre e adicione". */
  heading?: ReactNode;
}) {
  const key = `foc_catalog_preferences:${ownerId}`;
  const [prefs, setPrefs] = useState(() => readPreferences(key));
  const [query, setQuery] = useState('');
  const deferredQuery = useDeferredValue(query);
  const [muscle, setMuscle] = useState('');
  const [equipment, setEquipment] = useState('');
  const [opened, setOpened] = useState<Exercise | null>(null);
  const closePlayer = useCallback(() => setOpened(null), []);
  const [activePreview, setActivePreview] = useState<string | null>(null);
  const [confirmation, setConfirmation] = useState({ id: '', name: '', sequence: 0 });
  const [limit, setLimit] = useState(12);
  const catalog = useMemo(() => dedupeExercises(exercises, ownerId), [exercises, ownerId]);
  const muscles = useMemo(() => [...new Set(catalog.map(e => e.muscleGroup))], [catalog]);
  const equipments = useMemo(() => [...new Set(catalog.flatMap(e => equipmentTags(e.equipment)))], [catalog]);
  const results = useMemo(() => searchExercises(catalog, deferredQuery, muscle, equipment), [catalog, deferredQuery, muscle, equipment]);
  useEffect(() => { setLimit(12); setActivePreview(null); }, [deferredQuery, muscle, equipment]);
  const persist = (next: Preferences) => {
    setPrefs(next);
    try { localStorage.setItem(key, JSON.stringify(next)); } catch { /* Private mode: preferences remain available in this session. */ }
  };
  const favorite = results.filter(e => prefs.favorites.includes(e.id));
  const recent = prefs.recent.map(id => results.find(e => e.id === id)).filter((e): e is Exercise => !!e && !prefs.favorites.includes(e.id));
  const rest = results.filter(e => !prefs.favorites.includes(e.id) && !prefs.recent.includes(e.id));
  const groups = [
    { title: 'Favoritos', items: favorite }, { title: 'Recentes', items: recent },
    ...muscles.map(title => ({ title, items: rest.filter(e => e.muscleGroup === title) })),
  ];
  let shown = 0;
  const clear = () => { setQuery(''); setMuscle(''); setEquipment(''); };
  return <section aria-label="Catálogo de exercícios" className="min-w-0 space-y-4 rounded-card border border-line bg-surface-subtle p-3 sm:p-5">
    <div>{heading ?? <h2 className="font-display text-lg font-bold text-ink">Encontre e adicione</h2>}<p className="text-sm text-ink-secondary">Toque na miniatura para ver o movimento. Adicione sem sair da busca.</p></div>
    <div className="relative"><Search aria-hidden="true" className="absolute left-3 top-3 h-5 w-5 text-ink-muted" /><TextInput aria-label="Buscar exercício no catálogo" value={query} onChange={e => setQuery(e.target.value)} placeholder="Ex.: supino, rosca, puxada…" className="pl-10" /></div>
    <div className="space-y-2">
      <p className="text-xs font-semibold text-ink-secondary">Grupo muscular</p>
      <div className="flex gap-2 overflow-x-auto pb-1" role="group" aria-label="Grupo muscular"><Chip active={!muscle} onClick={() => setMuscle('')}>Todos</Chip>{muscles.map(m => <Chip key={m} active={muscle === m} onClick={() => setMuscle(muscle === m ? '' : m)}>{m}</Chip>)}</div>
      <p className="text-xs font-semibold text-ink-secondary">Equipamento</p>
      <div className="flex gap-2 overflow-x-auto pb-1" role="group" aria-label="Equipamento"><Chip active={!equipment} onClick={() => setEquipment('')}>Todos</Chip>{equipments.map(e => <Chip key={e} active={equipment === e} onClick={() => setEquipment(equipment === e ? '' : e)}>{e}</Chip>)}</div>
    </div>
    <div className="flex flex-wrap items-center justify-between gap-2 text-sm"><span className="text-ink-secondary" role="status">{results.length} {results.length === 1 ? 'exercício encontrado' : 'exercícios encontrados'}</span>{(query || muscle || equipment) && <Button variant="ghost" size="sm" onClick={clear}>Limpar busca e filtros</Button>}</div>
    <p key={confirmation.sequence} role="status" className={`min-h-6 text-sm font-medium text-success ${confirmation.name ? 'foc-pop' : ''}`}>{confirmation.name ? `${confirmation.name} adicionado ao treino` : ''}</p>
    {!results.length && <div className="space-y-3 py-5 text-center"><p className="font-semibold text-ink">Nenhum exercício com essa combinação</p><p className="text-sm text-ink-secondary">Tente um nome mais curto ou remova os filtros.</p><div className="flex flex-wrap justify-center gap-2">{['Supino', 'Rosca', 'Puxada'].map(s => <Chip key={s} onClick={() => { clear(); setQuery(s); }}>{s}</Chip>)}</div></div>}
    {groups.map(group => {
      const items = group.items.slice(0, Math.max(0, limit - shown)); shown += items.length;
      if (!items.length) return null;
      return <section key={group.title} aria-label={group.title} className="space-y-2"><h3 className="text-sm font-semibold text-ink">{group.title}</h3><div className="foc-stagger grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">{items.map(ex => <article key={ex.id} className="grid min-w-0 grid-cols-[96px_minmax(0,1fr)] gap-2 rounded-card sm:flex sm:flex-col border border-line bg-surface p-2 shadow-card sm:p-3">
        <div className="relative row-span-3 self-start sm:w-full"><Preview exercise={ex} onOpen={() => setOpened(ex)} active={activePreview === ex.id} onActivate={active => setActivePreview(current => active ? ex.id : current === ex.id ? null : current)} />
        <div className="mt-1 flex justify-center rounded-control bg-surface/95 sm:absolute sm:right-1 sm:top-1 sm:mt-0"><IconButton icon={Star} label={`${prefs.favorites.includes(ex.id) ? 'Desfavoritar' : 'Favoritar'} ${ex.namePt}`} aria-pressed={prefs.favorites.includes(ex.id)} className={prefs.favorites.includes(ex.id) ? 'shrink-0 text-brand-ink bg-brand-soft' : 'shrink-0'} onClick={() => persist({ ...prefs, favorites: prefs.favorites.includes(ex.id) ? prefs.favorites.filter(id => id !== ex.id) : [...prefs.favorites, ex.id] })} /></div></div>
        <h4 className="text-sm font-semibold text-ink">{ex.namePt}</h4>
        <p className="text-xs text-ink-secondary">{ex.equipment}</p>
        <Button variant="secondary" size="sm" className="col-start-2 mt-auto w-full" aria-label={`Adicionar ${ex.namePt}`} onClick={() => { onAdd(ex.id); persist({ ...prefs, recent: [ex.id, ...prefs.recent.filter(id => id !== ex.id)].slice(0, 8) }); setConfirmation(prev => ({ id: ex.id, name: ex.namePt, sequence: prev.sequence + 1 })); }}>
          {counts[ex.id] ? <Check aria-hidden="true" className="h-4 w-4 shrink-0" /> : <Plus aria-hidden="true" className="h-4 w-4 shrink-0" />} {counts[ex.id] ? `Adicionar (${counts[ex.id]})` : 'Adicionar'}
        </Button>
      </article>)}</div></section>;
    })}
    {results.length > limit && <Button variant="secondary" className="w-full" onClick={() => setLimit(n => n + 12)}>Ver mais exercícios ({results.length - limit})</Button>}
    <PresenceBoundary>{opened && <ExercisePlayerSheet exercise={opened} onClose={closePlayer} />}</PresenceBoundary>
    <p className="text-xs text-ink-muted">Favoritos e recentes ficam salvos neste aparelho, para sua conta.</p>
  </section>;
}
