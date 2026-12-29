import { NextRequest, NextResponse } from "next/server";
import { isValidLatLng } from "@/lib/geo";

interface KakaoRegionDoc {
  region_type: "H" | "B"; // H: 행정동, B: 법정동
  address_name: string;
  region_1depth_name: string;
  region_2depth_name: string;
  region_3depth_name: string;
}

/**
 * GET /api/reverse-geocode?lat=37.49794&lng=127.02762
 * 카카오 로컬 coord2regioncode API를 사용해 좌표를 실제 행정동/법정동 이름으로 변환합니다.
 * (주의: 카카오 파라미터는 x=경도(lng), y=위도(lat))
 */
export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const lat = Number(searchParams.get("lat"));
  const lng = Number(searchParams.get("lng"));

  if (!isValidLatLng(lat, lng)) {
    return NextResponse.json(
      { error: "유효한 위도(lat)와 경도(lng)가 필요합니다." },
      { status: 400 }
    );
  }

  const kakaoKey = process.env.KAKAO_REST_API_KEY?.trim();
  if (!kakaoKey) {
    return NextResponse.json({ name: null, address: null, provider: "none" });
  }

  try {
    const url = `https://dapi.kakao.com/v2/local/geo/coord2regioncode.json?x=${lng}&y=${lat}`;
    const response = await fetch(url, {
      headers: { Authorization: `KakaoAK ${kakaoKey}` },
      signal: AbortSignal.timeout(4500),
      next: { revalidate: 3600 },
    });

    if (!response.ok) {
      console.error(`[ReverseGeocode] Kakao HTTP ${response.status}`);
      return NextResponse.json({ name: null, address: null, provider: "error" });
    }

    const data = (await response.json()) as { documents?: KakaoRegionDoc[] };
    const docs = data.documents ?? [];
    const target =
      docs.find((d) => d.region_type === "H") ??
      docs.find((d) => d.region_type === "B") ??
      docs[0];

    if (!target) {
      return NextResponse.json({ name: null, address: null, provider: "kakao" });
    }

    const shortName =
      target.region_3depth_name?.trim() ||
      target.region_2depth_name?.trim() ||
      target.address_name?.trim();

    return NextResponse.json({
      name: shortName,
      address: target.address_name,
      regionType: target.region_type,
      provider: "kakao",
    });
  } catch (error) {
    console.error("[ReverseGeocode] error:", error);
    return NextResponse.json({ name: null, address: null, provider: "error" });
  }
}
