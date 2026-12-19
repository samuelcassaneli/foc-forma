/**
 * Presentational pieces of the guided workout wizard. Every screen is a fixed
 * full-viewport frame: header (progress + Voltar) and footer (main action) never
 * scroll; only the middle area scrolls when content is long.
 */
import { type ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowLeft, Check, History, PlayCircle, Search, X } from 'lucide-react';
import type { Exercise, Student, WorkoutExerciseItem } from '../../types/domain';
import { searchExercises } from '../../domain/exerciseSearch';
import { dedupeExercises } from '../exercises/exerciseMedia';
import { ExerciseThumb } from '../exercises/ExerciseThumb';
import { PRESCRIPTION_LIMITS as LIMITS, parseTypedNumber, stepNumber, stepReps } from '../../domain/prescription';
import { WIZARD_STEPS, formatLoad, type WizardStep } from '../../domain/workoutWizard';
import { PrescriptionStepper } from './PrescriptionStepper';
import { Chip, formatDatePtBr, ICON_STROKE, TextInput } from '../ui';

export function WizardFrame({ step, reachable, onStep, onBack, onClose, title, subtitle, pinned, footer, children }: {
  step: WizardStep;
  /** Steps the user may jump to from the progress bar. */
  reachable: (step: WizardStep) => boolean;
  onStep: (step: WizardStep) => void;
  onBack: () => void;
  onClose: () => void;
  title: string;
  subtitle?: ReactNode;
  /** Always-visible area under the header (e.g. the running summary). */
  pinned?: ReactNode;
  footer: ReactNode;
  children: ReactNode;
}) {
  const index = WIZARD_STEPS.findIndex(s => s.key === step);
  const bodyRef = useRef<HTMLDivElement>(null);
  useEffect(() => { bodyRef.current?.scrollTo?.({ top: 0 }); }, [step]);
  return createPortal(
    <div role="dialog" aria-modal="true" aria-label="Montar treino" className="fixed inset-0 z-40 flex h-[100dvh] flex-col bg-canvas">
      <header className="shrink-0 border-b border-line bg-surface px-3 pb-2 pt-[max(0.5rem,env(safe-area-inset-top))]">
        <div className="mx-auto w-full max-w-xl">
          <div className="flex items-center gap-1">
            <button type="button" onClick={onBack} className="inline-flex min-h-11 items-center gap-1 rounded-control px-2 text-sm font-semibold text-ink hover:bg-surface-subtle focus-visible:outline-2 focus-visible:outline-brand-ink">
              <ArrowLeft className="h-5 w-5" strokeWidth={ICON_STROKE} aria-hidden="true" /> Voltar
            </button>
            <p className="flex-1 text-center text-sm font-medium text-ink-secondary tabular-nums" aria-live="polite">Passo {index + 1} de {WIZARD_STEPS.length}</p>
            <button type="button" onClick={onClose} aria-label="Fechar montador" className="inline-flex h-11 w-11 items-center justify-center rounded-control text-ink-secondary hover:bg-surface-subtle hover:text-ink focus-visible:outline-2 focus-visible:outline-brand-ink">
              <X className="h-5 w-5" strokeWidth={ICON_STROKE} aria-hidden="true" />
            </button>
          </div>
          <nav aria-label="Etapas do treino" className="mt-1 grid grid-cols-3 gap-1.5">
            {WIZARD_STEPS.map((s, i) => {
              const current = s.key === step;
              const enabled = !current && reachable(s.key);
              return (
                <button key={s.key} type="button" disabled={!enabled} aria-current={current ? 'step' : undefined} onClick={() => onStep(s.key)}
                  className="group min-h-9 rounded-control px-1 text-left focus-visible:outline-2 focus-visible:outline-brand-ink disabled:cursor-default">
                  <span className={`block h-1.5 rounded-full transition-colors ${i <= index ? 'bg-brand-ink' : 'bg-line'}`} />
                  <span className={`mt-1 block truncate text-xs font-semibold ${current ? 'text-ink' : enabled ? 'text-brand-ink group-hover:underline' : 'text-ink-muted'}`}>{s.label}</span>
                </button>
              );
            })}
          </nav>
        </div>
      </header>
      <div className="mx-auto flex min-h-0 w-full max-w-xl flex-1 flex-col">
        <div className="shrink-0 px-4 pt-3">
          <h1 className="font-display text-xl font-bold leading-tight text-ink">{title}</h1>
          {subtitle && <p className="mt-0.5 text-sm text-ink-secondary">{subtitle}</p>}
        </div>
        {pinned && <div className="shrink-0 px-4 pt-2">{pinned}</div>}
        <div ref={bodyRef} className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-4 pt-3">{children}</div>
      </div>
      <footer className="shrink-0 border-t border-line bg-surface px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 shadow-[0_-4px_16px_-12px_rgba(22,24,28,0.2)]">
        <div className="mx-auto flex w-full max-w-xl gap-2 [&>*]:flex-1">{footer}</div>
      </footer>
    </div>,
    document.body,
  );
}

