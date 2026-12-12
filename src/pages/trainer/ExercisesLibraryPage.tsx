import { Collapse, PresenceBoundary } from '../../components/Motion';
import { equipmentTags, searchExercises } from '../../domain/exerciseSearch';
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { DownloadCloud, Dumbbell, Plus, Search, Upload, X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../components/ToastProvider';
import { BASE_EXERCISES_CATALOG } from '../../data/exercisesCatalog';
import { dataService } from '../../services/dataService';
import type { Exercise, MuscleGroup } from '../../types/domain';
import { ExercisePlayerSheet } from '../../components/exercises/ExercisePlayerSheet';
import { ExerciseThumb } from '../../components/exercises/ExerciseThumb';
import { dedupeExercises } from '../../components/exercises/exerciseMedia';
import {
  Button,
  Card,
  Chip,
  EmptyState,
  ErrorState,
  Field,
  ICON_STROKE,
  SelectInput,
  Skeleton,
  StatusBadge,
  TextArea,
  TextInput,
} from '../../components/ui';

const MUSCLE_GROUPS: MuscleGroup[] = [
  'Peito',
  'Costas',
  'Pernas',
  'Glúteos',
  'Ombros',
  'Bíceps',
  'Tríceps',
  'Abdômen',
  'Panturrilha',
  'Mobilidade',
];


export function ExercisesLibraryPage() {
  const { user } = useAuth();
  const toast = useToast();
  const [exercises, setExercises] = useState<Exercise[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [syncingCatalog, setSyncingCatalog] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [groupFilter, setGroupFilter] = useState<string>('Todos');
  const [equipFilter, setEquipFilter] = useState<string>('Todos');
  const [showUpload, setShowUpload] = useState(false);

  // Campos de upload próprio
  const [namePt, setNamePt] = useState('');
  const [muscleGroup, setMuscleGroup] = useState<MuscleGroup>('Peito');
  const [equipment, setEquipment] = useState('');
  const [stepsRaw, setStepsRaw] = useState('');
  const [mistakesRaw, setMistakesRaw] = useState('');
  const [pattern, setPattern] = useState<Exercise['animationPattern']>('press');
  const [mediaFile, setMediaFile] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!user) return;
    setLoadError(null);
    try {
      setExercises(dedupeExercises(await dataService.listExercises(user), user.id));
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Tente novamente.');
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    load();
  }, [load]);

  const groups = useMemo(
    () => Array.from(new Set(exercises.map((e) => e.muscleGroup))).sort((a, b) => a.localeCompare(b, 'pt-BR')),
    [exercises]
  );
  const equipments = useMemo(
    () =>
      Array.from(new Set(exercises.flatMap((e) => equipmentTags(e.equipment)))).sort((a, b) =>
        a.localeCompare(b, 'pt-BR')
      ),
    [exercises]
  );

  const filtered = searchExercises(exercises, search, groupFilter === 'Todos' ? '' : groupFilter, equipFilter === 'Todos' ? '' : equipFilter);
  const hasFilters = search.trim() !== '' || groupFilter !== 'Todos' || equipFilter !== 'Todos';
  const clearFilters = () => {
    setSearch('');
    setGroupFilter('Todos');
    setEquipFilter('Todos');
  };

  const opened = exercises.find((e) => e.id === openId) ?? null;
  const closeSheet = useCallback(() => setOpenId(null), []);

  const handleUploadSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setError(null);
    setFeedback(null);
    setSaving(true);
    try {
      const stepsPt = stepsRaw
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean);
      const commonMistakesPt = mistakesRaw
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean);

      const created = await dataService.createCustomExercise(user, {
        namePt,
        muscleGroup,
        secondaryMuscles: [],
        equipment,
        mediaType: mediaFile?.type.startsWith('video/') ? 'video' : mediaFile ? 'gif' : 'svg_fallback',
        mediaFile,
        stepsPt: stepsPt.length > 0 ? stepsPt : ['Execute o movimento de forma controlada respeitando a amplitude articular.'],
        commonMistakesPt:
          commonMistakesPt.length > 0
            ? commonMistakesPt
            : ['Usar carga excessiva comprometendo a postura.'],
        animationPattern: pattern,
      });

      await load();
      setNamePt('');
      setEquipment('');
      setStepsRaw('');
      setMistakesRaw('');
      setMediaFile(null);
      setShowUpload(false);
      setFeedback(`Exercício "${created.namePt}" adicionado à sua biblioteca.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao salvar exercício.');
    } finally {
      setSaving(false);
    }
  };

  const handleSyncCatalog = async () => {
    if (!user) return;
    setSyncingCatalog(true);
    try {
      const added = await dataService.syncBaseExercisesCatalog(user);
      await load();
      if (added > 0) {
        toast.success(
          'Catálogo atualizado',
          `${added} novos exercícios em pt-BR adicionados à sua biblioteca.`
        );
      } else {
        toast.info(
          'Biblioteca já completa',
          `Todos os ${BASE_EXERCISES_CATALOG.length} exercícios base já estão na sua biblioteca.`
        );
      }
    } catch (err) {
      toast.error(
        'Erro ao sincronizar catálogo',
        err instanceof Error ? err.message : 'Tente novamente.'
      );
    } finally {
      setSyncingCatalog(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-ink sm:text-3xl">
            Biblioteca de Exercícios
          </h1>
          <p className="mt-1 text-sm text-ink-secondary">
            Vídeos de execução em português, com passo a passo e erros comuns. Suba o seu próprio vídeo
            quando quiser.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {exercises.length < BASE_EXERCISES_CATALOG.length && (
            <Button
              type="button"
              variant="secondary"
              loading={syncingCatalog}
              onClick={handleSyncCatalog}
            >
              {!syncingCatalog && <DownloadCloud className="h-4 w-4" strokeWidth={ICON_STROKE} aria-hidden="true" />}
              {syncingCatalog ? 'Importando...' : `Importar catálogo (${BASE_EXERCISES_CATALOG.length})`}
            </Button>
          )}
          <Button
            type="button"
            variant={showUpload ? 'secondary' : 'dark'}
            onClick={() => setShowUpload((prev) => !prev)}
          >
            {showUpload ? (
              <>
                <X className="h-4 w-4" strokeWidth={ICON_STROKE} aria-hidden="true" />
                Fechar
              </>
            ) : (
              <>
                <Plus className="h-4 w-4" strokeWidth={ICON_STROKE} aria-hidden="true" />
                Subir vídeo / exercício próprio
              </>
            )}
          </Button>
        </div>
      </div>

      {feedback && (
        <div
          role="status"
          className="rounded-control border border-success-line bg-success-soft px-4 py-3 text-sm text-success"
        >
          {feedback}
        </div>
      )}

      <Collapse open={Boolean(showUpload)}><form
          onSubmit={handleUploadSubmit}
          className="rounded-card border border-line bg-surface p-5 shadow-card space-y-4 sm:p-6"
        >
          <div>
            <h2 className="font-display text-lg font-bold text-ink">
              Cadastrar exercício com GIF ou vídeo próprio
            </h2>
            <p className="text-xs text-ink-secondary">
              Subir mídia própria elimina dependência de catálogos externos e garante a técnica exata
              do seu método.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Field label="Nome do exercício (pt-BR)" htmlFor="ex-name">
              <TextInput
                id="ex-name"
                required
                value={namePt}
                onChange={(e) => setNamePt(e.target.value)}
                placeholder="Ex.: Agachamento Búlgaro"
              />
            </Field>
            <Field label="Grupo muscular" htmlFor="ex-group">
              <SelectInput
                id="ex-group"
                value={muscleGroup}
                onChange={(e) => setMuscleGroup(e.target.value as MuscleGroup)}
              >
                {MUSCLE_GROUPS.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </SelectInput>
            </Field>
            <Field label="Equipamento" htmlFor="ex-equip">
              <TextInput
                id="ex-equip"
                required
                value={equipment}
                onChange={(e) => setEquipment(e.target.value)}
                placeholder="Halteres, Polia, Barra..."
              />
            </Field>
            <Field label="Padrão de cadência offline" htmlFor="ex-pattern">
              <SelectInput
                id="ex-pattern"
                value={pattern}
                onChange={(e) => setPattern(e.target.value as Exercise['animationPattern'])}
              >
                <option value="press">Empurrar (Peito/Ombro)</option>
                <option value="pull">Puxar (Costas)</option>
                <option value="squat">Agachar / Empurrar pernas</option>
                <option value="hinge">Quadril / Posterior</option>
                <option value="curl">Flexão de braço (Bíceps)</option>
                <option value="extension">Extensão (Tríceps)</option>
                <option value="core">Core / Mobilidade</option>
                <option value="calf">Panturrilha</option>
              </SelectInput>
            </Field>
          </div>

          <Field
            label="Arquivo de animação (GIF, MP4 ou WebM — opcional)"
            htmlFor="ex-file"
            helper="Salvo de forma segura no armazenamento de mídia de exercícios (exercise-media)."
          >
            <label
              htmlFor="ex-file"
              className="flex min-h-12 items-center gap-3 rounded-control border border-dashed border-border-strong bg-surface-subtle px-4 py-3 text-sm text-ink-secondary hover:border-brand-ink"
            >
              <Upload className="h-4 w-4 text-brand-ink" aria-hidden="true" />
              <span>
                {mediaFile
                  ? `Arquivo selecionado: ${mediaFile.name}`
                  : 'Clique para escolher GIF ou vídeo MP4/WebM'}
              </span>
              <input
                id="ex-file"
                type="file"
                accept="image/gif,image/webp,video/mp4,video/webm"
                onChange={(e) => setMediaFile(e.target.files?.[0] ?? null)}
                className="sr-only"
              />
            </label>
          </Field>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="Passo a passo (um passo por linha)" htmlFor="ex-steps">
              <TextArea
                id="ex-steps"
                rows={4}
                value={stepsRaw}
                onChange={(e) => setStepsRaw(e.target.value)}
                placeholder={'Posicione os pés firmes...\nDesça controladamente...\nRetorne expirando...'}
              />
            </Field>
            <Field label="Erros comuns a evitar (um por linha)" htmlFor="ex-mistakes">
              <TextArea
                id="ex-mistakes"
                rows={4}
                value={mistakesRaw}
                onChange={(e) => setMistakesRaw(e.target.value)}
                placeholder={'Deixar o joelho fechar para dentro...\nPerder curvatura lombar...'}
              />
            </Field>
          </div>

          {error && (
            <p role="alert" className="text-sm font-medium text-danger">
              {error}
            </p>
          )}

          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setShowUpload(false)}>
              Cancelar
            </Button>
            <Button type="submit" variant="primary" loading={saving}>
              {saving ? 'Salvando...' : 'Adicionar exercício'}
            </Button>
          </div>
        </form></Collapse>

      <div className="space-y-3">
        <div className="relative max-w-md">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted"
            strokeWidth={ICON_STROKE}
            aria-hidden="true"
          />
          <TextInput
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar exercício..."
            aria-label="Buscar exercício"
            className="pl-10"
          />
        </div>

        <div className="relative"><p className="mb-2 text-sm font-semibold">Grupo muscular</p><div role="group" aria-label="Filtrar por grupo muscular" className="scrollbar-none -mx-4 flex gap-2 overflow-x-auto px-4 pb-1 pr-10 sm:mx-0 sm:px-0 sm:pr-10">
          {['Todos', ...groups].map((g) => (
            <Chip key={g} active={groupFilter === g} onClick={() => setGroupFilter(g)}>
              {g}
            </Chip>
          ))}
          </div>
          <div aria-hidden="true" className="pointer-events-none absolute inset-y-0 right-0 w-10 bg-gradient-to-l from-canvas to-transparent" /></div>
        {equipments.length > 0 && (
          <div className="relative"><p className="mb-2 text-sm font-semibold">Equipamento</p><div role="group" aria-label="Filtrar por equipamento" className="scrollbar-none -mx-4 flex gap-2 overflow-x-auto px-4 pb-1 pr-10 sm:mx-0 sm:px-0 sm:pr-10">
            {['Todos', ...equipments].map((eq) => (
              <Chip key={eq} active={equipFilter === eq} onClick={() => setEquipFilter(eq)}>
                {eq}
              </Chip>
            ))}
            </div>
            <div aria-hidden="true" className="pointer-events-none absolute inset-y-0 right-0 w-10 bg-gradient-to-l from-canvas to-transparent" /></div>
        )}
      </div>

      {loading ? (
        <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3 xl:grid-cols-4" role="status" aria-label="Carregando exercícios">
          {Array.from({ length: 8 }, (_, i) => (
            <Skeleton key={i} className="aspect-[4/3] sm:h-56" />
          ))}
        </div>
      ) : loadError ? (
        <ErrorState title="Não foi possível carregar a biblioteca." description={loadError} onRetry={load} />
      ) : (
        <>
          <p className="text-sm text-ink-secondary" aria-live="polite">
            {filtered.length} {filtered.length === 1 ? 'exercício' : 'exercícios'}
          </p>
          {filtered.length === 0 ? (
            <Card className="p-4">
              <EmptyState
                icon={Dumbbell}
                title="Nenhum exercício encontrado"
                description={hasFilters ? 'Tente outra busca ou remova os filtros.' : 'Importe o catálogo ou suba seu próprio exercício.'}
                action={
                  hasFilters ? (
                    <Button type="button" variant="secondary" onClick={clearFilters}>
                      Limpar filtros
                    </Button>
                  ) : undefined
                }
              />
            </Card>
          ) : (
            <ul className="foc-stagger grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3 xl:grid-cols-4">
              {filtered.map((ex) => (
                <li key={ex.id}>
                  <Card interactive className="h-full overflow-hidden">
                    <button
                      type="button"
                      onClick={() => setOpenId(ex.id)}
                      aria-label={`Abrir ${ex.namePt}`}
                      className="flex h-full w-full flex-col text-left focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)]"
                    >
                      <ExerciseThumb exercise={ex} />
                      <span className="flex flex-1 flex-col gap-1.5 p-3">
                        <span className="line-clamp-2 text-sm font-semibold text-ink">{ex.namePt}</span>
                        <span className="flex flex-wrap items-center gap-1.5">
                          <StatusBadge>{ex.muscleGroup}</StatusBadge>
                          {ex.isCustomUpload && <StatusBadge tone="brand">Próprio</StatusBadge>}
                        </span>
                        <span className="truncate text-xs text-ink-secondary">{ex.equipment}</span>
                      </span>
                    </button>
                  </Card>
                </li>
              ))}
            </ul>
          )}
        </>
      )}

      <PresenceBoundary>{opened && <ExercisePlayerSheet exercise={opened} onClose={closeSheet} />}</PresenceBoundary>
    </div>
  );
}
