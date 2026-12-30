import { NextRequest, NextResponse } from "next/server";
import { SEOUL_PRESET_AREAS } from "@/lib/safety/mockData";
import type { GeocodeResult } from "@/types/safety";

interface NominatimItem {
  display_name: string;
  name?: string;
  lat: string;
  lon: string;
}

interface KakaoKeywordDoc {
  place_name: string;
  address_name: string;
  road_address_name?: string;
  x: string; // lng
  y: string; // lat
}

interface KakaoAddressDoc {
  address_name: string;
  road_address?: {
    address_name: string;
    building_name?: string;
  } | null;
  x: string; // lng
  y: string; // lat
}

/**
 * 카카오 로컬 키워드 + 주소 검색 API 병렬 호출
 */
async function searchKakaoLocal(
  query: string,
  apiKey: string
): Promise<GeocodeResult[]> {
  const headers = { Authorization: `KakaoAK ${apiKey}` };
  const encoded = encodeURIComponent(query);

  const [keywordRes, addressRes] = await Promise.allSettled([
    fetch(
      `https://dapi.kakao.com/v2/local/search/keyword.json?query=${encoded}&size=5`,
      { headers, signal: AbortSignal.timeout(4500) }
    ),
    fetch(
      `https://dapi.kakao.com/v2/local/search/address.json?query=${encoded}&size=5`,
      { headers, signal: AbortSignal.timeout(4500) }
    ),
  ]);

  const results: GeocodeResult[] = [];

  if (keywordRes.status === "fulfilled") {
    if (keywordRes.value.ok) {
      const data = (await keywordRes.value.json()) as {
        documents?: KakaoKeywordDoc[];
      };
      for (const doc of data.documents ?? []) {
        const lat = Number(doc.y);
        const lng = Number(doc.x);
        if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
        results.push({
          name: doc.place_name.trim(),
          address: doc.road_address_name?.trim() || doc.address_name.trim(),
          lat,
          lng,
          source: "kakao",
        });
      }
    } else {
      console.error(
        `[Geocode/Kakao] keyword API failed: HTTP ${keywordRes.value.status}`
      );
    }
  } else {
    console.error("[Geocode/Kakao] keyword API error:", keywordRes.reason);
  }

  if (addressRes.status === "fulfilled") {
    if (addressRes.value.ok) {
      const data = (await addressRes.value.json()) as {
        documents?: KakaoAddressDoc[];
      };
      for (const doc of data.documents ?? []) {
        const lat = Number(doc.y);
        const lng = Number(doc.x);
        if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
        const shortName =
          doc.road_address?.building_name?.trim() ||
          doc.address_name.trim().split(" ").slice(-2).join(" ");
        results.push({
          name: shortName || doc.address_name.trim(),
          address: doc.road_address?.address_name || doc.address_name.trim(),
          lat,
          lng,
          source: "kakao",
        });
      }
    } else {
      console.error(
        `[Geocode/Kakao] address API failed: HTTP ${addressRes.value.status}`
      );
    }
  } else {
    console.error("[Geocode/Kakao] address API error:", addressRes.reason);
  }

  return results;
}

/**
 * OpenStreetMap Nominatim 지오코딩 조회 (한국 지역 우선 폴백)
 */
async function searchNominatim(
  query: string,
  lang: string = "ko"
): Promise<GeocodeResult[]> {
  const acceptLang =
    lang === "zh" ? "zh-CN,zh;q=0.9,en;q=0.5" : lang === "en" || lang === "ja" ? lang : "ko";
  const params = new URLSearchParams({
    q: query,
    format: "json",
    limit: "5",
    countrycodes: "kr",
  });

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 5000);

  try {
    const response = await fetch(
      `https://nominatim.openstreetmap.org/search?${params.toString()}`,
      {
        signal: controller.signal,
        headers: {
          "User-Agent": "dongnae-safety-map/1.0",
          "Accept-Language": acceptLang,
        },
        next: { revalidate: 3600 },
      }
    );

    if (!response.ok) {
      console.error(`[Geocode/Nominatim] HTTP ${response.status}`);
      return [];
    }

    const items = (await response.json()) as NominatimItem[];
    return items.map((item) => {
      const shortName =
        item.name?.trim() || item.display_name.split(",")[0].trim();
      return {
        name: shortName,
        address: item.display_name,
        lat: Number(item.lat),
        lng: Number(item.lon),
        source: "nominatim",
      };
    });
  } catch (error) {
    console.error("[Geocode/Nominatim] error:", error);
    return [];
  } finally {
    clearTimeout(timeoutId);
  }
}

