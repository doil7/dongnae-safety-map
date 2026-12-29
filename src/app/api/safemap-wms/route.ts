import { NextRequest, NextResponse } from "next/server";
import { parseSafemapErrorPayload } from "@/lib/safety/safemapClient";
import {
  CRIME_STATS_WMS_CONFIG,
  CRIME_SUBTYPE_WMS_CONFIG,
  SAFEMAP_WMS_LAYERS,
} from "@/lib/safety/wmsConfig";
import type {
  CrimeStatsSubtypeKey,
  CrimeSubtypeKey,
  WmsLayerKey,
} from "@/types/safety";

const MAX_CACHE_ENTRIES = 300;
const CACHE_TTL_MS = 30 * 60 * 1000; // 30분

interface CachedWmsTile {
  buffer: ArrayBuffer;
  contentType: string;
  expiresAt: number;
}

declare global {
  var __safemapWmsLru: Map<string, CachedWmsTile> | undefined;
}

function getWmsCache(): Map<string, CachedWmsTile> {
  if (!globalThis.__safemapWmsLru) {
    globalThis.__safemapWmsLru = new Map();
  }
  return globalThis.__safemapWmsLru;
}

function wmsCacheGet(key: string): CachedWmsTile | undefined {
  const cache = getWmsCache();
  const hit = cache.get(key);
  if (!hit) return undefined;
  if (hit.expiresAt < Date.now()) {
    cache.delete(key);
    return undefined;
  }
  cache.delete(key);
  cache.set(key, hit);
  return hit;
}

function wmsCacheSet(key: string, value: CachedWmsTile): void {
  const cache = getWmsCache();
  if (cache.has(key)) cache.delete(key);
  cache.set(key, value);
  if (cache.size > MAX_CACHE_ENTRIES) {
    const oldestKey = cache.keys().next().value;
    if (oldestKey !== undefined) cache.delete(oldestKey);
  }
}

/**
 * GET /api/safemap-wms?layerKey=crimeTotal&crimeType=all&service=WMS&request=GetMap&...
 *
 * 브라우저에 SAFEMAP_API_KEY를 노출하지 않고,
 * 생활안전지도 WMS 이미지 타일을 서버 메모리 LRU 캐시(30분, 최대 300개)와 함께 프록시합니다.
 */
export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const layerKey = searchParams.get("layerKey") as WmsLayerKey | null;
  const crimeTypeParam = (searchParams.get("crimeType") ??
    "all") as CrimeSubtypeKey;
  const statsTypeParam = (searchParams.get("statsType") ??
    "all") as Exclude<CrimeStatsSubtypeKey, "off">;

  if (!layerKey || !(layerKey in SAFEMAP_WMS_LAYERS)) {
    return NextResponse.json(
      { error: "유효하지 않은 WMS layerKey 파라미터입니다." },
      { status: 400 }
    );
  }

  const apiKey = process.env.SAFEMAP_API_KEY?.trim();
  if (!apiKey) {
    console.error("[SafeMap WMS] SAFEMAP_API_KEY가 설정되지 않았습니다.");
    return NextResponse.json(
      { error: "SAFEMAP_API_KEY가 .env.local에 설정되지 않았습니다." },
      { status: 500 }
    );
  }

  const baseConfig = SAFEMAP_WMS_LAYERS[layerKey];
  const crimeConfig =
    layerKey === "crimeTotal" && crimeTypeParam in CRIME_SUBTYPE_WMS_CONFIG
      ? CRIME_SUBTYPE_WMS_CONFIG[crimeTypeParam]
      : null;
  const statsConfig =
    layerKey === "crimeStats" && statsTypeParam in CRIME_STATS_WMS_CONFIG
      ? CRIME_STATS_WMS_CONFIG[statsTypeParam]
      : null;

  const endpoint =
    statsConfig?.endpoint ?? crimeConfig?.endpoint ?? baseConfig.endpoint;
  const layers = statsConfig?.layers ?? crimeConfig?.layers ?? baseConfig.layers;
  const styles = statsConfig?.styles ?? crimeConfig?.styles ?? baseConfig.styles;
  const srs = searchParams.get("srs") || searchParams.get("crs") || "EPSG:3857";
  const bbox = (searchParams.get("bbox") || "").trim();
  const rawW = Number(searchParams.get("width") || "256");
  const rawH = Number(searchParams.get("height") || "256");
  if (
    bbox &&
    !/^-?\d+(\.\d+)?,-?\d+(\.\d+)?,-?\d+(\.\d+)?,-?\d+(\.\d+)?$/.test(bbox)
  ) {
    return NextResponse.json(
      { error: "유효하지 않은 bbox 파라미터 형식입니다." },
      { status: 400 }
    );
  }
  const width = String(
    Number.isFinite(rawW) ? Math.max(64, Math.min(1024, Math.round(rawW))) : 256
  );
  const height = String(
    Number.isFinite(rawH) ? Math.max(64, Math.min(1024, Math.round(rawH))) : 256
  );
  const format = searchParams.get("format") || "image/png";
  const transparent = searchParams.get("transparent") || "true";

  const cacheKey = `${layerKey}:${statsConfig?.key ?? crimeConfig?.key ?? ""}:${layers}:${styles}:${srs}:${bbox}:${width}x${height}:${format}`;
  const cached = wmsCacheGet(cacheKey);
  if (cached) {
    return new NextResponse(cached.buffer, {
      status: 200,
      headers: {
        "Content-Type": cached.contentType,
        "Cache-Control": "public, max-age=3600",
        "X-Tile-Cache": "HIT",
      },
    });
  }

  const upstreamParams = new URLSearchParams({
    serviceKey: apiKey,
    service: searchParams.get("service") || "WMS",
    version: searchParams.get("version") || "1.1.1",
    request: searchParams.get("request") || "GetMap",
    layers,
    styles,
    srs,
    bbox,
    width,
    height,
    format,
    transparent,
  });

  const targetUrl = `${endpoint}?${upstreamParams.toString()}`;

  try {
    const response = await fetch(targetUrl, {
      signal: AbortSignal.timeout(8000),
      cache: "no-store",
    });

    const contentType = response.headers.get("content-type") || "";

    if (response.ok && contentType.startsWith("image/")) {
      const buffer = await response.arrayBuffer();
      wmsCacheSet(cacheKey, {
        buffer,
        contentType,
        expiresAt: Date.now() + CACHE_TTL_MS,
      });
      return new NextResponse(buffer, {
        status: 200,
        headers: {
          "Content-Type": contentType,
          "Cache-Control": "public, max-age=3600",
          "X-Tile-Cache": "MISS",
        },
      });
    }

    const rawText = await response.text();
    const errFields = parseSafemapErrorPayload(rawText);

    console.error(`[SafeMap WMS] ${layerKey} (${layers}/${styles}) 실패:`, {
      endpoint,
      crimeType: crimeConfig?.key,
      status: response.status,
      contentType,
      ...errFields,
      preview: rawText.slice(0, 200),
    });

    return NextResponse.json(
      {
        error: "생활안전지도 WMS 타일 요청 실패",
        layerKey,
        crimeType: crimeConfig?.key,
        endpoint,
        upstreamStatus: response.status,
        ...errFields,
      },
      { status: response.ok ? 502 : response.status }
    );
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "알 수 없는 WMS 프록시 오류";
    console.error(`[SafeMap WMS] ${layerKey} 예외:`, message);
    return NextResponse.json(
      { error: message, layerKey, endpoint },
      { status: 502 }
    );
  }
}
