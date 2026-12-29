import { calculateDistanceMeters } from "@/lib/geo";
import {
  CRIME_SUBTYPE_WMS_CONFIG,
  SAFEMAP_WMS_LAYERS,
} from "@/lib/safety/wmsConfig";
import type {
  LatLng,
  SafemapDebugEntry,
  SafetyCategory,
  SafetyFeature,
} from "@/types/safety";

export { CRIME_SUBTYPE_WMS_CONFIG, SAFEMAP_WMS_LAYERS };

/**
 * REST/JSON 기반 포인트 데이터 엔드포인트
 * - `IF_0032`: 안전비상벨 (전국 77,916건, bbox 서버 필터 미지원 — 페이지네이션 응답 후 반경 필터링)
 * - 범죄주의구간 / 여성밤길치안안전 / 침수흔적도는 WMS 이미지 레이어로만 제공합니다.
 */
const SAFEMAP_POINT_ENDPOINTS: Partial<Record<SafetyCategory, string>> = {
  emergencyBell: "https://www.safemap.go.kr/openapi2/IF_0032",
};

interface OpenApiResponseItem {
  id?: string | number;
  objt_id?: string | number;
  lat?: number | string;
  lng?: number | string;
  lon?: number | string;
  LAT?: number | string;
  LON?: number | string;
  y?: number | string;
  x?: number | string;
  Y?: number | string;
  X?: number | string;
  WGS84_Y?: number | string;
  WGS84_X?: number | string;
  title?: string;
  OBJT_NM?: string;
  INSTL_PLC_NM?: string;
  fclty_ty?: string;
  mng_inst?: string;
  ins_type?: string;
  addition?: string;
  ADDR?: string;
  rn_adres?: string;
  ins_detail?: string;
  RN_ADRES?: string;
  LNM_ADRES?: string;
  severity?: number;
}

interface SafemapResponsePayload {
  header?: {
    resultCode?: string;
    resultMsg?: string;
    errorMsg?: string;
  };
  body?: {
    totalCount?: number;
    numOfRows?: number;
    pageNo?: number;
    items?:
      | OpenApiResponseItem[]
      | { item?: OpenApiResponseItem[] | OpenApiResponseItem };
  };
  items?: OpenApiResponseItem[];
}

/** EPSG:3857 (Web Mercator) 좌표를 WGS84 위경도로 변환 */
function epsg3857ToWgs84(x: number, y: number): LatLng {
  const lng = (x / 20037508.34) * 180;
  let lat = (y / 20037508.34) * 180;
  lat =
    (180 / Math.PI) *
    (2 * Math.atan(Math.exp((lat * Math.PI) / 180)) - Math.PI / 2);
  return { lat, lng };
}

/** OpenAPI 응답(JSON 또는 텍스트)에서 생활안전지도 오류 필드를 안전하게 추출 */
export function parseSafemapErrorPayload(rawText: string): {
  resultCode?: string;
  resultMsg?: string;
  errorMsg?: string;
} {
  try {
    const parsed = JSON.parse(rawText) as SafemapResponsePayload;
    return {
      resultCode: parsed?.header?.resultCode,
      resultMsg: parsed?.header?.resultMsg,
      errorMsg: parsed?.header?.errorMsg,
    };
  } catch {
    return {};
  }
}

/** 응답 body.items.item (또는 배열)에서 아이템 배열을 안전하게 추출 */
function extractItems(parsed: SafemapResponsePayload): OpenApiResponseItem[] {
  const items = parsed?.body?.items;
  if (Array.isArray(items)) return items;
  if (items && typeof items === "object" && "item" in items) {
    const inner = items.item;
    if (Array.isArray(inner)) return inner;
    if (inner && typeof inner === "object") return [inner];
  }
  if (Array.isArray(parsed?.items)) return parsed.items;
  return [];
}

/**
 * OpenAPI 환경변수 확인 후 실시간 생활안전지도 포인트 데이터를 조회합니다.
 * - `IF_0032`(안전비상벨)은 bbox 서버 필터를 지원하지 않으므로,
 *   응답 스키마(`body.items.item`, `lat`/`lon` 및 EPSG:3857 `x`/`y` 변환)를 정확히 파싱해
 *   반경 내 지점을 추출하고, 결과 0건 시 원인을 debugInfo에 명확히 기록합니다.
 */
