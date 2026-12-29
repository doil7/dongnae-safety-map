import { calculateDistanceMeters } from "@/lib/geo";
import type { LatLng } from "@/types/safety";

export interface WalkingRouteCandidate {
  id: string;
  provider: "osrm" | "valhalla";
  distanceMeters: number;
  coordinates: [number, number][]; // [lat, lng][]
}

const MAX_WALKING_STRAIGHT_METERS = 10_000;
const REQUEST_TIMEOUT_MS = 6000;
const CACHE_TTL_MS = 5 * 60 * 1000;
const MAX_CACHE_ENTRIES = 200;

declare global {
  var __walkingRouteCache:
    | Map<string, { expiresAt: number; data: WalkingRouteCandidate[] }>
    | undefined;
}

function getCache() {
  if (!globalThis.__walkingRouteCache) {
    globalThis.__walkingRouteCache = new Map();
  }
  return globalThis.__walkingRouteCache;
}

/** OSRM 단일/다중 경로 조회 */
async function queryOsrm(
  points: LatLng[],
  alternatives = true
): Promise<WalkingRouteCandidate[]> {
  const coordStr = points.map((p) => `${p.lng},${p.lat}`).join(";");
  const url = `https://routing.openstreetmap.de/routed-foot/route/v1/foot/${coordStr}?alternatives=${alternatives ? "3" : "false"}&geometries=geojson&overview=full&steps=false`;

  const res = await fetch(url, {
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    cache: "no-store",
  });
  if (!res.ok) {
    throw new Error(`OSRM HTTP ${res.status}`);
  }
  const json = (await res.json()) as {
    code?: string;
    routes?: Array<{
      distance?: number;
      geometry?: { coordinates?: [number, number][] };
    }>;
  };
  if (json.code !== "Ok" || !Array.isArray(json.routes)) {
    throw new Error(`OSRM code=${json.code ?? "unknown"}`);
  }

  const mapped: WalkingRouteCandidate[] = [];
  for (let i = 0; i < json.routes.length; i++) {
    const r = json.routes[i];
    const coords = (r.geometry?.coordinates ?? []).map(
      ([lng, lat]): [number, number] => [lat, lng]
    );
    if (coords.length < 2) continue;
    mapped.push({
      id: `osrm-${i}-${Math.round(r.distance ?? 0)}`,
      provider: "osrm",
      distanceMeters: Math.round(r.distance ?? 0),
      coordinates: coords,
    });
  }
  return mapped;
}

/** Polyline6 디코더 (Valhalla 응답용) */
function decodePolyline6(str: string): [number, number][] {
  let index = 0;
  let lat = 0;
  let lng = 0;
  const coordinates: [number, number][] = [];
  const factor = 1e6;

  while (index < str.length) {
    let byte = 0;
    let shift = 0;
    let result = 0;
    do {
      byte = str.charCodeAt(index++) - 63;
      result |= (byte & 0x1f) << shift;
      shift += 5;
    } while (byte >= 0x20);
    lat += result & 1 ? ~(result >> 1) : result >> 1;

    shift = 0;
    result = 0;
    do {
      byte = str.charCodeAt(index++) - 63;
      result |= (byte & 0x1f) << shift;
      shift += 5;
    } while (byte >= 0x20);
    lng += result & 1 ? ~(result >> 1) : result >> 1;

    coordinates.push([lat / factor, lng / factor]);
  }
  return coordinates;
}

/** Valhalla 보행자 경로 폴백 */
async function queryValhalla(
  origin: LatLng,
  destination: LatLng
): Promise<WalkingRouteCandidate[]> {
  const res = await fetch("https://valhalla1.openstreetmap.de/route", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      locations: [
        { lat: origin.lat, lon: origin.lng },
        { lat: destination.lat, lon: destination.lng },
      ],
      costing: "pedestrian",
      alternates: 2,
    }),
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    cache: "no-store",
  });
  if (!res.ok) {
    throw new Error(`Valhalla HTTP ${res.status}`);
  }
  const json = (await res.json()) as {
    trip?: {
      summary?: { length?: number };
      legs?: Array<{ shape?: string }>;
    };
    alternates?: Array<{
      trip?: {
        summary?: { length?: number };
        legs?: Array<{ shape?: string }>;
      };
    }>;
  };

  const trips = [
    json.trip,
    ...(json.alternates ?? []).map((a) => a.trip),
  ].filter(Boolean);

  const mapped: WalkingRouteCandidate[] = [];
  for (let i = 0; i < trips.length; i++) {
    const trip = trips[i];
    const shape = trip?.legs?.[0]?.shape;
    if (!shape) continue;
    const coords = decodePolyline6(shape);
    if (coords.length < 2) continue;
    const distKm = trip?.summary?.length ?? 0;
    mapped.push({
      id: `valhalla-${i}-${Math.round(distKm * 1000)}`,
      provider: "valhalla",
      distanceMeters: Math.round(distKm * 1000),
      coordinates: coords,
    });
  }
  return mapped;
}

