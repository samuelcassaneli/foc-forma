import { useState, type FormEvent } from 'react';
import { Copy, ExternalLink, Globe, Save } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../components/ToastProvider';
import { dataService } from '../../services/dataService';
import { Button, Field, StatusBadge, TextInput } from '../../components/ui';

export function PublicProfileSettingsPage() {
  const { user } = useAuth();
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
  const [instagram, setInstagram] = useState(user?.instagram ?? '');
  const [specialtiesRaw, setSpecialtiesRaw] = useState(
    (user?.specialties ?? ['Hipertrofia', 'Emagrecimento', 'Avaliação Física']).join(', ')
  );
  const [bio, setBio] = useState(
    user?.bio ??
      'Treinos personalizados com acompanhamento pelo aplicativo FOC Forma, avaliações físicas periódicas com relatório PDF e progressão orientada de cargas.'
  );
  const [enabled, setEnabled] = useState(Boolean(user?.publicProfileEnabled));
  const [saving, setSaving] = useState(false);

  const origin =
    typeof window !== 'undefined' ? window.location.origin : 'https://focforma.focsmart.com.br';
  const publicUrl = `${origin}/p/${publicSlug || defaultSlug}`;

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setSaving(true);
    try {
      const specialties = specialtiesRaw
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      await dataService.updatePublicTrainerProfile(user, {
        fullName,
        cref,
        phone,
        publicSlug,
        bio,
        specialties,
        city,
        instagram,
        publicProfileEnabled: enabled,
      });
      toast.success(
        'Perfil público salvo',
        enabled
          ? 'Sua página de captação já está publicada no link compartilhável.'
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
            Perfil Público para Captação
          </h1>
          <p className="mt-1 text-sm text-[#4a5058]">
            Sua página profissional para colocar na bio do Instagram e captar novos alunos (sem
            exibir valores — atendimento direto no WhatsApp).
          </p>
        </div>
        <StatusBadge tone={enabled ? 'success' : 'neutral'}>
          <Globe className="h-3.5 w-3.5" aria-hidden="true" />
          {enabled ? 'Perfil público ativo' : 'Perfil oculto'}
        </StatusBadge>
      </div>

      {/* Link compartilhável */}
      <section className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#b7e6ec] bg-[#f2fafb] p-4">
        <div className="min-w-0">
          <p className="text-xs font-semibold text-[#0E7482]">Seu link de captação</p>
          <p className="truncate font-mono text-sm text-[#16181C]">{publicUrl}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="secondary" onClick={handleCopyLink} className="min-h-10 text-xs">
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
        </div>
      </section>

      <form
        onSubmit={handleSave}
        className="rounded-xl border border-[#dce1de] bg-white p-6 space-y-5"
      >
        <label className="flex items-center gap-3 rounded-lg border border-[#dce1de] bg-[#f7f8f7] p-4 text-sm font-medium text-[#16181C]">
          <input
            type="checkbox"
            checked={enabled}
            onChange={(e) => setEnabled(e.target.checked)}
            className="h-5 w-5 accent-[#0E7482]"
          />
          Publicar minha página profissional neste link (visível para novos interessados)
        </label>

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
          <Field label="WhatsApp para novos alunos" htmlFor="pp-phone">
            <TextInput
              id="pp-phone"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="(11) 99999-9999"
            />
          </Field>
          <Field label="Cidade / Região" htmlFor="pp-city">
            <TextInput
              id="pp-city"
              value={city}
              onChange={(e) => setCity(e.target.value)}
              placeholder="São Paulo - SP · Online para todo o Brasil"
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

        <Field
          label="Especialidades (separadas por vírgula)"
          htmlFor="pp-spec"
        >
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
