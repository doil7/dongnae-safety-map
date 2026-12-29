import { NextRequest, NextResponse } from "next/server";
import { isValidLatLng } from "@/lib/geo";
import { fetchWalkingCandidates } from "@/lib/routeProvider";
import { analyzeRouteCandidates } from "@/lib/routeSafetyAnalyzer";

/**
 * GET /api/safe-route?oLat=37.46494&oLng=126.67992&dLat=37.45040&dLng=126.67010&oName=주안역&dName=주안3동
 */
export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const oLat = Number(searchParams.get("oLat"));
  const oLng = Number(searchParams.get("oLng"));
  const dLat = Number(searchParams.get("dLat"));
  const dLng = Number(searchParams.get("dLng"));
  const oName = searchParams.get("oName")?.trim() || "출발지";
  const dName = searchParams.get("dName")?.trim() || "도착지";

  if (!isValidLatLng(oLat, oLng) || !isValidLatLng(dLat, dLng)) {
    return NextResponse.json(
      { error: "유효한 출발지(oLat/oLng)와 도착지(dLat/dLng) 좌표가 필요합니다." },
      { status: 400 }
    );
  }

  try {
    const candidates = await fetchWalkingCandidates(
      { lat: oLat, lng: oLng },
      { lat: dLat, lng: dLng }
    );
    const result = await analyzeRouteCandidates(
      { name: oName, lat: oLat, lng: oLng },
      { name: dName, lat: dLat, lng: dLng },
      candidates
    );
    return NextResponse.json(result, {
      headers: {
        "Cache-Control": "public, s-maxage=3600, stale-while-revalidate=86400",
      },
    });
  } catch (error) {
    const statusCode =
      (error as { statusCode?: number })?.statusCode ?? 502;
    const message =
      error instanceof Error ? error.message : "안전 경로 분석 중 오류가 발생했습니다.";
    console.error("[/api/safe-route] 오류:", message);
    return NextResponse.json({ error: message }, { status: statusCode });
  }
}
