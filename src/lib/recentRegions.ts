export const RECENT_REGIONS_STORAGE_KEY = "safety-score:recent-regions";
export const MAX_RECENT_REGIONS = 7;

export interface RecentRegion {
  name: string;
  lat: number;
  lng: number;
  searchedAt: number;
}

function isDuplicate(a: RecentRegion, b: { name: string; lat: number; lng: number }): boolean {
  if (a.name.trim().toLowerCase() === b.name.trim().toLowerCase()) return true;
  return Math.abs(a.lat - b.lat) < 0.0005 && Math.abs(a.lng - b.lng) < 0.0005;
}

/** localStorage에서 최근 검색 지역 목록 읽기 (SSR/오류 안전) */
export function loadRecentRegions(): RecentRegion[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(RECENT_REGIONS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is RecentRegion =>
          Boolean(item) &&
          typeof item === "object" &&
          typeof (item as RecentRegion).name === "string" &&
          Number.isFinite((item as RecentRegion).lat) &&
          Number.isFinite((item as RecentRegion).lng)
      )
      .slice(0, MAX_RECENT_REGIONS);
  } catch {
    return [];
  }
}

/** 목록을 localStorage에 안전하게 저장 */
export function saveRecentRegions(list: RecentRegion[]): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(
      RECENT_REGIONS_STORAGE_KEY,
      JSON.stringify(list.slice(0, MAX_RECENT_REGIONS))
    );
  } catch {
    // 저장소 차단/용량 초과 시 무시
  }
}

/** 새 지역을 맨 앞에 추가(중복 제거 + 최대 7개 유지)하고 새 배열 반환 */
export function upsertRecentRegion(
  current: RecentRegion[],
  target: { name: string; lat: number; lng: number }
): RecentRegion[] {
  const cleanName = target.name.trim();
  if (!cleanName || !Number.isFinite(target.lat) || !Number.isFinite(target.lng)) {
    return current;
  }

  const nextEntry: RecentRegion = {
    name: cleanName,
    lat: target.lat,
    lng: target.lng,
    searchedAt: Date.now(),
  };

  const filtered = current.filter((item) => !isDuplicate(item, nextEntry));
  const next = [nextEntry, ...filtered].slice(0, MAX_RECENT_REGIONS);
  saveRecentRegions(next);
  return next;
}

/** 특정 지역 1건 삭제 후 새 배열 반환 */
export function removeRecentRegion(
  current: RecentRegion[],
  target: RecentRegion
): RecentRegion[] {
  const next = current.filter(
    (item) =>
      !(
        item.name === target.name &&
        Math.abs(item.lat - target.lat) < 0.00001 &&
        Math.abs(item.lng - target.lng) < 0.00001
      )
  );
  saveRecentRegions(next);
  return next;
}