/** 두 경로 간 좌표 겹침률(0~1) 계산 */
function computeOverlapRatio(
  a: [number, number][],
  b: [number, number][]
): number {
  const sampleStep = Math.max(1, Math.floor(a.length / 40));
  const toKey = ([lat, lng]: [number, number]) =>
    `${Math.round(lat / 0.00025)}:${Math.round(lng / 0.00025)}`;
  const bSet = new Set(b.map(toKey));

  let checked = 0;
  let hits = 0;
  for (let i = 0; i < a.length; i += sampleStep) {
    checked++;
    if (bSet.has(toKey(a[i]))) hits++;
  }
  return checked > 0 ? hits / checked : 0;
}

/** 중점 수직 좌/우 경유점 생성 (전체 직선거리의 18%, 최소 80m ~ 최대 350m) */
function buildPerpendicularWaypoints(
  origin: LatLng,
  destination: LatLng,
  straightMeters: number
): [LatLng, LatLng] {
  const midLat = (origin.lat + destination.lat) / 2;
  const midLng = (origin.lng + destination.lng) / 2;
  const offsetMeters = Math.max(80, Math.min(350, straightMeters * 0.18));

  const cosLat = Math.max(Math.cos((midLat * Math.PI) / 180), 0.1);
  const dx = (destination.lng - origin.lng) * cosLat;
  const dy = destination.lat - origin.lat;
  const len = Math.hypot(dx, dy) || 1;

  // 수직 단위 벡터 (-dy, dx)
  const nx = -dy / len;
  const ny = dx / len;

  const latOffset = (ny * offsetMeters) / 111_000;
  const lngOffset = (nx * offsetMeters) / (111_000 * cosLat);

  return [
    { lat: midLat + latOffset, lng: midLng + lngOffset },
    { lat: midLat - latOffset, lng: midLng - lngOffset },
  ];
}

function deduplicateCandidates(
  candidates: WalkingRouteCandidate[]
): WalkingRouteCandidate[] {
  const unique: WalkingRouteCandidate[] = [];
  for (const cand of candidates) {
    const isDup = unique.some(
      (u) => computeOverlapRatio(cand.coordinates, u.coordinates) >= 0.85
    );
    if (!isDup) {
      unique.push(cand);
    }
    if (unique.length >= 3) break;
  }
  return unique;
}

/**
 * 도보 후보 경로 최대 3개를 조회하는 공용 인터페이스
 * - 추후 TMAP_APP_KEY 등으로 교체 시 이 함수 내부 구현만 교체하면 됩니다.
 */
export async function fetchWalkingCandidates(
  origin: LatLng,
  destination: LatLng
): Promise<WalkingRouteCandidate[]> {
  const straightMeters = calculateDistanceMeters(origin, destination);
  if (straightMeters > MAX_WALKING_STRAIGHT_METERS) {
    const err = new Error(
      "출발지와 도착지 직선거리가 10km를 초과해 도보 안전 경로 분석 범위를 벗어납니다."
    ) as Error & { statusCode?: number };
    err.statusCode = 400;
    throw err;
  }

  const cacheKey = `${origin.lat.toFixed(5)},${origin.lng.toFixed(5)}->${destination.lat.toFixed(5)},${destination.lng.toFixed(5)}`;
  const cached = getCache().get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.data;
  }

  let candidates: WalkingRouteCandidate[] = [];

  try {
    candidates = await queryOsrm([origin, destination], true);

    // 기본 호출에서 1개만 반환된 경우 좌/우 수직 경유점으로 우회 경로 2개 추가 요청
    if (candidates.length === 1) {
      const [wpLeft, wpRight] = buildPerpendicularWaypoints(
        origin,
        destination,
        straightMeters
      );
      const extras = await Promise.allSettled([
        queryOsrm([origin, wpLeft, destination], false),
        queryOsrm([origin, wpRight, destination], false),
      ]);
      for (const ex of extras) {
        if (ex.status === "fulfilled") {
          candidates.push(...ex.value);
        }
      }
    }
  } catch (osrmErr) {
    console.warn("[RouteProvider] OSRM 실패, Valhalla 폴백 시도:", osrmErr);
    candidates = await queryValhalla(origin, destination);
  }

  const unique = deduplicateCandidates(candidates).map((r, i) => ({
    ...r,
    id: `${r.provider}-route-${i}`,
  }));

  if (unique.length === 0) {
    throw new Error("유효한 도보 경로를 찾지 못했습니다.");
  }

  const cache = getCache();
  if (cache.has(cacheKey)) cache.delete(cacheKey);
  cache.set(cacheKey, {
    expiresAt: Date.now() + CACHE_TTL_MS,
    data: unique,
  });
  if (cache.size > MAX_CACHE_ENTRIES) {
    const oldestKey = cache.keys().next().value;
    if (oldestKey !== undefined) cache.delete(oldestKey);
  }

  return unique;
}
