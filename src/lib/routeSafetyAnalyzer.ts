import { PNG } from "pngjs";
import { calculateDistanceMeters } from "@/lib/geo";
import type { WalkingRouteCandidate } from "@/lib/routeProvider";
import {
  ensureLocalFacilitiesReady,
  queryLocalFacilities,
} from "@/lib/safety/localDataLoader";
import { SAFEMAP_WMS_LAYERS } from "@/lib/safety/wmsConfig";
import type {
  AnalyzedRoute,
  LatLng,
  RouteComparisonSummary,
  RoutePoint,
  RouteSegment,
  SafeRouteResponse,
  SafetyFeature,
  SafetyGrade,
} from "@/types/safety";

const SEGMENT_LENGTH_METERS = 45;
const FACILITY_COVER_RADIUS_METERS = 45;
const NEARBY_MARKER_RADIUS_METERS = 60;
const WALKING_SPEED_M_PER_MIN = 67; // 분속 67m

const TEN_GRADE_PALETTE: Array<{ grade: number; r: number; g: number; b: number }> = [
  { grade: 1, r: 0xff, g: 0xff, b: 0xb2 },
  { grade: 2, r: 0xfe, g: 0xe8, b: 0x8b },
  { grade: 3, r: 0xfe, g: 0xd1, b: 0x65 },
  { grade: 4, r: 0xfd, g: 0xb7, b: 0x51 },
  { grade: 5, r: 0xfd, g: 0x9b, b: 0x43 },
  { grade: 6, r: 0xfa, g: 0x7a, b: 0x35 },
  { grade: 7, r: 0xf4, g: 0x56, b: 0x29 },
  { grade: 8, r: 0xea, g: 0x34, b: 0x20 },
  { grade: 9, r: 0xd3, g: 0x1a, b: 0x23 },
  { grade: 10, r: 0xbd, g: 0x00, b: 0x26 },
];

function lngLatToMercator(lng: number, lat: number): [number, number] {
  const x = (lng * 20037508.34) / 180;
  let y = Math.log(Math.tan(((90 + lat) * Math.PI) / 360)) / (Math.PI / 180);
  y = (y * 20037508.34) / 180;
  return [x, y];
}

function nearestGrade(r: number, g: number, b: number): number {
  let bestGrade = 1;
  let bestDist = Infinity;
  for (let i = 0; i < TEN_GRADE_PALETTE.length; i++) {
    const c = TEN_GRADE_PALETTE[i];
    const d = (r - c.r) ** 2 + (g - c.g) ** 2 + (b - c.b) ** 2;
    if (d < bestDist) {
      bestDist = d;
      bestGrade = c.grade;
    }
  }
  return bestGrade;
}

interface WmsGridSampler {
  png: PNG | null;
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  sampleGrade(lat: number, lng: number): number;
}