export async function fetchLiveSafemapFeatures(
  center: LatLng,
  radiusMeters: number
): Promise<{
  features: SafetyFeature[] | null;
  fallbackReason?: string;
  debugInfo?: SafemapDebugEntry[];
}> {
  const apiKey = process.env.SAFEMAP_API_KEY?.trim();
  if (!apiKey) {
    const message =
      "SAFEMAP_API_KEY가 설정되지 않아 수도권 샘플 Mock 데이터를 사용합니다.";
    return {
      features: null,
      fallbackReason: message,
      debugInfo: [
        {
          target: "env",
          endpoint: "local:.env.local",
          message,
        },
      ],
    };
  }

  const debugInfo: SafemapDebugEntry[] = [];
  const collected: SafetyFeature[] = [];
  const targets = Object.entries(SAFEMAP_POINT_ENDPOINTS) as Array<
    [SafetyCategory, string]
  >;

  await Promise.all(
    targets.map(async ([category, endpoint]) => {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 6000);

      try {
        const params = new URLSearchParams({
          serviceKey: apiKey,
          returnType: "json",
          numOfRows: "1000",
          pageNo: "1",
        });

        const response = await fetch(`${endpoint}?${params.toString()}`, {
          signal: controller.signal,
          cache: "no-store",
        });

        const rawText = await response.text();
        const errFields = parseSafemapErrorPayload(rawText);

        if (!response.ok) {
          const detail = [
            `HTTP ${response.status}`,
            errFields.resultCode && `code=${errFields.resultCode}`,
            errFields.resultMsg,
            errFields.errorMsg,
          ]
            .filter(Boolean)
            .join(" / ");

          const entry: SafemapDebugEntry = {
            target: category,
            endpoint,
            status: response.status,
            ...errFields,
            message: detail || `HTTP ${response.status} 오류`,
          };
          debugInfo.push(entry);
          console.error(`[SafeMap REST] ${category} 호출 실패:`, entry);
          return;
        }

        if (errFields.resultCode && errFields.resultCode !== "00") {
          const detail = [
            `code=${errFields.resultCode}`,
            errFields.resultMsg,
            errFields.errorMsg,
          ]
            .filter(Boolean)
            .join(" / ");
          const entry: SafemapDebugEntry = {
            target: category,
            endpoint,
            status: response.status,
            ...errFields,
            message: detail,
          };
          debugInfo.push(entry);
          console.error(`[SafeMap REST] ${category} API 오류:`, entry);
          return;
        }

        let parsed: SafemapResponsePayload;
        try {
          parsed = JSON.parse(rawText) as SafemapResponsePayload;
        } catch {
          const entry: SafemapDebugEntry = {
            target: category,
            endpoint,
            status: response.status,
            message: "JSON 파싱 실패 (XML/HTML 응답 가능성)",
          };
          debugInfo.push(entry);
          console.error(
            `[SafeMap REST] ${category} JSON 파싱 실패:`,
            rawText.slice(0, 200)
          );
          return;
        }

        const rawItems = extractItems(parsed);
        const totalCount = parsed?.body?.totalCount ?? rawItems.length;
        const normalized = normalizeItems(
          category,
          rawItems,
          center,
          radiusMeters
        );
        collected.push(...normalized);

        if (normalized.length === 0) {
          const msg = `HTTP 200 (전체 ${totalCount.toLocaleString()}건 중 ${rawItems.length.toLocaleString()}건 스캔) — IF_0032는 서버측 반경/bbox 필터를 미지원하여 현재 위치 반경 ${radiusMeters}m 내 데이터가 0건입니다.`;
          debugInfo.push({
            target: category,
            endpoint,
            status: response.status,
            resultCode: errFields.resultCode,
            resultMsg: errFields.resultMsg,
            message: msg,
          });
          console.warn(`[SafeMap REST] ${category}:`, msg);
        }
      } catch (error) {
        const message =
          error instanceof Error ? error.message : "알 수 없는 네트워크 오류";
        const entry: SafemapDebugEntry = {
          target: category,
          endpoint,
          message,
        };
        debugInfo.push(entry);
        console.error(`[SafeMap REST] ${category} 예외:`, error);
      } finally {
        clearTimeout(timeoutId);
      }
    })
  );

  if (collected.length === 0) {
    const firstError = debugInfo[0];
    const reasonDetail = firstError
      ? firstError.message
      : "응답 데이터가 비어 있습니다.";

    return {
      features: null,
      fallbackReason: `포인트 OpenAPI 폴백(${reasonDetail}) — 지도의 범죄주의구간·침수흔적도 WMS는 실시간 데이터로 표시됩니다.`,
      debugInfo,
    };
  }

  return { features: collected, debugInfo };
}

/** OpenAPI 원본 아이템을 앱 공통 SafetyFeature 스키마로 정규화 */
function normalizeItems(
  category: SafetyCategory,
  items: OpenApiResponseItem[],
  center: LatLng,
  radiusMeters: number
): SafetyFeature[] {
  const normalized: SafetyFeature[] = [];

  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    let lat = Number(item.lat ?? item.LAT ?? item.WGS84_Y);
    let lng = Number(item.lon ?? item.lng ?? item.LON ?? item.WGS84_X);

    // WGS84 좌표가 없고 EPSG:3857(x, y)만 있는 경우 변환
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
      const mx = Number(item.x ?? item.X);
      const my = Number(item.y ?? item.Y);
      if (Number.isFinite(mx) && Number.isFinite(my)) {
        if (Math.abs(mx) > 180 || Math.abs(my) > 90) {
          const wgs = epsg3857ToWgs84(mx, my);
          lat = wgs.lat;
          lng = wgs.lng;
        } else {
          lat = my;
          lng = mx;
        }
      }
    }

    if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;

    const distance = calculateDistanceMeters(center, { lat, lng });
    if (distance > radiusMeters) continue;

    const addr =
      item.rn_adres && item.rn_adres !== "-"
        ? item.rn_adres
        : item.ins_detail && item.ins_detail !== "-"
          ? item.ins_detail
          : item.ADDR ?? item.RN_ADRES ?? item.LNM_ADRES;

    const title =
      item.title ??
      item.OBJT_NM ??
      item.INSTL_PLC_NM ??
      (item.fclty_ty
        ? `${item.fclty_ty}${item.ins_type ? ` (${item.ins_type})` : ""}`
        : category === "emergencyBell"
          ? "안전비상벨"
          : category);

    const descParts = [
      addr,
      item.mng_inst ? `관리: ${item.mng_inst}` : undefined,
      item.addition && item.addition !== "-"
        ? `연계: ${item.addition}`
        : undefined,
    ].filter(Boolean);

    normalized.push({
      id: `live-${category}-${item.objt_id ?? item.id ?? i}`,
      category,
      lat,
      lng,
      title,
      description:
        descParts.length > 0
          ? descParts.join(" · ")
          : "행정안전부 생활안전지도 OpenAPI 연동 데이터",
      distanceMeters: Math.round(distance),
      source: "live",
    });
  }

  return normalized;
}
