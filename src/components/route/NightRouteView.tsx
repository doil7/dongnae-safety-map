"use client";

import {
  ArrowUpDown,
  Check,
  ChevronDown,
  ChevronUp,
  Link2,
  Loader2,
  LocateFixed,
  MapPin,
  Navigation,
  Search,
  ShieldCheck,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { useI18n } from "@/components/providers/LanguageProvider";
import { RouteMapWrapper } from "@/components/route/RouteMapWrapper";
import type {
  AnalyzedRoute,
  GeocodeResult,
  LatLng,
  RoutePoint,
  SafeRouteResponse,
} from "@/types/safety";

const QUICK_PRESETS: Array<{
  label: string;
  origin: RoutePoint;
  destination: RoutePoint;
}> = [
  {
    label: "주안역 → 주안3동",
    origin: { name: "주안역", lat: 37.46494, lng: 126.67992 },
    destination: { name: "주안3동", lat: 37.4504, lng: 126.6701 },
  },
  {
    label: "부천역 → 부천대학교",
    // 부천역 북부 출구 쪽 좌표로 보정
    origin: { name: "부천역(북부)", lat: 37.48466, lng: 126.78241 },
    destination: { name: "부천대학교", lat: 37.48866, lng: 126.77933 },
  },
  {
    label: "강남역 → 역삼역",
    origin: { name: "강남역", lat: 37.49794, lng: 127.02762 },
    destination: { name: "역삼역", lat: 37.50062, lng: 127.03645 },
  },
];

interface NightRouteViewProps {
  initialOrigin: RoutePoint | null;
  initialDestination: RoutePoint | null;
  onSyncRouteUrl: (origin: RoutePoint | null, destination: RoutePoint | null) => void;
}

function PointSearchBox({
  inputId,
  placeholder,
  value,
  badgeText,
  badgeClass,
  onSelect,
}: {
  inputId: string;
  placeholder: string;
  value: RoutePoint | null;
  badgeText: string;
  badgeClass: string;
  onSelect: (pt: RoutePoint) => void;
}) {
  const { lang } = useI18n();
  const [query, setQuery] = useState(value?.name ?? "");
  const [results, setResults] = useState<GeocodeResult[]>([]);
  const [isOpen, setIsOpen] = useState(false);
  const [mobileSheetOpen, setMobileSheetOpen] = useState(false);
  const [isSearching, setIsSearching] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);
  const mobileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setQuery(value?.name ?? "");
  }, [value?.name]);

  useEffect(() => {
    const close = (e: MouseEvent) => {
      if (boxRef.current && !boxRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  useEffect(() => {
    if (mobileSheetOpen) {
      const t = window.setTimeout(() => mobileInputRef.current?.focus(), 30);
      return () => window.clearTimeout(t);
    }
  }, [mobileSheetOpen]);

  const search = async (overrideQuery?: string) => {
    const q = (overrideQuery ?? query).trim();
    if (!q) return;
    setIsSearching(true);
    try {
      const res = await fetch(
        `/api/geocode?q=${encodeURIComponent(q)}&lang=${lang}`
      );
      if (res.ok) {
        const data = (await res.json()) as { results?: GeocodeResult[] };
        setResults(data.results ?? []);
        setIsOpen(true);
      }
    } finally {
      setIsSearching(false);
    }
  };

  const handlePick = (item: GeocodeResult) => {
    onSelect({ name: item.name, lat: item.lat, lng: item.lng });
    setQuery(item.name);
    setIsOpen(false);
    setMobileSheetOpen(false);
  };

  return (
    <div ref={boxRef} className="relative">
      <form
        autoComplete="off"
        onSubmit={(e) => {
          e.preventDefault();
          void search();
        }}
        className="flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50/70 px-2 py-1.5 focus-within:border-slate-400 focus-within:bg-white"
      >
        <span
          className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${badgeClass}`}
        >
          {badgeText}
        </span>
        <input
          type="search"
          name={inputId}
          id={inputId}
          autoComplete="off"
          spellCheck={false}
          enterKeyHint="search"
          value={query}
          onFocus={() => {
            if (typeof window !== "undefined" && window.innerWidth < 1024) {
              setMobileSheetOpen(true);
            }
          }}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={placeholder}
          className="w-full bg-transparent text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none sm:text-sm"
        />
        <button
          type="submit"
          className="shrink-0 rounded-lg p-1 text-slate-500 hover:bg-slate-200/70"
          aria-label="검색"
        >
          {isSearching ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Search className="h-3.5 w-3.5" />
          )}
        </button>
      </form>

      {/* 데스크톱 인라인 드롭다운 */}
      {isOpen && !mobileSheetOpen && (
        <div className="absolute right-0 left-0 z-50 mt-1 hidden max-h-56 overflow-y-auto overscroll-contain rounded-xl border border-slate-200 bg-white p-1 shadow-xl lg:block">
          {results.length === 0 ? (
            <p className="px-3 py-2 text-center text-xs text-slate-500">
              검색 결과가 없습니다.
            </p>
          ) : (
            results.map((item, idx) => (
              <button
                key={`${item.name}-${idx}`}
                type="button"
                onClick={() => handlePick(item)}
                className="flex w-full items-start gap-2 rounded-lg px-2 py-1.5 text-left hover:bg-slate-100"
              >
                <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
                <div className="min-w-0">
                  <p className="truncate text-xs font-bold text-slate-900">
                    {item.name}
                  </p>
                  <p className="truncate text-[10px] text-slate-500">
                    {item.address}
                  </p>
                </div>
              </button>
            ))
          )}
        </div>
      )}

      {/* 모바일 전용 전체 화면 검색 시트 (부모 overflow/키보드 잘림 방지) */}
      {mobileSheetOpen && (
        <div className="fixed inset-0 z-[1200] flex flex-col bg-white lg:hidden">
          <form
            autoComplete="off"
            onSubmit={(e) => {
              e.preventDefault();
              void search();
            }}
            className="flex shrink-0 items-center gap-2 border-b border-slate-200 px-3 py-2.5"
          >
            <span
              className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${badgeClass}`}
            >
              {badgeText}
            </span>
            <input
              ref={mobileInputRef}
              type="search"
              name={`${inputId}-mobile`}
              id={`${inputId}-mobile`}
              autoComplete="off"
              spellCheck={false}
              enterKeyHint="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={placeholder}
              className="h-9 flex-1 rounded-lg bg-slate-100 px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none"
            />
            <button
              type="submit"
              className="shrink-0 rounded-lg bg-[#2563EB] px-3 py-1.5 text-xs font-semibold text-white"
            >
              검색
            </button>
            <button
              type="button"
              onClick={() => setMobileSheetOpen(false)}
              className="shrink-0 px-1.5 py-1 text-xs font-medium text-slate-500"
            >
              닫기
            </button>
          </form>

          <div className="flex-1 overflow-y-auto overscroll-contain p-2">
            {isSearching ? (
              <div className="flex items-center justify-center gap-2 py-10 text-xs text-slate-500">
                <Loader2 className="h-4 w-4 animate-spin" />
                검색 중...
              </div>
            ) : results.length === 0 ? (
              <p className="py-10 text-center text-xs text-slate-400">
                {isOpen
                  ? "검색 결과가 없습니다."
                  : "장소나 주소를 입력하고 검색을 눌러주세요."}
              </p>
            ) : (
              <div className="divide-y divide-slate-100">
                {results.map((item, idx) => (
                  <button
                    key={`${item.name}-${idx}`}
                    type="button"
                    onClick={() => handlePick(item)}
                    className="flex w-full items-start gap-2.5 px-2 py-3 text-left active:bg-slate-100"
                  >
                    <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-slate-900">
                        {item.name}
                      </p>
                      <p className="truncate text-xs text-slate-500">
                        {item.address}
                      </p>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

/**
 * 야간 안전 경로 MVP 뷰 (데스크톱 2단 + 모바일 하단 접이식 바텀시트)
 */
export function NightRouteView({
  initialOrigin,
  initialDestination,
  onSyncRouteUrl,
}: NightRouteViewProps) {
  const { t } = useI18n();
  const [origin, setOrigin] = useState<RoutePoint | null>(initialOrigin);
  const [destination, setDestination] = useState<RoutePoint | null>(
    initialDestination
  );
  const [routeData, setRouteData] = useState<SafeRouteResponse | null>(null);
  const [selectedRouteId, setSelectedRouteId] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pickMode, setPickMode] = useState<"origin" | "destination" | null>(
    null
  );
  const [showFacilities, setShowFacilities] = useState(false);
  const [showCrimeWms, setShowCrimeWms] = useState(true);
  const [showWomenWms, setShowWomenWms] = useState(false);
  const [showGuide, setShowGuide] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  type RouteSheetSnap = "collapsed" | "half" | "full";
  const ROUTE_COLLAPSED_PEEK_PX = 96;
  const [sheetSnap, setSheetSnap] = useState<RouteSheetSnap>("half");
  const [sheetHeight, setSheetHeight] = useState<number>(720);
  const [dragOffset, setDragOffset] = useState<number | null>(null);
  const sheetRef = useRef<HTMLElement | null>(null);
  const startYRef = useRef<number | null>(null);
  const baseOffsetRef = useRef<number>(0);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    const el = sheetRef.current;
    if (!el) return;
    const update = () => {
      const h = el.getBoundingClientRect().height;
      if (h > 0) setSheetHeight(h);
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const maxSheetOffset = Math.max(0, sheetHeight - ROUTE_COLLAPSED_PEEK_PX);
  const sheetSnapOffsets: Record<RouteSheetSnap, number> = {
    full: 0,
    half: Math.round(sheetHeight * 0.45),
    collapsed: maxSheetOffset,
  };
  const currentSheetOffset = dragOffset ?? sheetSnapOffsets[sheetSnap];
  const isSheetDragging = dragOffset !== null;

  const clampSheetOffset = (v: number) => Math.max(0, Math.min(maxSheetOffset, v));
  const cycleSheetSnap = () =>
    setSheetSnap((prev) =>
      prev === "collapsed" ? "half" : prev === "half" ? "full" : "collapsed"
    );

  const onSheetPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    startYRef.current = e.clientY;
    baseOffsetRef.current = sheetSnapOffsets[sheetSnap];
    setDragOffset(sheetSnapOffsets[sheetSnap]);
  };
  const onSheetPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (startYRef.current === null) return;
    const deltaY = e.clientY - startYRef.current;
    setDragOffset(clampSheetOffset(baseOffsetRef.current + deltaY));
  };
  const finishSheetDrag = (endY: number | null) => {
    if (startYRef.current === null) return;
    const rawDelta =
      endY === null
        ? (dragOffset ?? baseOffsetRef.current) - baseOffsetRef.current
        : endY - startYRef.current;
    const nextOffset = clampSheetOffset(baseOffsetRef.current + rawDelta);
    if (Math.abs(rawDelta) < 6) {
      cycleSheetSnap();
    } else if (rawDelta < -60) {
      setSheetSnap((prev) => (prev === "collapsed" ? "half" : "full"));
    } else if (rawDelta > 60) {
      setSheetSnap((prev) => (prev === "full" ? "half" : "collapsed"));
    } else {
      const candidates: RouteSheetSnap[] = ["full", "half", "collapsed"];
      let best: RouteSheetSnap = sheetSnap;
      let bestDist = Infinity;
      for (const c of candidates) {
        const d = Math.abs(sheetSnapOffsets[c] - nextOffset);
        if (d < bestDist) {
          bestDist = d;
          best = c;
        }
      }
      setSheetSnap(best);
    }
    startYRef.current = null;
    setDragOffset(null);
  };

  const analyzeRoute = useCallback(
    async (o: RoutePoint | null, d: RoutePoint | null) => {
      if (!o || !d) return;
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      setIsLoading(true);
      setError(null);
      try {
        const qs = new URLSearchParams({
          oLat: String(o.lat),
          oLng: String(o.lng),
          oName: o.name,
          dLat: String(d.lat),
          dLng: String(d.lng),
          dName: d.name,
        });
        const res = await fetch(`/api/safe-route?${qs.toString()}`, {
          signal: controller.signal,
        });
        const json = (await res.json()) as SafeRouteResponse & {
          error?: string;
        };
        if (!res.ok) {
          throw new Error(json.error ?? `요청 실패 (HTTP ${res.status})`);
        }
        if (controller.signal.aborted) return;
        setRouteData(json);
        setSelectedRouteId(json.recommendedId);
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") return;
        setError(
          err instanceof Error
            ? err.message
            : "경로를 분석하는 중 오류가 발생했습니다."
        );
      } finally {
        if (abortRef.current === controller) setIsLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    onSyncRouteUrl(origin, destination);
    if (origin && destination) {
      void analyzeRoute(origin, destination);
    }
  }, [origin, destination, analyzeRoute, onSyncRouteUrl]);

  const handlePickOnMap = useCallback(
    (coords: LatLng) => {
      if (!pickMode) return;
      const mode = pickMode;
      setPickMode(null);
      const fallbackName = mode === "origin" ? "지도 출발지" : "지도 도착지";
      const pt: RoutePoint = { name: fallbackName, lat: coords.lat, lng: coords.lng };
      if (mode === "origin") setOrigin(pt);
      else setDestination(pt);

      void fetch(`/api/reverse-geocode?lat=${coords.lat}&lng=${coords.lng}`)
        .then((r) => r.json())
        .then((d: { name?: string | null }) => {
          if (!d.name) return;
          if (mode === "origin") {
            setOrigin((prev) =>
              prev && prev.lat === coords.lat ? { ...prev, name: d.name! } : prev
            );
          } else {
            setDestination((prev) =>
              prev && prev.lat === coords.lat ? { ...prev, name: d.name! } : prev
            );
          }
        })
        .catch(() => {});
    },
    [pickMode]
  );

  const handleMyLocationOrigin = () => {
    if (typeof navigator === "undefined" || !navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lng = Number(pos.coords.longitude.toFixed(6));
        let name = "내 위치";
        try {
          const d = (await fetch(
            `/api/reverse-geocode?lat=${lat}&lng=${lng}`
          ).then((r) => r.json())) as { name?: string | null };
          if (d.name) name = d.name;
        } catch {
          // ignore
        }
        setOrigin({ name, lat, lng });
      },
      () => {},
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
    );
  };

  const handleSwap = () => {
    const prevO = origin;
    const prevD = destination;
    setOrigin(prevD);
    setDestination(prevO);
  };

  const handleCopyLink = async () => {
    if (!origin || !destination) return;
    const qs = new URLSearchParams({
      tab: "route",
      oLat: origin.lat.toFixed(5),
      oLng: origin.lng.toFixed(5),
      oName: origin.name,
      dLat: destination.lat.toFixed(5),
      dLng: destination.lng.toFixed(5),
      dName: destination.name,
    });
    const url = `${window.location.origin}/?${qs.toString()}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      // ignore
    }
  };

  const selectedRoute: AnalyzedRoute | null =
    routeData?.routes.find((r) => r.id === selectedRouteId) ??
    routeData?.routes[0] ??
    null;

  const calcStraight = (o: RoutePoint | null, d: RoutePoint | null) => {
    if (!o || !d) return 0;
    const R = 6371000;
    const dLat = ((d.lat - o.lat) * Math.PI) / 180;
    const dLng = ((d.lng - o.lng) * Math.PI) / 180;
    const a =
      Math.sin(dLat / 2) ** 2 +
      Math.cos((o.lat * Math.PI) / 180) *
        Math.cos((d.lat * Math.PI) / 180) *
        Math.sin(dLng / 2) ** 2;
    return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  };
  const straightMeters = calcStraight(origin, destination);
  const shortestRoute =
    routeData?.routes.find((r) => r.id === routeData.shortestId) ?? null;
  const isLongDetour = Boolean(
    shortestRoute &&
      straightMeters > 100 &&
      shortestRoute.distanceMeters > straightMeters * 2
  );

  return (
    <main className="mx-auto flex h-[calc(100dvh-3.5rem)] w-full max-w-[1600px] flex-col overflow-hidden bg-white lg:grid lg:grid-cols-[1fr_400px]">
      {/* 지도 영역 */}
      <section className="relative min-h-[280px] w-full flex-1 overflow-hidden bg-[#F9FAFB] lg:min-h-0">
        <div className="absolute inset-0 z-0 h-full w-full">
          <RouteMapWrapper
            origin={origin}
            destination={destination}
            routes={routeData?.routes ?? []}
            selectedRouteId={selectedRouteId}
            onSelectRoute={setSelectedRouteId}
            pickMode={pickMode}
            onPickPoint={handlePickOnMap}
            showFacilities={showFacilities}
            showCrimeWms={showCrimeWms}
            showWomenWms={showWomenWms}
          />
        </div>

        {/* 지도 상단 클릭 안내 배지 */}
        {pickMode && (
          <div className="pointer-events-none absolute top-3 left-1/2 z-[400] -translate-x-1/2 rounded-full bg-slate-900 px-3.5 py-1.5 text-xs font-bold text-white shadow-lg">
            지도를 클릭해 {pickMode === "origin" ? "출발지" : "도착지"}를 지정하세요
          </div>
        )}

        {/* 좌하단 경로 레이어 토글 */}
        <div className="pointer-events-none absolute bottom-3 left-3 z-[400] flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setShowCrimeWms((v) => !v)}
            className={`pointer-events-auto rounded-full border px-2.5 py-1 text-[11px] font-semibold shadow-sm backdrop-blur ${
              showCrimeWms
                ? "border-red-200 bg-red-50/95 text-red-700"
                : "border-slate-200 bg-white/95 text-slate-500"
            }`}
          >
            범죄주의 {showCrimeWms ? "ON" : "OFF"}
          </button>
          <button
            type="button"
            onClick={() => setShowWomenWms((v) => !v)}
            className={`pointer-events-auto rounded-full border px-2.5 py-1 text-[11px] font-semibold shadow-sm backdrop-blur ${
              showWomenWms
                ? "border-purple-200 bg-purple-50/95 text-purple-700"
                : "border-slate-200 bg-white/95 text-slate-500"
            }`}
          >
            여성밤길 {showWomenWms ? "ON" : "OFF"}
          </button>
          <button
            type="button"
            onClick={() => setShowFacilities((v) => !v)}
            className={`pointer-events-auto rounded-full border px-2.5 py-1 text-[11px] font-semibold shadow-sm backdrop-blur ${
              showFacilities
                ? "border-emerald-200 bg-emerald-50/95 text-emerald-700"
                : "border-slate-200 bg-white/95 text-slate-500"
            }`}
          >
            주변 시설 {showFacilities ? "ON" : "OFF"}
          </button>
        </div>
      </section>

      {/* 우측 패널 / 모바일 3단계 바텀시트 (단일 흰색 사이드바) */}
      <aside
        ref={sheetRef}
        className={`fixed inset-x-0 bottom-0 z-[500] flex h-[calc(100dvh-56px)] flex-col rounded-t-2xl border-t border-slate-200 bg-white shadow-[0_-4px_20px_rgba(15,23,42,0.08)] max-lg:[transform:translateY(var(--sheet-y))] lg:static lg:z-auto lg:h-full lg:rounded-none lg:border-t-0 lg:border-l lg:shadow-none ${
          isSheetDragging ? "" : "transition-transform duration-200 ease-out"
        }`}
        style={
          { "--sheet-y": `${currentSheetOffset}px` } as React.CSSProperties
        }
      >
        <div
          role="button"
          tabIndex={0}
          onPointerDown={onSheetPointerDown}
          onPointerMove={onSheetPointerMove}
          onPointerUp={(e) => finishSheetDrag(e.clientY)}
          onPointerCancel={() => finishSheetDrag(null)}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              cycleSheetSnap();
            }
          }}
          className="flex h-[96px] w-full shrink-0 cursor-pointer flex-col items-center justify-center gap-1.5 border-b border-slate-100 px-4 touch-none select-none lg:hidden"
        >
          <span className="h-1 w-9 rounded-full bg-slate-300" />
          <div className="flex w-full items-center justify-between">
            <span className="flex items-center gap-1.5 text-sm font-bold text-slate-900">
              <Navigation className="h-4 w-4 text-emerald-600" />
              {t.route.title}
            </span>
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500">
              {sheetSnap === "full" ? (
                <>
                  {t.panel.collapse} <ChevronDown className="h-4 w-4" />
                </>
              ) : (
                <>
                  {sheetSnap === "half" ? t.panel.full : t.panel.detail}{" "}
                  <ChevronUp className="h-4 w-4" />
                </>
              )}
            </span>
          </div>
        </div>

      <div
        className={`custom-scrollbar flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto overscroll-contain p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] lg:pointer-events-auto lg:h-full lg:pb-4 ${
          sheetSnap === "collapsed" ? "pointer-events-none" : ""
        }`}
      >
          {/* 일반(주간) 길찾기 vs 야간 안전 경로 안내 + 선 색상 범례 */}
          <div className="rounded-xl border border-slate-200 bg-slate-50/80 px-3 py-2">
            <button
              type="button"
              onClick={() => setShowGuide((v) => !v)}
              className="flex w-full items-center justify-between text-[11px] font-bold text-slate-700"
            >
              <span>일반 길찾기와의 차이 · 선 색상 범례</span>
              {showGuide ? (
                <ChevronUp className="h-3.5 w-3.5" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5" />
              )}
            </button>
            <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[10px] font-semibold">
              <span className="inline-flex items-center gap-1 text-emerald-700">
                <span className="h-1.5 w-4 rounded-full bg-emerald-500" />
                안전·밝음
              </span>
              <span className="inline-flex items-center gap-1 text-amber-700">
                <span className="h-1.5 w-4 rounded-full bg-amber-500" />
                주의·보통
              </span>
              <span className="inline-flex items-center gap-1 text-red-700">
                <span className="h-1.5 w-4 rounded-full bg-red-500" />
                야간 사각지대
              </span>
            </div>
            {showGuide && (
              <div className="mt-2 space-y-1 border-t border-slate-200 pt-2 text-[10px] leading-relaxed text-slate-600">
                <p>
                  일반 길찾기는 최단 거리·시간만 안내하지만,{" "}
                  <strong>야간 안전 경로</strong>는 도보 후보를 약 45m 구간으로
                  나누어 ① 밤길 범죄주의·여성밤길 위험도 ② 골목길 보안등(조도)
                  ③ CCTV·안전비상벨 커버리지를 합산해 어둡고 위험한 사각지대를
                  덜 지나는 길을 우선 추천합니다.
                </p>
                <p className="text-slate-400">
                  ※ 보안등은 도로 폭 12m 미만 골목길 기준(대로변 가로등 미포함)
                </p>
              </div>
            )}
          </div>

          {/* 빠른 프리셋 (힘 뺀 회색 소형 칩) */}
          <div className="flex flex-wrap gap-1.5">
            {QUICK_PRESETS.map((p) => (
              <button
                key={p.label}
                type="button"
                onClick={() => {
                  setPickMode(null);
                  setOrigin(p.origin);
                  setDestination(p.destination);
                }}
                className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-medium text-slate-700 transition hover:bg-slate-200"
              >
                {p.label}
              </button>
            ))}
          </div>

          {/* 통합 출발·도착 입력 박스 (세로 점선 + 우측 스왑) */}
          <div className="space-y-1.5">
            <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white p-2">
              <div className="flex flex-col items-center py-2 pl-1">
                <span className="h-2.5 w-2.5 rounded-full bg-[#059669]" />
                <span className="my-1 h-6 w-px border-l border-dashed border-slate-300" />
                <span className="h-2.5 w-2.5 rounded-full bg-[#111827]" />
              </div>

              <div className="min-w-0 flex-1 space-y-1.5">
                <PointSearchBox
                  inputId="route-origin-q"
                  placeholder={t.route.originPlaceholder}
                  value={origin}
                  badgeText={t.route.originBadge}
                  badgeClass="bg-slate-100 text-slate-700"
                  onSelect={setOrigin}
                />
                <PointSearchBox
                  inputId="route-dest-q"
                  placeholder={t.route.destPlaceholder}
                  value={destination}
                  badgeText={t.route.destBadge}
                  badgeClass="bg-slate-100 text-slate-700"
                  onSelect={setDestination}
                />
              </div>

              <button
                type="button"
                onClick={handleSwap}
                aria-label="출발·도착 바꾸기"
                className="shrink-0 rounded-lg p-1.5 text-[#6B7280] hover:bg-slate-100 hover:text-[#111827]"
              >
                <ArrowUpDown className="h-4 w-4" />
              </button>
            </div>

            <div className="flex items-center gap-3 px-1 text-[11px] font-medium text-[#4B5563]">
              <button
                type="button"
                onClick={handleMyLocationOrigin}
                className="inline-flex items-center gap-1 hover:text-[#111827]"
              >
                <LocateFixed className="h-3 w-3" />
                내 위치 출발
              </button>
              <button
                type="button"
                onClick={() =>
                  setPickMode((m) => (m === "origin" ? null : "origin"))
                }
                className={
                  pickMode === "origin"
                    ? "font-bold text-[#059669]"
                    : "hover:text-[#111827]"
                }
              >
                지도에서 출발
              </button>
              <button
                type="button"
                onClick={() =>
                  setPickMode((m) =>
                    m === "destination" ? null : "destination"
                  )
                }
                className={
                  pickMode === "destination"
                    ? "font-bold text-[#111827]"
                    : "hover:text-[#111827]"
                }
              >
                지도에서 도착
              </button>
            </div>
          </div>

          {isLongDetour && (
            <p className="rounded-lg bg-[#F9FAFB] px-2.5 py-1.5 text-[11px] text-[#D97706]">
              철도·역사 단절 등으로 실제보다 돌아갈 수 있습니다 — 출구를 지도에서
              직접 찍어 보세요.
            </p>
          )}

          {error && (
            <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
              {error}
            </div>
          )}

          {isLoading && (
            <div className="flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-slate-50 py-6 text-xs font-medium text-slate-600">
              <Loader2 className="h-4 w-4 animate-spin" />
              보행 후보 경로와 방범 커버리지를 분석 중입니다...
            </div>
          )}

          {/* 경로 비교 카드 */}
          {!isLoading && routeData && (
            <div className="space-y-2.5">
              {routeData.comparison && !routeData.comparison.isSameRoute && (
                <div className="flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-[11px] font-semibold text-emerald-800">
                  <ShieldCheck className="h-4 w-4 shrink-0" />
                  <span>
                    최단 경로보다 +{routeData.comparison.extraMinutes}분 더
                    걸리지만 안전 점수 +{routeData.comparison.scoreDiff}점
                    {routeData.comparison.darkSpotReduction > 0
                      ? ` · 사각지대 ${routeData.comparison.darkSpotReduction}구간 감소`
                      : ""}
                  </span>
                </div>
              )}

              {routeData.routes.map((route) => {
                const isSelected = route.id === selectedRoute?.id;
                const isRec = route.label === "recommended";
                return (
                  <button
                    key={route.id}
                    type="button"
                    onClick={() => setSelectedRouteId(route.id)}
                    className={`w-full rounded-xl bg-white p-3 text-left transition ${
                      isSelected
                        ? "border-[1.5px] border-[#111827]"
                        : "border border-slate-200 hover:border-slate-300"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`text-[11px] font-bold ${
                          isRec ? "text-[#059669]" : "text-[#4B5563]"
                        }`}
                      >
                        {route.labelText}
                      </span>
                      <span className="text-xs font-bold tabular-nums text-[#111827]">
                        안전 {route.score}점 ({route.grade})
                      </span>
                    </div>

                    <div className="mt-1 flex items-baseline justify-between gap-2 tabular-nums">
                      <div className="flex items-baseline gap-1.5">
                        <span className="text-xl font-bold text-[#111827]">
                          {route.durationMinutes}분
                        </span>
                        <span className="text-xs text-[#6B7280]">
                          {route.distanceMeters.toLocaleString()}m
                        </span>
                      </div>
                      <span className="text-[11px] font-medium text-[#DC2626]">
                        사각지대 {route.darkSpotCount}구간
                      </span>
                    </div>

                    <div className="mt-1.5 h-1 w-full overflow-hidden rounded-full bg-slate-100">
                      <div
                        className="h-full rounded-full transition-all"
                        style={{
                          width: `${route.score}%`,
                          backgroundColor: isRec ? "#059669" : "#475569",
                        }}
                      />
                    </div>

                    <p className="mt-1.5 text-[11px] tabular-nums text-[#6B7280]">
                      보안등 {route.lightCoverage}% · CCTV {route.cctvCoverage}%
                      · 비상벨 {route.bellCoverage}%
                    </p>
                  </button>
                );
              })}

              <button
                type="button"
                onClick={() => void handleCopyLink()}
                className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                {copiedLink ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-600" />
                    <span className="text-emerald-700">경로 링크 복사됨</span>
                  </>
                ) : (
                  <>
                    <Link2 className="h-3.5 w-3.5" />
                    <span>경로 링크 복사</span>
                  </>
                )}
              </button>
            </div>
          )}

          {!isLoading && !routeData && !error && (
            <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/60 p-5 text-center text-xs text-slate-500">
              상단 프리셋을 누르거나 출발지·도착지를 입력해 야간 안전 경로를
              비교해 보세요.
            </div>
          )}

          <p className="mt-auto pt-2 text-[10px] leading-relaxed text-slate-400">
            공공 방범·범죄주의 데이터 기반 참고용 경로이며 실제 통행 시 현장
            조도와 보행 환경을 확인하세요.
          </p>
        </div>
      </aside>
    </main>
  );
}
