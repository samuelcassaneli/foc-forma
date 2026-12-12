import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  Monitor,
  Share,
  Smartphone,
  WifiOff,
} from 'lucide-react';
import { usePwaInstall } from '../hooks/usePwaInstall';
import { Button, Card, StatusBadge } from './ui';
import { useToast } from './ToastProvider';

interface PwaInstallStepProps {
  audience: 'personal' | 'aluno';
  onDone: () => void;
  onSkip?: () => void;
}

export function PwaInstallStep({ audience, onDone, onSkip }: PwaInstallStepProps) {
  const { canPromptNative, isStandalone, platform, promptInstall } = usePwaInstall();
  const toast = useToast();
  const [installing, setInstalling] = useState(false);

  // Se o app já está rodando instalado em display-mode: standalone, pula automaticamente
  useEffect(() => {
    if (isStandalone) {
      onDone();
    }
  }, [isStandalone, onDone]);

  const handleNativeInstall = async () => {
    setInstalling(true);
    try {
      const outcome = await promptInstall();
      if (outcome === 'accepted') {
        toast.success('FOC Forma instalado', 'Agora você pode abrir direto pela tela inicial.');
        onDone();
      } else if (outcome === 'dismissed') {
        toast.info(
          'Instalação adiada',
          'Você pode instalar a qualquer momento seguindo as instruções abaixo.'
        );
      }
    } finally {
      setInstalling(false);
    }
  };

  const benefitsText =
    audience === 'personal'
      ? 'Abra seus alunos, fichas e check-ins em tela cheia, com ícone próprio na tela inicial e funcionamento rápido mesmo com sinal fraco na academia.'
      : 'Acesse seu treino do dia, animações de execução e cronômetro em tela cheia, com ícone na tela inicial e funcionamento offline dentro da academia.';

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-bold text-ink flex items-center gap-2">
            <Smartphone className="h-5 w-5 text-brand-ink" aria-hidden="true" />
            Instale o FOC Forma no seu dispositivo
          </h2>
          <p className="mt-1 text-sm text-ink-secondary">{benefitsText}</p>
        </div>
        <StatusBadge tone="brand">
          <WifiOff className="h-3 w-3" aria-hidden="true" />
          App offline-first
        </StatusBadge>
      </div>

      {/* Benefícios objetivos */}
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
        {[
          { title: 'Ícone na tela inicial', desc: 'Acesso em 1 toque, como app nativo' },
          { title: 'Tela cheia', desc: 'Sem barra de endereço ocupando espaço' },
          { title: 'Funciona offline', desc: 'Treinos e cadência mesmo sem internet' },
        ].map((item) => (
          <div
            key={item.title}
            className="rounded-control border border-border bg-canvas px-3.5 py-2.5"
          >
            <p className="text-xs font-bold text-ink">{item.title}</p>
            <p className="mt-0.5 text-[11px] text-ink-secondary">{item.desc}</p>
          </div>
        ))}
      </div>

      {/* Botão nativo via beforeinstallprompt quando disponível */}
      {canPromptNative && (
        <div className="rounded-card border border-brand-line bg-brand-soft p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-sm font-bold text-ink">Instalação rápida disponível</p>
            <p className="text-xs text-ink-secondary">
              Seu navegador permite instalar o FOC Forma em um toque.
            </p>
          </div>
          <Button
            type="button"
            variant="primary"
            loading={installing}
            onClick={handleNativeInstall}
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            {installing ? 'Abrindo instalador...' : 'Instalar app'}
          </Button>
        </div>
      )}

      {/* Aviso importante sobre o Brave no Android */}
      <div className="flex items-start gap-2.5 rounded-control border border-warning-line bg-warning-soft p-3.5 text-xs text-warning">
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        <p>
          <strong>Usando Brave no Android?</strong> No Brave, o app costuma virar apenas um atalho
          com a miniatura do navegador. Para funcionar como aplicativo completo em tela cheia,{' '}
          <strong>recomendamos abrir e instalar pelo Google Chrome</strong>.
        </p>
      </div>

      {/* Instruções manuais por plataforma */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
        <Card
          className={`space-y-1.5 p-4 ${
            platform === 'android_chrome' || platform === 'android_brave'
              ? 'border-brand-ink bg-brand-soft'
              : ''
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <p className="flex items-center gap-1.5 text-xs font-bold text-ink">
              <Smartphone className="h-4 w-4 text-brand-ink" aria-hidden="true" />
              Android (Chrome)
            </p>
            {(platform === 'android_chrome' || platform === 'android_brave') && (
              <StatusBadge tone="brand">Seu aparelho</StatusBadge>
            )}
          </div>
          <ol className="list-decimal space-y-1 pl-4 text-xs leading-relaxed text-ink-secondary">
            <li>
              Abra no <strong>Google Chrome</strong>.
            </li>
            <li>
              Toque no menu (<strong>3 pontos</strong> no canto superior direito).
            </li>
            <li>
              Toque em <strong>Instalar app</strong> e confirme.
            </li>
          </ol>
        </Card>

        <Card className={`space-y-1.5 p-4 ${platform === 'ios' ? 'border-brand-ink bg-brand-soft' : ''}`}>
          <div className="flex items-center justify-between gap-2">
            <p className="flex items-center gap-1.5 text-xs font-bold text-ink">
              <Share className="h-4 w-4 text-brand-ink" aria-hidden="true" />
              iPhone / iPad (Safari)
            </p>
            {platform === 'ios' && <StatusBadge tone="brand">Seu aparelho</StatusBadge>}
          </div>
          <ol className="list-decimal space-y-1 pl-4 text-xs leading-relaxed text-ink-secondary">
            <li>
              Abra no navegador <strong>Safari</strong>.
            </li>
            <li>
              Toque em <strong>Compartilhar</strong> na barra inferior.
            </li>
            <li>
              Escolha <strong>Adicionar à Tela de Início</strong> e confirme.
            </li>
          </ol>
        </Card>

        <Card className={`space-y-1.5 p-4 ${platform === 'desktop' ? 'border-brand-ink bg-brand-soft' : ''}`}>
          <div className="flex items-center justify-between gap-2">
            <p className="flex items-center gap-1.5 text-xs font-bold text-ink">
              <Monitor className="h-4 w-4 text-brand-ink" aria-hidden="true" />
              Computador (Desktop)
            </p>
            {platform === 'desktop' && <StatusBadge tone="brand">Seu aparelho</StatusBadge>}
          </div>
          <ol className="list-decimal space-y-1 pl-4 text-xs leading-relaxed text-ink-secondary">
            <li>
              Clique no <strong>ícone de instalar</strong> na barra de endereço (Chrome ou Edge).
            </li>
            <li>
              Ou abra o menu do navegador e clique em <strong>Instalar FOC Forma</strong>.
            </li>
          </ol>
        </Card>
      </div>

      {/* Ações finais: Já instalei / Pular */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
        <Button type="button" variant="ghost" onClick={onSkip ?? onDone}>
          Pular por agora
        </Button>
        <Button type="button" variant="primary" onClick={onDone}>
          <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
          Já instalei · Continuar
        </Button>
      </div>
    </div>
  );
}
