import { useEffect, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  DownloadCloud,
  ListOrdered,
  Plus,
  Search,
  Upload,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../components/ToastProvider';
import { BASE_EXERCISES_CATALOG } from '../../data/exercisesCatalog';
import { dataService } from '../../services/dataService';
import type { Exercise, MuscleGroup } from '../../types/domain';
import { ExerciseMediaPlayer } from '../../components/ExerciseMediaPlayer';
import { Button, Field, StatusBadge, TextInput } from '../../components/ui';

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
  const [syncingCatalog, setSyncingCatalog] = useState(false);
  const [selectedId, setSelectedId] = useState<string>('');
  const [search, setSearch] = useState('');
  const [groupFilter, setGroupFilter] = useState<'Todos' | MuscleGroup>('Todos');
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

  const load = async () => {
    if (!user) return;
    const list = await dataService.listExercises(user);
    setExercises(list);
    if (!selectedId && list.length > 0) {
      setSelectedId(list[0].id);
    }
  };

  useEffect(() => {
    load();
  }, [user]);

  const filtered = exercises.filter((ex) => {
    const matchesGroup = groupFilter === 'Todos' || ex.muscleGroup === groupFilter;
    const q = search.trim().toLowerCase();
    const matchesQuery =
      !q ||
      ex.namePt.toLowerCase().includes(q) ||
      ex.equipment.toLowerCase().includes(q) ||
      ex.muscleGroup.toLowerCase().includes(q);
    return matchesGroup && matchesQuery;
  });

  const selected =
    filtered.find((e) => e.id === selectedId) ?? filtered[0] ?? exercises[0] ?? null;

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
      setSelectedId(created.id);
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
          <h1 className="font-display text-2xl font-bold text-[#16181C] sm:text-3xl">
            Biblioteca de Exercícios ({exercises.length})
          </h1>
          <p className="mt-1 text-sm text-[#4a5058]">
            Catálogo em português com animações HD, guia de cadência, erros comuns e upload de
            vídeo/GIF próprio do personal.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {exercises.length < BASE_EXERCISES_CATALOG.length && (
            <Button
              type="button"
              variant="secondary"
              disabled={syncingCatalog}
              onClick={handleSyncCatalog}
            >
              <DownloadCloud className="h-4 w-4" aria-hidden="true" />
              {syncingCatalog
                ? 'Importando...'
                : `Importar catálogo (${BASE_EXERCISES_CATALOG.length})`}
            </Button>
          )}
          <Button
            type="button"
            variant={showUpload ? 'secondary' : 'dark'}
            onClick={() => setShowUpload((prev) => !prev)}
          >
            {showUpload ? (
              <>
                <X className="h-4 w-4" aria-hidden="true" />
                Fechar
              </>
            ) : (
              <>
                <Plus className="h-4 w-4" aria-hidden="true" />
                Subir vídeo / exercício próprio
              </>
            )}
          </Button>
        </div>
      </div>

      {feedback && (
        <div
          role="status"
          className="rounded-lg border border-[#bde4d0] bg-[#e7f5ee] px-4 py-3 text-sm text-[#157F4C]"
        >
          {feedback}
        </div>
      )}

      {showUpload && (
        <form
          onSubmit={handleUploadSubmit}
          className="rounded-xl border border-[#c3cbc6] bg-white p-6 space-y-4"
        >
          <div>
            <h2 className="font-display text-lg font-bold text-[#16181C]">
              Cadastrar exercício com GIF ou vídeo próprio
            </h2>
            <p className="text-xs text-[#4a5058]">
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
              <select
                id="ex-group"
                value={muscleGroup}
                onChange={(e) => setMuscleGroup(e.target.value as MuscleGroup)}
                className="min-h-11 w-full rounded-lg border border-[#c3cbc6] bg-white px-3 py-2 text-sm text-[#16181C]"
              >
                {MUSCLE_GROUPS.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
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
              <select
                id="ex-pattern"
                value={pattern}
                onChange={(e) => setPattern(e.target.value as Exercise['animationPattern'])}
                className="min-h-11 w-full rounded-lg border border-[#c3cbc6] bg-white px-3 py-2 text-sm text-[#16181C]"
              >
                <option value="press">Empurrar (Peito/Ombro)</option>
                <option value="pull">Puxar (Costas)</option>
                <option value="squat">Agachar / Empurrar pernas</option>
                <option value="hinge">Quadril / Posterior</option>
                <option value="curl">Flexão de braço (Bíceps)</option>
                <option value="extension">Extensão (Tríceps)</option>
                <option value="core">Core / Mobilidade</option>
                <option value="calf">Panturrilha</option>
              </select>
            </Field>
          </div>

          <Field
            label="Arquivo de animação (GIF, MP4 ou WebM — opcional)"
            htmlFor="ex-file"
            helper="Salvo de forma segura no armazenamento de mídia de exercícios (exercise-media)."
          >
            <label
              htmlFor="ex-file"
              className="flex min-h-12 items-center gap-3 rounded-lg border border-dashed border-[#c3cbc6] bg-[#f7f8f7] px-4 py-3 text-sm text-[#4a5058] hover:border-[#0E7482]"
            >
              <Upload className="h-4 w-4 text-[#0E7482]" aria-hidden="true" />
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
              <textarea
                id="ex-steps"
                rows={4}
                value={stepsRaw}
                onChange={(e) => setStepsRaw(e.target.value)}
                placeholder={'Posicione os pés firmes...\nDesça controladamente...\nRetorne expirando...'}
                className="w-full rounded-lg border border-[#c3cbc6] bg-white px-3.5 py-2.5 text-sm text-[#16181C] focus:border-[#0E7482] focus:outline-none"
              />
            </Field>
            <Field label="Erros comuns a evitar (um por linha)" htmlFor="ex-mistakes">
              <textarea
                id="ex-mistakes"
                rows={4}
                value={mistakesRaw}
                onChange={(e) => setMistakesRaw(e.target.value)}
                placeholder={'Deixar o joelho fechar para dentro...\nPerder curvatura lombar...'}
                className="w-full rounded-lg border border-[#c3cbc6] bg-white px-3.5 py-2.5 text-sm text-[#16181C] focus:border-[#0E7482] focus:outline-none"
              />
            </Field>
          </div>

          {error && (
            <p role="alert" className="text-sm font-medium text-[#B92B27]">
              {error}
            </p>
          )}

          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setShowUpload(false)}>
              Cancelar
            </Button>
            <Button type="submit" variant="primary" disabled={saving}>
              {saving ? 'Salvando...' : 'Adicionar exercício'}
            </Button>
          </div>
        </form>
      )}

      {/* Filtros */}
      <div className="space-y-3">
        <div className="relative max-w-md">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#646c75]"
            aria-hidden="true"
          />
          <TextInput
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar exercício ou equipamento..."
            aria-label="Buscar exercício"
            className="pl-10"
          />
        </div>

        <div className="flex flex-wrap gap-1.5">
          {(['Todos', ...MUSCLE_GROUPS] as const).map((group) => (
            <button
              key={group}
              type="button"
              onClick={() => setGroupFilter(group)}
              className={`min-h-9 rounded-lg border px-3 text-xs font-medium transition-colors ${
                groupFilter === group
                  ? 'border-[#16181C] bg-[#16181C] text-white'
                  : 'border-[#dce1de] bg-white text-[#4a5058] hover:border-[#0E7482] hover:text-[#16181C]'
              }`}
            >
              {group}
            </button>
          ))}
        </div>
      </div>

      {/* Layout Mestre-Detalhe */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="lg:col-span-5">
          <div className="divide-y divide-[#eef1f0] rounded-xl border border-[#dce1de] bg-white max-h-[640px] overflow-y-auto">
            {filtered.map((ex) => {
              const isSelected = selected?.id === ex.id;
              return (
                <button
                  key={ex.id}
                  type="button"
                  onClick={() => setSelectedId(ex.id)}
                  className={`flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left transition-colors ${
                    isSelected ? 'bg-[#e6f7f9]/70' : 'hover:bg-[#f7f8f7]'
                  }`}
                >
                  <div className="min-w-0">
                    <p
                      className={`truncate text-sm font-semibold ${
                        isSelected ? 'text-[#0E7482]' : 'text-[#16181C]'
                      }`}
                    >
                      {ex.namePt}
                    </p>
                    <p className="truncate text-xs text-[#4a5058]">
                      {ex.muscleGroup} · {ex.equipment}
                    </p>
                  </div>
                  {ex.isCustomUpload && <StatusBadge tone="brand">Próprio</StatusBadge>}
                </button>
              );
            })}
            {filtered.length === 0 && (
              <p className="p-6 text-center text-sm text-[#4a5058]">
                Nenhum exercício encontrado para o filtro atual.
              </p>
            )}
          </div>
        </div>

        <div className="lg:col-span-7">
          {selected ? (
            <article className="rounded-xl border border-[#dce1de] bg-white p-5 space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h2 className="font-display text-xl font-bold text-[#16181C]">
                    {selected.namePt}
                  </h2>
                  <p className="text-xs text-[#4a5058] mt-0.5">
                    {selected.muscleGroup}
                    {selected.secondaryMuscles.length > 0
                      ? ` · Secundários: ${selected.secondaryMuscles.join(', ')}`
                      : ''}{' '}
                    · {selected.equipment}
                  </p>
                </div>
                <StatusBadge tone={selected.isCustomUpload ? 'brand' : 'neutral'}>
                  {selected.isCustomUpload ? 'Upload do Personal' : 'Catálogo pt-BR'}
                </StatusBadge>
              </div>

              <ExerciseMediaPlayer exercise={selected} />

              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                <div className="space-y-2">
                  <h3 className="flex items-center gap-2 text-sm font-semibold text-[#16181C]">
                    <ListOrdered className="h-4 w-4 text-[#0E7482]" aria-hidden="true" />
                    Passo a passo
                  </h3>
                  <ol className="space-y-2 text-xs leading-relaxed text-[#4a5058] list-decimal pl-4">
                    {selected.stepsPt.map((step, i) => (
                      <li key={i}>{step}</li>
                    ))}
                  </ol>
                </div>

                <div className="space-y-2">
                  <h3 className="flex items-center gap-2 text-sm font-semibold text-[#16181C]">
                    <AlertTriangle className="h-4 w-4 text-[#9A5B00]" aria-hidden="true" />
                    Erros comuns a evitar
                  </h3>
                  <ul className="space-y-2 text-xs leading-relaxed text-[#4a5058] list-disc pl-4">
                    {selected.commonMistakesPt.map((err, i) => (
                      <li key={i}>{err}</li>
                    ))}
                  </ul>
                </div>
              </div>

              {selected.attribution && (
                <p className="border-t border-[#eef1f0] pt-3 text-[11px] text-[#646c75] flex items-center gap-1.5">
                  <CheckCircle2 className="h-3.5 w-3.5 text-[#0E7482]" aria-hidden="true" />
                  Fonte / Atribuição: {selected.attribution}
                </p>
              )}
            </article>
          ) : null}
        </div>
      </div>
    </div>
  );
}
