import type { Exercise } from '../types/domain';
export const normalizeSearch = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const aliases = [
  ['supino', 'bench press'], ['rosca', 'curl'], ['puxada', 'pulley', 'pulldown'],
  ['voador', 'peck deck', 'pec deck'], ['afundo', 'avanco', 'passada'],
  ['elevacao pelvica', 'hip thrust'], ['abdominal', 'crunch'], ['remada', 'row', 'serrote'],
];
export function equipmentTags(equipment: string): string[] {
  const s = normalizeSearch(equipment);
  const tags: string[] = [];
  if (/halter|kettlebell/.test(s)) tags.push('Halteres');
  if (/barra/.test(s) && !/barra fixa/.test(s)) tags.push('Barra');
  if (/polia|cabo/.test(s)) tags.push('Polia');
  if (/maquina|cadeira|mesa|peck|scott|leg press/.test(s)) tags.push('Máquina');
  if (/elastica|elastico|band/.test(s)) tags.push('Elástico');
  if (/corporal|solo|barra fixa|apoio|paralelas/.test(s)) tags.push('Peso corporal');
  return tags.length ? tags : ['Outros'];
}
export function searchExercises(exercises: Exercise[], query: string, muscle = '', equipment = '') {
  const terms = normalizeSearch(query).split(' ').filter(Boolean);
  return exercises.filter(ex => {
    if (muscle && ex.muscleGroup !== muscle) return false;
    if (equipment && !equipmentTags(ex.equipment).includes(equipment)) return false;
    const names = normalizeSearch(`${ex.namePt} ${ex.nameEn ?? ''}`);
    const synonyms = aliases.filter(group => group.some(alias => names.includes(alias))).flat().join(' ');
    const text = `${names} ${normalizeSearch(ex.muscleGroup)} ${normalizeSearch(ex.equipment)} ${synonyms}`;
    return terms.every(term => text.includes(term));
  });
}
export function reorderItems<T extends { id: string; sortOrder: number }>(items: T[], from: string, to: string): T[] {
  const start = items.findIndex(i => i.id === from), end = items.findIndex(i => i.id === to);
  if (start < 0 || end < 0 || start === end) return items;
  const next = [...items];
  next.splice(end, 0, next.splice(start, 1)[0]);
  return next.map((item, sortOrder) => ({ ...item, sortOrder }));
}
