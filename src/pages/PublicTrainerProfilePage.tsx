import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  CheckCircle2,
  ClipboardCheck,
  Dumbbell,
  MapPin,
  MessageCircle,
  TrendingUp,
} from 'lucide-react';
import { dataService } from '../services/dataService';
import type { PublicTrainerProfile } from '../types/domain';
import { BrandMark, Button, StatusBadge } from '../components/ui';

export function PublicTrainerProfilePage() {
  const { slug = '' } = useParams();
  const [profile, setProfile] = useState<PublicTrainerProfile | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    dataService
      .getPublicTrainerProfile(slug)
      .then(setProfile)
      .finally(() => setLoading(false));
  }, [slug]);

  if (loading) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-[#f7f8f7] text-sm text-[#4a5058]">
        Carregando perfil profissional...
      </div>
    );
  }

  if (!profile) {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center bg-[#f7f8f7] px-4 text-center">
        <BrandMark />
        <h1 className="mt-6 font-display text-2xl font-bold text-[#16181C]">
          Perfil profissional não encontrado
        </h1>
        <p className="mt-2 max-w-md text-sm text-[#4a5058]">
          Este link pode estar incorreto ou o personal ainda não ativou a página pública.
        </p>
        <Link to="/entrar" className="mt-6">
          <Button variant="dark">Acessar FOC Forma</Button>
        </Link>
      </div>
    );
  }

  const digits = (profile.phone || '').replace(/\D/g, '');
  const whatsappUrl = digits
    ? `https://wa.me/${digits.startsWith('55') ? digits : `55${digits}`}?text=${encodeURIComponent(
        `Olá ${profile.fullName}! Vi seu perfil no FOC Forma e gostaria de saber mais sobre seu acompanhamento.`
      )}`
    : null;

  return (
    <div className="min-h-dvh bg-[#f7f8f7] text-[#16181C]">
      <header className="bg-[#16181C] text-[#f7f8f7] border-b border-[#272b33]">
        <div className="mx-auto flex max-w-4xl items-center justify-between px-4 py-4 sm:px-8">
          <BrandMark />
          <Link
            to="/entrar"
            className="text-xs font-semibold text-[#35C8D8] hover:underline"
          >
            Já sou aluno · Entrar
          </Link>
        </div>

        <div className="mx-auto max-w-4xl px-4 py-12 sm:px-8 sm:py-16">
          <div className="flex flex-wrap items-center gap-2">
            {profile.cref && <StatusBadge tone="brand">CREF {profile.cref}</StatusBadge>}
            {profile.city && (
              <span className="inline-flex items-center gap-1 text-xs text-[#c9cfd8]">
                <MapPin className="h-3.5 w-3.5 text-[#35C8D8]" aria-hidden="true" />
                {profile.city}
              </span>
            )}
          </div>

          <h1 className="mt-4 font-display text-3xl font-bold text-[#f7f8f7] sm:text-4xl">
            {profile.fullName}
          </h1>
          <p className="mt-4 max-w-2xl text-base leading-relaxed text-[#c9cfd8]">
            {profile.bio}
          </p>

          {profile.specialties.length > 0 && (
            <div className="mt-6 flex flex-wrap gap-2">
              {profile.specialties.map((spec) => (
                <span
                  key={spec}
                  className="rounded-lg border border-[#2c313b] bg-[#20242b] px-3 py-1.5 text-xs font-medium text-[#f7f8f7]"
                >
                  {spec}
                </span>
              ))}
            </div>
          )}

          <div className="mt-8 flex flex-wrap gap-3">
            {whatsappUrl && (
              <a
                href={whatsappUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex min-h-12 items-center gap-2 rounded-lg bg-[#35C8D8] px-6 text-sm font-bold text-[#16181C] transition-colors hover:bg-[#29b4c4]"
              >
                <MessageCircle className="h-4 w-4" aria-hidden="true" />
                Falar no WhatsApp e agendar avaliação
              </a>
            )}
            {profile.instagram && (
              <a
                href={`https://instagram.com/${profile.instagram}`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex min-h-12 items-center gap-2 rounded-lg border border-[#323844] bg-[#20242b] px-5 text-sm font-medium text-[#f7f8f7] hover:bg-[#282e38]"
              >
                @{profile.instagram}
              </a>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-4 py-12 sm:px-8 space-y-10">
        <section className="space-y-4">
          <h2 className="font-display text-2xl font-bold text-[#16181C]">
            Como funciona o acompanhamento no FOC Forma
          </h2>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="rounded-xl border border-[#dce1de] bg-white p-5 space-y-2">
              <Dumbbell className="h-5 w-5 text-[#0E7482]" aria-hidden="true" />
              <h3 className="font-display text-base font-bold text-[#16181C]">
                Treinos guiados no celular
              </h3>
              <p className="text-xs leading-relaxed text-[#4a5058]">
                Animações de execução, cadência, controle de cargas, timer de descanso e acesso
                offline na academia.
              </p>
            </div>
            <div className="rounded-xl border border-[#dce1de] bg-white p-5 space-y-2">
              <ClipboardCheck className="h-5 w-5 text-[#0E7482]" aria-hidden="true" />
              <h3 className="font-display text-base font-bold text-[#16181C]">
                Avaliação física com PDF
              </h3>
              <p className="text-xs leading-relaxed text-[#4a5058]">
                Anamnese, circunferências e composição corporal com relatório comparativo e
                privacidade LGPD.
              </p>
            </div>
            <div className="rounded-xl border border-[#dce1de] bg-white p-5 space-y-2">
              <TrendingUp className="h-5 w-5 text-[#0E7482]" aria-hidden="true" />
              <h3 className="font-display text-base font-bold text-[#16181C]">
                Evolução real medida
              </h3>
              <p className="text-xs leading-relaxed text-[#4a5058]">
                Gráficos de progressão de cargas, medidas corporais, sequência de treinos e
                conquistas.
              </p>
            </div>
          </div>
        </section>

        <section className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#dce1de] bg-white p-6">
          <div className="space-y-1">
            <h2 className="font-display text-lg font-bold text-[#16181C]">
              Quer começar seu acompanhamento?
            </h2>
            <p className="flex items-center gap-1.5 text-xs text-[#4a5058]">
              <CheckCircle2 className="h-4 w-4 text-[#157F4C]" aria-hidden="true" />
              Planos e horários personalizados combinados diretamente no atendimento.
            </p>
          </div>
          {whatsappUrl ? (
            <a
              href={whatsappUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-[#16181C] px-5 text-sm font-semibold text-white hover:bg-[#262a31]"
            >
              <MessageCircle className="h-4 w-4 text-[#35C8D8]" aria-hidden="true" />
              Chamar no WhatsApp
            </a>
          ) : (
            <Link to="/entrar">
              <Button variant="dark">Acessar plataforma</Button>
            </Link>
          )}
        </section>
      </main>
    </div>
  );
}