/** Bottom sheet for secondary options (models, plan details, division settings). */
export function WizardSheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return createPortal(
    <div className="fixed inset-0 z-[45] flex items-end justify-center bg-ink/50 sm:items-center sm:p-4" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label={title} onClick={e => e.stopPropagation()}
        className="foc-enter flex max-h-[88dvh] w-full max-w-xl flex-col rounded-t-sheet bg-surface shadow-raised sm:rounded-sheet">
        <div className="flex shrink-0 items-center justify-between gap-2 border-b border-line px-4 py-2">
          <h2 className="font-display text-lg font-bold text-ink">{title}</h2>
          <button type="button" onClick={onClose} className="inline-flex min-h-11 items-center rounded-control px-3 text-sm font-semibold text-brand-ink hover:bg-surface-subtle focus-visible:outline-2 focus-visible:outline-brand-ink">Fechar</button>
        </div>
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3">{children}</div>
      </div>
    </div>,
    document.body,
  );
}

export function StudentPicker({ students, selectedId, onSelect }: { students: Student[]; selectedId: string; onSelect: (id: string) => void }) {
  const [query, setQuery] = useState('');
  const normalized = query.trim().toLocaleLowerCase('pt-BR');
  const list = students.filter(st => !normalized || st.fullName.toLocaleLowerCase('pt-BR').includes(normalized));
  return (
    <div className="space-y-3">
      {students.length > 6 && (
        <div className="relative">
          <Search aria-hidden="true" className="absolute left-3 top-3 h-5 w-5 text-ink-muted" />
          <TextInput aria-label="Buscar aluno" value={query} onChange={e => setQuery(e.target.value)} placeholder="Nome do aluno" className="pl-10" />
        </div>
      )}
      <ul className="space-y-2" aria-label="Alunos">
        {list.map(st => {
          const active = st.id === selectedId;
          return (
            <li key={st.id}>
              <button type="button" aria-pressed={active} onClick={() => onSelect(st.id)}
                className={`flex min-h-14 w-full items-center gap-3 rounded-card border px-3 py-2 text-left transition-colors focus-visible:outline-2 focus-visible:outline-brand-ink ${active ? 'border-brand-ink bg-brand-soft' : 'border-line bg-surface hover:border-border-strong'}`}>
                <span aria-hidden="true" className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-surface-subtle text-sm font-bold text-ink">
                  {st.fullName.trim().charAt(0).toLocaleUpperCase('pt-BR')}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold text-ink">{st.fullName}</span>
                  <span className="block text-xs text-ink-secondary">{st.status === 'ativo' ? 'Ativo' : st.status === 'pausado' ? 'Pausado' : st.status}</span>
                </span>
                {active && <Check className="h-5 w-5 shrink-0 text-brand-ink" strokeWidth={ICON_STROKE} aria-hidden="true" />}
              </button>
            </li>
          );
        })}
        {!list.length && <li className="py-6 text-center text-sm text-ink-secondary">Nenhum aluno com esse nome.</li>}
      </ul>
    </div>
  );
}

