import { useEffect, useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  Dumbbell,
  MapPin,
  MessageCircle,
  Send,
  Star,
  TrendingUp,
  UserPlus,
} from 'lucide-react';
import { dataService } from '../services/dataService';
import type { PublicTrainerProfile, ServiceMode, TrainerReview } from '../types/domain';
import {
  BrandMark,
  Button,
  Field,
  formatDatePtBr,
  StatusBadge,
  TextInput,
} from '../components/ui';
import { useToast } from '../components/ToastProvider';
import { formatAreaLabel } from '../domain/geo';
import { PhoneInput } from '../components/PhoneInput';
import { assertValidPhone } from '../domain/phone';
import { useAuth } from '../context/AuthContext';
import { ConsultoriaRequestForm } from '../components/ConsultoriaRequestForm';

function formatPriceMonthly(cents?: number | null): string {
  if (cents === null || cents === undefined || cents <= 0) return 'Sob consulta';
  return `${(cents / 100).toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    maximumFractionDigits: 0,
  })}/mês`;
}

function formatServiceMode(mode: ServiceMode): string {
  if (mode === 'online') return 'Atendimento Online';
  if (mode === 'presencial') return 'Atendimento Presencial';
  return 'Presencial e Online';
}

export function PublicTrainerProfilePage() {
  const { slug = '' } = useParams();
  const toast = useToast();
  const { user } = useAuth();
  const [showConsultoria, setShowConsultoria] = useState(false);
  const [consultoriaSent, setConsultoriaSent] = useState(false);
  const [profile, setProfile] = useState<PublicTrainerProfile | null>(null);
  const [reviews, setReviews] = useState<TrainerReview[]>([]);
  const [loading, setLoading] = useState(true);

  // Formulário "Quero treinar com ele"
  const [showRequestForm, setShowRequestForm] = useState(false);
  const [reqName, setReqName] = useState('');
  const [reqEmail, setReqEmail] = useState('');
  const [reqPhone, setReqPhone] = useState('');
  const [reqGoal, setReqGoal] = useState('');
  const [reqAvailability, setReqAvailability] = useState('');
  const [reqMessage, setReqMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [requestSent, setRequestSent] = useState(false);

  useEffect(() => {
    let active = true;
    dataService
      .getPublicTrainerProfile(slug)
      .then(async (prof) => {
        if (!active) return;
        setProfile(prof);
        if (prof) {
          const rev = await dataService.listPublicTrainerReviews(prof.id);
          if (active) setReviews(rev);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [slug]);

  const handleSubmitRequest = async (e: FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    setSubmitting(true);
    try {
      assertValidPhone(reqPhone, { required: true });
      await dataService.submitTrainingRequest({
        trainerId: profile.id,
        requesterName: reqName,
        requesterEmail: reqEmail,
        requesterPhone: reqPhone,
        goal: reqGoal,
        availability: reqAvailability,
        message: reqMessage,
      });
      setRequestSent(true);
      setShowRequestForm(false);
      toast.success(
        'Solicitação enviada',
        `${profile.fullName} recebeu seu pedido e enviará o convite assim que aprovar.`
      );
    } catch (err) {
      toast.error(
        'Não foi possível enviar solicitação',
        err instanceof Error ? err.message : 'Tente novamente em instantes.'
      );
    } finally {
      setSubmitting(false);
    }
  };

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
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <Link to="/app/personais">
            <Button variant="primary">Encontre seu personal</Button>
          </Link>
          <Link to="/app/entrar">
            <Button variant="dark">Acessar FOC Forma</Button>
          </Link>
        </div>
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
          <div className="flex items-center gap-4">
            <Link
              to="/app/personais"
              className="inline-flex items-center gap-1 text-xs font-medium text-[#c9cfd8] hover:text-white"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              Diretório
            </Link>
            <Link to="/app/entrar" className="text-xs font-semibold text-[#35C8D8] hover:underline">
              Já sou aluno · Entrar
            </Link>
          </div>
        </div>

        <div className="mx-auto max-w-4xl px-4 py-10 sm:px-8 sm:py-14">
          <div className="flex flex-wrap items-center gap-2">
            {profile.cref && <StatusBadge tone="brand">CREF {profile.cref}</StatusBadge>}
            <span className="rounded-md border border-[#2c313b] bg-[#20242b] px-2.5 py-0.5 text-xs font-medium text-[#d6dce5]">
              {formatServiceMode(profile.serviceMode)}
            </span>
            {formatAreaLabel(profile.neighborhood, profile.city) && (
              <span className="inline-flex items-center gap-1 text-xs text-[#c9cfd8]">
                <MapPin className="h-3.5 w-3.5 text-[#35C8D8]" aria-hidden="true" />
                {formatAreaLabel(profile.neighborhood, profile.city)}
              </span>
            )}
          </div>

          <div className="mt-4 flex flex-wrap items-end justify-between gap-4">
            <div className="flex items-center gap-4 min-w-0">
              {profile.avatarUrl && (
                <img
                  src={profile.avatarUrl}
                  alt={profile.fullName}
                  className="h-16 w-16 shrink-0 rounded-full border-2 border-[#35C8D8] object-cover"
                />
              )}
              <div className="min-w-0">
                <h1 className="font-display text-3xl font-bold text-[#f7f8f7] sm:text-4xl">
                  {profile.fullName}
                </h1>
                {profile.serviceLocation && (
                  <p className="mt-1 text-xs text-[#9ea6b2]">{profile.serviceLocation}</p>
                )}
              </div>
            </div>
            <div className="rounded-xl border border-[#2c313b] bg-[#20242b] px-4 py-2.5 text-right">
              <p className="text-[11px] text-[#9ea6b2]">Acompanhamento</p>
              <p className="font-display text-lg font-bold text-[#35C8D8] tabular-nums">
                {formatPriceMonthly(profile.monthlyPriceCents)}
              </p>
              {profile.plansSummary && (
                <p className="mt-0.5 max-w-[220px] text-[11px] text-[#c9cfd8]">
                  {profile.plansSummary}
                </p>
              )}
              {profile.ratingCount > 0 && (
                <p className="mt-0.5 inline-flex items-center gap-1 text-xs text-[#f7f8f7] tabular-nums">
                  <Star className="h-3.5 w-3.5 fill-[#35C8D8] text-[#35C8D8]" aria-hidden="true" />
                  {profile.ratingAvg.toFixed(1)} ({profile.ratingCount}{' '}
                  {profile.ratingCount === 1 ? 'avaliação' : 'avaliações'})
                </p>
              )}
            </div>
          </div>

          {profile.bio && (
            <p className="mt-4 max-w-2xl text-base leading-relaxed text-[#c9cfd8]">{profile.bio}</p>
          )}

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
            <Button
              type="button"
              variant="primary"
              onClick={() => {
                setShowRequestForm(true);
                setRequestSent(false);
              }}
              className="min-h-12 px-6 text-sm"
            >
              <UserPlus className="h-4 w-4" aria-hidden="true" />
              Quero treinar com ele
            </Button>

            {/* Sem consultoria consigo mesmo (conta dupla em modo aluno no próprio perfil) */}
            {user?.role !== 'personal' && user?.role !== 'admin' && user?.id !== profile.id && (
              <Button
                type="button"
                variant="secondary"
                onClick={() => {
                  setShowConsultoria(true);
                  setConsultoriaSent(false);
                }}
                className="min-h-12 px-6 text-sm"
              >
                <CalendarClock className="h-4 w-4" aria-hidden="true" />
                Agendar consultoria
              </Button>
            )}

            {whatsappUrl && (
              <a
                href={whatsappUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex min-h-12 items-center gap-2 rounded-lg border border-[#323844] bg-[#20242b] px-5 text-sm font-medium text-[#f7f8f7] hover:bg-[#282e38]"
              >
                <MessageCircle className="h-4 w-4 text-[#35C8D8]" aria-hidden="true" />
                Falar no WhatsApp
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

      <main className="mx-auto max-w-4xl px-4 py-10 sm:px-8 space-y-10">
        {consultoriaSent && (
          <section
            role="status"
            className="rounded-xl border border-[#bde4d0] bg-[#e7f5ee] p-5 text-[#157F4C] space-y-1.5"
          >
            <h2 className="font-display text-base font-bold flex items-center gap-2">
              <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
              Consultoria pedida para {profile.fullName}
            </h2>
            <p className="text-sm">
              Você recebe um aviso quando o personal confirmar. Acompanhe em{' '}
              <Link to="/app/aluno/consultorias" className="font-semibold underline">
                Minhas consultorias
              </Link>
              .
            </p>
          </section>
        )}

        {showConsultoria &&
          (user?.role === 'aluno' ? (
            <ConsultoriaRequestForm
              personalId={profile.id}
              personalNome={profile.fullName}
              serviceMode={profile.serviceMode}
              onCancel={() => setShowConsultoria(false)}
              onDone={() => {
                setShowConsultoria(false);
                setConsultoriaSent(true);
              }}
            />
          ) : (
            <section className="rounded-xl border border-[#b7e6ec] bg-white p-6 space-y-3">
              <h2 className="font-display text-lg font-bold text-[#16181C]">
                Entre para agendar uma consultoria
              </h2>
              <p className="text-sm text-[#4a5058]">
                A consultoria é agendada pela sua conta de aluno (grátis). Depois de entrar, você
                volta para este perfil.
              </p>
              <div className="flex flex-wrap gap-2">
                <Link to={`/app/entrar?voltar=${encodeURIComponent(`/app/p/${slug}`)}`}>
                  <Button variant="dark">Entrar</Button>
                </Link>
                <Link to={`/app/cadastro?voltar=${encodeURIComponent(`/app/p/${slug}`)}`}>
                  <Button variant="secondary">Criar conta grátis</Button>
                </Link>
              </div>
            </section>
          ))}

        {requestSent && (
          <section
            role="status"
            className="rounded-xl border border-[#bde4d0] bg-[#e7f5ee] p-5 text-[#157F4C] space-y-1.5"
          >
            <h2 className="font-display text-base font-bold flex items-center gap-2">
              <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
              Solicitação enviada para {profile.fullName}
            </h2>
            <p className="text-sm">
              Assim que o personal aprovar sua solicitação, você receberá seu link exclusivo de
              convite por e-mail ou WhatsApp para criar sua senha e iniciar o onboarding.
            </p>
          </section>
        )}

        {showRequestForm && (
          <form
            onSubmit={handleSubmitRequest}
            className="rounded-xl border border-[#b7e6ec] bg-white p-6 space-y-5 shadow-xs"
          >
            <div>
              <h2 className="font-display text-xl font-bold text-[#16181C]">
                Solicitar acompanhamento com {profile.fullName}
              </h2>
              <p className="mt-1 text-xs text-[#4a5058]">
                Preencha seus dados para o personal avaliar sua disponibilidade e enviar seu convite
                oficial no FOC Forma.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field label="Seu nome completo" htmlFor="req-name">
                <TextInput
                  id="req-name"
                  required
                  value={reqName}
                  onChange={(e) => setReqName(e.target.value)}
                  placeholder="Ex.: Mariana Souza"
                />
              </Field>
              <Field label="Seu e-mail" htmlFor="req-email">
                <TextInput
                  id="req-email"
                  type="email"
                  required
                  value={reqEmail}
                  onChange={(e) => setReqEmail(e.target.value)}
                  placeholder="mariana@exemplo.com"
                />
              </Field>
              <Field label="WhatsApp / Telefone" htmlFor="req-phone">
                <PhoneInput
                  id="req-phone"
                  required
                  value={reqPhone}
                  onChange={setReqPhone}
                  placeholder="(11) 99999-9999"
                />
              </Field>
              <Field label="Objetivo principal" htmlFor="req-goal">
                <TextInput
                  id="req-goal"
                  required
                  value={reqGoal}
                  onChange={(e) => setReqGoal(e.target.value)}
                  placeholder="Hipertrofia, emagrecimento, condicionamento..."
                />
              </Field>
            </div>

            <Field label="Disponibilidade (dias, horários e presencial/online)" htmlFor="req-avail">
              <TextInput
                id="req-avail"
                value={reqAvailability}
                onChange={(e) => setReqAvailability(e.target.value)}
                placeholder="Ex.: Seg, Qua e Sex às 19h · Academia perto de casa"
              />
            </Field>

            <Field label="Mensagem adicional (opcional)" htmlFor="req-msg">
              <textarea
                id="req-msg"
                rows={3}
                value={reqMessage}
                onChange={(e) => setReqMessage(e.target.value)}
                placeholder="Conte brevemente sobre sua rotina ou experiência com treinos..."
                className="w-full rounded-lg border border-[#c3cbc6] bg-white px-3.5 py-2.5 text-sm text-[#16181C] focus:border-[#0E7482] focus:outline-none"
              />
            </Field>

            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="secondary"
                onClick={() => setShowRequestForm(false)}
              >
                Cancelar
              </Button>
              <Button type="submit" variant="primary" disabled={submitting}>
                <Send className="h-4 w-4" aria-hidden="true" />
                {submitting ? 'Enviando...' : 'Enviar solicitação'}
              </Button>
            </div>
          </form>
        )}

        {/* Como funciona */}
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

        {/* Avaliações de alunos */}
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display text-xl font-bold text-[#16181C]">
              Avaliações de alunos
            </h2>
            {profile.ratingCount > 0 && (
              <span className="inline-flex items-center gap-1 text-sm font-semibold text-[#9A5B00] tabular-nums">
                <Star className="h-4 w-4 fill-current" aria-hidden="true" />
                {profile.ratingAvg.toFixed(1)} de 5 ({profile.ratingCount})
              </span>
            )}
          </div>

          {reviews.length === 0 ? (
            <div className="rounded-xl border border-[#dce1de] bg-white p-6 text-sm text-[#4a5058]">
              Ainda não há avaliações públicas registradas para este personal.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {reviews.map((rev) => (
                <article
                  key={rev.id}
                  className="rounded-xl border border-[#dce1de] bg-white p-5 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-semibold text-[#16181C]">{rev.studentName}</p>
                    <span className="inline-flex items-center gap-0.5 text-xs font-semibold text-[#9A5B00] tabular-nums">
                      <Star className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                      {rev.rating}.0
                    </span>
                  </div>
                  {rev.comment && (
                    <p className="text-xs leading-relaxed text-[#4a5058]">{rev.comment}</p>
                  )}
                  <p className="text-[11px] text-[#646c75]">{formatDatePtBr(rev.createdAt)}</p>
                </article>
              ))}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
