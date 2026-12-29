import { NextRequest, NextResponse } from "next/server";

type ProxyLayerKey = "base" | "gray" | "midnight" | "satellite" | "hybrid";

const VWORLD_LAYER_MAP: Record<
  ProxyLayerKey,
  { vworldLayer: string; ext: "png" | "jpeg" }
> = {
  base: { vworldLayer: "Base", ext: "png" },
  // VWorld WMTS 1.0.0에서 구 `gray` 레이어는 ExceptionReport를 반환하므로 동일 계열 `white`(백지도/회색톤)로 매핑
  gray: { vworldLayer: "white", ext: "png" },
  midnight: { vworldLayer: "midnight", ext: "png" },
  satellite: { vworldLayer: "Satellite", ext: "jpeg" },
  hybrid: { vworldLayer: "Hybrid", ext: "png" },
};

const MAX_CACHE_ENTRIES = 600;

interface CachedTile {
  buffer: ArrayBuffer;
  contentType: string;
}

declare global {
  var __vworldTileLru: Map<string, CachedTile> | undefined;
}

function getLruCache(): Map<string, CachedTile> {
  if (!globalThis.__vworldTileLru) {
    globalThis.__vworldTileLru = new Map();
  }
  return globalThis.__vworldTileLru;
}

function cacheGet(key: string): CachedTile | undefined {
  const cache = getLruCache();
  const hit = cache.get(key);
  if (!hit) return undefined;
  // LRU 갱신 (최신 사용 항목을 맨 뒤로 이동)
  cache.delete(key);
  cache.set(key, hit);
  return hit;
}

function cacheSet(key: string, value: CachedTile): void {
  const cache = getLruCache();
  if (cache.has(key)) cache.delete(key);
  cache.set(key, value);
  if (cache.size > MAX_CACHE_ENTRIES) {
    const oldestKey = cache.keys().next().value;
    if (oldestKey !== undefined) cache.delete(oldestKey);
  }
}

/**
 * GET /api/vworld-tile?check=1
 * - 브라우저에 VWORLD_API_KEY를 노출하지 않고 설정 여부만 반환합니다.
 *
 * GET /api/vworld-tile?layer=base&z=15&x=27947&y=12687
 * - 국토교통부 브이월드 WMTS 1.0.0 타일을 서버 메모리 LRU 캐시(600개)와 함께 프록시합니다.
 */
export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const apiKey = process.env.VWORLD_API_KEY?.trim();

  if (searchParams.get("check") === "1") {
    return NextResponse.json({
      available: Boolean(apiKey),
      layers: Object.keys(VWORLD_LAYER_MAP),
    });
  }

  if (!apiKey) {
    return NextResponse.json(
      { error: "VWORLD_API_KEY가 .env.local에 설정되지 않았습니다." },
      { status: 500 }
    );
  }

  const layerParam = (searchParams.get("layer") ?? "base") as ProxyLayerKey;
  const z = searchParams.get("z");
  const x = searchParams.get("x");
  const y = searchParams.get("y");

  if (
    !(layerParam in VWORLD_LAYER_MAP) ||
    !z ||
    !x ||
    !y ||
    !/^\d+$/.test(z) ||
    !/^\d+$/.test(x) ||
    !/^\d+$/.test(y)
  ) {
    return NextResponse.json(
      { error: "유효한 layer, z, x, y 파라미터가 필요합니다." },
      { status: 400 }
    );
  }

  const cacheKey = `${layerParam}:${z}:${x}:${y}`;
  const cached = cacheGet(cacheKey);
  if (cached) {
    return new NextResponse(cached.buffer, {
      status: 200,
      headers: {
        "Content-Type": cached.contentType,
        "Cache-Control": "public, max-age=604800, immutable",
        "X-Tile-Cache": "HIT",
      },
    });
  }

  const { vworldLayer, ext } = VWORLD_LAYER_MAP[layerParam];
  const upstreamUrl = `https://api.vworld.kr/req/wmts/1.0.0/${encodeURIComponent(
    apiKey
  )}/${vworldLayer}/${z}/${y}/${x}.${ext}`;

  try {
    const response = await fetch(upstreamUrl, {
      signal: AbortSignal.timeout(7000),
      cache: "no-store",
    });

    const contentType = response.headers.get("content-type") || "";
    if (response.ok && contentType.startsWith("image/")) {
      const buffer = await response.arrayBuffer();
      cacheSet(cacheKey, { buffer, contentType });
      return new NextResponse(buffer, {
        status: 200,
        headers: {
          "Content-Type": contentType,
          "Cache-Control": "public, max-age=604800, immutable",
          "X-Tile-Cache": "MISS",
        },
      });
    }

    const rawText = await response.text();
    console.error(
      `[VWorld Tile] ${layerParam}(${vworldLayer}) 실패: HTTP ${response.status} ${contentType}`,
      rawText.slice(0, 200)
    );
    return NextResponse.json(
      {
        error: "브이월드 타일 응답 오류",
        layer: layerParam,
        upstreamStatus: response.status,
      },
      { status: response.ok ? 502 : response.status }
    );
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "브이월드 프록시 네트워크 오류";
    console.error(`[VWorld Tile] ${layerParam} 예외:`, message);
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