function readRecent(key: string): string[] {
  try {
    const value = JSON.parse(localStorage.getItem(key) ?? '{}');
    return Array.isArray(value.recent) ? value.recent.filter((id: unknown): id is string => typeof id === 'string').slice(0, 8) : [];
  } catch { return []; }
}
function rememberRecent(key: string, id: string) {
  try {
    const value = JSON.parse(localStorage.getItem(key) ?? '{}');
    const recent = [id, ...(Array.isArray(value.recent) ? value.recent : []).filter((x: unknown) => x !== id)].slice(0, 8);
    localStorage.setItem(key, JSON.stringify({ favorites: Array.isArray(value.favorites) ? value.favorites : [], recent }));
  } catch { /* private mode: recents only in memory */ }
}

/** Compact searchable list: tap a row to pick, tap the thumbnail to watch the movement. */
export function ExercisePicker({ exercises, ownerId, counts, onPick, onPreview }: {
  exercises: Exercise[]; ownerId: string; counts: Record<string, number>;
  onPick: (exercise: Exercise) => void; onPreview: (exercise: Exercise) => void;
}) {
  const prefsKey = `foc_catalog_preferences:${ownerId}`;
  const [query, setQuery] = useState('');
  const [muscle, setMuscle] = useState('');
  const [limit, setLimit] = useState(20);
  const catalog = useMemo(() => dedupeExercises(exercises, ownerId), [exercises, ownerId]);
  const muscles = useMemo(() => [...new Set(catalog.map(e => e.muscleGroup))], [catalog]);
  const recent = useMemo(() => readRecent(prefsKey), [prefsKey]);
  const results = useMemo(() => {
    const found = searchExercises(catalog, query, muscle);
    if (query || muscle) return found;
    const rank = (e: Exercise) => { const i = recent.indexOf(e.id); return i < 0 ? 99 : i; };
    return [...found].sort((a, b) => rank(a) - rank(b));
  }, [catalog, query, muscle, recent]);
  useEffect(() => setLimit(20), [query, muscle]);
  return (
    <section aria-label="Escolha o exercício" className="space-y-2">
      <div className="relative">
        <Search aria-hidden="true" className="absolute left-3 top-3 h-5 w-5 text-ink-muted" />
        <TextInput aria-label="Buscar exercício" value={query} onChange={e => setQuery(e.target.value)} placeholder="Ex.: supino, agachamento, rosca" className="pl-10" />
      </div>
      <div className="scrollbar-none -mx-4 flex gap-2 overflow-x-auto px-4 pb-1" role="group" aria-label="Grupo muscular">
        <Chip active={!muscle} onClick={() => setMuscle('')}>Todos</Chip>
        {muscles.map(m => <Chip key={m} active={muscle === m} onClick={() => setMuscle(muscle === m ? '' : m)}>{m}</Chip>)}
      </div>
      <p className="text-xs text-ink-secondary" role="status">{results.length} {results.length === 1 ? 'exercício' : 'exercícios'}{!query && !muscle && recent.length ? ' · recentes primeiro' : ''}</p>
      <ul className="space-y-2">
        {results.slice(0, limit).map(ex => (
          <li key={ex.id} className="flex items-center gap-2 rounded-card border border-line bg-surface p-1.5 shadow-card">
            <button type="button" aria-label={`Ver vídeo de ${ex.namePt}`} onClick={() => onPreview(ex)}
              className="w-20 shrink-0 overflow-hidden rounded-control focus-visible:outline-2 focus-visible:outline-brand-ink">
              <ExerciseThumb exercise={ex} />
            </button>
            <button type="button" aria-label={`Escolher ${ex.namePt}`} onClick={() => { rememberRecent(prefsKey, ex.id); onPick(ex); }}
              className="flex min-h-14 min-w-0 flex-1 items-center gap-2 rounded-control px-1 text-left hover:bg-surface-subtle focus-visible:outline-2 focus-visible:outline-brand-ink">
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold leading-snug text-ink">{ex.namePt}</span>
                <span className="block truncate text-xs text-ink-secondary">{ex.muscleGroup} · {ex.equipment}</span>
              </span>
              {counts[ex.id] ? <span className="shrink-0 rounded-full bg-success-soft px-2 py-0.5 text-xs font-semibold text-success">No treino</span> : null}
            </button>
          </li>
        ))}
      </ul>
      {!results.length && <p className="py-6 text-center text-sm text-ink-secondary">Nenhum exercício encontrado. Tente um nome mais curto ou outro grupo.</p>}
      {results.length > limit && (
        <button type="button" onClick={() => setLimit(n => n + 20)} className="min-h-11 w-full rounded-control border border-border-strong bg-surface text-sm font-semibold text-ink hover:bg-surface-subtle">
          Ver mais ({results.length - limit})
        </button>
      )}
    </section>
  );
}

