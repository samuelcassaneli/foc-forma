import { useState } from 'react';
import { Minus, Plus } from 'lucide-react';
import { ICON_STROKE } from '../ui';

const STEP_BUTTON =
  'flex h-12 w-11 shrink-0 items-center justify-center text-ink-secondary transition-colors hover:bg-surface-subtle hover:text-ink active:bg-brand-soft disabled:cursor-not-allowed disabled:opacity-40 focus-visible:z-10 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-brand-ink';

/**
 * Large labelled field with −/+ steppers and direct typing.
 * `display` is the committed value; while the user types, a local draft is shown
 * and `onType` decides whether the text is valid enough to commit.
 */
export function PrescriptionStepper({
  id,
  label,
  context,
  display,
  inputMode,
  onType,
  onDecrement,
  onIncrement,
  canDecrement,
  canIncrement,
  layout = 'row',
}: {
  id: string;
  label: string;
  /** Exercise name, used to make the button names unique for screen readers. */
  context: string;
  display: string;
  inputMode: 'numeric' | 'decimal' | 'text';
  onType: (raw: string) => void;
  onDecrement: () => void;
  onIncrement: () => void;
  canDecrement: boolean;
  canIncrement: boolean;
  /** 'stacked' = label above a full-width control (2x2 grid in the wizard). */
  layout?: 'row' | 'stacked';
}) {
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <div className={layout === 'stacked' ? 'min-w-0 space-y-1' : 'flex min-w-0 items-center justify-between gap-3 sm:block sm:space-y-1.5'}>
      <label htmlFor={id} className="block min-w-0 whitespace-nowrap text-sm font-semibold text-ink">
        {label}
      </label>
      <div
        role="group"
        aria-label={`${label} — ${context}`}
        className={`flex ${layout === 'stacked' ? 'w-full min-w-0' : 'w-44 shrink-0 sm:w-auto sm:min-w-0'} items-stretch overflow-hidden rounded-control border border-border-strong bg-surface transition-[border-color,box-shadow] focus-within:border-brand-ink focus-within:shadow-[var(--shadow-focus)]`}
      >
        <button type="button" aria-label={`Diminuir ${label.toLocaleLowerCase('pt-BR')} de ${context}`}
          className={`${STEP_BUTTON} border-r border-line`} disabled={!canDecrement}
          onClick={() => { setDraft(null); onDecrement(); }}>
          <Minus className="h-5 w-5" strokeWidth={ICON_STROKE} aria-hidden="true" />
        </button>
        <input
          id={id}
          inputMode={inputMode}
          autoComplete="off"
          value={draft ?? display}
          onFocus={(e) => e.currentTarget.select()}
          onChange={(e) => { setDraft(e.target.value); onType(e.target.value); }}
          onBlur={() => setDraft(null)}
          className="h-12 min-w-0 flex-1 bg-transparent px-1 text-center text-lg font-semibold text-ink tabular-nums focus:outline-none"
        />
        <button type="button" aria-label={`Aumentar ${label.toLocaleLowerCase('pt-BR')} de ${context}`}
          className={`${STEP_BUTTON} border-l border-line`} disabled={!canIncrement}
          onClick={() => { setDraft(null); onIncrement(); }}>
          <Plus className="h-5 w-5" strokeWidth={ICON_STROKE} aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}

/** Numbered step heading of the builder flow (aluno → adicionar → ajustar → salvar). */
export function BuilderStepTitle({ step, title, as: Tag = 'h2' }: { step: number; title: string; as?: 'h2' | 'h3' }) {
  return (
    <Tag className="flex items-center gap-2.5 font-display text-lg font-bold text-ink">
      <span aria-hidden="true" className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-brand-soft text-sm font-bold text-brand-ink tabular-nums">{step}</span>
      <span className="min-w-0"><span className="sr-only">Passo {step}: </span>{title}</span>
    </Tag>
  );
}
