import { NextRequest, NextResponse } from "next/server";
import { buildBoundingBox, calculateDistanceMeters, isValidLatLng } from "@/lib/geo";
import type { ChildShelter } from "@/types/safety";

/**
 * GET /api/child-shelters?lat=37.49794&lng=127.02762&radius=500
 * - 경찰청 safe182 아동안전지킴이집 API 프록시
 * - SAFE182_ESNTL_ID / SAFE182_AUTH_KEY 미설정 시 에러 없이 { available: false } 반환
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

  const esntlId = process.env.SAFE182_ESNTL_ID?.trim();
  const authKey = process.env.SAFE182_AUTH_KEY?.trim();

  if (!esntlId || !authKey) {
    return NextResponse.json({
      available: false,
      reason: "SAFE182 키 미설정",
      shelters: [] as ChildShelter[],
    });
  }

  const bbox = buildBoundingBox({ lat, lng }, radius);

  try {
    const body = new URLSearchParams({
      esntlId,
      authKey,
      pageIndex: "1",
      pageUnit: "100",
      clArray: "09", // 아동안전지킴이집
      xmlUseYN: "N",
      minX: String(bbox.minLng),
      minY: String(bbox.minLat),
      maxX: String(bbox.maxLng),
      maxY: String(bbox.maxLat),
    });

    const res = await fetch("https://www.safe182.go.kr/api/lcm/safeMap.do", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: body.toString(),
      signal: AbortSignal.timeout(7000),
      cache: "no-store",
    });

    if (!res.ok) {
      return NextResponse.json({
        available: false,
        reason: `SAFE182 HTTP ${res.status}`,
        shelters: [],
      });
    }

    const json = (await res.json()) as {
      result?: string;
      list?: Array<{
        bsshNm?: string;
        adres?: string;
        etcAdres?: string;
        telno?: string;
        lcinfoLa?: string | number;
        lcinfoLo?: string | number;
        clNm?: string;
      }>;
    };

    const raw = Array.isArray(json.list) ? json.list : [];
    const shelters: ChildShelter[] = [];
    for (let i = 0; i < raw.length; i++) {
      const it = raw[i];
      const sLat = Number(it.lcinfoLa);
      const sLng = Number(it.lcinfoLo);
      if (!Number.isFinite(sLat) || !Number.isFinite(sLng)) continue;
      // 서버 측 정밀 반경 필터링 (maxX/maxY 오타 대비)
      if (
        calculateDistanceMeters({ lat, lng }, { lat: sLat, lng: sLng }) > radius
      ) {
        continue;
      }
      shelters.push({
        id: `shelter-${i}-${sLat.toFixed(5)}`,
        name: it.bsshNm?.trim() || "아동안전지킴이집",
        address: [it.adres, it.etcAdres].filter(Boolean).join(" ").trim(),
        tel: it.telno?.trim() || "",
        lat: sLat,
        lng: sLng,
        typeName: it.clNm?.trim() || "아동안전지킴이집",
      });
    }

    return NextResponse.json({
      available: true,
      shelters,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "SAFE182 요청 실패";
    return NextResponse.json({
      available: false,
      reason: msg,
      shelters: [],
    });
  }
}
