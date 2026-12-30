"use client";

import { ChevronDown, ChevronUp, HelpCircle } from "lucide-react";
import { useState } from "react";
import { useI18n } from "@/components/providers/LanguageProvider";
import { formatRadiusLabel } from "@/lib/safety/scoring";
import { CRIME_SUBTYPE_WMS_CONFIG } from "@/lib/safety/wmsConfig";
import type {
  CategoryCounts,
  CrimeSubtypeKey,
  RiskLevel,
  ScoreBreakdown,
  WmsRiskAnalysis,
} from "@/types/safety";

interface MetricBreakdownProps {
  counts: CategoryCounts;
  totalHazards: number;
  totalFacilities: number;
  breakdown: ScoreBreakdown;
  radiusMeters: number;
  wmsRisk?: WmsRiskAnalysis;
  crimeType?: CrimeSubtypeKey;
  hasStreetLightData?: boolean;
}

const RISK_TEXT_COLOR: Record<RiskLevel, string> = {
  없음: "text-slate-500",
  낮음: "text-emerald-700",
  보통: "text-amber-700",
  높음: "text-amber-700",
  "매우 높음": "text-red-600",
};

const RISK_BAR_COLOR: Record<RiskLevel, string> = {
  없음: "bg-slate-300",
  낮음: "bg-[#059669]",
  보통: "bg-[#D97706]",
  높음: "bg-amber-600",
  "매우 높음": "bg-[#DC2626]",
};

/**
 * 무지개 파스텔 박스 없이 흰 배경 + 1px 헤어라인 + 타이포 위계로 정돈한 지표 섹션
 */
