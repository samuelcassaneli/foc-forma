import { describe, expect, it } from 'vitest';
import { BASE_EXERCISES_CATALOG } from '../data/exercisesCatalog';
import { searchExercises, equipmentTags, reorderItems } from './exerciseSearch';
describe('busca do montador', () => {
  it('ignora acentos, caixa e ordem das palavras', () => {
    expect(searchExercises(BASE_EXERCISES_CATALOG, 'BICEPS rosca').some(e => e.id === 'ex-rosca-inversa')).toBe(true);
    expect(searchExercises(BASE_EXERCISES_CATALOG, 'inclinADO supino')).toHaveLength(1);
  });
  it('resolve sinônimos sem confundir supino com crucifixo', () => {
    expect(searchExercises(BASE_EXERCISES_CATALOG, 'supino')).toHaveLength(2);
    expect(searchExercises(BASE_EXERCISES_CATALOG, 'pulley').some(e => e.namePt.includes('Puxada'))).toBe(true);
    expect(searchExercises(BASE_EXERCISES_CATALOG, 'peck deck')).toHaveLength(1);
    expect(searchExercises(BASE_EXERCISES_CATALOG, 'biceps curl').length).toBeGreaterThan(0);
  });
  it('combina grupo e categoria de equipamento', () => {
    const found = searchExercises(BASE_EXERCISES_CATALOG, '', 'Peito', 'Halteres');
    expect(found).toHaveLength(1);
    expect(equipmentTags('Polia dupla (Cabo)')).toContain('Polia');
    expect(searchExercises(BASE_EXERCISES_CATALOG, 'xyz')).toEqual([]);
  });
  it('reordena preservando IDs e prescrição, atualiza posições', () => {
    const items = [{id:'a', sortOrder:0, sets:3}, {id:'b', sortOrder:1, sets:4}];
    expect(reorderItems(items, 'a', 'b')).toEqual([{id:'b',sortOrder:0,sets:4},{id:'a',sortOrder:1,sets:3}]);
    expect(items[0].id).toBe('a');
  });
});
