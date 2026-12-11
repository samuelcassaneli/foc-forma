import { useNavigate } from 'react-router-dom';
import { Dumbbell, LayoutDashboard, Repeat } from 'lucide-react';
import { useAuth, type AccessMode } from '../context/AuthContext';
import { appPath } from '../lib/appBase';
import { BrandMark, Card } from './ui';

/** Tela inicial de cada modo da conta dupla. */
export function homePathForAccessMode(mode: AccessMode, realRole?: string): string {
  if (mode === 'aluno') return appPath('/aluno');
  return realRole === 'admin' ? appPath('/admin') : appPath('/personal');
}

/** Conta dupla: escolha do modo ao entrar (lembrada neste aparelho; troca depois pelo menu). */
export function AccessModeChooser() {
  const { realUser, switchAccessMode } = useAuth();
  const navigate = useNavigate();
  if (!realUser) return null;
  const isAdmin = realUser.role === 'admin';

  const choose = (mode: AccessMode) => {
    switchAccessMode(mode);
    navigate(homePathForAccessMode(mode, realUser.role), { replace: true });
  };

  const optionClass =
    'flex w-full min-h-20 items-center gap-4 p-4 text-left transition-colors hover:border-[#35C8D8] active:scale-[0.99] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0E7482]';

  return (
    <div className="flex min-h-dvh items-center justify-center bg-[#f7f8f7] px-4 py-10">
      <section aria-labelledby="modo-titulo" className="w-full max-w-md space-y-6">
        <BrandMark />
        <div>
          <h1 id="modo-titulo" className="font-display text-2xl font-bold text-[#16181C]">
            Como você quer entrar?
          </h1>
          <p className="mt-1 text-sm text-[#4a5058]">
            Olá, {realUser.fullName}. Sua conta é de {isAdmin ? 'dono' : 'personal'} e também de
            aluno. Você troca a qualquer momento no menu, sem sair da conta.
          </p>
        </div>
        <div className="space-y-3">
          <Card
            interactive
            as="div"
            className="rounded-2xl"
          >
          <button type="button" className={optionClass} onClick={() => choose('personal')}>
            <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#e6f7f9]">
              <LayoutDashboard className="h-6 w-6 text-[#0E7482]" aria-hidden="true" />
            </span>
            <span>
              <span className="block font-semibold text-[#16181C]">
                {isAdmin ? 'Entrar como Admin' : 'Entrar como Personal'}
              </span>
              <span className="block text-xs text-[#4a5058]">
                {isAdmin ? 'Painel do dono.' : 'Seus alunos, treinos, avaliações e consultorias.'}
              </span>
            </span>
          </button>
          </Card>
          <Card interactive className="rounded-2xl">
          <button type="button" className={optionClass} onClick={() => choose('aluno')}>
            <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#e6f7f9]">
              <Dumbbell className="h-6 w-6 text-[#0E7482]" aria-hidden="true" />
            </span>
            <span>
              <span className="block font-semibold text-[#16181C]">Entrar como Aluno</span>
              <span className="block text-xs text-[#4a5058]">
                Seu treino, check-in, avaliações e evolução.
              </span>
            </span>
          </button>
          </Card>
        </div>
      </section>
    </div>
  );
}

/** Botão do menu: troca de modo sem deslogar. */
export function AccessModeMenuButton({
  onDone,
  tone = 'dark',
}: {
  onDone?: () => void;
  tone?: 'dark' | 'light';
}) {
  const { realUser, isDualAccount, accessMode, viewAs, switchAccessMode } = useAuth();
  const navigate = useNavigate();
  if (!realUser || !isDualAccount || viewAs) return null;
  const next: AccessMode = accessMode === 'aluno' ? 'personal' : 'aluno';
  const label =
    next === 'aluno'
      ? 'Entrar como Aluno'
      : realUser.role === 'admin'
        ? 'Entrar como Admin'
        : 'Entrar como Personal';

  return (
    <button
      type="button"
      onClick={() => {
        switchAccessMode(next);
        navigate(homePathForAccessMode(next, realUser.role), { replace: true });
        onDone?.();
      }}
      className={
        tone === 'dark'
          ? 'flex w-full min-h-11 items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-[#35C8D8] hover:bg-[#232831]'
          : 'flex w-full min-h-11 items-center gap-2 rounded-lg border border-[#b7e6ec] bg-[#e6f7f9] px-3 py-2 text-xs font-semibold text-[#0E7482]'
      }
    >
      <Repeat className="h-4 w-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
      <span>{label}</span>
    </button>
  );
}
