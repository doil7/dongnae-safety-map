"use client";

import {
  Check,
  ChevronDown,
  ChevronUp,
  Download,
  HelpCircle,
  Image as ImageIcon,
  Link2,
  Loader2,
  LocateFixed,
  MapPin,
  Search,
  Share2,
  Trophy,
  X,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useI18n } from "@/components/providers/LanguageProvider";
import { CompareMiniMapWrapper } from "@/components/compare/CompareMiniMapWrapper";
import {
  CompareRadarChart,
  type RadarAxis,
} from "@/components/compare/CompareRadarChart";
import type { FavoritePlace } from "@/lib/favorites";
import { buildLocalizedSummary } from "@/lib/i18n";
import {
  EXTRA_DICT,
  IOS_COPY,
  SHARE_LABEL,
  localizePlaceName,
} from "@/lib/i18nExtra";
import { ShareModal } from "@/components/share/ShareModal";
import { josaIGa, splitMyLocationPrefix } from "@/lib/korean";
import { formatRadiusLabel } from "@/lib/safety/scoring";
import {
  CRIME_SUBTYPE_WMS_CONFIG,
  ORDERED_CRIME_SUBTYPES,
} from "@/lib/safety/wmsConfig";
import {
  buildCompareShareUrl,
  renderCompareReportCardDataUrl,
} from "@/lib/shareCard";
import type {
  CompareLocation,
  CrimeSubtypeKey,
  GeocodeResult,
  SafetyGrade,
  SafetyScoreResponse,
} from "@/types/safety";

const RADIUS_PRESETS = [200, 300, 500, 1000, 1500] as const;
const FOUR_CRIME_TYPES: CrimeSubtypeKey[] = [
  "violence",
  "theft",
  "sexual",
  "robbery",
];

const COLOR_A = "#1e293b"; // 딥 슬레이트
const COLOR_B = "#2563eb"; // 뮤트 코발트

const GRADE_STYLE: Record<
  SafetyGrade,
  { badge: string; dot: string; barFill: string }
> = {
  안전: {
    badge: "bg-emerald-100/80 text-emerald-700",
    dot: "bg-[#059669]",
    barFill: "bg-[#059669]",
  },
  양호: {
    badge: "bg-slate-200/80 text-slate-700",
    dot: "bg-[#059669]",
    barFill: "bg-[#059669]",
  },
  주의: {
    badge: "bg-amber-100/80 text-amber-800",
    dot: "bg-[#D97706]",
    barFill: "bg-[#D97706]",
  },
  위험: {
    badge: "bg-rose-100/80 text-rose-700",
    dot: "bg-[#DC2626]",
    barFill: "bg-[#DC2626]",
  },
};

interface FourCrimeRowState {
  type: CrimeSubtypeKey;
  label: string;
  aStatus: "loading" | "ok" | "error";
  bStatus: "loading" | "ok" | "error";
  aPct: number;
  aGrade: number;
  aPen: number;
  bPct: number;
  bGrade: number;
  bPen: number;
}

interface NeighborhoodCompareViewProps {
  currentMapLocation: CompareLocation;
  currentMapReport?: SafetyScoreResponse | null;
  favorites?: FavoritePlace[];
  radiusMeters: number;
  onChangeRadius: (radius: number) => void;
  crimeType: CrimeSubtypeKey;
  onChangeCrimeType: (crimeType: CrimeSubtypeKey) => void;
  locationA: CompareLocation | null;
  locationB: CompareLocation | null;
  onChangeLocationA: (loc: CompareLocation | null) => void;
  onChangeLocationB: (loc: CompareLocation | null) => void;
  onViewOnMap: (loc: CompareLocation) => void;
}

function calcDensity(count: number, radiusMeters: number): number {
  const areaKm2 = Math.max(Math.PI * (radiusMeters / 1000) ** 2, 0.01);
  return Number((count / areaKm2).toFixed(1));
}

function formatRatioBadge(a: number, b: number): string | null {
  if (a <= 0 || b <= 0) return null;
  const ratio = Math.max(a, b) / Math.min(a, b);
  if (ratio < 1.2) return null;
  return `×${ratio.toFixed(1)}`;
}

function LocationNameBadge({
  rawName,
  side,
}: {
  rawName: string;
  side: "A" | "B";
}) {
  const { lang, t } = useI18n();
  const { isMyLocation, displayName } = splitMyLocationPrefix(rawName);
  const dotCls = side === "A" ? "bg-[#1e293b]" : "bg-[#2563eb]";
  const labelCls = side === "A" ? "text-[#1e293b]" : "text-[#2563eb]";

  return (
    <div className="flex min-w-0 flex-wrap items-center gap-1.5">
      <span
        className={`inline-flex shrink-0 items-center gap-1 text-xs font-bold ${labelCls}`}
      >
        <span className={`h-2 w-2 rounded-full ${dotCls}`} />
        {side}
      </span>
      {isMyLocation && (
        <span className="inline-flex shrink-0 items-center gap-0.5 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-500">
          <MapPin className="h-2.5 w-2.5" />
          {t.search.myLocation}
        </span>
      )}
      <span className="truncate text-sm font-bold text-[#111827]">
        {localizePlaceName(displayName, lang)}
      </span>
    </div>
  );
}

