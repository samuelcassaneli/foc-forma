import { useEffect, useState, type FormEvent } from 'react';
import { Calendar, Clock, ExternalLink, Home, Plus, Radio, Trash2, Video, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../components/ToastProvider';
import { dataService } from '../services/dataService';
import type { HomeSession } from '../types/domain';
import { Button, Field, formatDatePtBr, StatusBadge, TextInput } from '../components/ui';

function getYoutubeEmbedUrl(rawUrl?: string): string | null {
  if (!rawUrl) return null;
  try {
    const u = new URL(rawUrl);
    if (u.hostname.includes('youtube.com') && u.searchParams.get('v')) {
      return `https://www.youtube.com/embed/${u.searchParams.get('v')}`;
    }
    if (u.hostname === 'youtu.be' && u.pathname.length > 1) {
      return `https://www.youtube.com/embed/${u.pathname.slice(1)}`;
    }
    return null;
  } catch {
    return null;
  }
}

export function HomeWorkoutsPage() {
  const { user } = useAuth();
  const toast = useToast();
  const isTrainer = user?.role === 'personal';

  const [sessions, setSessions] = useState<HomeSession[]>([]);
  const [filter, setFilter] = useState<'todos' | 'gravado' | 'live'>('todos');
  const [showForm, setShowForm] = useState(false);
  const [migrationWarning, setMigrationWarning] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [sessionType, setSessionType] = useState<'gravado' | 'live'>('gravado');
  const [durationMinutes, setDurationMinutes] = useState(30);
  const [level, setLevel] = useState('Todos os níveis');
  const [equipment, setEquipment] = useState('Peso corporal / Colchonete');
  const [videoUrl, setVideoUrl] = useState('');
  const [scheduledAt, setScheduledAt] = useState('');
  const [saving, setSaving] = useState(false);

  const load = async () => {
    setLoading(true);
    setMigrationWarning(null);
    try {
      const list = await dataService.listHomeSessions();
      setSessions(list);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erro ao carregar sessões.';
      if (msg.includes('004_priority_medium_features.sql')) {
        setMigrationWarning(msg);
      } else {
        toast.error('Erro ao carregar treinos em casa', msg);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [user]);

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setSaving(true);
    try {
      const created = await dataService.createHomeSession(user, {
        title,
        description,
        sessionType,
        durationMinutes,
        level,
        equipment,
        videoUrl: videoUrl || undefined,
        scheduledAt: scheduledAt ? new Date(scheduledAt).toISOString() : undefined,
      });
      setSessions((prev) => [created, ...prev]);
      setTitle('');
      setDescription('');
      setVideoUrl('');
      setScheduledAt('');
      setShowForm(false);
      toast.success(
        sessionType === 'live' ? 'Live agendada' : 'Treino em casa publicado',
        'Seus alunos já podem acessar esta aula no PWA.'
      );
    } catch (err) {
      toast.error(
        'Erro ao publicar sessão',
        err instanceof Error ? err.message : 'Tente novamente.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!user) return;
    try {
      await dataService.deleteHomeSession(user, id);
      setSessions((prev) => prev.filter((s) => s.id !== id));
      toast.info('Sessão removida');
    } catch (err) {
      toast.error('Erro ao remover', err instanceof Error ? err.message : 'Tente novamente.');
    }
  };

  const filtered = sessions.filter((s) => filter === 'todos' || s.sessionType === filter);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#16181C] sm:text-3xl">
            Treino em Casa e Lives
          </h1>
          <p className="mt-1 text-sm text-[#4a5058]">
            Aulas gravadas, rotinas sem aparelho para dias corridos e links de treinos ao vivo com a
            turma.
          </p>
        </div>

        {isTrainer && !migrationWarning && (
          <Button
            type="button"
            variant={showForm ? 'secondary' : 'dark'}
            onClick={() => setShowForm((prev) => !prev)}
          >
            {showForm ? (
              <>
                <X className="h-4 w-4" aria-hidden="true" />
                Fechar
              </>
            ) : (
              <>
                <Plus className="h-4 w-4" aria-hidden="true" />
                Publicar aula ou live
              </>
            )}
          </Button>
        )}
      </div>

      {migrationWarning && (
        <div
          role="alert"
          className="rounded-xl border border-[#f2d6a6] bg-[#fef4e4] p-4 text-sm text-[#9A5B00]"
        >
          <p className="font-semibold">Ação pendente no banco Supabase</p>
          <p className="mt-1 text-xs">{migrationWarning}</p>
        </div>
      )}

      {isTrainer && showForm && !migrationWarning && (
        <form
          onSubmit={handleCreate}
          className="rounded-xl border border-[#c3cbc6] bg-white p-5 space-y-4"
        >
          <h2 className="font-display text-lg font-bold text-[#16181C]">
            Nova sessão em casa / live
          </h2>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Field label="Título da aula" htmlFor="hs-title">
              <TextInput
                id="hs-title"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Ex.: Full Body 25 min sem aparelho"
              />
            </Field>
            <Field label="Formato" htmlFor="hs-type">
              <select
                id="hs-type"
                value={sessionType}
                onChange={(e) => setSessionType(e.target.value as 'gravado' | 'live')}
                className="min-h-11 w-full rounded-lg border border-[#c3cbc6] bg-white px-3 py-2 text-sm text-[#16181C]"
              >
                <option value="gravado">Aula gravada (YouTube / vídeo)</option>
                <option value="live">Live ao vivo (Meet / Zoom / YouTube)</option>
              </select>
            </Field>
            <Field label="Duração (min)" htmlFor="hs-dur">
              <TextInput
                id="hs-dur"
                type="number"
                min={5}
                max={180}
                required
                value={durationMinutes}
                onChange={(e) => setDurationMinutes(Number(e.target.value))}
              />
            </Field>
            <Field label="Nível" htmlFor="hs-lvl">
              <TextInput
                id="hs-lvl"
                required
                value={level}
                onChange={(e) => setLevel(e.target.value)}
              />
            </Field>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <Field label="Equipamento necessário" htmlFor="hs-eq">
              <TextInput
                id="hs-eq"
                required
                value={equipment}
                onChange={(e) => setEquipment(e.target.value)}
              />
            </Field>
            <Field label="Link do vídeo ou da sala de Live" htmlFor="hs-url">
              <TextInput
                id="hs-url"
                type="url"
                value={videoUrl}
                onChange={(e) => setVideoUrl(e.target.value)}
                placeholder="https://youtube.com/watch?v=... ou https://meet.google.com/..."
              />
            </Field>
            {sessionType === 'live' && (
              <Field label="Data e horário da Live" htmlFor="hs-sched">
                <TextInput
                  id="hs-sched"
                  type="datetime-local"
                  value={scheduledAt}
                  onChange={(e) => setScheduledAt(e.target.value)}
                />
              </Field>
            )}
          </div>
          <Field label="Descrição / sequência de exercícios" htmlFor="hs-desc">
            <textarea
              id="hs-desc"
              rows={3}
              required
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Descreva os blocos da aula, intervalos e adaptações..."
              className="w-full rounded-lg border border-[#c3cbc6] bg-white px-3.5 py-2.5 text-sm text-[#16181C] focus:border-[#0E7482] focus:outline-none"
            />
          </Field>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setShowForm(false)}>
              Cancelar
            </Button>
            <Button type="submit" variant="primary" disabled={saving}>
              {saving ? 'Publicando...' : 'Publicar'}
            </Button>
          </div>
        </form>
      )}

      {!migrationWarning && (
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              ['todos', `Todos (${sessions.length})`],
              ['gravado', 'Aulas gravadas'],
              ['live', 'Lives ao vivo'],
            ] as const
          ).map(([f, label]) => (
            <button
              key={f}
              type="button"
              onClick={() => setFilter(f)}
              className={`min-h-9 rounded-lg border px-3 text-xs font-medium transition-colors ${
                filter === f
                  ? 'border-[#16181C] bg-[#16181C] text-white'
                  : 'border-[#dce1de] bg-white text-[#4a5058] hover:border-[#0E7482]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      )}

      {!loading && !migrationWarning && (
        filtered.length === 0 ? (
          <div className="rounded-xl border border-[#dce1de] bg-white p-8 text-center">
            <Home className="mx-auto h-6 w-6 text-[#646c75]" aria-hidden="true" />
            <p className="mt-2 text-sm font-semibold text-[#16181C]">
              Nenhuma aula ou live cadastrada ainda
            </p>
            <p className="mt-1 text-xs text-[#4a5058]">
              {isTrainer
                ? 'Clique em "Publicar aula ou live" para liberar treinos em casa para seus alunos.'
                : 'Assim que seu personal publicar aulas gravadas ou lives, elas aparecerão aqui.'}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
            {filtered.map((s) => {
              const embedUrl = getYoutubeEmbedUrl(s.videoUrl);
              return (
                <article
                  key={s.id}
                  className="overflow-hidden rounded-xl border border-[#dce1de] bg-white flex flex-col"
                >
                  {embedUrl && (
                    <div className="aspect-video w-full bg-[#16181C]">
                      <iframe
                        src={embedUrl}
                        title={s.title}
                        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                        allowFullScreen
                        className="h-full w-full border-0"
                      />
                    </div>
                  )}
                  <div className="flex-1 p-5 space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <StatusBadge tone={s.sessionType === 'live' ? 'danger' : 'brand'}>
                            {s.sessionType === 'live' ? (
                              <>
                                <Radio className="h-3 w-3" aria-hidden="true" />
                                Live ao vivo
                              </>
                            ) : (
                              <>
                                <Video className="h-3 w-3" aria-hidden="true" />
                                Treino em casa
                              </>
                            )}
                          </StatusBadge>
                          <span className="inline-flex items-center gap-1 text-xs text-[#4a5058] tabular-nums">
                            <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                            {s.durationMinutes} min
                          </span>
                        </div>
                        <h2 className="font-display text-base font-bold text-[#16181C]">
                          {s.title}
                        </h2>
                      </div>

                      {isTrainer && (
                        <button
                          type="button"
                          onClick={() => handleDelete(s.id)}
                          aria-label={`Remover ${s.title}`}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-md text-[#B92B27] hover:bg-[#fdecec]"
                        >
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </button>
                      )}
                    </div>

                    <p className="text-xs leading-relaxed text-[#4a5058]">{s.description}</p>

                    <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#4a5058]">
                      <span className="rounded bg-[#eef1f0] px-2 py-0.5">{s.level}</span>
                      <span className="rounded bg-[#eef1f0] px-2 py-0.5">{s.equipment}</span>
                      {s.scheduledAt && (
                        <span className="inline-flex items-center gap-1 font-medium text-[#0E7482]">
                          <Calendar className="h-3 w-3" aria-hidden="true" />
                          {formatDatePtBr(s.scheduledAt)} às {s.scheduledAt.slice(11, 16)}
                        </span>
                      )}
                    </div>

                    {s.videoUrl && !embedUrl && (
                      <div className="pt-2">
                        <a
                          href={s.videoUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex min-h-10 items-center gap-1.5 rounded-lg bg-[#16181C] px-4 text-xs font-medium text-white hover:bg-[#262a31]"
                        >
                          <ExternalLink className="h-3.5 w-3.5 text-[#35C8D8]" aria-hidden="true" />
                          {s.sessionType === 'live' ? 'Entrar na Live' : 'Abrir vídeo da aula'}
                        </a>
                      </div>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )
      )}
    </div>
  );
}
