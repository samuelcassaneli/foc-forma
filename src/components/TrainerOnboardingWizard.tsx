import { useState, type FormEvent } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Camera,
  CheckCircle2,
  Compass,
  CreditCard,
  MapPin,
  Smartphone,
  UserCheck,
} from 'lucide-react';
import { dataService, rememberTrainerOnboardingDone } from '../services/dataService';
import { isPwaStandalone } from '../hooks/usePwaInstall';
import type { ServiceMode, UserProfile } from '../types/domain';
import { Button, Field, TextInput } from './ui';
import { PwaInstallStep } from './PwaInstallStep';
import { TrainerLocationField } from './TrainerLocationField';
import { useToast } from './ToastProvider';
import { CpfConsentFields } from './CpfConsentFields';
import { isValidCpf } from '../domain/cpf';
import { CREF_FORMAT_ERROR, isValidCrefFormat } from '../domain/cref';
import { isOwnerExempt } from '../lib/ownerBypass';
import { PhoneInput } from './PhoneInput';
import { assertValidPhone } from '../domain/phone';

const SUGGESTED_SPECIALTIES = [
  'Hipertrofia',
  'Emagrecimento',
  'Avaliação Física',
  'Funcional',
  'Reabilitação / Mobilidade',
  'Corrida / Condicionamento',
  'Terceira Idade',
  'Treino em Casa',
] as const;

interface TrainerOnboardingWizardProps {
  user: UserProfile;
  onFinished: () => Promise<void> | void;
}

