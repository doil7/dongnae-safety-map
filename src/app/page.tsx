import { Suspense } from "react";
import {
  HomePageClient,
  type InitialRouteState,
} from "@/components/HomePageClient";
import { isValidLatLng } from "@/lib/geo";
import { CRIME_SUBTYPE_WMS_CONFIG } from "@/lib/safety/wmsConfig";
import type {
  AppTab,
  CrimeSubtypeKey,
  MapMode,
  RoutePoint,
} from "@/types/safety";

type RawSearchParams = Record<string, string | string[] | undefined>;

function pickFirst(val: string | string[] | undefined): string | undefined {
  return Array.isArray(val) ? val[0] : val;
}

function parseInitialState(params: RawSearchParams): InitialRouteState {
  const tabParam = pickFirst(params.tab);
  const tab: AppTab =
    tabParam === "compare"
      ? "compare"
      : tabParam === "route" || tabParam === "nightRoute"
        ? "nightRoute"
        : "score";

  const rawRadius = Number(pickFirst(params.radius));
  const radiusMeters = Number.isFinite(rawRadius)
    ? Math.max(100, Math.min(2000, Math.round(rawRadius)))
    : undefined;

  const rawCrimeType = pickFirst(params.crimeType) as CrimeSubtypeKey | undefined;
  const crimeType =
    rawCrimeType && rawCrimeType in CRIME_SUBTYPE_WMS_CONFIG
      ? rawCrimeType
      : undefined;

  const lat = Number(pickFirst(params.lat));
  const lng = Number(pickFirst(params.lng));
  const hasExplicitCoords = isValidLatLng(lat, lng);

  const aLat = Number(pickFirst(params.aLat));
  const aLng = Number(pickFirst(params.aLng));
  const aName = pickFirst(params.aName)?.trim() || "동네 A";
  const compareA = isValidLatLng(aLat, aLng)
    ? { lat: aLat, lng: aLng, name: aName }
    : null;

  const bLat = Number(pickFirst(params.bLat));
  const bLng = Number(pickFirst(params.bLng));
  const bName = pickFirst(params.bName)?.trim() || "동네 B";
  const compareB = isValidLatLng(bLat, bLng)
    ? { lat: bLat, lng: bLng, name: bName }
    : null;

  const oLat = Number(pickFirst(params.oLat));
  const oLng = Number(pickFirst(params.oLng));
  const oName = pickFirst(params.oName)?.trim() || "출발지";
  const routeOrigin: RoutePoint | null = isValidLatLng(oLat, oLng)
    ? { lat: oLat, lng: oLng, name: oName }
    : null;

  const dLat = Number(pickFirst(params.dLat));
  const dLng = Number(pickFirst(params.dLng));
  const dName = pickFirst(params.dName)?.trim() || "도착지";
  const routeDestination: RoutePoint | null = isValidLatLng(dLat, dLng)
    ? { lat: dLat, lng: dLng, name: dName }
    : null;

  const modeParam = pickFirst(params.mode);
  const mapMode: MapMode = modeParam === "child" ? "child" : "default";

  return {
    tab,
    mapMode,
    hasExplicitCoords,
    center: hasExplicitCoords ? { lat, lng } : undefined,
    locationName: pickFirst(params.name)?.trim() || undefined,
    radiusMeters,
    crimeType,
    compareA,
    compareB,
    routeOrigin,
    routeDestination,
  };
}

/**
 * Next.js 15 서버 컴포넌트 엔트리
 * - `searchParams`를 서버에서 파싱해 `<Suspense>` 경계와 함께 클라이언트에 전달합니다.
 * - `useSearchParams()` CSR bailout 없이 `next build`가 안전하게 통과합니다.
 */
export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<RawSearchParams>;
}) {
  const resolved = await searchParams;
  const initialState = parseInitialState(resolved);

  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-slate-50 text-sm font-medium text-slate-500">
          동네 안전 지도를 불러오는 중입니다...
        </div>
      }
    >
      <HomePageClient initialState={initialState} />
    </Suspense>
  );
}