export function MetricBreakdown({
  counts,
  totalHazards,
  totalFacilities,
  breakdown,
  radiusMeters,
  wmsRisk,
  crimeType = "all",
  hasStreetLightData = true,
}: MetricBreakdownProps) {
  const { t } = useI18n();
  const [openTooltip, setOpenTooltip] = useState<"crime" | "flood" | null>(
    null
  );
  const [showFormula, setShowFormula] = useState(false);

  const radiusLabel = formatRadiusLabel(radiusMeters);
  const crimeLabel = t.crimeTypes[crimeType] ?? t.crimeTypes.all;
  const hasPixelRisk = Boolean(wmsRisk);

  const hazardRows = [
    {
      key: "crime" as const,
      title: t.panel.crimeHazardTitle(crimeLabel),
      count: counts.crime,
      impact: breakdown.crimePenalty,
      metric: wmsRisk?.crime,
      barPct: wmsRisk
        ? Math.min(100, wmsRisk.crime.areaPercent * 2.5)
        : Math.min(100, counts.crime * 15),
    },
    {
      key: "flood" as const,
      title: t.panel.floodHazardTitle,
      count: counts.flood,
      impact: breakdown.floodPenalty,
      metric: wmsRisk?.flood,
      barPct: wmsRisk
        ? Math.min(100, wmsRisk.flood.areaPercent * 2.5)
        : Math.min(100, counts.flood * 15),
    },
  ];

  const facilityItems = [
    {
      key: "cctv" as const,
      label: t.panel.cctv,
      count: counts.cctv,
      bonus: breakdown.cctvBonus,
      barPct: Math.min(100, (breakdown.cctvBonus / 14) * 100),
      tip: "전국 격자 밀도 P99(242개/km²) 기준 최대 +14점",
    },
    {
      key: "emergencyBell" as const,
      label: t.panel.bell,
      count: counts.emergencyBell,
      bonus: breakdown.emergencyBellBonus,
      barPct: Math.min(100, (breakdown.emergencyBellBonus / 8) * 100),
      tip: "전국 격자 밀도 P99(141개/km²) 기준 최대 +8점",
    },
    {
      key: "streetLight" as const,
      label: t.panel.streetLight,
      count: counts.streetLight,
      bonus: breakdown.streetLightBonus,
      barPct: Math.min(100, (breakdown.streetLightBonus / 8) * 100),
      tip: "도로 폭 12m 미만 골목길 기준(대로변 가로등 미포함 · 원본 좌표 미제공 구간 제외)",
    },
  ];

  return (
    <div className="space-y-5">
      {/* 위험 요소 (2열 클린 그리드) */}
      <section>
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-xs font-bold text-[#111827]">
            {t.panel.hazardSection(radiusLabel)}
          </h3>
          <span className="text-xs font-semibold tabular-nums text-[#DC2626]">
            {hasPixelRisk
              ? t.panel.points(breakdown.hazardPenalty.toFixed(1))
              : `${totalHazards} · ${t.panel.points(breakdown.hazardPenalty.toFixed(1))}`}
          </span>
        </div>

        <div className="grid grid-cols-2 gap-4">
          {hazardRows.map(({ key, title, count, impact, metric, barPct }) => {
            const isOpen = openTooltip === key;
            return (
              <div
                key={key}
                className="relative"
                onMouseEnter={() => setOpenTooltip(key)}
                onMouseLeave={() =>
                  setOpenTooltip((p) => (p === key ? null : p))
                }
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="truncate text-xs text-[#4B5563]">
                    {title}
                  </span>
                  <button
                    type="button"
                    aria-label={`${title} 설명`}
                    onClick={(e) => {
                      e.stopPropagation();
                      setOpenTooltip((p) => (p === key ? null : key));
                    }}
                    className="text-slate-400 hover:text-[#111827]"
                  >
                    <HelpCircle className="h-3.5 w-3.5" />
                  </button>
                </div>

                {metric ? (
                  metric.error ? (
                    <p className="mt-1 text-[11px] text-[#DC2626]">
                      호출 실패: {metric.error}
                    </p>
                  ) : (
                    <>
                      <div className="mt-1 flex items-baseline justify-between gap-1">
                        <span className="text-xl font-bold tabular-nums text-[#111827]">
                          {metric.areaPercent.toFixed(1)}
                          <span className="ml-0.5 text-xs font-medium text-[#6B7280]">
                            %
                          </span>
                        </span>
                        <span className="text-[11px] font-medium tabular-nums text-[#6B7280]">
                          {t.panel.points(metric.penalty.toFixed(1))}
                        </span>
                      </div>
                      <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-200/70">
                        <div
                          className={`h-full rounded-full transition-all duration-300 ${RISK_BAR_COLOR[metric.level]}`}
                          style={{ width: `${barPct}%`, opacity: 0.9 }}
                        />
                      </div>
                      <div className="mt-1 flex items-center justify-between text-[11px]">
                        <span
                          className={`font-semibold ${RISK_TEXT_COLOR[metric.level]}`}
                        >
                          {t.riskLevels[metric.level]}
                        </span>
                        {metric.avgGrade > 0 && (
                          <span className="tabular-nums text-[#6B7280]">
                            {t.panel.avgGrade(metric.avgGrade)}
                          </span>
                        )}
                      </div>
                    </>
                  )
                ) : (
                  <div className="mt-1 flex items-baseline justify-between">
                    <span className="text-xl font-bold tabular-nums text-[#111827]">
                      {count}
                      <span className="ml-0.5 text-xs font-medium text-[#6B7280]">
                        건
                      </span>
                    </span>
                    <span className="text-[11px] tabular-nums text-[#6B7280]">
                      {impact.toFixed(1)}점
                    </span>
                  </div>
                )}

                {isOpen && (
                  <div
                    role="tooltip"
                    className={`absolute top-full z-50 mt-2 w-72 max-w-[calc(100vw-3rem)] rounded-xl border border-slate-200 bg-white p-3 text-[11px] leading-relaxed text-[#4B5563] shadow-lg ${
                      key === "crime" ? "left-0" : "right-0"
                    }`}
                  >
                    {key === "crime" ? (
                      <div className="space-y-2">
                        <p>
                          <strong className="text-[#111827]">산출 근거:</strong>{" "}
                          반경 {radiusLabel} 내 범죄주의구간({crimeLabel}) 면적{" "}
                          <strong className="tabular-nums text-[#111827]">
                            {metric ? `${metric.areaPercent.toFixed(1)}%` : "-"}
                          </strong>
                          , 평균 {metric?.avgGrade ?? 0}등급 기준으로{" "}
                          <strong className="tabular-nums text-[#DC2626]">
                            {metric
                              ? `${metric.penalty.toFixed(1)}점`
                              : `${impact.toFixed(1)}점`}
                          </strong>{" "}
                          감점했습니다.
                        </p>
                        <div className="border-t border-slate-100 pt-2">
                          <div className="h-1.5 w-full rounded-full bg-gradient-to-r from-[#3b82f6] via-[#facc15] via-[#f97316] to-[#bd0026]" />
                          <p className="mt-1 text-[10px] text-[#6B7280]">
                            경찰청 최근 1년 도로 단위 밀도 분석 (1~10등급, 높을수록
                            주의 · 개별 사건 주소 아님)
                          </p>
                        </div>
                      </div>
                    ) : (
                      <p>
                        <strong className="text-[#111827]">침수흔적:</strong>{" "}
                        과거 침수 이력 구역의 반경 내 면적 비율(
                        <strong className="tabular-nums text-[#111827]">
                          {metric ? `${metric.areaPercent.toFixed(1)}%` : "-"}
                        </strong>
                        ) 및 등급 기준{" "}
                        <strong className="tabular-nums text-[#DC2626]">
                          {metric
                            ? `${metric.penalty.toFixed(1)}점`
                            : `${impact.toFixed(1)}점`}
                        </strong>{" "}
                        감점 (최대 -20점)
                      </p>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* 방범 시설 (3열 클린 그리드) */}
      <section className="border-t border-slate-100 pt-4">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-xs font-bold text-[#111827]">
            {t.panel.facilitySection(radiusLabel)}
          </h3>
          <span className="text-xs font-semibold tabular-nums text-[#059669]">
            {totalFacilities} · {t.panel.bonus(breakdown.facilityBonus.toFixed(1))}
          </span>
        </div>

        <div className="grid grid-cols-3 gap-3">
          {facilityItems.map((item) => (
            <div key={item.key} title={item.tip} className="min-w-0">
              <p className="text-xs text-[#4B5563]">{item.label}</p>
              {item.key === "streetLight" &&
              !hasStreetLightData &&
              item.count === 0 ? (
                <p className="mt-1 text-[11px] font-medium text-[#6B7280]">
                  {t.panel.unloaded}
                </p>
              ) : (
                <>
                  <div className="mt-1 flex items-baseline justify-between gap-1">
                    <span className="text-lg font-bold tabular-nums text-[#111827]">
                      {item.count.toLocaleString()}
                    </span>
                    <span className="text-[10px] tabular-nums text-[#6B7280]">
                      +{item.bonus.toFixed(1)}
                    </span>
                  </div>
                  <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-200/70">
                    <div
                      className="h-full rounded-full bg-[#2563EB] transition-all duration-300"
                      style={{ width: `${item.barPct}%`, opacity: 0.85 }}
                    />
                  </div>
                </>
              )}
            </div>
          ))}
        </div>
      </section>

      {/* 점수 산출 방식 아코디언 (기본 접힘) */}
      <section className="border-t border-slate-100 pt-3">
        <button
          type="button"
          onClick={() => setShowFormula((v) => !v)}
          className="flex w-full items-center justify-between text-[11px] font-medium text-[#6B7280] hover:text-[#111827]"
        >
          <span>{t.panel.formulaToggle}</span>
          {showFormula ? (
            <ChevronUp className="h-3.5 w-3.5" />
          ) : (
            <ChevronDown className="h-3.5 w-3.5" />
          )}
        </button>
        {showFormula && (
          <p className="mt-2 text-[11px] leading-relaxed tabular-nums text-[#6B7280]">
            기준점 <strong className="text-[#111827]">{breakdown.baseScore}점</strong>{" "}
            + 방범 밀도 가점{" "}
            <strong className="text-[#059669]">
              +{breakdown.facilityBonus.toFixed(1)}점
            </strong>{" "}
            + 위험 감점{" "}
            <strong className="text-[#DC2626]">
              {breakdown.hazardPenalty.toFixed(1)}점
            </strong>{" "}
            (0~100점 보정 · 전국 P99 밀도 기준)
          </p>
        )}
      </section>
    </div>
  );
}
