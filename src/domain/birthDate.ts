import { todayIsoLocal } from '../lib/dates';

/** Faixa de idade aceita para nascimento informado (fora disso é quase sempre erro de digitação). */
export const BIRTH_MIN_AGE = 5;
export const BIRTH_MAX_AGE = 100;

export const BIRTH_DATE_INVALID_MESSAGE =
  'Confira a data de nascimento: não pode ser hoje nem no futuro, e a idade precisa ficar entre 5 e 100 anos.';
/** Mesma regra, para o personal: ele pode marcar "Não sei" em vez de chutar. */
export const BIRTH_DATE_INVALID_TRAINER_MESSAGE = `${BIRTH_DATE_INVALID_MESSAGE} Se não souber, marque "Não sei".`;

/** Idade real em anos completos (sem piso nem teto). */
export function ageInYears(birthDate: string, referenceDate?: string): number {
  const birth = new Date(`${birthDate}T00:00:00`);
  const ref = referenceDate ? new Date(`${referenceDate}T00:00:00`) : new Date(`${todayIsoLocal()}T00:00:00`);
  let age = ref.getFullYear() - birth.getFullYear();
  const monthDiff = ref.getMonth() - birth.getMonth();
  if (monthDiff < 0 || (monthDiff === 0 && ref.getDate() < birth.getDate())) age -= 1;
  return age;
}

/** true quando a data é plausível: formato AAAA-MM-DD, antes de hoje e idade entre 5 e 100. */
export function isPlausibleBirthDate(birthDate: string, today: string = todayIsoLocal()): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(birthDate)) return false;
  const [y, m, day] = birthDate.split('-').map(Number);
  const d = new Date(Date.UTC(y, m - 1, day));
  if (d.getUTCFullYear() !== y || d.getUTCMonth() !== m - 1 || d.getUTCDate() !== day) return false;
  if (birthDate >= today) return false;
  const age = ageInYears(birthDate, today);
  return age >= BIRTH_MIN_AGE && age <= BIRTH_MAX_AGE;
}
