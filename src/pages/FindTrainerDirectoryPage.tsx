import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Compass,
  Globe,
  LocateFixed,
  LocateOff,
  MapPin,
  Navigation,
  Search,
  ShieldCheck,
  Star,
} from 'lucide-react';
import { dataService } from '../services/dataService';
import type { PublicTrainerProfile, ServiceMode } from '../types/domain';
import { BrandMark, Button, StatusBadge, TextInput } from '../components/ui';
import { formatAreaLabel, formatDistancePtBr, sortByDistance } from '../domain/geo';
import { useGeolocation } from '../lib/useGeolocation';

const RADIUS_OPTIONS: Array<{ value: number | null; label: string }> = [
  { value: 5, label: '5 km' },
  { value: 10, label: '10 km' },
  { value: 25, label: '25 km' },
  { value: 50, label: '50 km' },
  { value: null, label: 'Qualquer distância' },
];

function formatPriceMonthly(cents?: number | null): string {
  if (cents === null || cents === undefined || cents <= 0) return 'Sob consulta';
  return `${(cents / 100).toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    maximumFractionDigits: 0,
  })}/mês`;
}

function formatServiceMode(mode: ServiceMode): string {
  if (mode === 'online') return 'Online';
  if (mode === 'presencial') return 'Presencial';
  return 'Presencial e Online';
}

