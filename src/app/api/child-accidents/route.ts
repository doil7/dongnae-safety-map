import { NextRequest, NextResponse } from "next/server";
import { calculateDistanceMeters, isValidLatLng } from "@/lib/geo";
import { querySchoolZones } from "@/lib/safety/schoolZoneLoader";
import type { ChildAccidentZone } from "@/types/safety";

const CACHE_TTL_MS = 6 * 60 * 60 * 1000; // 6시간 캐시 (일일 10,000건 쿼터 보호)
const MAX_CACHE_ENTRIES = 200;
const YEARS_TO_TRY = ["2025", "2024", "2023", "2022"];

declare global {
  var __childAccidentCache:
    | Map<string, { expiresAt: number; data: RawZoneResult }>
    | undefined;
}

interface RawZoneResult {
  zones: ChildAccidentZone[];
  usedYear: string | null;
  status: string;
}

function getCache() {
  if (!globalThis.__childAccidentCache) {
    globalThis.__childAccidentCache = new Map();
  }
  return globalThis.__childAccidentCache;
}

function setBoundedCache(key: string, ttlMs: number, data: RawZoneResult) {
  const cache = getCache();
  if (cache.has(key)) cache.delete(key);
  cache.set(key, { expiresAt: Date.now() + ttlMs, data });
  if (cache.size > MAX_CACHE_ENTRIES) {
    const oldestKey = cache.keys().next().value;
    if (oldestKey !== undefined) cache.delete(oldestKey);
  }
}

interface TaaItem {
  afos_fid?: number | string;
  spot_nm?: string;
  la_crd?: number | string;
  lo_crd?: number | string;
  occrrnc_cnt?: number | string;
  caslt_cnt?: number | string;
  dth_dnv_cnt?: number | string;
  se_dnv_cnt?: number | string;
  sl_dnv_cnt?: number | string;
}

async function fetchZoneApi(params: {
  endpoint: string;
  type: "pedestrian" | "schoolzone";
  radiusMeters: number;
  siDo: string;
  guGun: string;
  serviceKeyParam: string;
}): Promise<RawZoneResult> {
  const cacheKey = `${params.type}:${params.siDo}:${params.guGun}`;
  const cached = getCache().get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.data;
  }

  for (const year of YEARS_TO_TRY) {
    const url = `${params.endpoint}?serviceKey=${params.serviceKeyParam}&searchYearCd=${year}&siDo=${params.siDo}&guGun=${params.guGun}&type=json&numOfRows=50&pageNo=1`;
    try {
      const res = await fetch(url, {
        signal: AbortSignal.timeout(7000),
        cache: "no-store",
      });
      if (!res.ok) continue;
      const json = (await res.json()) as {
        resultCode?: string;
        resultMsg?: string;
        items?: { item?: TaaItem[] | TaaItem };
      };
      if (json.resultCode === "03") {
        // NODATA_ERROR -> 직전 연도 폴백
        continue;
      }
      if (json.resultCode && json.resultCode !== "00") {
        const result: RawZoneResult = {
          zones: [],
          usedYear: year,
          status: `오류(${json.resultCode}: ${json.resultMsg ?? "활용신청 확인 필요"})`,
        };
        return result;
      }

      const rawItem = json.items?.item;
      const items = Array.isArray(rawItem) ? rawItem : rawItem ? [rawItem] : [];
      const zones: ChildAccidentZone[] = [];
      for (const it of items) {
        const lat = Number(it.la_crd);
        const lng = Number(it.lo_crd);
        if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
        zones.push({
          id: `${params.type}-${year}-${it.afos_fid ?? zones.length}`,
          type: params.type,
          name: it.spot_nm?.trim() || "사고다발지역",
          lat,
          lng,
          radiusMeters: params.radiusMeters,
          occrrncCnt: Number(it.occrrnc_cnt ?? 0),
          casltCnt: Number(it.caslt_cnt ?? 0),
          dthDnvCnt: Number(it.dth_dnv_cnt ?? 0),
          seDnvCnt: Number(it.se_dnv_cnt ?? 0),
          slDnvCnt: Number(it.sl_dnv_cnt ?? 0),
          year,
        });
      }
      const data: RawZoneResult = { zones, usedYear: year, status: "ok" };
      setBoundedCache(cacheKey, CACHE_TTL_MS, data);
      return data;
    } catch {
      // try next year
    }
  }

  const empty: RawZoneResult = { zones: [], usedYear: null, status: "nodata" };
  setBoundedCache(cacheKey, 60 * 60 * 1000, empty);
  return empty;
}

/**
 * GET /api/child-accidents?lat=37.49794&lng=127.02762&radius=500
 * - 카카오 coord2regioncode의 b_code로 공식 siDo(앞 2자리) / guGun(다음 3자리) 추출
 * - 보행어린이(200m) · 스쿨존(300m) 사고다발지역 + 어린이보호구역 CSV 동시 반환
 */
