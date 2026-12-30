"use client";

import {
  AlertCircle,
  Bookmark,
  BookmarkCheck,
  ChevronDown,
  ChevronUp,
  Loader2,
  RefreshCw,
  Star,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useI18n } from "@/components/providers/LanguageProvider";
import { BlindSpotBadge } from "@/components/report/BlindSpotBadge";
import { MetricBreakdown } from "@/components/report/MetricBreakdown";
import { RegionSafetyInfoCard } from "@/components/report/RegionSafetyInfoCard";
import { ReportShareSlot } from "@/components/report/ReportShareSlot";
import { buildLocalizedSummary } from "@/lib/i18n";
import { EXTRA_DICT, localizePlaceName } from "@/lib/i18nExtra";
import { calculateChildSafetyScore } from "@/lib/safety/childScoring";
import { formatRadiusLabel } from "@/lib/safety/scoring";
import type {
  ChildAccidentZone,
  ChildShelter,
  CrimeSubtypeKey,
  MapMode,
  SafetyGrade,
  SafetyScoreResponse,
  SchoolZoneItem,
} from "@/types/safety";

const RADIUS_PRESETS = [200, 300, 500, 1000, 1500] as const;

interface SafetyScorePanelProps {
  report: SafetyScoreResponse | null;
  isLoading: boolean;
  error: string | null;
  radiusMeters: number;
  onChangeRadius: (radius: number) => void;
  crimeType: CrimeSubtypeKey;
  mapMode: MapMode;
  childAccidents?: ChildAccidentZone[];
  childAccidentStatus?: {
    pedestrian: string;
    schoolzone: string;
    pedestrianYear: string | null;
    schoolzoneYear: string | null;
  };
  childShelters?: ChildShelter[];
  shelterAvailable?: boolean;
  shelterReason?: string;
  schoolZones?: SchoolZoneItem[];
  schoolZoneAvailable?: boolean;
  onFocusZone?: (zone: ChildAccidentZone) => void;
  locationAccuracy?: number | null;
  isDefaultSaved?: boolean;
  onSaveDefaultLocation?: () => void;
  onClearDefaultLocation?: () => void;
  isFavorite?: boolean;
  favoriteLimitMsg?: string | null;
  onToggleFavorite?: () => void;
  onRetry: () => void;
}

const GRADE_STYLE: Record<
  SafetyGrade,
  {
    text: string;
    dot: string;
    ring: string;
    tintBg: string;
    badge: string;
    barFill: string;
  }
> = {
  안전: {
    text: "text-[#059669]",
    dot: "bg-[#059669]",
    ring: "#059669",
    tintBg: "bg-emerald-50/50",
    badge: "bg-emerald-100/80 text-emerald-700",
    barFill: "bg-[#059669]",
  },
  양호: {
    text: "text-[#059669]",
    dot: "bg-[#059669]",
    ring: "#059669",
    tintBg: "bg-slate-50",
    badge: "bg-slate-200/80 text-slate-700",
    barFill: "bg-[#059669]",
  },
  주의: {
    text: "text-[#D97706]",
    dot: "bg-[#D97706]",
    ring: "#D97706",
    tintBg: "bg-amber-50/60",
    badge: "bg-amber-100/80 text-amber-800",
    barFill: "bg-[#D97706]",
  },
  위험: {
    text: "text-[#DC2626]",
    dot: "bg-[#DC2626]",
    ring: "#DC2626",
    tintBg: "bg-rose-50/60",
    badge: "bg-rose-100/80 text-rose-700",
    barFill: "bg-[#DC2626]",
  },
};

/**
 * 이음새 없는 단일 흰색 사이드바 (bg-white border-l border-slate-200)
 * 섹션 구분은 카드 테두리 대신 얇은 가로선(border-b border-slate-100)으로 처리
 */
