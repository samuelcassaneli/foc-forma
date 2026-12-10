import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { Compass, Copy, ExternalLink, Globe, Save } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../components/ToastProvider';
import { dataService } from '../../services/dataService';
import { appAbsoluteUrl } from '../../lib/appBase';
import type { ServiceMode } from '../../types/domain';
import { Button, Field, StatusBadge, TextInput } from '../../components/ui';
import { NotificationSettingsCard } from '../../components/NotificationSettingsCard';
import { TrainerLocationField } from '../../components/TrainerLocationField';
import { PhoneInput } from '../../components/PhoneInput';
import { assertValidPhone } from '../../domain/phone';

export function PublicProfileSettingsPage() {
  const { user, refreshSession } = useAuth();
  const toast = useToast();

  const defaultSlug = (user?.publicSlug || user?.fullName || 'meu-perfil')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');

  const [fullName, setFullName] = useState(user?.fullName ?? '');
  const [cref, setCref] = useState(user?.cref ?? '');
  const [phone, setPhone] = useState(user?.phone ?? '');
  const [publicSlug, setPublicSlug] = useState(defaultSlug);
  const [city, setCity] = useState(user?.city ?? '');
  const [neighborhood, setNeighborhood] = useState(user?.neighborhood ?? '');
  const [latitude, setLatitude] = useState<number | null>(user?.latitude ?? null);
  const [longitude, setLongitude] = useState<number | null>(user?.longitude ?? null);
  const [instagram, setInstagram] = useState(user?.instagram ?? '');
  const [serviceMode, setServiceMode] = useState<ServiceMode>(user?.serviceMode ?? 'hibrido');
  const [monthlyPriceReais, setMonthlyPriceReais] = useState(
    user?.monthlyPriceCents ? String(Math.round(user.monthlyPriceCents / 100)) : ''
  );
  const [specialtiesRaw, setSpecialtiesRaw] = useState(
    (user?.specialties ?? ['Hipertrofia', 'Emagrecimento', 'Avaliação Física']).join(', ')
  );
  const [bio, setBio] = useState(
    user?.bio ??
      'Treinos personalizados com acompanhamento pelo aplicativo FOC Forma, avaliações físicas periódicas com relatório PDF e progressão orientada de cargas.'
  );
  const [enabled, setEnabled] = useState(Boolean(user?.publicProfileEnabled));
  const [discoverable, setDiscoverable] = useState(Boolean(user?.discoverableInDirectory));
  const [saving, setSaving] = useState(false);

  const publicUrl = appAbsoluteUrl(`/p/${publicSlug || defaultSlug}`);

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setSaving(true);
    try {
      assertValidPhone(phone);
      const specialties = specialtiesRaw
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const parsedPrice = monthlyPriceReais.trim()
        ? Math.round(Number(monthlyPriceReais.replace(',', '.')) * 100)
        : null;

      await dataService.updatePublicTrainerProfile(user, {
        fullName,
        cref,
        phone,
        publicSlug,
        bio,
        specialties,
        city,
        neighborhood,
        latitude,
        longitude,
        instagram,
        publicProfileEnabled: enabled,
        discoverableInDirectory: enabled && discoverable,
        serviceMode,
        monthlyPriceCents: Number.isFinite(parsedPrice) && (parsedPrice ?? 0) > 0 ? parsedPrice : null,
      });
      await refreshSession();
      toast.success(
        'Perfil público salvo',
        enabled
          ? discoverable
            ? 'Seu perfil está publicado e visível no diretório "Encontre seu personal".'
            : 'Seu perfil está publicado apenas para quem tiver o link direto (oculto da busca).'
          : 'Alterações salvas (página pública desativada no momento).'
      );
    } catch (err) {
      toast.error(
        'Erro ao salvar perfil público',
        err instanceof Error ? err.message : 'Tente novamente.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(publicUrl);
      toast.success('Link copiado', 'Coloque na bio do Instagram ou envie no WhatsApp.');
    } catch {
      toast.info('Link do seu perfil', publicUrl);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#16181C] sm:text-3xl">
            Perfil Público e Diretório
          </h1>
          <p className="mt-1 text-sm text-[#4a5058]">
            Configure sua vitrine profissional, escolha se quer aparecer na busca &quot;Encontre seu
            personal&quot; e receba solicitações de novos alunos.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <StatusBadge tone={enabled ? 'success' : 'neutral'}>
            <Globe className="h-3.5 w-3.5" aria-hidden="true" />
            {enabled ? 'Link público ativo' : 'Perfil oculto'}
          </StatusBadge>
          {enabled && (
            <StatusBadge tone={discoverable ? 'brand' : 'neutral'}>
              <Compass className="h-3.5 w-3.5" aria-hidden="true" />
              {discoverable ? 'Visível na busca' : 'Oculto da busca'}
            </StatusBadge>
          )}
        </div>
      </div>

      <NotificationSettingsCard />

      {/* Link compartilhável */}
      <section className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#b7e6ec] bg-[#f2fafb] p-4">
        <div className="min-w-0">
          <p className="text-xs font-semibold text-[#0E7482]">Seu link de captação</p>
          <p className="truncate font-mono text-sm text-[#16181C]">{publicUrl}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="secondary"
            onClick={handleCopyLink}
            className="min-h-10 text-xs"
          >
            <Copy className="h-3.5 w-3.5" aria-hidden="true" />
            Copiar link
          </Button>
          <a
            href={publicUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex min-h-10 items-center gap-1.5 rounded-lg bg-[#16181C] px-3.5 text-xs font-medium text-white hover:bg-[#262a31]"
          >
            <ExternalLink className="h-3.5 w-3.5 text-[#35C8D8]" aria-hidden="true" />
            Abrir página
          </a>
          <Link
            to="/app/personais"
            className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-[#c3cbc6] bg-white px-3.5 text-xs font-medium text-[#16181C] hover:bg-[#eef1f0]"
          >
            <Compass className="h-3.5 w-3.5 text-[#0E7482]" aria-hidden="true" />
            Ver diretório
          </Link>
          <Link
            to="/app/personal?onboarding=1"
            className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-[#c3cbc6] bg-white px-3.5 text-xs font-medium text-[#16181C] hover:bg-[#eef1f0]"
          >
            Reabrir onboarding / instalar app
          </Link>
        </div>
      </section>

      <form
        onSubmit={handleSave}
        className="rounded-xl border border-[#dce1de] bg-white p-6 space-y-5"
      >
        <div className="space-y-3">
          <label className="flex items-start gap-3 rounded-lg border border-[#dce1de] bg-[#f7f8f7] p-4 text-sm font-medium text-[#16181C]">
            <input
              type="checkbox"
              checked={enabled}
              onChange={(e) => {
                setEnabled(e.target.checked);
                if (!e.target.checked) setDiscoverable(false);
              }}
              className="mt-0.5 h-5 w-5 accent-[#0E7482]"
            />
            <span>
              Publicar minha página profissional neste link
              <span className="block text-xs font-normal text-[#4a5058]">
                Permite compartilhar seu perfil no Instagram/WhatsApp e receber pedidos pelo botão
                &quot;Quero treinar com ele&quot;.
              </span>
            </span>
          </label>

          <label
            className={`flex items-start gap-3 rounded-lg border p-4 text-sm font-medium ${
              enabled
                ? 'border-[#b7e6ec] bg-[#f2fafb] text-[#16181C]'
                : 'border-[#dce1de] bg-[#f7f8f7] text-[#646c75] opacity-70'
            }`}
          >
            <input
              type="checkbox"
              disabled={!enabled}
              checked={enabled && discoverable}
              onChange={(e) => setDiscoverable(e.target.checked)}
              className="mt-0.5 h-5 w-5 accent-[#0E7482]"
            />
            <span>
              Aparecer na busca pública &quot;Encontre seu personal&quot;
              <span className="block text-xs font-normal text-[#4a5058]">
                Desmarque se quiser atender apenas quem receber seu link direto, sem aparecer no
                diretório aberto.
              </span>
            </span>
          </label>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <Field label="Nome profissional" htmlFor="pp-name">
            <TextInput
              id="pp-name"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
            />
          </Field>
          <Field label="Identificador do link (/p/...)" htmlFor="pp-slug">
            <TextInput
              id="pp-slug"
              required
              value={publicSlug}
              onChange={(e) => setPublicSlug(e.target.value)}
              placeholder="samuel-personal"
            />
          </Field>
          <Field label="CREF" htmlFor="pp-cref">
            <TextInput
              id="pp-cref"
              value={cref}
              onChange={(e) => setCref(e.target.value)}
              placeholder="000000-G/SP"
            />
          </Field>
          <Field label="Modalidade de atendimento" htmlFor="pp-mode">
            <select
              id="pp-mode"
              value={serviceMode}
              onChange={(e) => setServiceMode(e.target.value as ServiceMode)}
              className="min-h-11 w-full rounded-lg border border-[#c3cbc6] bg-white px-3 py-2 text-sm text-[#16181C]"
            >
              <option value="hibrido">Presencial e Online</option>
              <option value="presencial">Somente Presencial</option>
              <option value="online">Somente Online</option>
            </select>
          </Field>
          <Field
            label="Valor mensal do seu acompanhamento (R$)"
            htmlFor="pp-price"
            helper="Opcional. Deixe em branco para exibir 'Sob consulta'."
          >
            <TextInput
              id="pp-price"
              type="number"
              min={0}
              step={10}
              value={monthlyPriceReais}
              onChange={(e) => setMonthlyPriceReais(e.target.value)}
              placeholder="Ex.: 250 (ou vazio)"
            />
          </Field>
          <Field label="WhatsApp para novos alunos" htmlFor="pp-phone">
            <PhoneInput
              id="pp-phone"
              value={phone}
              onChange={setPhone}
              placeholder="(11) 99999-9999"
            />
          </Field>
          <Field label="Cidade / Região" htmlFor="pp-city">
            <TextInput
              id="pp-city"
              value={city}
              onChange={(e) => setCity(e.target.value)}
              placeholder="São Paulo - SP"
            />
          </Field>
          <Field label="Instagram (sem @)" htmlFor="pp-ig">
            <TextInput
              id="pp-ig"
              value={instagram}
              onChange={(e) => setInstagram(e.target.value)}
              placeholder="seuperfil"
            />
          </Field>
        </div>

        <TrainerLocationField
          idPrefix="pp"
          neighborhood={neighborhood}
          onNeighborhoodChange={setNeighborhood}
          latitude={latitude}
          longitude={longitude}
          onCoordinatesChange={(lat, lng) => {
            setLatitude(lat);
            setLongitude(lng);
          }}
        />

        <Field label="Especialidades (separadas por vírgula)" htmlFor="pp-spec">
          <TextInput
            id="pp-spec"
            value={specialtiesRaw}
            onChange={(e) => setSpecialtiesRaw(e.target.value)}
          />
        </Field>

        <Field label="Apresentação profissional" htmlFor="pp-bio">
          <textarea
            id="pp-bio"
            rows={4}
            required
            value={bio}
            onChange={(e) => setBio(e.target.value)}
            className="w-full rounded-lg border border-[#c3cbc6] bg-white px-3.5 py-2.5 text-sm text-[#16181C] focus:border-[#0E7482] focus:outline-none"
          />
        </Field>

        <div className="flex justify-end">
          <Button type="submit" variant="primary" disabled={saving}>
            <Save className="h-4 w-4" aria-hidden="true" />
            {saving ? 'Salvando perfil...' : 'Salvar perfil público'}
          </Button>
        </div>
      </form>
    </div>
  );
}
