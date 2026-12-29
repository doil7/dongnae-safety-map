"use client";

import {
  AlertCircle,
  Bookmark,
  BookmarkCheck,
  ChevronDown,
  ChevronUp,
  Loader2,
  RefreshCw,
} from "lucide-react";
import { useRef, useState } from "react";
import { BlindSpotBadge } from "@/components/report/BlindSpotBadge";
import { MetricBreakdown } from "@/components/report/MetricBreakdown";
import { RegionSafetyInfoCard } from "@/components/report/RegionSafetyInfoCard";
import { ReportShareSlot } from "@/components/report/ReportShareSlot";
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
  onRetry,
}: SafetyScorePanelProps) {
  const [mobileExpanded, setMobileExpanded] = useState(false);
  const startYRef = useRef<number | null>(null);
  const [dragY, setDragY] = useState(0);

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    startYRef.current = e.clientY;
  };

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (startYRef.current === null) return;
    const delta = e.clientY - startYRef.current;
    setDragY(mobileExpanded ? Math.max(0, delta) : Math.min(0, delta));
  };

  const finishDrag = (endY: number | null) => {
    if (startYRef.current === null) return;
    const delta = endY === null ? dragY : endY - startYRef.current;
    const clamped = mobileExpanded ? Math.max(0, delta) : Math.min(0, delta);
    if (Math.abs(clamped) < 6) setMobileExpanded((v) => !v);
    else if (clamped > 60) setMobileExpanded(false);
    else if (clamped < -60) setMobileExpanded(true);
    startYRef.current = null;
    setDragY(0);
  };

  if (error) {
    return (
      <aside className="flex h-full flex-col items-center justify-center border-t border-slate-200 bg-white p-6 text-center lg:border-t-0 lg:border-l">
        <AlertCircle className="h-7 w-7 text-[#DC2626]" />
        <h2 className="mt-2 text-sm font-bold text-[#111827]">
          안전 분석을 불러오지 못했습니다
        </h2>
        <p className="mt-1 text-xs text-[#6B7280]">{error}</p>
        <button
          type="button"
          onClick={onRetry}
          className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-[#111827] px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          다시 시도
        </button>
      </aside>
    );
  }

  if (!report && isLoading) {
    return (
      <aside className="flex h-full flex-col items-center justify-center border-t border-slate-200 bg-white p-6 text-center lg:border-t-0 lg:border-l">
        <Loader2 className="h-6 w-6 animate-spin text-slate-400" />
        <p className="mt-2 text-xs font-medium text-[#6B7280]">
          반경 {formatRadiusLabel(radiusMeters)} 분석 중...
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
  const displaySummary = childResult ? childResult.summary : report.summary;
  const gradeStyle = GRADE_STYLE[displayGrade];
  const radiusLabel = formatRadiusLabel(radiusMeters);

  return (
    <aside
      className={`border-t border-slate-200 bg-white lg:h-full lg:transform-none lg:border-t-0 lg:border-l ${
        dragY === 0 ? "transition-transform duration-200" : ""
      }`}
      style={dragY !== 0 ? { transform: `translateY(${dragY}px)` } : undefined}
    >
      {/* 모바일 전용 바텀시트 핸들 + 요약 바 (드래그/탭 토글) */}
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
            setMobileExpanded((prev) => !prev);
          }
        }}
        className="flex w-full cursor-pointer flex-col items-center gap-1.5 border-b border-slate-100 px-4 pt-2 pb-3 text-left touch-none select-none lg:hidden"
      >
        <span className="h-1 w-9 rounded-full bg-slate-300" />
        <div className="flex w-full items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="truncate text-sm font-bold text-[#111827]">
                {report.locationName ?? "지도 선택 위치"}
              </span>
              <span
                className={`shrink-0 text-xs font-bold tabular-nums ${gradeStyle.text}`}
              >
                {displayScore}점 · {displayGrade}
              </span>
            </div>
            <p className="mt-0.5 truncate text-[11px] text-[#6B7280]">
              {displaySummary}
            </p>
          </div>
          <span className="inline-flex shrink-0 items-center gap-0.5 text-[11px] font-semibold text-[#4B5563]">
            {mobileExpanded ? (
              <>
                접기 <ChevronDown className="h-3.5 w-3.5" />
              </>
            ) : (
              <>
                상세 <ChevronUp className="h-3.5 w-3.5" />
              </>
            )}
          </span>
        </div>
      </div>

      {/* 단일 흰색 스크롤 본문 */}
      <div
        className={`custom-scrollbar divide-y divide-slate-100 overflow-y-auto overscroll-contain lg:block lg:h-full ${
          mobileExpanded ? "max-h-[70vh]" : "hidden"
        }`}
      >
        {/* 1. 지역명 + 총점 + 등급 + 요약 */}
        <div className={`px-5 py-4 transition-colors ${gradeStyle.tintBg}`}>
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="text-[11px] font-medium text-[#6B7280]">
                {isChildMode
                  ? `아이·학부모 안전 분석 · 반경 ${radiusLabel}`
                  : `반경 ${radiusLabel} 안전 분석`}
              </p>
              <h2 className="mt-0.5 truncate text-lg font-bold tracking-tight text-[#111827]">
                {report.locationName ?? "지도 선택 위치"}
              </h2>
            </div>

            <div className="flex items-center gap-1.5">
              {isLoading && (
                <Loader2 className="h-3.5 w-3.5 animate-spin text-slate-400" />
              )}
              {onSaveDefaultLocation && onClearDefaultLocation && (
                <button
                  type="button"
                  onClick={
                    isDefaultSaved
                      ? onClearDefaultLocation
                      : onSaveDefaultLocation
                  }
                  title={
                    isDefaultSaved
                      ? "저장된 기본 위치 해제"
                      : "이 위치를 기본으로 저장"
                  }
                  className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium transition ${
                    isDefaultSaved
                      ? "border-[#111827] bg-[#111827] text-white"
                      : "border-slate-200 bg-white text-[#4B5563] hover:bg-[#F9FAFB]"
                  }`}
                >
                  {isDefaultSaved ? (
                    <BookmarkCheck className="h-3 w-3" />
                  ) : (
                    <Bookmark className="h-3 w-3" />
                  )}
                  <span>{isDefaultSaved ? "기본됨" : "저장"}</span>
                </button>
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
              {displayGrade}
            </span>
          </div>

          <div
            className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-slate-200/70"
            role="progressbar"
            aria-valuenow={displayScore}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label={`안전 점수 ${displayScore}점`}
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

          {locationAccuracy && locationAccuracy > 100 && (
            <p className="mt-2.5 rounded-lg bg-[#F9FAFB] px-2.5 py-1.5 text-[11px] text-[#D97706]">
              현재 위치 오차가 약 {Math.round(locationAccuracy)}m로 큽니다
              (실내/Wi-Fi 환경). 지도에서 직접 찍어 보정하세요.
            </p>
          )}
        </div>

        {/* 2. 분석 반경 조절 */}
        <div className="px-5 py-3.5">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-xs font-semibold text-[#111827]">
              분석 반경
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
                어린이 안전 지표
              </h3>
              <span className="text-[11px] font-medium tabular-nums text-[#6B7280]">
                가점 +{childResult.facilityBonus} · 감점{" "}
                {childResult.totalPenalty}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-x-4 gap-y-3 text-xs">
              <div>
                <p className="text-[#6B7280]">
                  보행어린이 다발
                  {childAccidentStatus?.pedestrianYear
                    ? ` (${childAccidentStatus.pedestrianYear}년)`
                    : ""}
                </p>
                <p className="mt-0.5 text-lg font-bold tabular-nums text-[#111827]">
                  {pedZones.length}곳
                </p>
              </div>
              <div>
                <p className="text-[#6B7280]">
                  스쿨존 사고다발
                  {childAccidentStatus?.schoolzoneYear
                    ? ` (${childAccidentStatus.schoolzoneYear}년)`
                    : ""}
                </p>
                <p className="mt-0.5 text-lg font-bold tabular-nums text-[#111827]">
                  {szZones.length}곳
                </p>
              </div>
              <div>
                <p className="text-[#6B7280]">아동안전지킴이집</p>
                <p className="mt-0.5 text-sm font-bold text-[#111827]">
                  {shelterAvailable ? `${childShelters.length}곳` : "미연동"}
                </p>
                {!shelterAvailable && (
                  <p className="text-[10px] text-[#6B7280]">
                    {shelterReason ?? "SAFE182 키 미설정"}
                  </p>
                )}
              </div>
              <div>
                <p className="text-[#6B7280]">어린이보호구역 (참고)</p>
                <p className="mt-0.5 text-sm font-bold text-[#111827]">
                  {schoolZoneAvailable ? `${schoolZones.length}곳` : "미적재"}
                </p>
              </div>
            </div>

            <p className="text-[10px] tabular-nums text-[#6B7280]">
              어린이범죄 {childResult.kidCrimePenalty.toFixed(1)}점 · 일반범죄
              보조(38%) {childResult.generalCrimePenalty.toFixed(1)}점
              {childResult.pedestrianPenalty + childResult.schoolzonePenalty < 0
                ? ` · 사고다발 ${(childResult.pedestrianPenalty + childResult.schoolzonePenalty).toFixed(1)}점`
                : ""}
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
                        {z.occrrncCnt}건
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
          <BlindSpotBadge blindSpot={report.blindSpot} />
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
