import { NextRequest, NextResponse } from "next/server";
import { isValidLatLng } from "@/lib/geo";
import { lookupRegionCrimeStats } from "@/lib/safety/crimeStatsLoader";

interface KakaoRegionDoc {
  region_type: "H" | "B";
  region_1depth_name: string;
  region_2depth_name: string;
  region_3depth_name: string;
}

/**
 * GET /api/region-stats?region1=서울특별시&region2=강남구
 * 또는
 * GET /api/region-stats?lat=37.49794&lng=127.02762
 *
 * 경찰청 시·군·구 연간 범죄 통계(참고용, 총점 공식 미반영)를 반환합니다.
 */
export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  let region1 = searchParams.get("region1")?.trim() || "";
  let region2 = searchParams.get("region2")?.trim() || "";

  if (!region1 || !region2) {
    const lat = Number(searchParams.get("lat"));
    const lng = Number(searchParams.get("lng"));
    if (!isValidLatLng(lat, lng)) {
      return NextResponse.json(
        { error: "region1/region2 또는 유효한 lat/lng 파라미터가 필요합니다." },
        { status: 400 }
      );
    }

    const kakaoKey = process.env.KAKAO_REST_API_KEY?.trim();
    if (!kakaoKey) {
      return NextResponse.json({ stats: null, reason: "KAKAO_REST_API_KEY 미설정" });
    }

    try {
      const res = await fetch(
        `https://dapi.kakao.com/v2/local/geo/coord2regioncode.json?x=${lng}&y=${lat}`,
        {
          headers: { Authorization: `KakaoAK ${kakaoKey}` },
          signal: AbortSignal.timeout(4500),
          next: { revalidate: 3600 },
        }
      );
      if (!res.ok) {
        return NextResponse.json({ stats: null, reason: `Kakao HTTP ${res.status}` });
      }
      const data = (await res.json()) as { documents?: KakaoRegionDoc[] };
      const docs = data.documents ?? [];
      const target =
        docs.find((d) => d.region_type === "H") ??
        docs.find((d) => d.region_type === "B") ??
        docs[0];

      if (!target) {
        return NextResponse.json({ stats: null, reason: "행정구역 조회 결과 없음" });
      }
      region1 = target.region_1depth_name;
      region2 = target.region_2depth_name;
    } catch (err) {
      const message = err instanceof Error ? err.message : "역지오코딩 실패";
      console.error("[RegionStats] 역지오코딩 오류:", message);
      return NextResponse.json({ stats: null, reason: message });
    }
  }

  const stats = lookupRegionCrimeStats(region1, region2);
  if (!stats) {
    return NextResponse.json({
      stats: null,
      region1,
      region2,
      reason: "CSV 헤더 매칭 실패",
    });
  }

  return NextResponse.json(
    {
      region1,
      region2,
      stats,
    },
    {
      headers: {
        "Cache-Control": "public, s-maxage=3600, stale-while-revalidate=86400",
      },
    }
  );
}