async function fetchWmsSampler(
  endpoint: string,
  layers: string,
  styles: string,
  bbox: { minX: number; minY: number; maxX: number; maxY: number },
  apiKey: string
): Promise<WmsGridSampler> {
  const empty: WmsGridSampler = {
    png: null,
    ...bbox,
    sampleGrade: () => 0,
  };
  try {
    const qs = new URLSearchParams({
      serviceKey: apiKey,
      service: "WMS",
      version: "1.1.1",
      request: "GetMap",
      layers,
      styles,
      srs: "EPSG:3857",
      bbox: `${bbox.minX.toFixed(1)},${bbox.minY.toFixed(1)},${bbox.maxX.toFixed(1)},${bbox.maxY.toFixed(1)}`,
      width: "256",
      height: "256",
      format: "image/png",
      transparent: "true",
    });
    const res = await fetch(`${endpoint}?${qs.toString()}`, {
      signal: AbortSignal.timeout(7000),
      cache: "no-store",
    });
    const ct = res.headers.get("content-type") || "";
    if (!res.ok || !ct.startsWith("image/png")) return empty;
    const buf = Buffer.from(await res.arrayBuffer());
    const png = PNG.sync.read(buf);

    return {
      png,
      ...bbox,
      sampleGrade(lat: number, lng: number): number {
        const [mx, my] = lngLatToMercator(lng, lat);
        const fx = ((mx - bbox.minX) / (bbox.maxX - bbox.minX)) * (png.width - 1);
        const fy = ((bbox.maxY - my) / (bbox.maxY - bbox.minY)) * (png.height - 1);
        const cx = Math.round(fx);
        const cy = Math.round(fy);

        // 주변 3x3 픽셀 중 최대 등급(보수적 안전 평가)
        let maxG = 0;
        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            const x = cx + dx;
            const y = cy + dy;
            if (x < 0 || y < 0 || x >= png.width || y >= png.height) continue;
            const idx = (png.width * y + x) << 2;
            const a = png.data[idx + 3];
            if (a <= 20) continue;
            const gVal = nearestGrade(
              png.data[idx],
              png.data[idx + 1],
              png.data[idx + 2]
            );
            if (gVal > maxG) maxG = gVal;
          }
        }
        return maxG;
      },
    };
  } catch {
    return empty;
  }
}

/** 폴리라인을 약 45m 간격 세그먼트로 분할 */
function splitIntoSegments(coords: [number, number][]): Array<{
  coords: [number, number][];
  midpoint: LatLng;
  lengthMeters: number;
}> {
  const segments: Array<{
    coords: [number, number][];
    midpoint: LatLng;
    lengthMeters: number;
  }> = [];

  let currentCoords: [number, number][] = [coords[0]];
  let accLen = 0;

  for (let i = 1; i < coords.length; i++) {
    const prev = coords[i - 1];
    const curr = coords[i];
    const stepLen = calculateDistanceMeters(
      { lat: prev[0], lng: prev[1] },
      { lat: curr[0], lng: curr[1] }
    );
    currentCoords.push(curr);
    accLen += stepLen;

    if (accLen >= SEGMENT_LENGTH_METERS || i === coords.length - 1) {
      const midPt = currentCoords[Math.floor(currentCoords.length / 2)];
      segments.push({
        coords: currentCoords,
        midpoint: { lat: midPt[0], lng: midPt[1] },
        lengthMeters: Math.max(1, Math.round(accLen)),
      });
      currentCoords = [curr];
      accLen = 0;
    }
  }
  return segments;
}

/**
 * 후보 도보 경로들을 WMS 범죄주의·여성밤길 + 로컬 방범시설(CCTV·비상벨·보안등)로 채점
 */