export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const lat = Number(searchParams.get("lat"));
  const lng = Number(searchParams.get("lng"));
  const rawRadius = Number(searchParams.get("radius") ?? 500);
  const radius = Number.isFinite(rawRadius)
    ? Math.max(100, Math.min(2000, Math.round(rawRadius)))
    : 500;

  if (!isValidLatLng(lat, lng)) {
    return NextResponse.json({ error: "유효한 좌표가 필요합니다." }, { status: 400 });
  }

  const schoolZones = querySchoolZones({ lat, lng }, radius);

  const kakaoKey = process.env.KAKAO_REST_API_KEY?.trim();
  const rawDataKey =
    process.env.DATA_GO_KR_API_KEY?.trim() ||
    process.env.children_api_key?.trim() ||
    process.env.savechildren?.trim() ||
    "";

  if (!kakaoKey || !rawDataKey) {
    return NextResponse.json({
      pedestrian: [],
      schoolzone: [],
      schoolZones: schoolZones.items,
      schoolZoneAvailable: schoolZones.available,
      schoolZoneReason: schoolZones.reason,
      status: {
        pedestrian: "키 미설정",
        schoolzone: "키 미설정",
        pedestrianYear: null,
        schoolzoneYear: null,
      },
    });
  }

  let siDo = "";
  let guGun = "";
  try {
    const kRes = await fetch(
      `https://dapi.kakao.com/v2/local/geo/coord2regioncode.json?x=${lng}&y=${lat}`,
      {
        headers: { Authorization: `KakaoAK ${kakaoKey}` },
        signal: AbortSignal.timeout(4500),
      }
    );
    if (kRes.ok) {
      const kJson = (await kRes.json()) as {
        documents?: Array<{ region_type: string; code?: string }>;
      };
      const bDoc =
        kJson.documents?.find((d) => d.region_type === "B") ??
        kJson.documents?.[0];
      const bCode = String(bDoc?.code ?? "");
      if (bCode.length >= 5) {
        siDo = bCode.slice(0, 2);
        guGun = bCode.slice(2, 5);
      }
    }
  } catch {
    // fall through
  }

  if (!siDo || !guGun) {
    return NextResponse.json({
      pedestrian: [],
      schoolzone: [],
      schoolZones: schoolZones.items,
      schoolZoneAvailable: schoolZones.available,
      schoolZoneReason: schoolZones.reason,
      status: {
        pedestrian: "행정코드 변환 실패",
        schoolzone: "행정코드 변환 실패",
        pedestrianYear: null,
        schoolzoneYear: null,
      },
    });
  }

  const serviceKeyParam = rawDataKey.includes("%")
    ? rawDataKey
    : encodeURIComponent(rawDataKey);

  const guCandidates = [guGun];
  // 부천시(원미·소사·오정구 -> 190) 등 일반구 재분리 지역은 통합시 코드로 자동 폴백
  if (siDo === "41" && ["192", "194", "196"].includes(guGun)) {
    guCandidates.push("190");
  }

  let pedRes: RawZoneResult = { zones: [], usedYear: null, status: "nodata" };
  let szRes: RawZoneResult = { zones: [], usedYear: null, status: "nodata" };

  for (const g of guCandidates) {
    const [pTry, sTry] = await Promise.all([
      pedRes.usedYear
        ? Promise.resolve(pedRes)
        : fetchZoneApi({
            endpoint:
              "https://apis.data.go.kr/B552061/frequentzoneChild/getRestFrequentzoneChild",
            type: "pedestrian",
            radiusMeters: 200,
            siDo,
            guGun: g,
            serviceKeyParam,
          }),
      szRes.usedYear
        ? Promise.resolve(szRes)
        : fetchZoneApi({
            endpoint:
              "https://apis.data.go.kr/B552061/schoolzoneChild/getRestSchoolzoneChild",
            type: "schoolzone",
            radiusMeters: 300,
            siDo,
            guGun: g,
            serviceKeyParam,
          }),
    ]);
    pedRes = pTry;
    szRes = sTry;
    if (pedRes.usedYear && szRes.usedYear) break;
  }

  const inRadius = (z: ChildAccidentZone) =>
    calculateDistanceMeters({ lat, lng }, { lat: z.lat, lng: z.lng }) <=
    radius + z.radiusMeters;

  return NextResponse.json(
    {
      siDo,
      guGun,
      pedestrian: pedRes.zones.filter(inRadius),
      schoolzone: szRes.zones.filter(inRadius),
      schoolZones: schoolZones.items,
      schoolZoneAvailable: schoolZones.available,
      schoolZoneReason: schoolZones.reason,
      status: {
        pedestrian: pedRes.status,
        schoolzone: szRes.status,
        pedestrianYear: pedRes.usedYear,
        schoolzoneYear: szRes.usedYear,
      },
    },
    {
      headers: {
        "Cache-Control": "public, s-maxage=3600, stale-while-revalidate=86400",
      },
    }
  );
}
