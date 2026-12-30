export const FAVORITES_STORAGE_KEY = "safety_favorite_places";
export const MAX_FAVORITE_PLACES = 5;

export interface FavoritePlace {
  name: string;
  lat: number;
  lng: number;
  radius: number;
  lastScore?: number;
  savedAt: number;
}

export const POPULAR_REGION_PRESETS: Array<{
  name: string;
  lat: number;
  lng: number;
}> = [
  { name: "강남역", lat: 37.49794, lng: 127.02762 },
  { name: "홍대입구역", lat: 37.55753, lng: 126.92447 },
  { name: "신림역", lat: 37.4842, lng: 126.92971 },
  { name: "건대입구역", lat: 37.54039, lng: 127.06923 },
  { name: "부천대학교", lat: 37.48866, lng: 126.77933 },
];

export function isSamePlace(
  a: { lat: number; lng: number },
  b: { lat: number; lng: number }
): boolean {
  return Math.abs(a.lat - b.lat) < 0.0004 && Math.abs(a.lng - b.lng) < 0.0004;
}

export function loadFavoritePlaces(): FavoritePlace[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(FAVORITES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (it): it is FavoritePlace =>
          it &&
          typeof it.name === "string" &&
          typeof it.lat === "number" &&
          typeof it.lng === "number" &&
          Number.isFinite(it.lat) &&
          Number.isFinite(it.lng)
      )
      .slice(0, MAX_FAVORITE_PLACES);
  } catch {
    return [];
  }
}

export function saveFavoritePlaces(list: FavoritePlace[]): FavoritePlace[] {
  const trimmed = list.slice(0, MAX_FAVORITE_PLACES);
  if (typeof window === "undefined") return trimmed;
  try {
    window.localStorage.setItem(FAVORITES_STORAGE_KEY, JSON.stringify(trimmed));
  } catch {
    // localStorage 차단 환경 무시
  }
  return trimmed;
}

export function toggleFavoritePlace(
  current: FavoritePlace[],
  target: Omit<FavoritePlace, "savedAt">
): { list: FavoritePlace[]; added: boolean; limitReached: boolean } {
  const existingIdx = current.findIndex((p) => isSamePlace(p, target));
  if (existingIdx !== -1) {
    const next = current.filter((_, i) => i !== existingIdx);
    return { list: saveFavoritePlaces(next), added: false, limitReached: false };
  }
  if (current.length >= MAX_FAVORITE_PLACES) {
    return { list: current, added: false, limitReached: true };
  }
  const next: FavoritePlace[] = [
    { ...target, savedAt: Date.now() },
    ...current,
  ];
  return { list: saveFavoritePlaces(next), added: true, limitReached: false };
}

export function removeFavoritePlace(
  current: FavoritePlace[],
  target: { lat: number; lng: number }
): FavoritePlace[] {
  return saveFavoritePlaces(current.filter((p) => !isSamePlace(p, target)));
}