export async function analyzeRouteCandidates(
  origin: RoutePoint,
  destination: RoutePoint,
  candidates: WalkingRouteCandidate[]
): Promise<SafeRouteResponse> {
  // 모든 후보 경로를 포함하는 단일 Bounding Box (+100m 여유)
  let minLat = Infinity;
  let maxLat = -Infinity;
  let minLng = Infinity;
  let maxLng = -Infinity;
  for (const c of candidates) {
    for (const [lat, lng] of c.coordinates) {
      if (lat < minLat) minLat = lat;
      if (lat > maxLat) maxLat = lat;
      if (lng < minLng) minLng = lng;
      if (lng > maxLng) maxLng = lng;
    }
  }

  const [bx1, by1] = lngLatToMercator(minLng, minLat);
  const [bx2, by2] = lngLatToMercator(maxLng, maxLat);
  const pad = 120;
  const bbox = {
    minX: Math.min(bx1, bx2) - pad,
    minY: Math.min(by1, by2) - pad,
    maxX: Math.max(bx1, bx2) + pad,
    maxY: Math.max(by1, by2) + pad,
  };

  // 중심과 반경 계산 (로컬 방범시설 일괄 조회용)
  const center: LatLng = {
    lat: (minLat + maxLat) / 2,
    lng: (minLng + maxLng) / 2,
  };
  const halfDiag = Math.ceil(
    calculateDistanceMeters(center, { lat: maxLat, lng: maxLng }) + 120
  );
  await ensureLocalFacilitiesReady();
  const localPool = queryLocalFacilities(center, Math.min(halfDiag, 5500));

  const apiKey = process.env.SAFEMAP_API_KEY?.trim() || "";
  const [crimeSampler, womenSampler] = apiKey
    ? await Promise.all([
        fetchWmsSampler(
          SAFEMAP_WMS_LAYERS.crimeTotal.endpoint,
          SAFEMAP_WMS_LAYERS.crimeTotal.layers,
          SAFEMAP_WMS_LAYERS.crimeTotal.styles,
          bbox,
          apiKey
        ),
        fetchWmsSampler(
          SAFEMAP_WMS_LAYERS.womenNight.endpoint,
          SAFEMAP_WMS_LAYERS.womenNight.layers,
          SAFEMAP_WMS_LAYERS.womenNight.styles,
          bbox,
          apiKey
        ),
      ])
    : [
        { png: null, ...bbox, sampleGrade: () => 0 },
        { png: null, ...bbox, sampleGrade: () => 0 },
      ];

  const lights = localPool.features.filter((f) => f.category === "streetLight");
  const cctvs = localPool.features.filter((f) => f.category === "cctv");
  const bells = localPool.features.filter((f) => f.category === "emergencyBell");

  const hasWithin = (list: SafetyFeature[], pt: LatLng, r: number) =>
    list.some((f) => calculateDistanceMeters(pt, { lat: f.lat, lng: f.lng }) <= r);

  const analyzed: AnalyzedRoute[] = candidates.map((cand) => {
    const rawSegs = splitIntoSegments(cand.coordinates);
    let lightHits = 0;
    let cctvHits = 0;
    let bellHits = 0;
    let darkSpotCount = 0;
    let crimeSum = 0;
    let womenSum = 0;

    const segments: RouteSegment[] = rawSegs.map((s, idx) => {
      const crimeGrade = crimeSampler.sampleGrade(s.midpoint.lat, s.midpoint.lng);
      const womenNightGrade = womenSampler.sampleGrade(
        s.midpoint.lat,
        s.midpoint.lng
      );
      const hasLight = hasWithin(lights, s.midpoint, FACILITY_COVER_RADIUS_METERS);
      const hasCctv = hasWithin(cctvs, s.midpoint, FACILITY_COVER_RADIUS_METERS);
      const hasBell = hasWithin(bells, s.midpoint, FACILITY_COVER_RADIUS_METERS);

      if (hasLight) lightHits++;
      if (hasCctv) cctvHits++;
      if (hasBell) bellHits++;
      crimeSum += crimeGrade;
      womenSum += womenNightGrade;

      const isDarkSpot =
        !hasLight && !hasCctv && Math.max(crimeGrade, womenNightGrade) >= 5;
      if (isDarkSpot) darkSpotCount++;

      let level: "safe" | "caution" | "danger" = "safe";
      if (isDarkSpot || Math.max(crimeGrade, womenNightGrade) >= 8) {
        level = "danger";
      } else if (
        Math.max(crimeGrade, womenNightGrade) >= 4 ||
        (!hasLight && !hasCctv)
      ) {
        level = "caution";
      }

      return {
        index: idx,
        coords: s.coords,
        midpoint: s.midpoint,
        lengthMeters: s.lengthMeters,
        crimeGrade,
        womenNightGrade,
        hasLight,
        hasCctv,
        hasBell,
        level,
      };
    });

    const segCount = Math.max(segments.length, 1);
    const lightCoverage = Math.round((lightHits / segCount) * 100);
    const cctvCoverage = Math.round((cctvHits / segCount) * 100);
    const bellCoverage = Math.round((bellHits / segCount) * 100);
    const avgCrimeGrade = Number((crimeSum / segCount).toFixed(1));
    const avgWomenNightGrade = Number((womenSum / segCount).toFixed(1));

    // 경로 점수(0~100): 기준 62 + 시설 커버리지 가점(최대 +38) - 위험/사각지대 감점(최대 -48)
    const facilityBonus =
      (lightCoverage / 100) * 18 +
      (cctvCoverage / 100) * 14 +
      (bellCoverage / 100) * 6;
    const hazardPenalty = Math.min(
      48,
      avgCrimeGrade * 2.2 + avgWomenNightGrade * 1.8 + darkSpotCount * 2.5
    );
    const score = Math.round(
      Math.max(0, Math.min(100, 62 + facilityBonus - hazardPenalty))
    );
    const grade: SafetyGrade =
      score >= 80
        ? "안전"
        : score >= 65
          ? "양호"
          : score >= 45
            ? "주의"
            : "위험";

    // 경로 60m 이내 방범시설 마커(중복 제거)
    const nearbySet = new Set<string>();
    const nearbyFacilities: SafetyFeature[] = [];
    const pool = [...cctvs, ...bells, ...lights];
    for (const seg of segments) {
      for (const f of pool) {
        if (nearbySet.has(f.id)) continue;
        if (
          calculateDistanceMeters(seg.midpoint, { lat: f.lat, lng: f.lng }) <=
          NEARBY_MARKER_RADIUS_METERS
        ) {
          nearbySet.add(f.id);
          nearbyFacilities.push(f);
        }
        if (nearbyFacilities.length >= 220) break;
      }
      if (nearbyFacilities.length >= 220) break;
    }

    return {
      id: cand.id,
      label: "alternative" as const,
      labelText: "대안 경로",
      provider: cand.provider,
      distanceMeters: cand.distanceMeters,
      durationMinutes: Math.max(
        1,
        Math.round(cand.distanceMeters / WALKING_SPEED_M_PER_MIN)
      ),
      score,
      grade,
      lightCoverage,
      cctvCoverage,
      bellCoverage,
      darkSpotCount,
      avgCrimeGrade,
      avgWomenNightGrade,
      coordinates: cand.coordinates,
      segments,
      nearbyFacilities,
    };
  });

  // 추천 안전 경로: 안전 점수 최고점 (동점이면 짧은 거리)
  const recommended = [...analyzed].sort(
    (a, b) => b.score - a.score || a.distanceMeters - b.distanceMeters
  )[0];

  // 최단 거리 경로: 거리 최소
  const shortest = [...analyzed].sort(
    (a, b) => a.distanceMeters - b.distanceMeters
  )[0];

  for (const r of analyzed) {
    if (r.id === recommended.id) {
      r.label = "recommended";
      r.labelText =
        r.id === shortest.id ? "추천 안전 · 최단 경로" : "추천 안전 경로";
    } else if (r.id === shortest.id) {
      r.label = "shortest";
      r.labelText = "최단 경로";
    } else {
      r.label = "alternative";
      r.labelText = "대안 경로";
    }
  }

  const comparison: RouteComparisonSummary = {
    extraMeters: Math.max(0, recommended.distanceMeters - shortest.distanceMeters),
    extraMinutes: Math.max(
      0,
      recommended.durationMinutes - shortest.durationMinutes
    ),
    scoreDiff: recommended.score - shortest.score,
    darkSpotReduction: Math.max(
      0,
      shortest.darkSpotCount - recommended.darkSpotCount
    ),
    isSameRoute: recommended.id === shortest.id,
  };

  return {
    origin,
    destination,
    provider: candidates[0].provider,
    routes: analyzed,
    recommendedId: recommended.id,
    shortestId: shortest.id,
    comparison,
    wmsAnalyzed: {
      crime: Boolean(crimeSampler.png),
      womenNight: Boolean(womenSampler.png),
    },
    analyzedAt: new Date().toISOString(),
  };
}