function LocationPickerCard({
  label,
  dotColor,
  value,
  currentMapLocation,
  onPick,
}: {
  label: string;
  dotColor: string;
  value: CompareLocation | null;
  currentMapLocation: CompareLocation;
  onPick: (loc: CompareLocation) => void;
}) {
  const { lang, t } = useI18n();
  const tx = EXTRA_DICT[lang].compare;
  const [query, setQuery] = useState(
    value?.name ? splitMyLocationPrefix(value.name).displayName : ""
  );
  const [results, setResults] = useState<GeocodeResult[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [isOpen, setIsOpen] = useState(false);
  const [isLocating, setIsLocating] = useState(false);
  const [locError, setLocError] = useState<string | null>(null);
  const boxRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (value?.name) setQuery(splitMyLocationPrefix(value.name).displayName);
  }, [value?.name]);

  useEffect(() => {
    const onOutside = (e: MouseEvent) => {
      if (boxRef.current && !boxRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener("mousedown", onOutside);
    return () => document.removeEventListener("mousedown", onOutside);
  }, []);

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = query.trim();
    if (!trimmed) return;
    setIsSearching(true);
    try {
      const res = await fetch(
        `/api/geocode?q=${encodeURIComponent(trimmed)}&lang=${lang}`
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

  const handleMyLocation = () => {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setLocError("위치 정보를 지원하지 않는 브라우저입니다.");
      return;
    }
    setIsLocating(true);
    setLocError(null);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(5));
        const lng = Number(pos.coords.longitude.toFixed(5));
        let name = "내 위치";
        try {
          const res = await fetch(`/api/reverse-geocode?lat=${lat}&lng=${lng}`);
          if (res.ok) {
            const data = (await res.json()) as { name?: string | null };
            if (data.name) name = `내 위치 · ${data.name}`;
          }
        } catch {
          // 폴백 유지
        }
        setIsLocating(false);
        setQuery(splitMyLocationPrefix(name).displayName);
        onPick({ name, lat, lng });
      },
      () => {
        setIsLocating(false);
        setLocError("위치 권한을 허용하거나 검색으로 선택해 주세요.");
      },
      { enableHighAccuracy: true, timeout: 8000, maximumAge: 0 }
    );
  };

  return (
    <div
      ref={boxRef}
      className={`relative rounded-xl border border-slate-200/80 bg-white p-3.5 ${
        isOpen ? "z-40" : "z-10"
      }`}
    >
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#111827]">
          <span
            className="h-2 w-2 rounded-full"
            style={{ backgroundColor: dotColor }}
          />
          {label}
        </span>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              setQuery(
                splitMyLocationPrefix(currentMapLocation.name).displayName
              );
              setIsOpen(false);
              onPick(currentMapLocation);
            }}
            className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-[#4B5563] hover:bg-slate-50"
          >
            {t.compare.currentMapLoc}
          </button>
          <button
            type="button"
            onClick={handleMyLocation}
            disabled={isLocating}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-[#4B5563] hover:bg-slate-50 disabled:opacity-60"
          >
            {isLocating ? (
              <Loader2 className="h-3 w-3 animate-spin" />
            ) : (
              <LocateFixed className="h-3 w-3" />
            )}
            {t.compare.myLocation}
          </button>
        </div>
      </div>

      <form onSubmit={(e) => void handleSearch(e)} className="flex gap-1.5">
        <div className="relative flex-1">
          <Search className="absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onBlur={() => {
              window.setTimeout(() => setIsOpen(false), 150);
            }}
            placeholder={t.compare.searchPlaceholder}
            className="h-10 w-full rounded-lg border border-slate-200 bg-[#F9FAFB] pr-3 pl-9 text-base text-[#111827] focus:border-[#2563EB] focus:bg-white focus:outline-none sm:h-9 sm:text-sm"
          />
        </div>
        <button
          type="submit"
          disabled={isSearching}
          className="shrink-0 rounded-lg bg-[#111827] px-3.5 text-xs font-semibold text-white hover:bg-slate-700 disabled:opacity-50"
        >
          {isSearching ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            t.compare.searchBtn
          )}
        </button>
      </form>

      {isOpen && (
        <div className="absolute right-3.5 left-3.5 z-50 mt-1 max-h-56 overflow-y-auto rounded-xl border border-slate-200 bg-white p-1 shadow-[0_6px_20px_rgba(15,23,42,0.12)]">
          {results.length === 0 ? (
            <p className="px-3 py-3 text-center text-xs text-slate-500">
              {t.compare.noResults}
            </p>
          ) : (
            results.map((item, idx) => (
              <button
                key={`${item.name}-${idx}`}
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  onPick({ name: item.name, lat: item.lat, lng: item.lng });
                  setQuery(item.name);
                  setIsOpen(false);
                }}
                className="flex w-full items-start gap-2 rounded-lg px-2.5 py-2 text-left hover:bg-slate-100"
              >
                <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="truncate text-xs font-bold text-slate-900">
                      {item.name}
                    </span>
                    {item.source === "kakao" && (
                      <span className="rounded bg-amber-100 px-1 py-0.5 text-[9px] font-semibold text-amber-800">
                        {t.compare.kakaoBadge}
                      </span>
                    )}
                  </div>
                  <p className="truncate text-[11px] text-slate-500">
                    {item.address}
                  </p>
                </div>
              </button>
            ))
          )}
        </div>
      )}

      {locError && <p className="mt-1.5 text-[11px] text-amber-700">{locError}</p>}
    </div>
  );
}

/**
 * 두 동네 나란히 비교 (대시보드 리디자인)
 */