/**
 * GET /api/geocode?q=강남역
 * 1) `.env.local`에 KAKAO_REST_API_KEY가 있으면 카카오 로컬 키워드/주소 검색 API를 우선 사용
 * 2) 키가 없거나 결과가 없을 때 기존 OpenStreetMap Nominatim으로 폴백
 * 3) 수도권 프리셋 지역을 중복 없이 병합
 */
export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const rawQuery = searchParams.get("q") ?? "";
  // 제어문자 제거 및 최대 100자 제한
  const query = rawQuery.replace(/[\x00-\x1F\x7F]/g, "").trim().slice(0, 100);
  const langParam = searchParams.get("lang")?.trim().toLowerCase() || "ko";
  const lang =
    langParam === "en" || langParam === "ja" || langParam === "zh"
      ? langParam
      : "ko";

  if (!query) {
    return NextResponse.json({ results: [] as GeocodeResult[], provider: "none" });
  }

  const hasHangul = /[\uAC00-\uD7A3\u1100-\u11FF\u3130-\u318F]/.test(query);
  const hasNonHangul = /[^\uAC00-\uD7A3\u1100-\u11FF\u3130-\u318F\s0-9.,-]/.test(
    query
  );
  const preferNominatim = !hasHangul && hasNonHangul;

  const normalizedQuery = query.toLowerCase();
  const kakaoKey = process.env.KAKAO_REST_API_KEY?.trim();

  // 수도권 프리셋 매칭
  const presetMatches: GeocodeResult[] = SEOUL_PRESET_AREAS.filter(
    (area) =>
      area.name.toLowerCase().includes(normalizedQuery) ||
      area.address.toLowerCase().includes(normalizedQuery) ||
      area.profile.tag.toLowerCase().includes(normalizedQuery)
  ).map(({ name, address, lat, lng, source }) => ({
    name,
    address,
    lat,
    lng,
    source,
  }));

  let primaryMatches: GeocodeResult[] = [];
  let provider: "kakao" | "nominatim" | "preset" = "preset";

  if (preferNominatim) {
    // 영문/일본어/중국어 등 비한글 검색어는 Nominatim을 우선 조회
    primaryMatches = await searchNominatim(query, lang);
    if (primaryMatches.length > 0) {
      provider = "nominatim";
    } else if (kakaoKey) {
      primaryMatches = await searchKakaoLocal(query, kakaoKey);
      if (primaryMatches.length > 0) provider = "kakao";
    }
  } else {
    if (kakaoKey) {
      primaryMatches = await searchKakaoLocal(query, kakaoKey);
      if (primaryMatches.length > 0) {
        provider = "kakao";
      }
    }
    if (primaryMatches.length === 0) {
      primaryMatches = await searchNominatim(query, lang);
      if (primaryMatches.length > 0) {
        provider = "nominatim";
      }
    }
  }

  // 중복 좌표 제거 후 병합 (카카오/실시간 결과 우선)
  const merged: GeocodeResult[] = [];
  const pushUnique = (item: GeocodeResult) => {
    const isDuplicate = merged.some(
      (existing) =>
        Math.abs(existing.lat - item.lat) < 0.0015 &&
        Math.abs(existing.lng - item.lng) < 0.0015
    );
    if (!isDuplicate) merged.push(item);
  };

  for (const item of primaryMatches) pushUnique(item);
  for (const item of presetMatches) pushUnique(item);

  return NextResponse.json({
    provider,
    results: merged.slice(0, 6),
  });
}
