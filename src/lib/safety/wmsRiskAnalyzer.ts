import { PNG } from "pngjs";
import {
  CRIME_SUBTYPE_WMS_CONFIG,
  SAFEMAP_WMS_LAYERS,
} from "@/lib/safety/wmsConfig";
import type {
  CrimeSubtypeKey,
  LatLng,
  RiskLevel,
  WmsRiskAnalysis,
  WmsRiskMetric,
} from "@/types/safety";

interface LegendColor {
  grade: number;
  r: number;
  g: number;
  b: number;
}

/**
 * 생활안전지도 lgdInfo 공식 색상-등급 매핑 (IF_0087 범죄주의구간 1~10등급)
 */
const CRIME_LEGEND_COLORS: LegendColor[] = [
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

/**
 * 생활안전지도 lgdInfo 공식 색상-등급 매핑 (IF_0092 침수흔적도 1~6등급)
 */
const FLOOD_LEGEND_COLORS: LegendColor[] = [
  { grade: 1, r: 0xff, g: 0xff, b: 0x7f },
  { grade: 2, r: 0xdf, g: 0xff, b: 0x7f },
  { grade: 3, r: 0x7f, g: 0xff, b: 0xbf },
  { grade: 4, r: 0x7f, g: 0xc8, b: 0xc8 },
  { grade: 5, r: 0x7f, g: 0xc8, b: 0xff },
  { grade: 6, r: 0x7f, g: 0x7f, b: 0xff },
];

const CACHE_TTL_MS = 5 * 60 * 1000;
const MAX_CACHE_ENTRIES = 300;
const PNG_SIZE = 256;

declare global {
  var __wmsRiskCache:
    | Map<string, { expiresAt: number; data: WmsRiskMetric }>
    | undefined;
}

function getCache(): Map<string, { expiresAt: number; data: WmsRiskMetric }> {
  if (!globalThis.__wmsRiskCache) {
    globalThis.__wmsRiskCache = new Map();
  }
  return globalThis.__wmsRiskCache;
}

/** WGS84 위경도를 EPSG:3857(Web Mercator) 좌표로 변환 */
function lngLatToEpsg3857(lng: number, lat: number): [number, number] {
  const x = (lng * 20037508.34) / 180;
  let y = Math.log(Math.tan(((90 + lat) * Math.PI) / 360)) / (Math.PI / 180);
  y = (y * 20037508.34) / 180;
  return [x, y];
}

/** 반경(m) 분석 원에 정확히 외접하는 EPSG:3857 BBOX 문자열 생성 */
function buildCircumscribedMercatorBbox(
  center: LatLng,
  radiusMeters: number
): string {
  const [cx, cy] = lngLatToEpsg3857(center.lng, center.lat);
  const cosLat = Math.max(Math.cos((center.lat * Math.PI) / 180), 0.1);
  const halfMercator = radiusMeters / cosLat;
  const minX = (cx - halfMercator).toFixed(2);
  const minY = (cy - halfMercator).toFixed(2);
  const maxX = (cx + halfMercator).toFixed(2);
  const maxY = (cy + halfMercator).toFixed(2);
  return `${minX},${minY},${maxX},${maxY}`;
}

/** RGB 유클리드 거리로 가장 가까운 공식 범례 등급 찾기 */
function matchNearestGrade(
  r: number,
  g: number,
  b: number,
  palette: LegendColor[]
): number {
  let bestGrade = palette[0].grade;
  let bestDist = Infinity;
  for (let i = 0; i < palette.length; i++) {
    const c = palette[i];
    const dr = r - c.r;
    const dg = g - c.g;
    const db = b - c.b;
    const dist = dr * dr + dg * dg + db * db;
    if (dist < bestDist) {
      bestDist = dist;
      bestGrade = c.grade;
    }
  }
  return bestGrade;
}

function classifyLevel(weightedScore: number): RiskLevel {
  if (weightedScore < 0.8) return "없음";
  if (weightedScore < 6) return "낮음";
  if (weightedScore < 14) return "보통";
  if (weightedScore < 23) return "높음";
  return "매우 높음";
}

function emptyMetric(error?: string): WmsRiskMetric {
  return {
    areaPercent: 0,
    avgGrade: 0,
    maxGrade: 0,
    level: "없음",
    penalty: 0,
    error,
  };
}

/**
 * 단일 WMS 타일(256x256 PNG)을 가져와 내접원(dx^2 + dy^2 <= r^2) 안의 픽셀을 분석합니다.
 */
async function analyzeSingleWmsLayer(params: {
  cacheKey: string;
  endpoint: string;
  layers: string;
  styles: string;
  bbox: string;
  palette: LegendColor[];
  maxGradeScale: number;
  maxPenalty: number;
  areaFactor: number;
  apiKey: string;
}): Promise<WmsRiskMetric> {
  const cache = getCache();
  const cached = cache.get(params.cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.data;
  }

  const qs = new URLSearchParams({
    serviceKey: params.apiKey,
    service: "WMS",
    version: "1.1.1",
    request: "GetMap",
    layers: params.layers,
    styles: params.styles,
    srs: "EPSG:3857",
    bbox: params.bbox,
    width: String(PNG_SIZE),
    height: String(PNG_SIZE),
    format: "image/png",
    transparent: "true",
  });

  try {
    const response = await fetch(`${params.endpoint}?${qs.toString()}`, {
      signal: AbortSignal.timeout(7000),
      cache: "no-store",
    });

    const contentType = response.headers.get("content-type") || "";
    if (!response.ok || !contentType.startsWith("image/png")) {
      const bodyPreview = (await response.text().catch(() => "")).slice(0, 140);
      console.error(`[WMS Pixel] ${params.layers}/${params.styles} 오류:`, {
        status: response.status,
        contentType,
        bodyPreview,
      });
      return emptyMetric(`HTTP ${response.status} 응답 오류`);
    }

    const buf = Buffer.from(await response.arrayBuffer());
    const png = PNG.sync.read(buf);

    const cx = (png.width - 1) / 2;
    const cy = (png.height - 1) / 2;
    const radius = Math.min(png.width, png.height) / 2;
    const rSq = radius * radius;

    let circlePixels = 0;
    let coloredPixels = 0;
    let gradeSum = 0;
    let maxGrade = 0;

    for (let y = 0; y < png.height; y++) {
      const dy = y - cy;
      for (let x = 0; x < png.width; x++) {
        const dx = x - cx;
        if (dx * dx + dy * dy > rSq) continue;

        circlePixels++;
        const idx = (png.width * y + x) << 2;
        const a = png.data[idx + 3];
        if (a <= 20) continue;

        const r = png.data[idx];
        const g = png.data[idx + 1];
        const b = png.data[idx + 2];

        const grade = matchNearestGrade(r, g, b, params.palette);
        coloredPixels++;
        gradeSum += grade;
        if (grade > maxGrade) maxGrade = grade;
      }
    }

    const areaPercent =
      circlePixels > 0
        ? Number(((coloredPixels / circlePixels) * 100).toFixed(1))
        : 0;
    const avgGrade =
      coloredPixels > 0
        ? Number((gradeSum / coloredPixels).toFixed(1))
        : 0;

    // 면적 비율(%)과 공식 등급 강도(0.45~1.0)를 결합한 가중 위험 지수
    const gradeRatio = avgGrade / params.maxGradeScale;
    const intensityWeight = coloredPixels > 0 ? 0.45 + 0.55 * gradeRatio : 0;
    const rawPenaltyMag = Math.min(
      areaPercent * params.areaFactor * intensityWeight,
      params.maxPenalty
    );
    const penalty = rawPenaltyMag > 0 ? -Number(rawPenaltyMag.toFixed(1)) : 0;

    const metric: WmsRiskMetric = {
      areaPercent,
      avgGrade,
      maxGrade,
      level: classifyLevel(Math.abs(penalty)),
      penalty,
    };

    if (cache.has(params.cacheKey)) cache.delete(params.cacheKey);
    cache.set(params.cacheKey, {
      expiresAt: Date.now() + CACHE_TTL_MS,
      data: metric,
    });
    if (cache.size > MAX_CACHE_ENTRIES) {
      const oldestKey = cache.keys().next().value;
      if (oldestKey !== undefined) cache.delete(oldestKey);
    }

    return metric;
  } catch (error) {
    const msg = error instanceof Error ? error.message : "WMS 픽셀 분석 실패";
    console.error(`[WMS Pixel] ${params.layers} 예외:`, msg);
    return emptyMetric(msg);
  }
}

/**
 * 선택 위치와 반경(m), 범죄 유형에 대해 범죄주의구간(IF_0087_WMS)과
 * 침수흔적도(IF_0092_WMS)의 내접원 픽셀 위험도를 병렬 분석합니다.
 */
export async function analyzeWmsRisks(
  center: LatLng,
  radiusMeters: number,
  crimeType: CrimeSubtypeKey = "all"
): Promise<WmsRiskAnalysis> {
  const apiKey = process.env.SAFEMAP_API_KEY?.trim();
  if (!apiKey) {
    return {
      crime: emptyMetric("SAFEMAP_API_KEY 미설정"),
      flood: emptyMetric("SAFEMAP_API_KEY 미설정"),
      crimeType,
      analyzedBy: "pixel",
    };
  }

  const bbox = buildCircumscribedMercatorBbox(center, radiusMeters);
  const roundedKey = `${center.lat.toFixed(4)}:${center.lng.toFixed(4)}:${radiusMeters}`;
  const crimeCfg =
    CRIME_SUBTYPE_WMS_CONFIG[crimeType] ?? CRIME_SUBTYPE_WMS_CONFIG.all;
  const floodCfg = SAFEMAP_WMS_LAYERS.floodTrace;

  const [crime, flood] = await Promise.all([
    analyzeSingleWmsLayer({
      cacheKey: `crime:${crimeCfg.key}:${roundedKey}`,
      endpoint: crimeCfg.endpoint,
      layers: crimeCfg.layers,
      styles: crimeCfg.styles,
      bbox,
      palette: CRIME_LEGEND_COLORS,
      maxGradeScale: 10,
      maxPenalty: 35,
      areaFactor: 1.15,
      apiKey,
    }),
    analyzeSingleWmsLayer({
      cacheKey: `flood:${roundedKey}`,
      endpoint: floodCfg.endpoint,
      layers: floodCfg.layers,
      styles: floodCfg.styles,
      bbox,
      palette: FLOOD_LEGEND_COLORS,
      maxGradeScale: 6,
      maxPenalty: 20,
      areaFactor: 1.0,
      apiKey,
    }),
  ]);

  return {
    crime,
    flood,
    crimeType: crimeCfg.key,
    analyzedBy: "pixel",
  };
}