export function TrainerOnboardingWizard({ user, onFinished }: TrainerOnboardingWizardProps) {
  const toast = useToast();
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);

  const defaultSlug = (user.publicSlug || user.fullName || 'meu-perfil')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');

  // Etapa 1 — Boas-vindas + Perfil
  const [fullName, setFullName] = useState(user.fullName || '');
  const [cref, setCref] = useState(user.cref || '');
  const [phone, setPhone] = useState(user.phone || '');
  const [bio, setBio] = useState(
    user.bio ||
      'Acompanhamento personalizado com prescrição de treinos no FOC Forma, controle de cargas e avaliação física periódica.'
  );
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [avatarPreview, setAvatarPreview] = useState<string>(user.avatarUrl || '');

  // Etapa 2 — Especialidades, Planos e Pagamento (Pix)
  const [selectedSpecs, setSelectedSpecs] = useState<string[]>(
    user.specialties?.length ? user.specialties : ['Hipertrofia', 'Emagrecimento']
  );
  const [extraSpec, setExtraSpec] = useState('');
  const [monthlyPriceReais, setMonthlyPriceReais] = useState(
    user.monthlyPriceCents ? String(Math.round(user.monthlyPriceCents / 100)) : ''
  );
  const [plansSummary, setPlansSummary] = useState(
    user.plansSummary || 'Presencial 2x a 5x/semana · Consultoria Online mensal'
  );
  const [pixKey, setPixKey] = useState(user.pixKey || '');

  // Etapa 3 — Local, Atendimento e Diretório
  const [serviceMode, setServiceMode] = useState<ServiceMode>(user.serviceMode ?? 'hibrido');
  const [city, setCity] = useState(user.city || '');
  const [serviceLocation, setServiceLocation] = useState(user.serviceLocation || '');
  const [neighborhood, setNeighborhood] = useState(user.neighborhood || '');
  const [latitude, setLatitude] = useState<number | null>(user.latitude ?? null);
  const [longitude, setLongitude] = useState<number | null>(user.longitude ?? null);
  const [publicSlug, setPublicSlug] = useState(defaultSlug);
  const [publicProfileEnabled, setPublicProfileEnabled] = useState(
    user.publicProfileEnabled ?? true
  );
  const [discoverableInDirectory, setDiscoverableInDirectory] = useState(
    user.discoverableInDirectory ?? true
  );

  // Personal antigo sem CPF registra aqui (migração 009); o dono isento não precisa
  const needsCpf = user.cpfRegistered === false && !isOwnerExempt(user);
  const [cpf, setCpf] = useState('');
  const [cpfConsent, setCpfConsent] = useState(false);

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const goToStep2 = () => {
    // Formato do CREF apenas: não comprova que o registro é real (sem API pública dos CREFs)
    if (!isValidCrefFormat(cref)) {
      setError(CREF_FORMAT_ERROR);
      return;
    }
    if (needsCpf && (!isValidCpf(cpf) || !cpfConsent)) {
      setError('Informe um CPF válido e autorize o uso para verificação de identidade.');
      return;
    }
    setError(null);
    setStep(2);
  };

  const toggleSpecialty = (spec: string) => {
    setSelectedSpecs((prev) =>
      prev.includes(spec) ? prev.filter((item) => item !== spec) : [...prev, spec]
    );
  };

  const handleAvatarChange = (file: File | null) => {
    setAvatarFile(file);
    if (file) {
      const reader = new FileReader();
      reader.onload = () => setAvatarPreview(String(reader.result || ''));
      reader.readAsDataURL(file);
    }
  };

  const handleSaveProfile = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      assertValidPhone(phone);
      const extraList = extraSpec
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const specialties = Array.from(new Set([...selectedSpecs, ...extraList]));
      const parsedPrice = monthlyPriceReais.trim()
        ? Math.round(Number(monthlyPriceReais.replace(',', '.')) * 100)
        : null;
      const monthlyPriceCents =
        Number.isFinite(parsedPrice) && (parsedPrice ?? 0) > 0 ? parsedPrice : null;

      await dataService.completeTrainerOnboarding(user, {
        fullName,
        cref,
        phone,
        bio,
        avatarFile,
        avatarUrl: user.avatarUrl,
        specialties,
        monthlyPriceCents,
        plansSummary,
        pixKey,
        serviceMode,
        city,
        neighborhood,
        latitude,
        longitude,
        serviceLocation,
        publicSlug,
        publicProfileEnabled,
        discoverableInDirectory: publicProfileEnabled && discoverableInDirectory,
        ...(needsCpf ? { cpf, cpfConsent } : {}),
      });

      toast.success(
        'Perfil profissional configurado',
        'Agora você já pode convidar alunos e receber solicitações.'
      );

      // Detecta display-mode: standalone e pula automaticamente a etapa de instalar o PWA
      if (isPwaStandalone()) {
        await onFinished();
      } else {
        setStep(4);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Não foi possível salvar seu perfil.';
      setError(msg);
      toast.error('Erro ao salvar onboarding', msg);
    } finally {
      setSaving(false);
    }
  };

  const handleSkipAll = async () => {
    // Lembra antes de gravar no servidor: no "Ver como" (somente leitura) ou sem rede o método
    // é bloqueado/falha, e o pular não pode voltar a cada visita ao Início
    rememberTrainerOnboardingDone(user.id);
    await dataService.markTrainerOnboardingDone(user).catch(() => {});
    await onFinished();
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#16181C] sm:text-3xl">
            Bem-vindo(a) ao FOC Forma, {user.fullName}
          </h1>
          <p className="mt-1 text-sm text-[#4a5058]">
            Configure seu perfil profissional, planos, Pix e visibilidade no diretório em menos de 2
            minutos.
          </p>
        </div>
        {!needsCpf && (
          <Button type="button" variant="ghost" onClick={handleSkipAll} className="text-xs">
            Pular configuração inicial
          </Button>
        )}
      </div>

      {/* Progresso das 4 etapas */}
      <ol
        aria-label="Etapas do onboarding do personal"
        className="grid grid-cols-2 gap-2 rounded-xl border border-[#dce1de] bg-white p-2 sm:grid-cols-4"
      >
        {[
          { num: 1 as const, label: '1. Perfil' },
          { num: 2 as const, label: '2. Planos e Pix' },
          { num: 3 as const, label: '3. Local e busca' },
          { num: 4 as const, label: '4. Instalar app' },
        ].map((item) => (
          <li key={item.num}>
            <button
              type="button"
              disabled={item.num === 4 && step < 4}
              onClick={() => {
                if (item.num <= 3 || step === 4) setStep(item.num);
              }}
              className={`flex min-h-10 w-full items-center justify-center rounded-lg px-2 text-xs font-semibold transition-colors ${
                step === item.num
                  ? 'bg-[#16181C] text-white'
                  : step > item.num
                    ? 'bg-[#e6f7f9] text-[#0E7482]'
                    : 'text-[#4a5058] hover:bg-[#f2f4f3] disabled:opacity-50'
              }`}
            >
              {item.label}
            </button>
          </li>
        ))}
      </ol>

      <div className="rounded-xl border border-[#dce1de] bg-white p-6">
        {step === 1 && (
          <div className="space-y-5">
            <div className="flex items-center gap-2 text-[#0E7482]">
              <UserCheck className="h-5 w-5" aria-hidden="true" />
              <h2 className="font-display text-lg font-bold text-[#16181C]">
                Seu perfil profissional
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-4">
              <div className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-full border border-[#dce1de] bg-[#eef1f0] text-lg font-bold text-[#0E7482]">
                {avatarPreview ? (
                  <img
                    src={avatarPreview}
                    alt="Prévia da foto de perfil"
                    className="h-full w-full object-cover"
                  />
                ) : (
                  (fullName || 'PF').slice(0, 2).toUpperCase()
                )}
              </div>
              <div className="space-y-1.5">
                <label
                  htmlFor="tr-ob-avatar"
                  className="inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-lg border border-[#c3cbc6] bg-white px-3.5 text-xs font-semibold text-[#16181C] hover:bg-[#f2f4f3]"
                >
                  <Camera className="h-4 w-4 text-[#0E7482]" aria-hidden="true" />
                  Enviar foto profissional (opcional)
                </label>
                <input
                  id="tr-ob-avatar"
                  type="file"
                  accept="image/*"
                  className="sr-only"
                  onChange={(e) => handleAvatarChange(e.target.files?.[0] ?? null)}
                />
                <p className="text-[11px] text-[#4a5058]">
                  Aparece no seu perfil público e no convite enviado aos alunos.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <Field label="Nome profissional" htmlFor="tr-ob-name">
                <TextInput
                  id="tr-ob-name"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                />
              </Field>
              <Field
                label="Registro CREF"
                htmlFor="tr-ob-cref"
                error={
                  cref.trim() && !isValidCrefFormat(cref)
                    ? 'Formato inválido. Ex.: 012345-G/SP'
                    : undefined
                }
              >
                <TextInput
                  id="tr-ob-cref"
                  required
                  value={cref}
                  onChange={(e) => setCref(e.target.value)}
                  placeholder="000000-G/SP"
                />
              </Field>
              <Field label="WhatsApp profissional" htmlFor="tr-ob-phone">
                <PhoneInput
                  id="tr-ob-phone"
                  value={phone}
                  onChange={setPhone}
                  placeholder="(11) 99999-9999"
                />
              </Field>
            </div>

            <Field label="Bio / apresentação profissional" htmlFor="tr-ob-bio">
              <textarea
                id="tr-ob-bio"
                rows={3}
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                placeholder="Conte sua experiência, metodologia e como acompanha seus alunos..."
                className="w-full rounded-lg border border-[#c3cbc6] bg-white px-3.5 py-2.5 text-sm text-[#16181C] focus:border-[#0E7482] focus:outline-none"
              />
            </Field>

            {needsCpf && (
              <CpfConsentFields
                idPrefix="tr-ob"
                cpf={cpf}
                onCpfChange={setCpf}
                consent={cpfConsent}
                onConsentChange={setCpfConsent}
              />
            )}

            {error && (
              <p role="alert" className="text-sm text-[#B92B27]">
                {error}
              </p>
            )}

            <div className="flex justify-end">
              <Button type="button" variant="dark" onClick={goToStep2}>
                Continuar para especialidades e Pix
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Button>
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-5">
            <div className="flex items-center gap-2 text-[#0E7482]">
              <CreditCard className="h-5 w-5" aria-hidden="true" />
              <h2 className="font-display text-lg font-bold text-[#16181C]">
                Especialidades, planos e pagamento (Pix)
              </h2>
            </div>

            <div>
              <p className="mb-2 text-sm font-medium text-[#16181C]">
                Selecione suas especialidades e modalidades
              </p>
              <div className="flex flex-wrap gap-2">
                {SUGGESTED_SPECIALTIES.map((spec) => {
                  const active = selectedSpecs.includes(spec);
                  return (
                    <button
                      key={spec}
                      type="button"
                      onClick={() => toggleSpecialty(spec)}
                      className={`min-h-10 rounded-lg border px-3 text-xs font-semibold transition-colors ${
                        active
                          ? 'border-[#0E7482] bg-[#e6f7f9] text-[#0E7482]'
                          : 'border-[#dce1de] bg-white text-[#4a5058] hover:text-[#16181C]'
                      }`}
                    >
                      {spec}
                    </button>
                  );
                })}
              </div>
            </div>

            <Field
              label="Outras especialidades (opcional, separadas por vírgula)"
              htmlFor="tr-ob-extra-spec"
            >
              <TextInput
                id="tr-ob-extra-spec"
                value={extraSpec}
                onChange={(e) => setExtraSpec(e.target.value)}
                placeholder="Ex.: Powerlifting, Pilates, Gestantes"
              />
            </Field>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field
                label="Valor mensal de referência (R$)"
                htmlFor="tr-ob-price"
                helper="Opcional. Deixe em branco para exibir 'Sob consulta' no diretório."
              >
                <TextInput
                  id="tr-ob-price"
                  type="number"
                  min={0}
                  step={10}
                  value={monthlyPriceReais}
                  onChange={(e) => setMonthlyPriceReais(e.target.value)}
                  placeholder="Ex.: 250"
                />
              </Field>
              <Field
                label="Chave Pix padrão para receber dos alunos"
                htmlFor="tr-ob-pix"
                helper="Usada como padrão ao lançar mensalidades na aba Pagamentos."
              >
                <TextInput
                  id="tr-ob-pix"
                  value={pixKey}
                  onChange={(e) => setPixKey(e.target.value)}
                  placeholder="CPF, CNPJ, e-mail, celular ou chave aleatória"
                />
              </Field>
            </div>

            <Field label="Resumo dos planos que você oferece" htmlFor="tr-ob-plans">
              <TextInput
                id="tr-ob-plans"
                value={plansSummary}
                onChange={(e) => setPlansSummary(e.target.value)}
                placeholder="Ex.: Presencial 3x/sem, Consultoria online mensal e trimestral"
              />
            </Field>

            <div className="flex justify-between">
              <Button type="button" variant="secondary" onClick={() => setStep(1)}>
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                Voltar
              </Button>
              <Button type="button" variant="dark" onClick={() => setStep(3)}>
                Continuar para local e busca
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Button>
            </div>
          </div>
        )}

        {step === 3 && (
          <form onSubmit={handleSaveProfile} className="space-y-5">
            <div className="flex items-center gap-2 text-[#0E7482]">
              <MapPin className="h-5 w-5" aria-hidden="true" />
              <h2 className="font-display text-lg font-bold text-[#16181C]">
                Local de atendimento e diretório público
              </h2>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field label="Modalidade de atendimento" htmlFor="tr-ob-mode">
                <select
                  id="tr-ob-mode"
                  value={serviceMode}
                  onChange={(e) => setServiceMode(e.target.value as ServiceMode)}
                  className="min-h-11 w-full rounded-lg border border-[#c3cbc6] bg-white px-3 py-2 text-sm text-[#16181C]"
                >
                  <option value="hibrido">Presencial e Online</option>
                  <option value="presencial">Somente Presencial</option>
                  <option value="online">Somente Online</option>
                </select>
              </Field>
              <Field label="Cidade / Região" htmlFor="tr-ob-city">
                <TextInput
                  id="tr-ob-city"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  placeholder="Ex.: São Paulo - SP"
                />
              </Field>
              <Field label="Academia / Estúdio / Local" htmlFor="tr-ob-location">
                <TextInput
                  id="tr-ob-location"
                  value={serviceLocation}
                  onChange={(e) => setServiceLocation(e.target.value)}
                  placeholder="Ex.: Academia Smart Fit Paulista · Consultoria Online"
                />
              </Field>
              <Field label="Seu link público (/p/...)" htmlFor="tr-ob-slug">
                <TextInput
                  id="tr-ob-slug"
                  required
                  value={publicSlug}
                  onChange={(e) => setPublicSlug(e.target.value)}
                  placeholder="samuel-personal"
                />
              </Field>
            </div>

            <TrainerLocationField
              idPrefix="tr-ob"
              neighborhood={neighborhood}
              onNeighborhoodChange={setNeighborhood}
              latitude={latitude}
              longitude={longitude}
              onCoordinatesChange={(lat, lng) => {
                setLatitude(lat);
                setLongitude(lng);
              }}
            />

            <div className="space-y-2.5">
              <label className="flex items-start gap-3 rounded-lg border border-[#dce1de] bg-[#f7f8f7] p-3.5 text-xs font-medium text-[#16181C]">
                <input
                  type="checkbox"
                  checked={publicProfileEnabled}
                  onChange={(e) => {
                    setPublicProfileEnabled(e.target.checked);
                    if (!e.target.checked) setDiscoverableInDirectory(false);
                  }}
                  className="mt-0.5 h-4 w-4 accent-[#0E7482]"
                />
                <span>
                  Ativar minha página pública de captação (`/p/{publicSlug || 'meu-perfil'}`)
                </span>
              </label>

              <label className="flex items-start gap-3 rounded-lg border border-[#b7e6ec] bg-[#f2fafb] p-3.5 text-xs font-medium text-[#16181C]">
                <input
                  type="checkbox"
                  disabled={!publicProfileEnabled}
                  checked={publicProfileEnabled && discoverableInDirectory}
                  onChange={(e) => setDiscoverableInDirectory(e.target.checked)}
                  className="mt-0.5 h-4 w-4 accent-[#0E7482]"
                />
                <span className="flex items-start gap-1.5">
                  <Compass className="mt-0.5 h-4 w-4 shrink-0 text-[#0E7482]" aria-hidden="true" />
                  <span>
                    <strong>Aparecer no diretório &quot;Encontre seu personal&quot;</strong> —
                    alunos sem personal podem encontrar seu perfil e clicar em &quot;Quero treinar
                    com ele&quot;.
                  </span>
                </span>
              </label>
            </div>

            {error && (
              <p role="alert" className="text-sm font-medium text-[#B92B27]">
                {error}
              </p>
            )}

            <div className="flex justify-between pt-2">
              <Button type="button" variant="secondary" onClick={() => setStep(2)}>
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                Voltar
              </Button>
              <Button type="submit" variant="primary" disabled={saving}>
                {isPwaStandalone() ? (
                  <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Smartphone className="h-4 w-4" aria-hidden="true" />
                )}
                {saving
                  ? 'Salvando...'
                  : isPwaStandalone()
                    ? 'Concluir configuração'
                    : 'Salvar e ir para instalar app'}
              </Button>
            </div>
          </form>
        )}

        {step === 4 && (
          <PwaInstallStep
            audience="personal"
            onDone={() => void onFinished()}
            onSkip={() => void onFinished()}
          />
        )}
      </div>
    </div>
  );
}