export function NeighborhoodCompareView({
  currentMapLocation,
  currentMapReport,
  favorites = [],
  radiusMeters,
  onChangeRadius,
  crimeType,
  onChangeCrimeType,
  locationA,
  locationB,
  onChangeLocationA,
  onChangeLocationB,
  onViewOnMap,
}: NeighborhoodCompareViewProps) {
  const { lang, t } = useI18n();
  const tx = EXTRA_DICT[lang].compare;
  const [reportA, setReportA] = useState<SafetyScoreResponse | null>(null);
  const [reportB, setReportB] = useState<SafetyScoreResponse | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [modalMounted, setModalMounted] = useState(false);

  useEffect(() => {
    setModalMounted(true);
  }, []);

  useEffect(() => {
    if (!previewUrl) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [previewUrl]);
  const [hoveredRowTip, setHoveredRowTip] = useState<string | null>(null);

  // 4대 범죄 유형 비교 (접힘 기본, 개별 스트리밍 호출)
  const [fourCrimeOpen, setFourCrimeOpen] = useState(false);
  const [fourCrimeLoading, setFourCrimeLoading] = useState(false);
  const [fourCrimeData, setFourCrimeData] = useState<FourCrimeRowState[] | null>(
    null
  );

  const abortRef = useRef<AbortController | null>(null);
  const reportCacheRef = useRef<Map<string, SafetyScoreResponse>>(new Map());

  // 지도 탭에서 이미 조회한 리포트가 있으면 캐시에 시드해 재호출 방지
  useEffect(() => {
    if (!currentMapReport) return;
    const key = `${currentMapReport.center.lat.toFixed(4)}:${currentMapReport.center.lng.toFixed(4)}:${currentMapReport.radiusMeters}:${currentMapReport.crimeType ?? "all"}`;
    reportCacheRef.current.set(key, currentMapReport);
  }, [currentMapReport]);

  const fetchScoreCached = useCallback(
    async (
      loc: CompareLocation,
      radius: number,
      cType: CrimeSubtypeKey,
      signal?: AbortSignal
    ): Promise<SafetyScoreResponse> => {
      const key = `${loc.lat.toFixed(4)}:${loc.lng.toFixed(4)}:${radius}:${cType}`;
      const hit = reportCacheRef.current.get(key);
      if (hit) return hit;

      const qs = new URLSearchParams({
        lat: String(loc.lat),
        lng: String(loc.lng),
        radius: String(radius),
        crimeType: cType,
        locationName: loc.name,
      }).toString();

      const res = await fetch(`/api/safety-score?${qs}`, { signal });
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      const data = (await res.json()) as SafetyScoreResponse;
      reportCacheRef.current.set(key, data);
      return data;
    },
    []
  );

  const fetchComparison = useCallback(async () => {
    if (!locationA || !locationB) return;

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setIsLoading(true);
    setError(null);
    setFourCrimeData(null);

    try {
      const [dataA, dataB] = await Promise.all([
        fetchScoreCached(locationA, radiusMeters, crimeType, controller.signal),
        fetchScoreCached(locationB, radiusMeters, crimeType, controller.signal),
      ]);

      if (controller.signal.aborted) return;
      setReportA(dataA);
      setReportB(dataB);
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") return;
      setError(
        err instanceof Error ? err.message : "비교 분석 중 오류가 발생했습니다."
      );
    } finally {
      if (abortRef.current === controller) setIsLoading(false);
    }
  }, [locationA, locationB, radiusMeters, crimeType, fetchScoreCached]);

  useEffect(() => {
    void fetchComparison();
  }, [fetchComparison]);

  const fetchSingleCrimeSlot = useCallback(
    async (type: CrimeSubtypeKey, side: "A" | "B") => {
      const loc = side === "A" ? locationA : locationB;
      if (!loc) return;

      setFourCrimeData((prev) =>
        prev
          ? prev.map((row) =>
              row.type === type
                ? {
                    ...row,
                    [side === "A" ? "aStatus" : "bStatus"]: "loading",
                  }
                : row
            )
          : prev
      );

      try {
        let data: SafetyScoreResponse | null = null;
        let lastErr: unknown = null;

      // 개별 타임아웃 12초 + 실패 시 600ms 대기 후 자동 1회 재시도
      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          data = await fetchScoreCached(
            loc,
            radiusMeters,
            type,
            AbortSignal.timeout(12000)
          );
          break;
        } catch (err) {
          lastErr = err;
          if (attempt === 0) {
            await new Promise((resolve) => setTimeout(resolve, 600));
          }
        }
      }

      if (data) {
        setFourCrimeData((prev) =>
          prev
            ? prev.map((row) =>
                row.type === type
                  ? side === "A"
                    ? {
                        ...row,
                        aStatus: "ok",
                        aPct: data.wmsRisk?.crime.areaPercent ?? 0,
                        aGrade: data.wmsRisk?.crime.avgGrade ?? 0,
                        aPen: data.wmsRisk?.crime.penalty ?? 0,
                      }
                    : {
                        ...row,
                        bStatus: "ok",
                        bPct: data.wmsRisk?.crime.areaPercent ?? 0,
                        bGrade: data.wmsRisk?.crime.avgGrade ?? 0,
                        bPen: data.wmsRisk?.crime.penalty ?? 0,
                      }
                  : row
              )
            : prev
        );
      } else {
        throw lastErr ?? new Error("요청 실패");
      }
    } catch {
        setFourCrimeData((prev) =>
          prev
            ? prev.map((row) =>
                row.type === type
                  ? {
                      ...row,
                      [side === "A" ? "aStatus" : "bStatus"]: "error",
                    }
                  : row
              )
            : prev
        );
      }
    },
    [locationA, locationB, radiusMeters, fetchScoreCached]
  );

  const handleLoadFourCrimes = async () => {
    if (!locationA || !locationB) return;
    setFourCrimeOpen(true);
    if (fourCrimeData) return;

    // 4개 유형 × 2개 지역 카드를 즉시 렌더링하고 동시성 2 큐로 순차 실행
    setFourCrimeData(
      FOUR_CRIME_TYPES.map((type) => ({
        type,
        label: CRIME_SUBTYPE_WMS_CONFIG[type].label,
        aStatus: "loading",
        bStatus: "loading",
        aPct: 0,
        aGrade: 0,
        aPen: 0,
        bPct: 0,
        bGrade: 0,
        bPen: 0,
      }))
    );
    setFourCrimeLoading(true);
    try {
      const queue = FOUR_CRIME_TYPES.flatMap((type) => [
        { type, side: "A" as const },
        { type, side: "B" as const },
      ]);
      const CONCURRENCY = 2;
      let cursor = 0;
      const runWorker = async () => {
        while (cursor < queue.length) {
          const task = queue[cursor++];
          await fetchSingleCrimeSlot(task.type, task.side);
        }
      };
      await Promise.all(
        Array.from({ length: Math.min(CONCURRENCY, queue.length) }, () =>
          runWorker()
        )
      );
    } finally {
      setFourCrimeLoading(false);
    }
  };

  const nameA = locationA
    ? localizePlaceName(
        splitMyLocationPrefix(locationA.name).displayName,
        lang
      )
    : "A";
  const nameB = locationB
    ? localizePlaceName(
        splitMyLocationPrefix(locationB.name).displayName,
        lang
      )
    : "B";
  const radiusLabel = formatRadiusLabel(radiusMeters);
  const crimeLabel = t.crimeTypes[crimeType] ?? t.crimeTypes.all;
  const scoreDiff = reportA && reportB ? reportA.score - reportB.score : 0;

  // 레이더 차트 5축 계산
  const radarAxes: RadarAxis[] = useMemo(() => {
    if (!reportA || !reportB) return [];
    const crimeA = reportA.wmsRisk?.crime.areaPercent ?? 0;
    const crimeB = reportB.wmsRisk?.crime.areaPercent ?? 0;
    const floodA = reportA.wmsRisk?.flood.areaPercent ?? 0;
    const floodB = reportB.wmsRisk?.flood.areaPercent ?? 0;
    const cctvDenA = calcDensity(reportA.counts.cctv, radiusMeters);
    const cctvDenB = calcDensity(reportB.counts.cctv, radiusMeters);
    const bellDenA = calcDensity(reportA.counts.emergencyBell, radiusMeters);
    const bellDenB = calcDensity(reportB.counts.emergencyBell, radiusMeters);

    const maxCctv = Math.max(cctvDenA, cctvDenB, 1);
    const maxBell = Math.max(bellDenA, bellDenB, 1);

    const uPts = (n: string) => t.panel.points(n);
    const uUnit =
      lang === "en"
        ? { bell: "", cctv: "", light: "" }
        : lang === "ja"
          ? { bell: "個", cctv: "台", light: "基" }
          : lang === "zh"
            ? { bell: "个", cctv: "台", light: "盏" }
            : { bell: "개", cctv: "대", light: "개" };

    return [
      {
        key: "crime",
        label: lang === "en" ? "Crime Safety" : lang === "ja" ? "犯罪安全" : lang === "zh" ? "犯罪安全" : "범죄 안전",
        scoreA: Math.max(0, 100 - crimeA * 2.2),
        scoreB: Math.max(0, 100 - crimeB * 2.2),
        rawA: `${crimeA.toFixed(1)}%`,
        rawB: `${crimeB.toFixed(1)}%`,
      },
      {
        key: "flood",
        label: lang === "en" ? "Flood Safety" : lang === "ja" ? "浸水安全" : lang === "zh" ? "内涝安全" : "침수 안전",
        scoreA: Math.max(0, 100 - floodA * 2.2),
        scoreB: Math.max(0, 100 - floodB * 2.2),
        rawA: `${floodA.toFixed(1)}%`,
        rawB: `${floodB.toFixed(1)}%`,
      },
      {
        key: "cctv",
        label: lang === "en" ? "CCTV Density" : lang === "ja" ? "CCTV密度" : lang === "zh" ? "监控密度" : "CCTV 밀도",
        scoreA: Math.round((cctvDenA / maxCctv) * 100),
        scoreB: Math.round((cctvDenB / maxCctv) * 100),
        rawA: `${cctvDenA}${uUnit.cctv}/km²`,
        rawB: `${cctvDenB}${uUnit.cctv}/km²`,
      },
      {
        key: "bell",
        label: lang === "en" ? "Bell Density" : lang === "ja" ? "ベル密度" : lang === "zh" ? "报警器密度" : "비상벨 밀도",
        scoreA: Math.round((bellDenA / maxBell) * 100),
        scoreB: Math.round((bellDenB / maxBell) * 100),
        rawA: `${bellDenA}${uUnit.bell}/km²`,
        rawB: `${bellDenB}${uUnit.bell}/km²`,
      },
      {
        key: "coverage",
        label: lang === "en" ? "Coverage" : lang === "ja" ? "カバー率" : lang === "zh" ? "覆盖率" : "커버리지",
        scoreA: reportA.blindSpot.coverageRatio,
        scoreB: reportB.blindSpot.coverageRatio,
        rawA: `${reportA.blindSpot.coverageRatio}%`,
        rawB: `${reportB.blindSpot.coverageRatio}%`,
      },
    ];
    void uPts;
  }, [reportA, reportB, radiusMeters, lang, t.panel]);

  // 핵심 격차 TOP 3 자동 요약
  const topGaps = useMemo(() => {
    if (!reportA || !reportB) return [];
    const gaps: Array<{ label: string; score: number; text: string; winner: "A" | "B" }> = [];
    const moreText = (wName: string, n: number, unit: string, ratio: string | null) =>
      lang === "en"
        ? `${wName} +${n}${unit}${ratio ? ` (${ratio})` : ""}`
        : lang === "ja"
          ? `${wName} +${n}${unit}${ratio ? ` (${ratio})` : ""}`
          : lang === "zh"
            ? `${wName} +${n}${unit}${ratio ? ` (${ratio})` : ""}`
            : `${josaIGa(wName)} +${n}${unit}${ratio ? ` (${ratio})` : ""} 더 많음`;

    const bellDiff = reportA.counts.emergencyBell - reportB.counts.emergencyBell;
    if (bellDiff !== 0) {
      const winner = bellDiff > 0 ? "A" : "B";
      const wName = winner === "A" ? nameA : nameB;
      const ratio = formatRatioBadge(
        reportA.counts.emergencyBell,
        reportB.counts.emergencyBell
      );
      gaps.push({
        label: t.panel.bell,
        score: Math.abs(bellDiff) * 2 + (ratio ? 30 : 0),
        winner,
        text: moreText(wName, Math.abs(bellDiff), lang === "en" ? "" : lang === "ja" ? "個" : lang === "zh" ? "个" : "개", ratio),
      });
    }

    const cctvDiff = reportA.counts.cctv - reportB.counts.cctv;
    if (cctvDiff !== 0) {
      const winner = cctvDiff > 0 ? "A" : "B";
      const wName = winner === "A" ? nameA : nameB;
      const ratio = formatRatioBadge(reportA.counts.cctv, reportB.counts.cctv);
      gaps.push({
        label: t.panel.cctv,
        score: Math.abs(cctvDiff) * 0.8 + (ratio ? 20 : 0),
        winner,
        text: moreText(wName, Math.abs(cctvDiff), lang === "en" ? "" : "台", ratio),
      });
    }

    const covDiff = reportA.blindSpot.coverageRatio - reportB.blindSpot.coverageRatio;
    if (covDiff !== 0) {
      const winner = covDiff > 0 ? "A" : "B";
      const wName = winner === "A" ? nameA : nameB;
      gaps.push({
        label: t.panel.coverage(reportA.blindSpot.coverageRatio).split(" ")[0],
        score: Math.abs(covDiff) * 1.1,
        winner,
        text:
          lang === "ko"
            ? `${josaIGa(wName)} +${Math.abs(covDiff)}%p 우세`
            : `${wName} +${Math.abs(covDiff)}%p`,
      });
    }

    const crimeDiff =
      (reportA.wmsRisk?.crime.areaPercent ?? 0) -
      (reportB.wmsRisk?.crime.areaPercent ?? 0);
    if (Math.abs(crimeDiff) >= 0.5) {
      const winner = crimeDiff < 0 ? "A" : "B";
      const wName = winner === "A" ? nameA : nameB;
      gaps.push({
        label: t.panel.crimeHazardTitle(crimeLabel),
        score: Math.abs(crimeDiff) * 2.5,
        winner,
        text:
          lang === "ko"
            ? `${josaIGa(wName)} 위험 면적 ${Math.abs(crimeDiff).toFixed(1)}%p 낮음`
            : `${wName} -${Math.abs(crimeDiff).toFixed(1)}%p`,
      });
    }

    return gaps.sort((x, y) => y.score - x.score).slice(0, 3);
  }, [reportA, reportB, nameA, nameB, crimeLabel, lang, t.panel]);

  // 동네별 자동 특징 태그
  const buildTags = (
    self: SafetyScoreResponse,
    other: SafetyScoreResponse
  ): string[] => {
    const tags: string[] = [];
    const bellRatio = formatRatioBadge(
      self.counts.emergencyBell,
      other.counts.emergencyBell
    );
    if (self.counts.emergencyBell > other.counts.emergencyBell && bellRatio) {
      tags.push(`${t.panel.bell} ${bellRatio}`);
    }
    const cctvRatio = formatRatioBadge(self.counts.cctv, other.counts.cctv);
    if (self.counts.cctv > other.counts.cctv && cctvRatio) {
      tags.push(`${t.panel.cctv} ${cctvRatio}`);
    }
    tags.push(t.panel.coverage(self.blindSpot.coverageRatio));
    if (self.wmsRisk && self.wmsRisk.crime.level !== "없음") {
      tags.push(
        lang === "ko"
          ? `범죄 밀도 ${self.wmsRisk.crime.level}`
          : `${t.crimeTypes.all} · ${t.riskLevels[self.wmsRisk.crime.level]}`
      );
    }
    return tags.slice(0, 3);
  };

  const handleCopyCompareLink = async () => {
    if (!locationA || !locationB) return;
    const url = buildCompareShareUrl({
      a: locationA,
      b: locationB,
      radius: radiusMeters,
      crimeType,
    });
    try {
      await navigator.clipboard.writeText(url);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      // 무시
    }
  };

  const handleOpenCompareCard = async () => {
    if (!reportA || !reportB || !locationA || !locationB) return;
    setIsGenerating(true);
    try {
      const url = await renderCompareReportCardDataUrl({
        reportA,
        reportB,
        nameA,
        nameB,
        radiusMeters,
        crimeType,
      });
      setPreviewUrl(url);
    } finally {
      setIsGenerating(false);
    }
  };

  const handleDownloadPng = () => {
    if (!previewUrl) return;
    const a = document.createElement("a");
    a.href = previewUrl;
    a.download = `동네비교_${nameA}_vs_${nameB}_${radiusLabel}.png`;
    a.click();
  };

  return (
    <main className="mx-auto w-full max-w-[1440px] flex-1 space-y-4 overflow-x-hidden p-3 sm:p-5">
      {/* 공통 비교 조건 바 */}
      <section className="flex flex-col gap-3 rounded-xl border border-slate-200/80 bg-white p-3.5 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1.5">
            <span className="text-xs font-semibold text-[#4B5563]">
              {t.compare.radiusLabel}
            </span>
            <div className="flex flex-wrap gap-1">
              {RADIUS_PRESETS.map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => onChangeRadius(r)}
                  className={`rounded-full px-2.5 py-1 text-[11px] font-semibold transition ${
                    radiusMeters === r
                      ? "bg-[#2563EB] text-white"
                      : "bg-[#F9FAFB] text-[#4B5563] hover:bg-slate-200"
                  }`}
                >
                  {formatRadiusLabel(r)}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <span className="text-xs font-semibold text-[#4B5563]">
              {t.compare.crimeTypeLabel}
            </span>
            <div className="flex flex-wrap gap-1">
              {ORDERED_CRIME_SUBTYPES.map((sub) => (
                <button
                  key={sub}
                  type="button"
                  onClick={() => onChangeCrimeType(sub)}
                  className={`rounded-full px-2.5 py-1 text-[11px] font-semibold transition ${
                    crimeType === sub
                      ? "bg-[#111827] text-white"
                      : "bg-[#F9FAFB] text-[#4B5563] hover:bg-slate-200"
                  }`}
                >
                  {t.crimeTypes[sub]}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={!locationA || !locationB}
            onClick={() => setShareOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-[#111827] hover:bg-[#F9FAFB] disabled:opacity-40"
          >
            <Share2 className="h-3.5 w-3.5 text-[#6B7280]" />
            <span>{SHARE_LABEL[lang]}</span>
          </button>

          <button
            type="button"
            disabled={!reportA || !reportB || isGenerating}
            onClick={() => void handleOpenCompareCard()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#2563EB] px-3 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-40"
          >
            {isGenerating ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <ImageIcon className="h-3.5 w-3.5" />
            )}
            <span>{t.compare.saveCard}</span>
          </button>
        </div>
      </section>

      {/* 관심 동네 원클릭 비교 칩 */}
      {favorites.length > 0 && (
        <section className="flex items-center gap-2 overflow-x-auto rounded-xl border border-slate-200/80 bg-white px-3.5 py-2.5">
          <span className="shrink-0 whitespace-nowrap text-xs font-semibold text-[#4B5563]">
            관심 동네
          </span>
          {favorites.length >= 2 && (
            <button
              type="button"
              onClick={() => {
                onChangeLocationA({
                  name: favorites[0].name,
                  lat: favorites[0].lat,
                  lng: favorites[0].lng,
                });
                onChangeLocationB({
                  name: favorites[1].name,
                  lat: favorites[1].lat,
                  lng: favorites[1].lng,
                });
              }}
              className="shrink-0 whitespace-nowrap rounded-full bg-[#2563EB] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-blue-700"
            >
              저장된 2곳 바로 비교
            </button>
          )}
          {favorites.map((fav) => (
            <button
              key={`cmp-fav-${fav.name}-${fav.lat.toFixed(4)}`}
              type="button"
              onClick={() => {
                const nextLoc = { name: fav.name, lat: fav.lat, lng: fav.lng };
                if (!locationA) onChangeLocationA(nextLoc);
                else if (!locationB) onChangeLocationB(nextLoc);
                else onChangeLocationA(nextLoc);
              }}
              className="shrink-0 whitespace-nowrap rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-800 hover:bg-amber-100"
            >
              ★ {fav.name}
            </button>
          ))}
        </section>
      )}

      {/* 동네 A / B 검색 박스 */}
      <section className="grid grid-cols-1 gap-3 md:grid-cols-2">
        <LocationPickerCard
          label="A"
          dotColor={COLOR_A}
          value={locationA}
          currentMapLocation={currentMapLocation}
          onPick={onChangeLocationA}
        />
        <LocationPickerCard
          label="B"
          dotColor={COLOR_B}
          value={locationB}
          currentMapLocation={currentMapLocation}
          onPick={onChangeLocationB}
        />
      </section>

      {error && (
        <div className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {error}
        </div>
      )}

      {isLoading && (
        <div className="flex items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-white p-10 text-sm font-medium text-slate-600">
          <Loader2 className="h-5 w-5 animate-spin text-slate-400" />
          {tx.analyzing}
        </div>
      )}

      {!isLoading && (!locationA || !locationB) && (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white/70 p-10 text-center text-sm text-slate-500">
          {t.compare.emptyHint(radiusLabel)}
        </div>
      )}

      {!isLoading && reportA && reportB && locationA && locationB && (
        <section className="space-y-4">
          {/* 상단 종합 승자 배너 (슬림 무채색 + 점수 차이만 강조) */}
          <div className="flex items-center justify-center gap-2 rounded-xl border border-slate-200/80 bg-slate-50 px-4 py-2.5 text-center text-sm font-medium text-[#111827]">
            <Trophy className="h-4 w-4 shrink-0 text-[#6B7280]" />
            {scoreDiff === 0 ? (
              <span>{tx.tieBanner(reportA.score)}</span>
            ) : (
              <span>
                {lang === "ko"
                  ? scoreDiff > 0
                    ? `${josaIGa(nameA)} ${nameB}보다 총점 +${scoreDiff}점 높습니다.`
                    : `${josaIGa(nameB)} ${nameA}보다 총점 +${Math.abs(scoreDiff)}점 높습니다.`
                  : scoreDiff > 0
                    ? tx.winBanner(nameA, nameB, scoreDiff)
                    : tx.winBanner(nameB, nameA, Math.abs(scoreDiff))}
              </span>
            )}
          </div>

          {/* 1 + 2. A/B 점수 카드 (큰 숫자 + 등급 알약 배지 + 게이지 바 + 미니 지도) */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {[
              {
                side: "A" as const,
                loc: locationA,
                report: reportA,
                other: reportB,
                accent: COLOR_A,
              },
              {
                side: "B" as const,
                loc: locationB,
                report: reportB,
                other: reportA,
                accent: COLOR_B,
              },
            ].map(({ side, loc, report, other, accent }) => {
              const gStyle = GRADE_STYLE[report.grade];
              const isWinner =
                (side === "A" && scoreDiff > 0) ||
                (side === "B" && scoreDiff < 0);
              return (
                <div
                  key={side}
                  className="flex flex-col space-y-3 rounded-xl border border-slate-200/80 bg-white p-4"
                >
                  <div className="flex items-center justify-between gap-2">
                    <LocationNameBadge rawName={loc.name} side={side} />
                    {isWinner && (
                      <span
                        className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-semibold tabular-nums ${
                          side === "A"
                            ? "bg-slate-900 text-white"
                            : "bg-blue-50 text-blue-700"
                        }`}
                      >
                        {tx.leadBadge(Math.abs(scoreDiff))}
                      </span>
                    )}
                  </div>

                  <div className="space-y-2">
                    <div className="flex items-center gap-2">
                      <span className="text-[32px] font-bold leading-none tracking-tight tabular-nums text-[#111827]">
                        {report.score}
                      </span>
                      <span className="self-end pb-0.5 text-xs font-medium text-[#6B7280]">
                        / 100
                      </span>
                      <span
                        className={`ml-1 inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${gStyle.badge}`}
                      >
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${gStyle.dot}`}
                        />
                        {t.grades[report.grade]}
                      </span>
                    </div>

                    <div
                      className="h-2 w-full overflow-hidden rounded-full bg-slate-200/70"
                      role="progressbar"
                      aria-valuenow={report.score}
                      aria-valuemin={0}
                      aria-valuemax={100}
                    >
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${gStyle.barFill}`}
                        style={{
                          width: `${Math.max(0, Math.min(100, report.score))}%`,
                        }}
                      />
                    </div>

                    <p className="break-keep text-[13px] leading-relaxed text-slate-600 sm:min-h-[2.5rem]">
                      {buildLocalizedSummary(report, crimeType, lang)}
                    </p>

                    <div className="flex flex-wrap gap-1.5 pt-0.5">
                      {buildTags(report, other).map((tag) => (
                        <span
                          key={tag}
                          className="rounded-md bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700"
                        >
                          {tag}
                        </span>
                      ))}
                    </div>
                  </div>

                  <div className="mt-auto pt-1">
                    <CompareMiniMapWrapper
                      center={report.center}
                      radiusMeters={radiusMeters}
                      accentColor={accent}
                      crimeType={crimeType}
                      features={report.features}
                      onExpand={() => onViewOnMap(loc)}
                    />
                  </div>
                </div>
              );
            })}
          </div>

          {/* 3. 5축 레이더 차트 + 핵심 격차 TOP 3 (단일 통합 카드) */}
          <div className="grid grid-cols-1 divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200/80 bg-white lg:grid-cols-[1.05fr_1fr] lg:divide-x lg:divide-y-0">
            <div className="p-4 sm:p-5">
              <h3 className="mb-1 text-sm font-bold text-[#111827]">
                {tx.radarTitle}
              </h3>
              <p className="mb-2 text-[11px] text-[#6B7280]">
                {tx.radarDesc}
              </p>
              <CompareRadarChart
                nameA={nameA}
                nameB={nameB}
                axes={radarAxes}
              />
            </div>

            <div className="flex flex-col p-4 sm:p-5">
              <h3 className="mb-1 text-sm font-bold text-[#111827]">
                {tx.topGapsTitle}
              </h3>
              <p className="mb-3 text-[11px] text-[#6B7280]">
                {tx.topGapsDesc}
              </p>
              <div className="flex flex-1 flex-col justify-center divide-y divide-slate-100">
                {topGaps.length === 0 ? (
                  <p className="py-4 text-xs text-[#6B7280]">
                    {tx.topGapsEmpty}
                  </p>
                ) : (
                  topGaps.map((gap, idx) => (
                    <div
                      key={gap.label}
                      className="flex items-start gap-3 py-4 first:pt-2 last:pb-2"
                    >
                      <span
                        className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white tabular-nums ${
                          gap.winner === "A" ? "bg-[#1e293b]" : "bg-[#2563eb]"
                        }`}
                      >
                        {idx + 1}
                      </span>
                      <div className="min-w-0">
                        <p className="text-[13px] font-bold text-[#111827]">
                          {gap.label}
                        </p>
                        <p className="mt-0.5 text-xs text-[#4B5563]">
                          {gap.text}
                        </p>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>

          {/* 4. 중앙 'VS' 양방향 막대 비교 레이아웃 */}
          <div className="rounded-xl border border-slate-200/80 bg-white p-4 sm:p-5">
            <div className="mb-3 flex items-center justify-between text-xs font-bold">
              <span className="text-slate-900">A · {nameA}</span>
              <span className="rounded-full bg-slate-900 px-2.5 py-0.5 text-[10px] text-white">
                VS
              </span>
              <span className="text-blue-600">B · {nameB}</span>
            </div>

            <div className="divide-y divide-slate-100">
              {(() => {
                const crimeA = reportA.wmsRisk?.crime.areaPercent ?? 0;
                const crimeB = reportB.wmsRisk?.crime.areaPercent ?? 0;
                const floodA = reportA.wmsRisk?.flood.areaPercent ?? 0;
                const floodB = reportB.wmsRisk?.flood.areaPercent ?? 0;
                const cctvDenA = calcDensity(reportA.counts.cctv, radiusMeters);
                const cctvDenB = calcDensity(reportB.counts.cctv, radiusMeters);
                const bellDenA = calcDensity(
                  reportA.counts.emergencyBell,
                  radiusMeters
                );
                const bellDenB = calcDensity(
                  reportB.counts.emergencyBell,
                  radiusMeters
                );
                const lightDenA = calcDensity(
                  reportA.counts.streetLight,
                  radiusMeters
                );
                const lightDenB = calcDensity(
                  reportB.counts.streetLight,
                  radiusMeters
                );

                const uCctv = lang === "en" ? "" : lang === "ko" ? "대" : "台";
                const uItem =
                  lang === "en" ? "" : lang === "ja" ? "個" : lang === "zh" ? "个" : "개";
                const rows = [
                  {
                    key: "score",
                    label:
                      lang === "en"
                        ? "Total Score"
                        : lang === "ja"
                          ? "総合点"
                          : lang === "zh"
                            ? "总分"
                            : "총점",
                    tip: "70 + bonus (max +30) - WMS penalty (max -55)",
                    aNum: reportA.score,
                    bNum: reportB.score,
                    aText: `${t.panel.points(String(reportA.score))} (${t.grades[reportA.grade]})`,
                    bText: `${t.panel.points(String(reportB.score))} (${t.grades[reportB.grade]})`,
                    higherIsBetter: true,
                    diffLabel: (d: number) => `+${t.panel.points(String(d))}`,
                    showRatio: false,
                  },
                  {
                    key: "crime",
                    label: t.panel.crimeHazardTitle(crimeLabel),
                    tip: "WMS crime area % (lower is better)",
                    aNum: crimeA,
                    bNum: crimeB,
                    aText: `${crimeA.toFixed(1)}% (${t.panel.points(reportA.breakdown.crimePenalty.toFixed(1))})`,
                    bText: `${crimeB.toFixed(1)}% (${t.panel.points(reportB.breakdown.crimePenalty.toFixed(1))})`,
                    higherIsBetter: false,
                    diffLabel: (d: number) => `-${d.toFixed(1)}%p`,
                    showRatio: false,
                  },
                  {
                    key: "flood",
                    label: t.panel.floodHazardTitle,
                    tip: "Historical flood area % (lower is better)",
                    aNum: floodA,
                    bNum: floodB,
                    aText: `${floodA.toFixed(1)}% (${t.panel.points(reportA.breakdown.floodPenalty.toFixed(1))})`,
                    bText: `${floodB.toFixed(1)}% (${t.panel.points(reportB.breakdown.floodPenalty.toFixed(1))})`,
                    higherIsBetter: false,
                    diffLabel: (d: number) => `-${d.toFixed(1)}%p`,
                    showRatio: false,
                  },
                  {
                    key: "cctv",
                    label: t.panel.cctv,
                    tip: `${radiusLabel} CCTV`,
                    aNum: reportA.counts.cctv,
                    bNum: reportB.counts.cctv,
                    aText: `${reportA.counts.cctv}${uCctv} (${cctvDenA}/km²)`,
                    bText: `${reportB.counts.cctv}${uCctv} (${cctvDenB}/km²)`,
                    higherIsBetter: true,
                    diffLabel: (d: number) => `+${d}${uCctv}`,
                    showRatio: true,
                  },
                  {
                    key: "bell",
                    label: t.panel.bell,
                    tip: `${radiusLabel} ${t.panel.bell}`,
                    aNum: reportA.counts.emergencyBell,
                    bNum: reportB.counts.emergencyBell,
                    aText: `${reportA.counts.emergencyBell}${uItem} (${bellDenA}/km²)`,
                    bText: `${reportB.counts.emergencyBell}${uItem} (${bellDenB}/km²)`,
                    higherIsBetter: true,
                    diffLabel: (d: number) => `+${d}${uItem}`,
                    showRatio: true,
                  },
                  {
                    key: "light",
                    label: t.panel.streetLight,
                    tip: EXTRA_DICT[lang].metric.lightTip,
                    aNum: reportA.counts.streetLight,
                    bNum: reportB.counts.streetLight,
                    aText:
                      reportA.hasStreetLightData === false &&
                      reportA.counts.streetLight === 0
                        ? t.panel.unloaded
                        : `${reportA.counts.streetLight}${uItem} (${lightDenA}/km²)`,
                    bText:
                      reportB.hasStreetLightData === false &&
                      reportB.counts.streetLight === 0
                        ? t.panel.unloaded
                        : `${reportB.counts.streetLight}${uItem} (${lightDenB}/km²)`,
                    higherIsBetter: true,
                    diffLabel: (d: number) => `+${d}${uItem}`,
                    showRatio: true,
                  },
                  {
                    key: "coverage",
                    label:
                      lang === "en"
                        ? "Coverage"
                        : lang === "ja"
                          ? "カバー率"
                          : lang === "zh"
                            ? "覆盖率"
                            : "커버리지",
                    tip: "0–100%",
                    aNum: reportA.blindSpot.coverageRatio,
                    bNum: reportB.blindSpot.coverageRatio,
                    aText: `${reportA.blindSpot.coverageRatio}%`,
                    bText: `${reportB.blindSpot.coverageRatio}%`,
                    higherIsBetter: true,
                    diffLabel: (d: number) => `+${d}%p`,
                    showRatio: false,
                  },
                ];

                return rows.map((row) => {
                  const bothZero = row.aNum === 0 && row.bNum === 0;
                  const maxVal = Math.max(row.aNum, row.bNum, 1);
                  const pctA = bothZero ? 0 : (row.aNum / maxVal) * 100;
                  const pctB = bothZero ? 0 : (row.bNum / maxVal) * 100;
                  const winner: "A" | "B" | "tie" =
                    row.aNum === row.bNum
                      ? "tie"
                      : row.higherIsBetter
                        ? row.aNum > row.bNum
                          ? "A"
                          : "B"
                        : row.aNum < row.bNum
                          ? "A"
                          : "B";
                  const diff = Math.abs(row.aNum - row.bNum);
                  const ratio = row.showRatio
                    ? formatRatioBadge(row.aNum, row.bNum)
                    : null;

                  return (
                    <div
                      key={row.key}
                      className={`grid grid-cols-1 items-center gap-2 py-3 sm:grid-cols-[1fr_140px_1fr] sm:gap-3 ${
                        bothZero ? "opacity-50" : ""
                      }`}
                    >
                      {/* A 영역 (우 → 좌 막대) */}
                      <div className="space-y-1">
                        <div className="flex items-center justify-between gap-2 text-xs sm:justify-end">
                          {winner === "A" && (
                            <span className="rounded-full bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold text-slate-800 tabular-nums">
                              {row.diffLabel(diff)}
                              {ratio ? ` ${ratio}` : ""}
                            </span>
                          )}
                          <span className="font-semibold text-slate-800 tabular-nums">
                            {row.aText}
                          </span>
                        </div>
                        <div className="flex h-2.5 w-full justify-start overflow-hidden rounded-full bg-slate-100 md:justify-end">
                          <div
                            className="h-full rounded-full transition-all duration-500"
                            style={{
                              width: `${pctA}%`,
                              backgroundColor: bothZero ? "#cbd5e1" : COLOR_A,
                            }}
                          />
                        </div>
                      </div>

                      {/* 중앙 라벨 + '?' 툴팁 */}
                      <div className="relative flex items-center justify-center gap-1 text-center">
                        <span className="text-xs font-bold text-slate-700">
                          {row.label}
                        </span>
                        <button
                          type="button"
                          onMouseEnter={() => setHoveredRowTip(row.key)}
                          onMouseLeave={() =>
                            setHoveredRowTip((p) => (p === row.key ? null : p))
                          }
                          onClick={() =>
                            setHoveredRowTip((p) =>
                              p === row.key ? null : row.key
                            )
                          }
                          className="text-slate-400 hover:text-slate-700"
                          aria-label={`${row.label} 설명`}
                        >
                          <HelpCircle className="h-3.5 w-3.5" />
                        </button>
                        {hoveredRowTip === row.key && (
                          <div className="pointer-events-none absolute bottom-full z-40 mb-1.5 w-56 rounded-xl bg-slate-900/95 px-2.5 py-1.5 text-[10px] leading-snug text-slate-100 shadow-xl">
                            {row.tip}
                          </div>
                        )}
                      </div>

                      {/* B 영역 (좌 → 우 막대) */}
                      <div className="space-y-1">
                        <div className="flex items-center justify-between gap-2 text-xs sm:justify-start">
                          <span className="font-semibold text-slate-800 tabular-nums">
                            {row.bText}
                          </span>
                          {winner === "B" && (
                            <span className="rounded-full bg-blue-50 px-1.5 py-0.5 text-[10px] font-bold text-blue-700 tabular-nums">
                              {row.diffLabel(diff)}
                              {ratio ? ` ${ratio}` : ""}
                            </span>
                          )}
                        </div>
                        <div className="flex h-2.5 w-full justify-start overflow-hidden rounded-full bg-slate-100">
                          <div
                            className="h-full rounded-full transition-all duration-500"
                            style={{
                              width: `${pctB}%`,
                              backgroundColor: bothZero ? "#cbd5e1" : COLOR_B,
                            }}
                          />
                        </div>
                      </div>
                    </div>
                  );
                });
              })()}
            </div>
          </div>

          {/* 5. 4대 범죄 유형(폭력/절도/성폭력/강도) 한눈에 비교 */}
          <div className="rounded-xl border border-slate-200/80 bg-white p-4">
            <button
              type="button"
              onClick={() => {
                if (!fourCrimeOpen) void handleLoadFourCrimes();
                else setFourCrimeOpen(false);
              }}
              className="flex w-full flex-col gap-2 text-left sm:flex-row sm:items-center sm:justify-between"
            >
              <div>
                <h3 className="break-keep text-sm font-bold text-slate-900">
                  {t.compare.fourCrimeTitle}
                </h3>
                <p className="break-keep text-[11px] text-slate-500">
                  {t.compare.fourCrimeDesc}
                </p>
              </div>
              <span className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700">
                {fourCrimeOpen ? (
                  <>
                    {t.compare.fourCrimeClose} <ChevronUp className="h-4 w-4" />
                  </>
                ) : (
                  <>
                    {t.compare.fourCrimeLoad} <ChevronDown className="h-4 w-4" />
                  </>
                )}
              </span>
            </button>

            {fourCrimeOpen && fourCrimeData && (
              <div className="mt-4 border-t border-slate-100 pt-4">
                {fourCrimeLoading && (
                  <p className="mb-2 flex items-center gap-1.5 text-[11px] text-slate-500">
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    응답 도착 순서대로 업데이트 중입니다...
                  </p>
                )}
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  {fourCrimeData.map((item) => {
                    const maxP = Math.max(item.aPct, item.bPct, 1);
                    return (
                      <div
                        key={item.type}
                        className="rounded-xl border border-slate-200 bg-slate-50/60 p-3"
                      >
                        <p className="mb-2 text-xs font-bold text-slate-800">
                          {t.crimeTypes[item.type]}
                        </p>
                        <div className="space-y-2 text-[11px]">
                          <div>
                            <div className="mb-0.5 flex items-center justify-between gap-1">
                              <span className="font-semibold text-slate-800">
                                A
                              </span>
                              {item.aStatus === "loading" ? (
                                <span className="inline-flex items-center gap-1 text-slate-400">
                                  <Loader2 className="h-3 w-3 animate-spin" />
                                  {tx.analyzingSlot}
                                </span>
                              ) : item.aStatus === "error" ? (
                                <button
                                  type="button"
                                  onClick={() =>
                                    void fetchSingleCrimeSlot(item.type, "A")
                                  }
                                  className="font-semibold text-rose-600 underline"
                                >
                                  {t.compare.retryShort}
                                </button>
                              ) : (
                                <span className="tabular-nums text-slate-700">
                                  {item.aPct.toFixed(1)}% · {item.aGrade}등급 (
                                  {item.aPen.toFixed(1)})
                                </span>
                              )}
                            </div>
                            <div className="h-2 overflow-hidden rounded-full bg-slate-200">
                              <div
                                className="h-full rounded-full bg-slate-800 transition-all duration-300"
                                style={{
                                  width:
                                    item.aStatus === "ok"
                                      ? `${(item.aPct / maxP) * 100}%`
                                      : "0%",
                                }}
                              />
                            </div>
                          </div>
                          <div>
                            <div className="mb-0.5 flex items-center justify-between gap-1">
                              <span className="font-semibold text-blue-600">
                                B
                              </span>
                              {item.bStatus === "loading" ? (
                                <span className="inline-flex items-center gap-1 text-slate-400">
                                  <Loader2 className="h-3 w-3 animate-spin" />
                                  {tx.analyzingSlot}
                                </span>
                              ) : item.bStatus === "error" ? (
                                <button
                                  type="button"
                                  onClick={() =>
                                    void fetchSingleCrimeSlot(item.type, "B")
                                  }
                                  className="font-semibold text-rose-600 underline"
                                >
                                  {t.compare.retryShort}
                                </button>
                              ) : (
                                <span className="tabular-nums text-slate-700">
                                  {item.bPct.toFixed(1)}% · {item.bGrade}등급 (
                                  {item.bPen.toFixed(1)})
                                </span>
                              )}
                            </div>
                            <div className="h-2 overflow-hidden rounded-full bg-slate-200">
                              <div
                                className="h-full rounded-full bg-blue-600 transition-all duration-300"
                                style={{
                                  width:
                                    item.bStatus === "ok"
                                      ? `${(item.bPct / maxP) * 100}%`
                                      : "0%",
                                }}
                              />
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </section>
      )}

      {/* 비교 카드 PNG 미리보기 모달 (createPortal + z-[2000]) */}
      {previewUrl &&
        modalMounted &&
        createPortal(
          <div
            className="fixed inset-0 z-[2000] flex items-end justify-center bg-black/50 p-0 backdrop-blur-xs sm:items-center sm:p-4"
            onClick={() => setPreviewUrl(null)}
            onTouchStart={(e) => e.stopPropagation()}
            onTouchMove={(e) => e.stopPropagation()}
            onTouchEnd={(e) => e.stopPropagation()}
            onPointerDown={(e) => e.stopPropagation()}
            onWheel={(e) => e.stopPropagation()}
          >
            <div
              className="max-h-[88dvh] w-full touch-auto overflow-y-auto overscroll-contain rounded-t-2xl border border-slate-200 bg-white p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] shadow-2xl sm:max-w-md sm:rounded-2xl sm:pb-4"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="mb-3 flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900">
                  {tx.previewTitle}
                </h3>
                <button
                  type="button"
                  onClick={() => setPreviewUrl(null)}
                  className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="overflow-hidden rounded-xl border border-slate-200 bg-slate-50">
                <img
                  src={previewUrl}
                  alt={tx.previewTitle}
                  className="max-h-[60dvh] w-full object-contain"
                />
              </div>
              <p className="mt-2 break-keep text-center text-[11px] text-[#6B7280]">
                {IOS_COPY[lang].longPressSaveHint}
              </p>
              <button
                type="button"
                onClick={handleDownloadPng}
                className="mt-3 flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-xl bg-[#2563EB] px-3 py-2.5 text-xs font-semibold text-white hover:bg-blue-700"
              >
                <Download className="h-4 w-4" />
                <span>{tx.downloadPng}</span>
              </button>
            </div>
          </div>,
          document.body
        )}
      {locationA && locationB && (
        <ShareModal
          isOpen={shareOpen}
          onClose={() => setShareOpen(false)}
          title={`${t.appName} · ${nameA} vs ${nameB}`}
          summary={
            scoreDiff === 0
              ? tx.tieBanner(reportA?.score ?? 0)
              : scoreDiff > 0
                ? tx.winBanner(nameA, nameB, scoreDiff)
                : tx.winBanner(nameB, nameA, Math.abs(scoreDiff))
          }
          url={buildCompareShareUrl({
            a: locationA,
            b: locationB,
            radius: radiusMeters,
            crimeType,
          })}
        />
      )}
    </main>
  );
}
