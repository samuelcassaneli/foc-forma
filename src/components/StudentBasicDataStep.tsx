import { useState, type FormEvent } from 'react';
import { UserRound } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { dataService } from '../services/dataService';
import { BIRTH_DATE_INVALID_MESSAGE, isPlausibleBirthDate } from '../domain/birthDate';
import type { Sex } from '../types/domain';
import { Button, Card, Field, ICON_STROKE, SelectInput, TextInput } from './ui';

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
    <Card
      as="form"
      onSubmit={handleSubmit}
      aria-label="Seus dados"
      className="foc-enter mx-auto max-w-xl space-y-5 p-6"
    >
      <div>
        <h1 className="flex items-center gap-2 text-xl font-bold text-ink">
          <UserRound className="h-5 w-5 text-brand-ink" strokeWidth={ICON_STROKE} aria-hidden="true" />
          Complete seus dados
        </h1>
        <p className="mt-1 text-sm text-ink-secondary">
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
          <SelectInput
            id="basic-sex"
            required
            value={sex}
            onChange={(e) => setSex(e.target.value as Sex | '')}
          >
            <option value="">Selecione</option>
            <option value="F">Feminino</option>
            <option value="M">Masculino</option>
          </SelectInput>
        </Field>
      </div>
      {error && (
        <p role="alert" className="text-sm font-medium text-danger">
          {error}
        </p>
      )}
      <div className="flex justify-end">
        <Button type="submit" variant="primary" loading={saving}>
          {saving ? 'Salvando...' : 'Salvar e continuar'}
        </Button>
      </div>
    </Card>
  );
}