export function FindTrainerDirectoryPage() {
  const [trainers, setTrainers] = useState<PublicTrainerProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState('');
  const [modeFilter, setModeFilter] = useState<'todos' | ServiceMode>('todos');
  const [priceFilter, setPriceFilter] = useState<
    'todos' | 'ate_200' | '200_400' | 'acima_400' | 'sob_consulta'
  >('todos');
  const [specialtyFilter, setSpecialtyFilter] = useState<string>('todas');
  // Busca por perto: a posição do aluno fica só em memória (não é salva nem enviada ao servidor).
  const geo = useGeolocation({ timeoutMs: 10000, enableHighAccuracy: true });
  const [radiusKm, setRadiusKm] = useState<number | null>(25);
  const nearbyActive = geo.status === 'active' && geo.position !== null;

  useEffect(() => {
    dataService
      .listPublicTrainers()
      .then(setTrainers)
      .catch(() => setTrainers([]))
      .finally(() => setLoading(false));
  }, []);

  const allSpecialties = useMemo(() => {
    const set = new Set<string>();
    trainers.forEach((t) => t.specialties.forEach((s) => set.add(s)));
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [trainers]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return trainers.filter((t) => {
      if (modeFilter !== 'todos') {
        if (modeFilter === 'online' && t.serviceMode === 'presencial') return false;
        if (modeFilter === 'presencial' && t.serviceMode === 'online') return false;
        if (modeFilter === 'hibrido' && t.serviceMode !== 'hibrido') return false;
      }

      if (specialtyFilter !== 'todas' && !t.specialties.includes(specialtyFilter)) {
        return false;
      }

      const price = t.monthlyPriceCents ?? null;
      if (priceFilter === 'sob_consulta' && price !== null && price > 0) return false;
      if (priceFilter === 'ate_200' && (price === null || price <= 0 || price > 20000)) return false;
      if (priceFilter === '200_400' && (price === null || price < 20000 || price > 40000))
        return false;
      if (priceFilter === 'acima_400' && (price === null || price <= 40000)) return false;

      if (!q) return true;
      return (
        t.fullName.toLowerCase().includes(q) ||
        (t.city || '').toLowerCase().includes(q) ||
        (t.neighborhood || '').toLowerCase().includes(q) ||
        (t.bio || '').toLowerCase().includes(q) ||
        t.specialties.some((s) => s.toLowerCase().includes(q))
      );
    });
  }, [trainers, query, modeFilter, priceFilter, specialtyFilter]);

  const results = useMemo(() => {
    if (!nearbyActive || !geo.position) {
      return filtered.map((t) => ({ ...t, distanceKm: null as number | null }));
    }
    // Personais sem coordenadas permanecem ao fim (com a cidade) apenas sem limite de raio.
    return sortByDistance(filtered, geo.position, {
      radiusKm,
      keepWithoutCoords: radiusKm === null,
    });
  }, [filtered, nearbyActive, geo.position, radiusKm]);

  return (
    <div className="min-h-dvh bg-[#f7f8f7] text-[#16181C]">
      <header className="bg-[#16181C] text-[#f7f8f7] border-b border-[#272b33]">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4 sm:px-8">
          <Link to="/" aria-label="Voltar para a página inicial">
            <BrandMark />
          </Link>
          <Link to="/app/entrar" className="text-xs font-semibold text-[#35C8D8] hover:underline">
            Já tenho convite · Entrar
          </Link>
        </div>

        <div className="mx-auto max-w-6xl px-4 py-10 sm:px-8 sm:py-12">
          <div className="inline-flex items-center gap-2 rounded-full border border-[#2c313b] bg-[#20242b] px-3 py-1 text-xs font-medium text-[#35C8D8]">
            <Compass className="h-3.5 w-3.5" aria-hidden="true" />
            Diretório oficial FOC Forma
          </div>
          <h1 className="mt-4 font-display text-3xl font-bold text-[#f7f8f7] sm:text-4xl">
            Encontre seu personal trainer
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[#c9cfd8]">
            Escolha um profissional por especialidade, cidade ou atendimento online e envie uma
            solicitação de acompanhamento. Assim que o personal aprovar, você recebe o convite para
            acessar seus treinos.
          </p>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-8 space-y-6">
        {/* Filtros de busca */}
        <section
          aria-label="Filtros de busca de personal trainer"
          className="rounded-xl border border-[#dce1de] bg-white p-4 sm:p-5 space-y-4"
        >
          <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
            <div className="relative md:col-span-5">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#646c75]"
                aria-hidden="true"
              />
              <TextInput
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Buscar por especialidade, cidade ou nome..."
                aria-label="Buscar personal trainer"
                className="pl-10"
              />
            </div>

            <div className="md:col-span-4">
              <select
                aria-label="Filtrar por modalidade"
                value={modeFilter}
                onChange={(e) => setModeFilter(e.target.value as 'todos' | ServiceMode)}
                className="min-h-11 w-full rounded-lg border border-[#c3cbc6] bg-white px-3 py-2 text-sm text-[#16181C]"
              >
                <option value="todos">Presencial e Online</option>
                <option value="online">Atendimento Online</option>
                <option value="presencial">Atendimento Presencial</option>
                <option value="hibrido">Somente Híbrido</option>
              </select>
            </div>

            <div className="md:col-span-3">
              <select
                aria-label="Filtrar por faixa de preço"
                value={priceFilter}
                onChange={(e) =>
                  setPriceFilter(
                    e.target.value as
                      | 'todos'
                      | 'ate_200'
                      | '200_400'
                      | 'acima_400'
                      | 'sob_consulta'
                  )
                }
                className="min-h-11 w-full rounded-lg border border-[#c3cbc6] bg-white px-3 py-2 text-sm text-[#16181C]"
              >
                <option value="todos">Qualquer valor</option>
                <option value="ate_200">Até R$ 200/mês</option>
                <option value="200_400">R$ 200 a R$ 400/mês</option>
                <option value="acima_400">Acima de R$ 400/mês</option>
                <option value="sob_consulta">Sob consulta</option>
              </select>
            </div>
          </div>

          {allSpecialties.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setSpecialtyFilter('todas')}
                className={`min-h-8 rounded-lg px-3 text-xs font-medium transition-colors ${
                  specialtyFilter === 'todas'
                    ? 'bg-[#16181C] text-white'
                    : 'bg-[#eef1f0] text-[#4a5058] hover:text-[#16181C]'
                }`}
              >
                Todas as especialidades
              </button>
              {allSpecialties.map((spec) => (
                <button
                  key={spec}
                  type="button"
                  onClick={() => setSpecialtyFilter(spec)}
                  className={`min-h-8 rounded-lg px-3 text-xs font-medium transition-colors ${
                    specialtyFilter === spec
                      ? 'bg-[#0E7482] text-white'
                      : 'bg-[#eef1f0] text-[#4a5058] hover:text-[#16181C]'
                  }`}
                >
                  {spec}
                </button>
              ))}
            </div>
          )}

          {/* Busca por perto (Geolocation API com permissão) */}
          <div className="rounded-lg border border-[#b7e6ec] bg-[#f2fafb] p-3.5 sm:p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex min-w-0 items-start gap-2">
                <Navigation className="mt-0.5 h-4 w-4 shrink-0 text-[#0E7482]" aria-hidden="true" />
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-[#16181C]">Busca por perto</p>
                  <p className="text-xs text-[#4a5058]">
                    {nearbyActive
                      ? 'Ordenando personais pela distância até você.'
                      : 'Use sua localização para ver os personais mais próximos primeiro.'}
                  </p>
                </div>
              </div>
              {nearbyActive ? (
                <Button type="button" variant="secondary" onClick={geo.clear}>
                  <LocateOff className="h-4 w-4" aria-hidden="true" />
                  Desativar localização
                </Button>
              ) : (
                <Button
                  type="button"
                  variant="dark"
                  onClick={() => void geo.request()}
                  disabled={geo.status === 'requesting'}
                >
                  <LocateFixed className="h-4 w-4 text-[#35C8D8]" aria-hidden="true" />
                  {geo.status === 'requesting' ? 'Obtendo localização...' : 'Usar minha localização'}
                </Button>
              )}
            </div>

            {nearbyActive && (
              <div
                role="radiogroup"
                aria-label="Raio de busca"
                className="flex flex-wrap items-center gap-1.5"
              >
                <span className="mr-1 text-xs font-medium text-[#4a5058]">Raio:</span>
                {RADIUS_OPTIONS.map((opt) => {
                  const active = radiusKm === opt.value;
                  return (
                    <button
                      key={opt.label}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      onClick={() => setRadiusKm(opt.value)}
                      className={`min-h-11 rounded-lg px-3 text-xs font-semibold transition-colors ${
                        active
                          ? 'bg-[#0E7482] text-white'
                          : 'bg-white text-[#4a5058] border border-[#dce1de] hover:text-[#16181C]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            )}

            {geo.message && geo.status !== 'active' && (
              <p
                role={geo.status === 'requesting' ? 'status' : 'alert'}
                aria-live="polite"
                className={`text-xs font-medium ${
                  geo.status === 'requesting' ? 'text-[#0E7482]' : 'text-[#B92B27]'
                }`}
              >
                {geo.message}
              </p>
            )}

            <p className="flex items-start gap-1.5 text-[11px] leading-relaxed text-[#4a5058]">
              <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#0E7482]" aria-hidden="true" />
              Sua localização fica só neste aparelho durante a busca: não é salva nem enviada ao
              servidor. Dos personais, mostramos apenas bairro/cidade e distância aproximada.
            </p>
          </div>
        </section>

        {/* Lista de personais */}
        {loading ? (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-56 animate-pulse rounded-xl bg-[#e7ecea]" />
            ))}
          </div>
        ) : results.length === 0 ? (
          <div className="rounded-xl border border-[#dce1de] bg-white p-10 text-center space-y-3">
            <Globe className="mx-auto h-8 w-8 text-[#0E7482]" aria-hidden="true" />
            <h2 className="font-display text-lg font-bold text-[#16181C]">
              Nenhum personal encontrado com esses filtros
            </h2>
            <p className="mx-auto max-w-md text-sm text-[#4a5058]">
              {trainers.length === 0
                ? 'Os personais que ativarem a visibilidade na busca aparecerão aqui. Se você já tem um personal, peça o link ou QR Code de convite diretamente a ele.'
                : nearbyActive && radiusKm !== null
                  ? `Nenhum personal com localização informada em até ${radiusKm} km. Aumente o raio ou escolha "Qualquer distância".`
                  : 'Tente limpar a busca ou escolher outra especialidade/modalidade.'}
            </p>
            <div className="flex flex-wrap justify-center gap-2 pt-2">
              {trainers.length > 0 && (
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => {
                    setQuery('');
                    setModeFilter('todos');
                    setPriceFilter('todos');
                    setSpecialtyFilter('todas');
                    setRadiusKm(null);
                  }}
                >
                  Limpar filtros
                </Button>
              )}
              <Link to="/app/entrar">
                <Button variant="dark">Voltar ao login</Button>
              </Link>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
            {results.map((trainer) => (
              <article
                key={trainer.id}
                className="flex flex-col justify-between rounded-xl border border-[#dce1de] bg-white p-5 transition-colors hover:border-[#0E7482]"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h2 className="font-display text-lg font-bold text-[#16181C] truncate">
                        {trainer.fullName}
                      </h2>
                      <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-[#4a5058]">
                        {trainer.cref && (
                          <span className="font-medium text-[#0E7482]">CREF {trainer.cref}</span>
                        )}
                        <StatusBadge tone="neutral">
                          {formatServiceMode(trainer.serviceMode)}
                        </StatusBadge>
                      </div>
                    </div>

                    <div className="shrink-0 text-right">
                      <p className="font-display text-sm font-bold text-[#16181C] tabular-nums">
                        {formatPriceMonthly(trainer.monthlyPriceCents)}
                      </p>
                      {trainer.ratingCount > 0 ? (
                        <p className="mt-0.5 inline-flex items-center gap-1 text-xs font-semibold text-[#9A5B00] tabular-nums">
                          <Star className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                          {trainer.ratingAvg.toFixed(1)} ({trainer.ratingCount})
                        </p>
                      ) : (
                        <p className="mt-0.5 text-[11px] text-[#646c75]">Novo no diretório</p>
                      )}
                    </div>
                  </div>

                  {(trainer.distanceKm !== null ||
                    formatAreaLabel(trainer.neighborhood, trainer.city)) && (
                    <p className="flex items-center gap-1.5 text-xs text-[#4a5058]">
                      <MapPin className="h-3.5 w-3.5 shrink-0 text-[#0E7482]" aria-hidden="true" />
                      {trainer.distanceKm !== null && (
                        <span className="shrink-0 font-semibold text-[#0E7482] tabular-nums">
                          {formatDistancePtBr(trainer.distanceKm)}
                        </span>
                      )}
                      {trainer.distanceKm !== null &&
                        formatAreaLabel(trainer.neighborhood, trainer.city) && (
                          <span aria-hidden="true">·</span>
                        )}
                      <span className="truncate">
                        {formatAreaLabel(trainer.neighborhood, trainer.city)}
                      </span>
                    </p>
                  )}
                  {nearbyActive && trainer.distanceKm === null && (
                    <p className="text-[11px] text-[#646c75]">Distância não informada pelo personal</p>
                  )}

                  {trainer.bio && (
                    <p className="line-clamp-3 text-xs leading-relaxed text-[#4a5058]">
                      {trainer.bio}
                    </p>
                  )}

                  {trainer.specialties.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {trainer.specialties.slice(0, 4).map((spec) => (
                        <span
                          key={spec}
                          className="rounded-md bg-[#eef1f0] px-2 py-0.5 text-[11px] font-medium text-[#16181C]"
                        >
                          {spec}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                <div className="mt-5 pt-4 border-t border-[#eef1f0]">
                  <Link
                    to={`/app/p/${trainer.publicSlug}`}
                    className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg bg-[#16181C] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#262a31]"
                  >
                    Ver perfil e solicitar treino
                    <ArrowRight className="h-3.5 w-3.5 text-[#35C8D8]" aria-hidden="true" />
                  </Link>
                </div>
              </article>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
