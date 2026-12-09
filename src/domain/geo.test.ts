import { describe, expect, it } from 'vitest';
import {
  calculateDistanceKm,
  formatAreaLabel,
  formatDistancePtBr,
  roundCoordinateApprox,
  sortByDistance,
} from './geo';

describe('Cálculo de distância geográfica (Haversine)', () => {
  it('calcula distância aproximada entre dois pontos em São Paulo', () => {
    // Av. Paulista -> Parque Ibirapuera (~2,6 km)
    const km = calculateDistanceKm(-23.5614, -46.6559, -23.5874, -46.6576);
    expect(km).toBeGreaterThan(2.0);
    expect(km).toBeLessThan(3.5);
  });

  it('formata distâncias em metros e quilômetros no padrão pt-BR', () => {
    expect(formatDistancePtBr(0.42)).toBe('400 m de você');
    expect(formatDistancePtBr(2.34)).toBe('2,3 km de você');
  });
});

describe('Ordenação e filtro por distância', () => {
  const origin = { latitude: -23.5614, longitude: -46.6559 }; // Av. Paulista
  const trainers = [
    { id: 'longe', latitude: -22.9068, longitude: -43.1729 }, // Rio (~360 km)
    { id: 'sem', latitude: null, longitude: null },
    { id: 'perto', latitude: -23.56, longitude: -46.66 },
    { id: 'medio', latitude: -23.59, longitude: -46.66 },
  ];

  it('ordena do mais perto ao mais longe e envia quem não tem coordenadas ao fim', () => {
    const result = sortByDistance(trainers, origin);
    expect(result.map((t) => t.id)).toEqual(['perto', 'medio', 'longe', 'sem']);
    expect(result[3].distanceKm).toBeNull();
    expect(result[0].distanceKm).toBeLessThan(1);
  });

  it('aplica o raio e pode excluir quem não tem coordenadas', () => {
    expect(sortByDistance(trainers, origin, { radiusKm: 10 }).map((t) => t.id)).toEqual([
      'perto',
      'medio',
      'sem',
    ]);
    expect(
      sortByDistance(trainers, origin, { radiusKm: 10, keepWithoutCoords: false }).map((t) => t.id)
    ).toEqual(['perto', 'medio']);
  });

  it('arredonda coordenadas a ~1 km e formata bairro/cidade', () => {
    expect(roundCoordinateApprox(-23.56789)).toBe(-23.57);
    expect(formatAreaLabel('Bela Vista', 'São Paulo - SP')).toBe('Bela Vista · São Paulo - SP');
    expect(formatAreaLabel('', 'São Paulo')).toBe('São Paulo');
  });
});
