import { CheckCircle2, LocateFixed, ShieldCheck, Trash2 } from 'lucide-react';
import { hasCoordinates, roundCoordinateApprox } from '../domain/geo';
import { useGeolocation } from '../lib/useGeolocation';
import { Button, Field, TextInput } from './ui';

interface TrainerLocationFieldProps {
  idPrefix: string;
  neighborhood: string;
  onNeighborhoodChange: (value: string) => void;
  latitude: number | null;
  longitude: number | null;
  /** Recebe coordenadas JÁ arredondadas (~1 km) ou null para remover. */
  onCoordinatesChange: (latitude: number | null, longitude: number | null) => void;
}

/**
 * Bairro + localização aproximada do personal para a "Busca por perto" do diretório.
 * As coordenadas são arredondadas a 2 casas decimais (~1 km) antes de sair deste componente;
 * o endereço exato nunca é exibido aos alunos.
 */
export function TrainerLocationField({
  idPrefix,
  neighborhood,
  onNeighborhoodChange,
  latitude,
  longitude,
  onCoordinatesChange,
}: TrainerLocationFieldProps) {
  const geo = useGeolocation({ timeoutMs: 10000, enableHighAccuracy: true });
  const saved = hasCoordinates({ latitude, longitude });

  const handleCapture = async () => {
    const point = await geo.request();
    if (point) {
      onCoordinatesChange(
        roundCoordinateApprox(point.latitude),
        roundCoordinateApprox(point.longitude)
      );
      // A posição precisa só é usada para o arredondamento acima; descarta da memória.
      geo.clear();
    }
  };

  return (
    <div className="space-y-3 rounded-lg border border-[#dce1de] bg-[#f7f8f7] p-3.5 sm:p-4">
      <Field
        label="Bairro (opcional)"
        htmlFor={`${idPrefix}-neighborhood`}
        helper="Exibido aos alunos junto da cidade. Não informe rua nem número."
      >
        <TextInput
          id={`${idPrefix}-neighborhood`}
          value={neighborhood}
          onChange={(e) => onNeighborhoodChange(e.target.value)}
          placeholder="Ex.: Bela Vista"
          maxLength={80}
        />
      </Field>

      <div className="space-y-2">
        <p className="text-sm font-medium text-[#16181C]">Localização para a busca por perto</p>
        {saved ? (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#b7e6ec] bg-[#f2fafb] p-3">
            <p className="flex items-start gap-2 text-xs font-medium text-[#16181C]">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#0E7482]" aria-hidden="true" />
              <span>
                Localização aproximada salva (cidade/bairro visível aos alunos; endereço exato
                nunca é exibido).
              </span>
            </p>
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                variant="secondary"
                onClick={() => void handleCapture()}
                disabled={geo.status === 'requesting'}
              >
                <LocateFixed className="h-4 w-4" aria-hidden="true" />
                Atualizar
              </Button>
              <Button type="button" variant="ghost" onClick={() => onCoordinatesChange(null, null)}>
                <Trash2 className="h-4 w-4" aria-hidden="true" />
                Remover localização
              </Button>
            </div>
          </div>
        ) : (
          <Button
            type="button"
            variant="secondary"
            onClick={() => void handleCapture()}
            disabled={geo.status === 'requesting'}
          >
            <LocateFixed className="h-4 w-4 text-[#0E7482]" aria-hidden="true" />
            {geo.status === 'requesting' ? 'Obtendo localização...' : 'Usar localização atual'}
          </Button>
        )}

        {geo.message && geo.status !== 'requesting' && geo.status !== 'idle' && (
          <p role="alert" className="text-xs font-medium text-[#B92B27]">
            {geo.message}
          </p>
        )}

        <p className="flex items-start gap-1.5 text-[11px] leading-relaxed text-[#4a5058]">
          <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#0E7482]" aria-hidden="true" />
          Guardamos só uma posição aproximada (cerca de 1 km) para calcular a distância até o aluno.
          Faça a captura no seu local de atendimento.
        </p>
      </div>
    </div>
  );
}
