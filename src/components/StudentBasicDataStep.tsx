import { useState, type FormEvent } from 'react';
import { UserRound } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { dataService } from '../services/dataService';
import { BIRTH_DATE_INVALID_MESSAGE, isPlausibleBirthDate } from '../domain/birthDate';
import type { Sex } from '../types/domain';
import { Button, Field, TextInput } from './ui';

/**
 * Onboarding do aluno ainda sem personal (conta grátis, depois de confirmar o e-mail): ele mesmo
 * informa nascimento e sexo. Nada é preenchido com valor padrão. Ao se vincular a um personal, a
 * ficha do aluno recebe estes dados (migração 025).
 */
export function StudentBasicDataStep() {
  const { user, refreshSession } = useAuth();
  const [birthDate, setBirthDate] = useState(user?.birthDate ?? '');
  const [sex, setSex] = useState<Sex | ''>(user?.sex ?? '');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setError(null);
    if (!birthDate || !sex) {
      setError('Informe sua data de nascimento e o sexo biológico para continuar.');
      return;
    }
    // Seletor de data abre em hoje: nascimento = hoje/futuro/idade absurda é engano
    if (!isPlausibleBirthDate(birthDate)) {
      setError(BIRTH_DATE_INVALID_MESSAGE);
      return;
    }
    setSaving(true);
    try {
      await dataService.updateMyBasicData(user, { birthDate, sex });
      await refreshSession();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível salvar.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      aria-label="Seus dados"
      className="mx-auto max-w-xl space-y-5 rounded-xl border border-[#dce1de] bg-white p-6"
    >
      <div>
        <h1 className="flex items-center gap-2 font-display text-xl font-bold text-[#16181C]">
          <UserRound className="h-5 w-5 text-[#0E7482]" aria-hidden="true" />
          Complete seus dados
        </h1>
        <p className="mt-1 text-sm text-[#4a5058]">
          Seu personal usa a idade e o sexo biológico nos cálculos da avaliação física. Só você e o
          personal que te acompanhar veem estes dados.
        </p>
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field label="Data de nascimento" htmlFor="basic-birth">
          <TextInput
            id="basic-birth"
            type="date"
            required
            value={birthDate}
            onChange={(e) => setBirthDate(e.target.value)}
          />
        </Field>
        <Field label="Sexo biológico" htmlFor="basic-sex">
          <select
            id="basic-sex"
            required
            value={sex}
            onChange={(e) => setSex(e.target.value as Sex | '')}
            className="min-h-11 w-full rounded-lg border border-[#c3cbc6] bg-white px-3 py-2 text-sm text-[#16181C]"
          >
            <option value="">Selecione</option>
            <option value="F">Feminino</option>
            <option value="M">Masculino</option>
          </select>
        </Field>
      </div>
      {error && (
        <p role="alert" className="text-sm font-medium text-[#B92B27]">
          {error}
        </p>
      )}
      <div className="flex justify-end">
        <Button type="submit" variant="primary" disabled={saving}>
          {saving ? 'Salvando...' : 'Salvar e continuar'}
        </Button>
      </div>
    </form>
  );
}
