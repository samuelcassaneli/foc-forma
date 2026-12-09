/**
 * Cálculo de distância geográfica (fórmula de Haversine) para busca por proximidade
 * no diretório "Encontre seu personal". A localização exata do aluno permanece apenas
 * em memória no navegador durante a busca (não é salva nem compartilhada).
 */
export function calculateDistanceKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const R = 6371; // Raio médio da Terra em km
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Number((R * c).toFixed(2));
}

export function formatDistancePtBr(km: number): string {
  if (!Number.isFinite(km) || km < 0) return '';
  if (km < 1) {
    const meters = Math.max(50, Math.round((km * 1000) / 50) * 50);
    return `${meters} m de você`;
  }
  return `${km.toFixed(1).replace('.', ',')} km de você`;
}

export interface GeoPoint {
  latitude: number;
  longitude: number;
}

interface MaybeLocated {
  latitude?: number | null;
  longitude?: number | null;
}

/** Arredonda uma coordenada a 2 casas decimais (~1,1 km) — privacidade do personal. */
export function roundCoordinateApprox(value: number): number {
  return Math.round(value * 100) / 100;
}

export function hasCoordinates(item: MaybeLocated): item is MaybeLocated & GeoPoint {
  return (
    typeof item.latitude === 'number' &&
    typeof item.longitude === 'number' &&
    Number.isFinite(item.latitude) &&
    Number.isFinite(item.longitude)
  );
}

export type WithDistance<T> = T & { distanceKm: number | null };

/**
 * Ordena itens (ex.: personais) pela distância até `origin`. Itens sem coordenadas
 * vão para o fim, mantendo a ordem original entre eles. Com `radiusKm`, os itens
 * com coordenadas fora do raio são removidos; os sem coordenadas são mantidos
 * (ao fim) apenas se `keepWithoutCoords` for verdadeiro (padrão).
 */
export function sortByDistance<T extends MaybeLocated>(
  items: T[],
  origin: GeoPoint,
  options: { radiusKm?: number | null; keepWithoutCoords?: boolean } = {}
): WithDistance<T>[] {
  const { radiusKm = null, keepWithoutCoords = true } = options;
  const located: WithDistance<T>[] = [];
  const unlocated: WithDistance<T>[] = [];

  items.forEach((item) => {
    if (hasCoordinates(item)) {
      const distanceKm = calculateDistanceKm(
        origin.latitude,
        origin.longitude,
        item.latitude,
        item.longitude
      );
      if (radiusKm !== null && radiusKm !== undefined && distanceKm > radiusKm) return;
      located.push({ ...item, distanceKm });
    } else if (keepWithoutCoords) {
      unlocated.push({ ...item, distanceKm: null });
    }
  });

  located.sort((a, b) => (a.distanceKm ?? 0) - (b.distanceKm ?? 0));
  return [...located, ...unlocated];
}

/** "Bairro · Cidade" (sem endereço exato). */
export function formatAreaLabel(neighborhood?: string | null, city?: string | null): string {
  return [neighborhood?.trim(), city?.trim()].filter(Boolean).join(' · ');
}