/** Chosen exercise + 2x2 steppers + optional note, all in one screen. */
export function PrescriptionPanel({ item, exercise, lastLoad, onChange, onPreview, onSwap, actions }: {
  item: WorkoutExerciseItem;
  exercise?: Exercise;
  lastLoad: { kg: number; date: string; best: number | null } | null;
  onChange: (patch: Partial<WorkoutExerciseItem>) => void;
  onPreview: () => void;
  onSwap?: () => void;
  actions?: ReactNode;
}) {
  const name = exercise?.namePt ?? 'Exercício';
  return (
    <section aria-label={`Ajustar ${name}`} className="space-y-3">
      <div className="flex items-center gap-3 rounded-card border border-line bg-surface p-2 shadow-card">
        {exercise ? (
          <button type="button" aria-label={`Ver vídeo de ${name}`} onClick={onPreview} className="relative w-20 shrink-0 overflow-hidden rounded-control focus-visible:outline-2 focus-visible:outline-brand-ink">
            <ExerciseThumb exercise={exercise} />
          </button>
        ) : null}
        <div className="min-w-0 flex-1">
          <h2 className="font-display text-base font-bold leading-snug text-ink">{name}</h2>
          <p className="truncate text-xs text-ink-secondary">{exercise ? `${exercise.muscleGroup} · ${exercise.equipment}` : ''}</p>
          <div className="mt-0.5 flex flex-wrap items-center gap-x-3">
            {exercise && (
              <button type="button" onClick={onPreview} className="inline-flex min-h-9 items-center gap-1 text-sm font-semibold text-brand-ink hover:underline">
                <PlayCircle className="h-4 w-4" strokeWidth={ICON_STROKE} aria-hidden="true" /> Ver vídeo
              </button>
            )}
            {onSwap && <button type="button" onClick={onSwap} className="min-h-9 text-sm font-semibold text-brand-ink hover:underline">Trocar exercício</button>}
          </div>
        </div>
        {actions && <div className="flex shrink-0 flex-col">{actions}</div>}
      </div>

      <div className="grid grid-cols-2 gap-x-3 gap-y-2">
        <PrescriptionStepper layout="stacked" id={`sets-${item.id}`} label="Séries" context={name} inputMode="numeric" display={String(item.sets)}
          onType={raw => { const v = parseTypedNumber(raw, { integer: true }); if (v !== null && v >= LIMITS.sets.min && v <= LIMITS.sets.max) onChange({ sets: v }); }}
          canDecrement={item.sets > LIMITS.sets.min} canIncrement={item.sets < LIMITS.sets.max}
          onDecrement={() => onChange({ sets: stepNumber(item.sets, -1, LIMITS.sets.min, LIMITS.sets.max) })}
          onIncrement={() => onChange({ sets: stepNumber(item.sets, 1, LIMITS.sets.min, LIMITS.sets.max) })} />
        <PrescriptionStepper layout="stacked" id={`reps-${item.id}`} label="Repetições" context={name} inputMode="text" display={item.reps}
          onType={raw => onChange({ reps: raw })}
          canDecrement={stepReps(item.reps, -1) !== null} canIncrement={stepReps(item.reps, 1) !== null}
          onDecrement={() => { const n = stepReps(item.reps, -1); if (n) onChange({ reps: n }); }}
          onIncrement={() => { const n = stepReps(item.reps, 1); if (n) onChange({ reps: n }); }} />
        <PrescriptionStepper layout="stacked" id={`load-${item.id}`} label="Carga (kg)" context={name} inputMode="decimal" display={formatLoad(item.loadKg)}
          onType={raw => { const v = parseTypedNumber(raw); if (raw.trim() === '') onChange({ loadKg: 0 }); else if (v !== null && v <= LIMITS.loadKg.max) onChange({ loadKg: v }); }}
          canDecrement={item.loadKg > LIMITS.loadKg.min} canIncrement={item.loadKg < LIMITS.loadKg.max}
          onDecrement={() => onChange({ loadKg: stepNumber(item.loadKg, -LIMITS.loadKg.step, LIMITS.loadKg.min, LIMITS.loadKg.max) })}
          onIncrement={() => onChange({ loadKg: stepNumber(item.loadKg, LIMITS.loadKg.step, LIMITS.loadKg.min, LIMITS.loadKg.max) })} />
        <PrescriptionStepper layout="stacked" id={`rest-${item.id}`} label="Intervalo (s)" context={name} inputMode="numeric" display={String(item.restSeconds)}
          onType={raw => { const v = parseTypedNumber(raw, { integer: true }); if (v !== null && v <= LIMITS.restSeconds.max) onChange({ restSeconds: v }); }}
          canDecrement={item.restSeconds > LIMITS.restSeconds.min} canIncrement={item.restSeconds < LIMITS.restSeconds.max}
          onDecrement={() => onChange({ restSeconds: stepNumber(item.restSeconds, -LIMITS.restSeconds.step, LIMITS.restSeconds.min, LIMITS.restSeconds.max) })}
          onIncrement={() => onChange({ restSeconds: stepNumber(item.restSeconds, LIMITS.restSeconds.step, LIMITS.restSeconds.min, LIMITS.restSeconds.max) })} />
      </div>
      <p className="text-xs text-ink-muted">Repetições aceita faixa (8-10). Carga aceita vírgula (12,5).</p>

      {lastLoad && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-control border border-brand-line bg-brand-soft px-3 py-2 text-xs tabular-nums">
          <span className="inline-flex items-center gap-1.5 text-ink">
            <History className="h-3.5 w-3.5 text-brand-ink" aria-hidden="true" />
            Última carga do aluno: <strong>{formatLoad(lastLoad.kg)} kg</strong> ({formatDatePtBr(lastLoad.date)})
            {lastLoad.best !== null && lastLoad.best > lastLoad.kg ? ` · Recorde ${formatLoad(lastLoad.best)} kg` : ''}
          </span>
          {lastLoad.kg !== item.loadKg && (
            <button type="button" onClick={() => onChange({ loadKg: lastLoad.kg })} className="min-h-9 font-semibold text-brand-ink hover:underline">
              Usar {formatLoad(lastLoad.kg)} kg
            </button>
          )}
        </div>
      )}

      <label className="block space-y-1">
        <span className="text-sm font-semibold text-ink">Observação para o aluno <span className="font-normal text-ink-muted">(opcional)</span></span>
        <TextInput value={item.notes ?? ''} onChange={e => onChange({ notes: e.target.value })} placeholder="Ex.: descer em 3 segundos" />
      </label>
    </section>
  );
}
