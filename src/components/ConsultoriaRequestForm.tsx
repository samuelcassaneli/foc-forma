import { useState, type FormEvent } from 'react';
import { CalendarClock } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from './ToastProvider';
import { dataService } from '../services/dataService';
import { isoToLocalInput, localInputToIso } from '../domain/consultoria';
import type { ConsultoriaModo, ServiceMode } from '../types/domain';
import { Button, Field, TextInput } from './ui';

const SELECT_CLASS =
  'min-h-11 w-full rounded-lg border border-[#c3cbc6] bg-white px-3 py-2 text-sm text-[#16181C]';

/** Formulário do aluno: data/hora, modo e objetivo. O pedido chega ao personal como pendente. */
export function ConsultoriaRequestForm({
  personalId,
  personalNome,
  serviceMode,
  initialDataHora,
  initialModo,
  initialObjetivo,
  onDone,
  onCancel,
}: {
  personalId: string;
  personalNome: string;
  serviceMode?: ServiceMode;
  initialDataHora?: string;
  initialModo?: ConsultoriaModo;
  initialObjetivo?: string;
  onDone: (id: string) => void;
  onCancel?: () => void;
}) {
  const { user } = useAuth();
  const toast = useToast();
  const defaultModo: ConsultoriaModo = serviceMode === 'presencial' ? 'presencial' : 'online';
  const [dataHora, setDataHora] = useState(initialDataHora ? isoToLocalInput(initialDataHora) : '');
  const [modo, setModo] = useState<ConsultoriaModo>(initialModo ?? defaultModo);
  const [objetivo, setObjetivo] = useState(initialObjetivo ?? '');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const minValue = isoToLocalInput(new Date(Date.now() + 30 * 60_000).toISOString());

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setError(null);
    const iso = localInputToIso(dataHora);
    if (!iso) {
      setError('Escolha a data e o horário.');
      return;
    }
    if (new Date(iso).getTime() < Date.now() + 30 * 60_000) {
      setError('Escolha um horário a partir de 30 minutos a partir de agora.');
      return;
    }
    if (objetivo.trim().length < 3) {
      setError('Conte seu objetivo (ex.: hipertrofia, iniciante).');
      return;
    }
    setSaving(true);
    try {
      const id = await dataService.solicitarConsultoria(user, {
        personalId,
        dataHora: iso,
        modo,
        objetivo,
      });
      toast.success('Consultoria solicitada', `${personalNome} vai confirmar o horário.`);
      onDone(id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível agendar.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      aria-label="Agendar consultoria"
      className="rounded-xl border border-[#b7e6ec] bg-white p-5 space-y-4"
    >
      <div>
        <h2 className="flex items-center gap-2 font-display text-lg font-bold text-[#16181C]">
          <CalendarClock className="h-5 w-5 text-[#0E7482]" aria-hidden="true" />
          Agendar consultoria com {personalNome}
        </h2>
        <p className="mt-1 text-xs text-[#4a5058]">
          O pedido chega ao personal, que confirma o horário. O link da sala (online) ou o local
          (presencial) aparece aqui depois da confirmação.
        </p>
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field label="Data e horário" htmlFor="cons-data">
          <TextInput
            id="cons-data"
            type="datetime-local"
            required
            min={minValue}
            value={dataHora}
            onChange={(e) => setDataHora(e.target.value)}
          />
        </Field>
        <Field label="Modo" htmlFor="cons-modo">
          <select
            id="cons-modo"
            value={modo}
            onChange={(e) => setModo(e.target.value as ConsultoriaModo)}
            className={SELECT_CLASS}
          >
            <option value="online">Online (videochamada)</option>
            <option value="presencial">Presencial</option>
          </select>
        </Field>
      </div>
      <Field label="Seu objetivo" htmlFor="cons-objetivo" helper="Ex.: hipertrofia, iniciante, 3x por semana.">
        <textarea
          id="cons-objetivo"
          rows={3}
          required
          maxLength={500}
          value={objetivo}
          onChange={(e) => setObjetivo(e.target.value)}
          className="w-full rounded-lg border border-[#c3cbc6] bg-white px-3.5 py-2.5 text-sm text-[#16181C] focus:border-[#0E7482] focus:outline-none"
        />
      </Field>
      {error && (
        <p role="alert" className="text-sm font-medium text-[#B92B27]">
          {error}
        </p>
      )}
      <div className="flex flex-wrap justify-end gap-2">
        {onCancel && (
          <Button type="button" variant="secondary" onClick={onCancel}>
            Cancelar
          </Button>
        )}
        <Button type="submit" variant="primary" disabled={saving}>
          {saving ? 'Enviando...' : 'Pedir consultoria'}
        </Button>
      </div>
    </form>
  );
}