export function SafetyScorePanel({
  report,
  isLoading,
  error,
  radiusMeters,
  onChangeRadius,
  crimeType,
  mapMode,
  childAccidents = [],
  childAccidentStatus,
  childShelters = [],
  shelterAvailable = false,
  shelterReason,
  schoolZones = [],
  schoolZoneAvailable = false,
  onFocusZone,
  locationAccuracy,
  isDefaultSaved = false,
  onSaveDefaultLocation,
  onClearDefaultLocation,
  isFavorite = false,
  favoriteLimitMsg = null,
  onToggleFavorite,
  onRetry,
}: SafetyScorePanelProps) {
  const { lang, t } = useI18n();
  const txChild = EXTRA_DICT[lang].child;
  type SheetSnap = "collapsed" | "half" | "full";
  const COLLAPSED_PEEK_PX = 96;
  const [snap, setSnap] = useState<SheetSnap>("collapsed");
  const [sheetHeight, setSheetHeight] = useState<number>(720);
  const [dragOffset, setDragOffset] = useState<number | null>(null);
  const sheetRef = useRef<HTMLElement | null>(null);
  const startYRef = useRef<number | null>(null);
  const baseOffsetRef = useRef<number>(0);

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
  }, [Boolean(report)]);

  const maxOffset = Math.max(0, sheetHeight - COLLAPSED_PEEK_PX);
  const snapOffsets: Record<SheetSnap, number> = {
    full: 0,
    half: Math.round(sheetHeight * 0.45),
    collapsed: maxOffset,
  };
  const currentOffset = dragOffset ?? snapOffsets[snap];
  const isDragging = dragOffset !== null;

  const clampOffset = (v: number) => Math.max(0, Math.min(maxOffset, v));

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    startYRef.current = e.clientY;
    baseOffsetRef.current = snapOffsets[snap];
    setDragOffset(snapOffsets[snap]);
  };

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (startYRef.current === null) return;
    const deltaY = e.clientY - startYRef.current;
    setDragOffset(clampOffset(baseOffsetRef.current + deltaY));
  };

  const cycleSnap = () => {
    setSnap((prev) =>
      prev === "collapsed" ? "half" : prev === "half" ? "full" : "collapsed"
    );
  };

  const finishDrag = (endY: number | null) => {
    if (startYRef.current === null) return;
    const rawDelta =
      endY === null
        ? (dragOffset ?? baseOffsetRef.current) - baseOffsetRef.current
        : endY - startYRef.current;
    const nextOffset = clampOffset(baseOffsetRef.current + rawDelta);

    if (Math.abs(rawDelta) < 6) {
      cycleSnap();
    } else if (rawDelta < -60) {
      setSnap((prev) => (prev === "collapsed" ? "half" : "full"));
    } else if (rawDelta > 60) {
      setSnap((prev) => (prev === "full" ? "half" : "collapsed"));
    } else {
      // 가장 가까운 스냅 단계로 복귀
      const candidates: SheetSnap[] = ["full", "half", "collapsed"];
      let best: SheetSnap = snap;
      let bestDist = Infinity;
      for (const c of candidates) {
        const d = Math.abs(snapOffsets[c] - nextOffset);
        if (d < bestDist) {
          bestDist = d;
          best = c;
        }
      }
      setSnap(best);
    }

    startYRef.current = null;
    setDragOffset(null);
  };

  if (error) {
    return (
      <aside className="flex h-full flex-col items-center justify-center border-t border-slate-200 bg-white p-6 text-center lg:border-t-0 lg:border-l">
        <AlertCircle className="h-7 w-7 text-[#DC2626]" />
        <h2 className="mt-2 text-sm font-bold text-[#111827]">
          {t.panel.loadErrorTitle}
        </h2>
        <p className="mt-1 text-xs text-[#6B7280]">{error}</p>
        <button
          type="button"
          onClick={onRetry}
          className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-[#111827] px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          {t.panel.retry}
        </button>
      </aside>
    );
  }

  if (!report && isLoading) {
    return (
      <aside className="flex h-full flex-col items-center justify-center border-t border-slate-200 bg-white p-6 text-center lg:border-t-0 lg:border-l">
        <Loader2 className="h-6 w-6 animate-spin text-slate-400" />
        <p className="mt-2 text-xs font-medium text-[#6B7280]">
          {t.panel.analyzing(formatRadiusLabel(radiusMeters))}
        </p>
      </aside>
    );
  }

  if (!report) return null;

  const isChildMode = mapMode === "child";
  const pedZones = childAccidents.filter((z) => z.type === "pedestrian");
  const szZones = childAccidents.filter((z) => z.type === "schoolzone");
  const childResult = isChildMode
    ? calculateChildSafetyScore({
        counts: report.counts,
        radiusMeters,
        kidCrimePercent: report.wmsRisk?.crime.areaPercent ?? 0,
        generalCrimePenaltyRaw: report.breakdown.crimePenalty,
        pedestrianZoneCount: pedZones.length,
        schoolzoneZoneCount: szZones.length,
        shelterAvailable,
        shelterCount: childShelters.length,
      })
    : null;

  const displayScore = childResult ? childResult.score : report.score;
  const displayGrade = childResult ? childResult.grade : report.grade;
  const displaySummary = childResult
    ? lang === "ko"
      ? childResult.summary
      : buildLocalizedSummary({ ...report, score: displayScore, grade: displayGrade }, crimeType, lang)
    : buildLocalizedSummary(report, crimeType, lang);
  const gradeStyle = GRADE_STYLE[displayGrade];
  const radiusLabel = formatRadiusLabel(radiusMeters);

  return (
    <aside
      ref={sheetRef}
      className={`fixed inset-x-0 bottom-0 z-[500] flex h-[calc(100dvh-56px)] flex-col rounded-t-2xl border-t border-slate-200 bg-white shadow-[0_-4px_20px_rgba(15,23,42,0.08)] max-lg:[transform:translateY(var(--sheet-y))] lg:static lg:z-auto lg:h-full lg:rounded-none lg:border-t-0 lg:border-l lg:shadow-none ${
        isDragging ? "" : "transition-transform duration-200 ease-out"
      }`}
      style={{ "--sheet-y": `${currentOffset}px` } as React.CSSProperties}
    >
      {/* 모바일 전용 3단계 바텀시트 핸들 + 요약 바 (고정 96px) */}
      <div
        role="button"
        tabIndex={0}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={(e) => finishDrag(e.clientY)}
        onPointerCancel={() => finishDrag(null)}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            cycleSnap();
          }
        }}
        className="flex h-[96px] w-full shrink-0 cursor-pointer flex-col items-center justify-center gap-1.5 border-b border-slate-100 px-4 text-left touch-none select-none lg:hidden"
      >
        <span className="h-1 w-9 rounded-full bg-slate-300" />
        <div className="flex w-full items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="truncate text-sm font-bold text-[#111827]">
                {localizePlaceName(report.locationName, lang)}
              </span>
              <span
                className={`shrink-0 text-xs font-bold tabular-nums ${gradeStyle.text}`}
              >
                {displayScore} · {t.grades[displayGrade]}
              </span>
            </div>
            <p className="mt-0.5 truncate text-[11px] text-[#6B7280]">
              {displaySummary}
            </p>
          </div>
          <span className="inline-flex shrink-0 items-center gap-0.5 text-[11px] font-semibold text-[#4B5563]">
            {snap === "full" ? (
              <>
                {t.panel.collapse} <ChevronDown className="h-3.5 w-3.5" />
              </>
            ) : (
              <>
                {snap === "half" ? t.panel.full : t.panel.detail}{" "}
                <ChevronUp className="h-3.5 w-3.5" />
              </>
            )}
          </span>
        </div>
      </div>

      {/* 단일 흰색 스크롤 본문 (항상 마운트 유지, 접힘 시 터치 비활성) */}
      <div
        className={`custom-scrollbar min-h-0 flex-1 divide-y divide-slate-100 overflow-y-auto overscroll-contain pb-[env(safe-area-inset-bottom)] lg:pointer-events-auto lg:h-full lg:pb-0 ${
          snap === "collapsed" ? "pointer-events-none" : ""
        }`}
      >
        {/* 1. 지역명 + 총점 + 등급 + 요약 */}
        <div className={`px-5 py-4 transition-colors ${gradeStyle.tintBg}`}>
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="text-[11px] font-medium text-[#6B7280]">
                {t.panel.radiusAnalysis(radiusLabel, isChildMode)}
              </p>
              <h2 className="mt-0.5 truncate text-lg font-bold tracking-tight text-[#111827]">
                {localizePlaceName(report.locationName, lang)}
              </h2>
            </div>

            <div className="flex shrink-0 items-center gap-1.5">
              {isLoading && (
                <Loader2 className="h-3.5 w-3.5 animate-spin text-slate-400" />
              )}
              {onToggleFavorite ? (
                <button
                  type="button"
                  onClick={onToggleFavorite}
                  title={isFavorite ? t.panel.saved : t.panel.save}
                  className={`inline-flex min-h-[34px] items-center gap-1 whitespace-nowrap rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition ${
                    isFavorite
                      ? "border-amber-300 bg-amber-50 text-amber-800"
                      : "border-slate-200 bg-white text-[#4B5563] hover:bg-[#F9FAFB]"
                  }`}
                >
                  <Star
                    className={`h-3.5 w-3.5 ${
                      isFavorite ? "fill-amber-500 text-amber-500" : ""
                    }`}
                  />
                  <span>{isFavorite ? t.panel.saved : t.panel.save}</span>
                </button>
              ) : (
                onSaveDefaultLocation &&
                onClearDefaultLocation && (
                  <button
                    type="button"
                    onClick={
                      isDefaultSaved
                        ? onClearDefaultLocation
                        : onSaveDefaultLocation
                    }
                    className={`inline-flex min-h-[34px] items-center gap-1 whitespace-nowrap rounded-lg border px-2.5 py-1 text-[11px] font-medium transition ${
                      isDefaultSaved
                        ? "border-[#111827] bg-[#111827] text-white"
                        : "border-slate-200 bg-white text-[#4B5563] hover:bg-[#F9FAFB]"
                    }`}
                  >
                    {isDefaultSaved ? (
                      <BookmarkCheck className="h-3.5 w-3.5" />
                    ) : (
                      <Bookmark className="h-3.5 w-3.5" />
                    )}
                    <span>{isDefaultSaved ? t.panel.saved : t.panel.save}</span>
                  </button>
                )
              )}
            </div>
          </div>

          {/* 핵심 점수 (큰 숫자 + 또렷한 등급 배지 + 게이지 바) */}
          <div className="mt-3 flex items-center gap-2">
            <span className="text-[36px] font-bold leading-none tracking-tight tabular-nums text-[#111827]">
              {displayScore}
            </span>
            <span className="self-end pb-1 text-xs font-medium text-[#6B7280]">
              / 100
            </span>
            <span
              className={`ml-1 inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${gradeStyle.badge}`}
            >
              <span className={`h-1.5 w-1.5 rounded-full ${gradeStyle.dot}`} />
              {t.grades[displayGrade]}
            </span>
          </div>

          <div
            className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-slate-200/70"
            role="progressbar"
            aria-valuenow={displayScore}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label={`${displayScore} / 100`}
          >
            <div
              className={`h-full rounded-full transition-all duration-300 ${gradeStyle.barFill}`}
              style={{
                width: `${Math.max(0, Math.min(100, displayScore))}%`,
              }}
            />
          </div>

          <p className="mt-2 text-xs leading-relaxed text-[#4B5563]">
            {displaySummary}
          </p>

          {favoriteLimitMsg && (
            <p className="mt-2 text-[11px] font-medium text-amber-700">
              {favoriteLimitMsg}
            </p>
          )}

          {locationAccuracy && locationAccuracy > 100 && (
            <p className="mt-2.5 rounded-lg bg-[#F9FAFB] px-2.5 py-1.5 text-[11px] text-[#D97706]">
              {t.panel.highAccuracyWarning(Math.round(locationAccuracy))}
            </p>
          )}
        </div>

        {/* 2. 분석 반경 조절 */}
        <div className="px-5 py-3.5">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-xs font-semibold text-[#111827]">
              {t.panel.radiusLabel}
            </span>
            <span className="text-xs font-semibold tabular-nums text-[#2563EB]">
              {radiusLabel}
            </span>
          </div>
          <div className="mb-2 flex gap-1 overflow-x-auto">
            {RADIUS_PRESETS.map((preset) => {
              const active = radiusMeters === preset;
              return (
                <button
                  key={preset}
                  type="button"
                  onClick={() => onChangeRadius(preset)}
                  className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-medium transition ${
                    active
                      ? "bg-[#2563EB] text-white"
                      : "bg-[#F9FAFB] text-[#4B5563] hover:bg-slate-200"
                  }`}
                >
                  {formatRadiusLabel(preset)}
                </button>
              );
            })}
          </div>
          <input
            type="range"
            min={100}
            max={2000}
            step={50}
            value={radiusMeters}
            onChange={(e) => onChangeRadius(Number(e.target.value))}
            className="h-1.5 w-full cursor-pointer appearance-none rounded-full bg-slate-200 accent-[#2563EB]"
            style={{
              background: `linear-gradient(to right, #2563EB ${((radiusMeters - 100) / 1900) * 100}%, #e2e8f0 ${((radiusMeters - 100) / 1900) * 100}%)`,
            }}
          />
        </div>

        {/* 3. 아이·학부모 모드 지표 (연도 명시) */}
        {isChildMode && childResult && (
          <div className="space-y-3 px-5 py-4">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold text-[#111827]">
                {txChild.title}
              </h3>
              <span className="text-[11px] font-medium tabular-nums text-[#6B7280]">
                {txChild.bonusPenalty(
                  childResult.facilityBonus,
                  childResult.totalPenalty
                )}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-x-4 gap-y-3 text-xs">
              <div>
                <p className="text-[#6B7280]">
                  {txChild.pedestrian(
                    childAccidentStatus?.pedestrianYear ?? null
                  )}
                </p>
                <p className="mt-0.5 text-lg font-bold tabular-nums text-[#111827]">
                  {txChild.placesUnit(pedZones.length)}
                </p>
              </div>
              <div>
                <p className="text-[#6B7280]">
                  {txChild.schoolzone(
                    childAccidentStatus?.schoolzoneYear ?? null
                  )}
                </p>
                <p className="mt-0.5 text-lg font-bold tabular-nums text-[#111827]">
                  {txChild.placesUnit(szZones.length)}
                </p>
              </div>
              <div>
                <p className="text-[#6B7280]">{txChild.shelters}</p>
                <p className="mt-0.5 text-sm font-bold text-[#111827]">
                  {shelterAvailable
                    ? txChild.placesUnit(childShelters.length)
                    : txChild.unlinked}
                </p>
                {!shelterAvailable && (
                  <p className="text-[10px] text-[#6B7280]">
                    {shelterReason ?? txChild.keyMissing}
                  </p>
                )}
              </div>
              <div>
                <p className="text-[#6B7280]">{txChild.schoolZonesRef}</p>
                <p className="mt-0.5 text-sm font-bold text-[#111827]">
                  {schoolZoneAvailable
                    ? txChild.placesUnit(schoolZones.length)
                    : txChild.unloaded}
                </p>
              </div>
            </div>

            <p className="text-[10px] tabular-nums text-[#6B7280]">
              {txChild.breakdownLine(
                childResult.kidCrimePenalty.toFixed(1),
                childResult.generalCrimePenalty.toFixed(1),
                childResult.pedestrianPenalty + childResult.schoolzonePenalty
              )}
            </p>

            {childAccidents.length > 0 && (
              <ul className="space-y-1 border-t border-slate-100 pt-2">
                {childAccidents.slice(0, 5).map((z) => (
                  <li key={z.id}>
                    <button
                      type="button"
                      onClick={() => onFocusZone?.(z)}
                      className="flex w-full items-center justify-between rounded-lg px-2 py-1.5 text-left text-[11px] hover:bg-[#F9FAFB]"
                    >
                      <span className="truncate font-medium text-[#111827]">
                        {z.name}
                      </span>
                      <span className="ml-2 shrink-0 font-semibold tabular-nums text-[#DC2626]">
                        {txChild.casesUnit(z.occrrncCnt)}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        {/* 4. 사각지대 요약 */}
        <div className="px-5 py-3.5">
          <BlindSpotBadge
            blindSpot={report.blindSpot}
            report={report}
            crimeType={crimeType}
          />
        </div>

        {/* 5. 위험 요소 / 방범 시설 */}
        <div className="px-5 py-4">
          <MetricBreakdown
            counts={report.counts}
            totalHazards={report.totalHazards}
            totalFacilities={report.totalFacilities}
            breakdown={report.breakdown}
            radiusMeters={radiusMeters}
            wmsRisk={report.wmsRisk}
            crimeType={crimeType}
            hasStreetLightData={report.hasStreetLightData}
          />
        </div>

        {/* 6. 공유 버튼 그룹 */}
        <div className="px-5 py-3.5">
          <ReportShareSlot report={report} crimeType={crimeType} />
        </div>

        {/* 7. 관할 시·군·구 연간 범죄 통계 + 출처 */}
        <div className="px-5 py-4">
          <RegionSafetyInfoCard
            center={report.center}
            regionHint={report.locationName}
          />
        </div>
      </div>
    </aside>
  );
}
