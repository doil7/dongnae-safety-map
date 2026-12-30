import { NextRequest, NextResponse } from "next/server";
import { isValidLatLng } from "@/lib/geo";

export interface SafePlaceItem {
  id: string;
  kind: "police" | "convenience";
  name: string;
  address: string;
  phone: string;
  lat: number;
  lng: number;
  distanceMeters: number;
}

interface KakaoPlaceDoc {
  id: string;
  place_name: string;
  address_name: string;
  road_address_name?: string;
  phone?: string;
  x: string; // lng
  y: string; // lat
  distance?: string;
}

const POLICE_KEYWORDS = ["지구대", "파출소", "치안센터", "경찰서"] as const;

async function fetchKakaoKeyword(
  keyword: string,
  lat: number,
  lng: number,
  radius: number,
  apiKey: string
): Promise<KakaoPlaceDoc[]> {
  const qs = new URLSearchParams({
    query: keyword,
    x: String(lng),
    y: String(lat),
    radius: String(radius),
    size: "10",
    sort: "distance",
  });
  const res = await fetch(
    `https://dapi.kakao.com/v2/local/search/keyword.json?${qs.toString()}`,
    {
      headers: { Authorization: `KakaoAK ${apiKey}` },
      signal: AbortSignal.timeout(5000),
    }
  );
  if (!res.ok) return [];
  const json = (await res.json()) as { documents?: KakaoPlaceDoc[] };
  return Array.isArray(json.documents) ? json.documents : [];
}

async function fetchKakaoConvenienceStores(
  lat: number,
  lng: number,
  radius: number,
  apiKey: string
): Promise<KakaoPlaceDoc[]> {
  const qs = new URLSearchParams({
    category_group_code: "CS2",
    x: String(lng),
    y: String(lat),
    radius: String(radius),
    size: "15",
    sort: "distance",
  });
  const res = await fetch(
    `https://dapi.kakao.com/v2/local/search/category.json?${qs.toString()}`,
    {
      headers: { Authorization: `KakaoAK ${apiKey}` },
      signal: AbortSignal.timeout(5000),
    }
  );
  if (!res.ok) return [];
  const json = (await res.json()) as { documents?: KakaoPlaceDoc[] };
  return Array.isArray(json.documents) ? json.documents : [];
}

function toSafePlace(
  doc: KakaoPlaceDoc,
  kind: "police" | "convenience"
): SafePlaceItem | null {
  const pLat = Number(doc.y);
  const pLng = Number(doc.x);
  if (!Number.isFinite(pLat) || !Number.isFinite(pLng)) return null;
  return {
    id: doc.id,
    kind,
    name: doc.place_name?.trim() || (kind === "police" ? "치안 거점" : "편의점"),
    address: doc.road_address_name?.trim() || doc.address_name?.trim() || "",
    phone: doc.phone?.trim() || "",
    lat: pLat,
    lng: pLng,
    distanceMeters: Math.round(Number(doc.distance ?? 0)),
  };
}

/**
 * GET /api/safe-places?lat=37.49794&lng=127.02762&radius=500&kind=all|police|convenience
 * 반경 내 지구대·파출소·치안센터·경찰서 및 편의점(CS2, 상위 15곳) 참고 레이어 조회 (점수 미반영)
 */
export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const lat = Number(searchParams.get("lat"));
  const lng = Number(searchParams.get("lng"));
  const rawRadius = Number(searchParams.get("radius") ?? 500);
  const kind = searchParams.get("kind") ?? "all";

  if (!isValidLatLng(lat, lng)) {
    return NextResponse.json(
      { error: "유효한 위도(lat)와 경도(lng)가 필요합니다." },
      { status: 400 }
    );
  }

  const radius = Number.isFinite(rawRadius)
    ? Math.max(100, Math.min(2000, Math.round(rawRadius)))
    : 500;

  const kakaoKey = process.env.KAKAO_REST_API_KEY?.trim();
  if (!kakaoKey) {
    return NextResponse.json({
      available: false,
      reason: "KAKAO_REST_API_KEY 미설정",
      police: [] as SafePlaceItem[],
      convenience: [] as SafePlaceItem[],
    });
  }

  try {
    const needPolice = kind === "all" || kind === "police";
    const needConvenience = kind === "all" || kind === "convenience";

    const [policeGroups, csDocs] = await Promise.all([
      needPolice
        ? Promise.all(
            POLICE_KEYWORDS.map((kw) =>
              fetchKakaoKeyword(kw, lat, lng, radius, kakaoKey)
            )
          )
        : Promise.resolve([]),
      needConvenience
        ? fetchKakaoConvenienceStores(lat, lng, radius, kakaoKey)
        : Promise.resolve([]),
    ]);

    const policeMap = new Map<string, SafePlaceItem>();
    for (const group of policeGroups) {
      for (const doc of group) {
        if (!doc.id || policeMap.has(doc.id)) continue;
        const item = toSafePlace(doc, "police");
        if (item) policeMap.set(doc.id, item);
      }
    }
    const police = Array.from(policeMap.values()).sort(
      (a, b) => a.distanceMeters - b.distanceMeters
    );

    const convenience = csDocs
      .map((doc) => toSafePlace(doc, "convenience"))
      .filter((it): it is SafePlaceItem => it !== null)
      .slice(0, 15);

    return NextResponse.json(
      {
        available: true,
        police,
        convenience,
      },
      {
        headers: {
          "Cache-Control": "public, s-maxage=3600, stale-while-revalidate=86400",
        },
      }
    );
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "안심 거점 조회 중 오류가 발생했습니다.";
    console.error("[/api/safe-places] 오류:", message);
    return NextResponse.json(
      { available: false, reason: message, police: [], convenience: [] },
      { status: 502 }
    );
  }
}
