"use client";

import { ChevronDown, ChevronUp, Layers, X } from "lucide-react";
import { useState } from "react";
import { useI18n } from "@/components/providers/LanguageProvider";
import {
  CRIME_STATS_WMS_CONFIG,
  CRIME_SUBTYPE_WMS_CONFIG,
  ORDERED_CRIME_STATS_TYPES,
  ORDERED_CRIME_SUBTYPES,
  SAFEMAP_WMS_LAYERS,
} from "@/lib/safety/wmsConfig";
import {
  CATEGORY_META,
  type CategoryCounts,
  type CrimeStatsSubtypeKey,
  type CrimeSubtypeKey,
  type MapMode,
  type SafetyCategory,
  type WmsLayerKey,
} from "@/types/safety";

const WOMEN_NIGHT_SWATCHES = [
  "#ffffb2",
  "#fee88b",
  "#fed165",
  "#fdb751",
  "#fd9b43",
  "#fa7a35",
  "#f45629",
  "#ea3420",
  "#d31a23",
  "#bd0026",
];

const WMS_TOOLTIPS: Record<WmsLayerKey, string> = {
  crimeTotal:
    "경찰청 과거 범죄 밀도 분석 기반 1~10등급(높을수록 주의) · 개별 사건 주소 아님",
  womenNight:
    "도로 위 색상(10등급): 밤 20~24시 5대 범죄 밀도분석\n어두운 음영: CCTV·가로등·방범등·편의점 등 치안안전시설 미위치 구역\n※ 여성안심귀갓길 노선과 별개 데이터",
  floodTrace:
    "과거 실제 침수 피해 조사·측량 구역 (반경 내 면적 비율 감점 · 일부 누락 가능)",
  kidCrime:
    "1~10등급, 12세 이하 어린이 대상 범죄 밀도 분석 (공공누리 4유형)",
  crimeStats:
    "최근 3년 경찰서·지구대·파출소 관할 5등급 (지자체별 자체등급, 지역 간 비교 불가 · 총점 미반영)",
};

const CATEGORY_TOOLTIPS: Record<SafetyCategory, string> = {
  crime: "상단 색상 레이어가 켜져 있어 중복 방지를 위해 점 마커를 숨깁니다.",
  flood: "상단 색상 레이어가 켜져 있어 중복 방지를 위해 점 마커를 숨깁니다.",
  cctv: "방범용 CCTV 위치 (전국 P99 밀도 기준 가점)",
  emergencyBell: "안전비상벨 위치 (전국 P99 밀도 기준 가점)",
  streetLight:
    "도로 폭 12m 미만 골목길 기준 (대로변 가로등 미포함 · 원본 좌표 미제공 구간 제외)",
};

interface MapLegendProps {
  visibility: Record<SafetyCategory, boolean>;
  onToggleCategory: (category: SafetyCategory) => void;
  wmsVisibility: Record<WmsLayerKey, boolean>;
  onToggleWms: (layerKey: WmsLayerKey) => void;
  crimeType: CrimeSubtypeKey;
  onChangeCrimeType: (crimeType: CrimeSubtypeKey) => void;
  crimeStatsType: CrimeStatsSubtypeKey;
  onChangeCrimeStatsType: (statsType: CrimeStatsSubtypeKey) => void;
  mapMode: MapMode;
  wmsErrors?: Partial<Record<WmsLayerKey, string>>;
  counts?: CategoryCounts;
  showPoliceLayer?: boolean;
  onTogglePoliceLayer?: () => void;
  showConvenienceLayer?: boolean;
  onToggleConvenienceLayer?: () => void;
  policeCount?: number;
  convenienceCount?: number;
}

const ORDERED_CATEGORIES: SafetyCategory[] = [
  "cctv",
  "emergencyBell",
  "streetLight",
];

/**
 * 슬림 컴팩트 범례: 데스크톱/모바일 모두 기본 접힘("범례 · 레이어" 버튼) → 클릭 시 위쪽 화이트 팝오버
 */
export function MapLegend({
  visibility,
  onToggleCategory,
  wmsVisibility,
  onToggleWms,
  crimeType,
  onChangeCrimeType,
  crimeStatsType,
  onChangeCrimeStatsType,
  mapMode,
  wmsErrors,
  counts,
  showPoliceLayer = false,
  onTogglePoliceLayer,
  showConvenienceLayer = false,
  onToggleConvenienceLayer,
  policeCount = 0,
  convenienceCount = 0,
}: MapLegendProps) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const [auxOpen, setAuxOpen] = useState(false);
  const [hoveredTip, setHoveredTip] = useState<string | null>(null);

  const visibleWmsKeys: WmsLayerKey[] =
    mapMode === "child"
      ? ["kidCrime", "womenNight", "floodTrace"]
      : ["crimeTotal", "womenNight", "floodTrace"];

  const activeCount =
    visibleWmsKeys.filter((k) => wmsVisibility[k]).length +
    (crimeStatsType !== "off" ? 1 : 0);

  return (
    <div className="relative">
      {open && (
        <div className="absolute bottom-full left-0 z-[600] mb-2 w-[310px] max-w-[calc(100vw-1.5rem)] space-y-2.5 rounded-2xl border border-slate-200 bg-white p-3 shadow-lg">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-[#111827]">
              {t.legend.title}
            </span>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="rounded-md p-0.5 text-[#6B7280] hover:bg-slate-100"
              aria-label="닫기"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {mapMode === "child" && (
            <p className="rounded-lg bg-[#F9FAFB] px-2.5 py-2 text-[10px] leading-snug text-[#4B5563]">
              <strong className="text-[#111827]">기본·밤길 대비 차이:</strong>{" "}
              ① 어린이대상범죄주의(10등급) 중심 + 일반범죄 38% 보조 ② 보행어린이(200m)·스쿨존(300m)
              사고다발 감점 ③ 스쿨존(14,613곳)·지킴이집 표시
            </p>
          )}

          {/* 지도 색상 레이어 */}
          <div className="space-y-1.5">
            <p className="text-[11px] font-semibold text-[#4B5563]">
              {t.legend.colorLayers}
            </p>
            <div className="flex flex-wrap gap-1.5">
              {visibleWmsKeys.map((key) => {
                const cfg = SAFEMAP_WMS_LAYERS[key];
                const isOn = wmsVisibility[key];
                const err = wmsErrors?.[key];
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => onToggleWms(key)}
                    onMouseEnter={() => setHoveredTip(key)}
                    onMouseLeave={() =>
                      setHoveredTip((p) => (p === key ? null : p))
                    }
                    className={`rounded-full border px-2.5 py-1 text-[11px] font-medium transition ${
                      isOn
                        ? "border-[#111827] bg-[#111827] text-white"
                        : "border-slate-200 bg-white text-[#4B5563] hover:bg-[#F9FAFB]"
                    }`}
                  >
                    {cfg.shortLabel}
                    {err ? " (오류)" : ""}
                  </button>
                );
              })}
            </div>

            {hoveredTip && WMS_TOOLTIPS[hoveredTip as WmsLayerKey] && (
              <p className="whitespace-pre-line rounded-lg bg-[#F9FAFB] px-2 py-1.5 text-[10px] leading-snug text-[#4B5563]">
                {WMS_TOOLTIPS[hoveredTip as WmsLayerKey]}
              </p>
            )}

            {mapMode === "default" && wmsVisibility.crimeTotal && (
              <div className="flex flex-wrap gap-1 pt-0.5">
                {ORDERED_CRIME_SUBTYPES.map((sub) => (
                  <button
                    key={sub}
                    type="button"
                    onClick={() => onChangeCrimeType(sub)}
                    className={`rounded-full px-2 py-0.5 text-[10px] font-medium transition ${
                      crimeType === sub
                        ? "bg-slate-900 text-white"
                        : "bg-slate-100 text-[#4B5563] hover:bg-slate-200"
                    }`}
                  >
                    {CRIME_SUBTYPE_WMS_CONFIG[sub].label}
                  </button>
                ))}
              </div>
            )}

            {wmsVisibility.womenNight && (
              <div className="space-y-1 rounded-lg bg-[#F9FAFB] px-2 py-1.5">
                <p className="text-[10px] text-[#4B5563]">
                  어두운 음영 = 시설 없음 · 도로 색상 = 밤 20~24시 밀도(10등급)
                </p>
                <div className="flex items-center gap-0.5">
                  <span className="mr-0.5 text-[9px] text-[#6B7280]">1</span>
                  {WOMEN_NIGHT_SWATCHES.map((hex) => (
                    <span
                      key={hex}
                      className="h-2 w-2.5 rounded-[1px]"
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                  <span className="ml-0.5 text-[9px] text-[#6B7280]">10</span>
                </div>
              </div>
            )}
          </div>

          {/* 방범 시설 마커 필터 */}
          <div className="space-y-1.5 border-t border-slate-100 pt-2">
            <p className="text-[11px] font-semibold text-[#4B5563]">
              방범 시설 마커
            </p>
            <div className="flex flex-wrap gap-1.5">
              {ORDERED_CATEGORIES.map((category) => {
                const meta = CATEGORY_META[category];
                const isOn = visibility[category];
                const count = counts?.[category] ?? 0;
                return (
                  <button
                    key={category}
                    type="button"
                    title={CATEGORY_TOOLTIPS[category]}
                    onClick={() => onToggleCategory(category)}
                    className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-medium tabular-nums transition ${
                      isOn
                        ? "border-slate-300 bg-white text-[#111827]"
                        : "border-slate-200 bg-[#F9FAFB] text-slate-400 line-through"
                    }`}
                  >
                    <span
                      className="h-2 w-2 rounded-full"
                      style={{ backgroundColor: isOn ? meta.color : "#cbd5e1" }}
                    />
                    {meta.shortLabel} {count}
                  </button>
                );
              })}
            </div>
            <p className="text-[10px] text-[#6B7280]">{t.legend.capHint}</p>
          </div>

          {/* 안심 거점 참고 레이어 (지구대·파출소, 편의점 — 기본 OFF, 클릭 시 호출) */}
          {(onTogglePoliceLayer || onToggleConvenienceLayer) && (
            <div className="space-y-1.5 border-t border-slate-100 pt-2">
              <p className="text-[11px] font-semibold text-[#4B5563]">
                {t.legend.safePlacesTitle}
              </p>
              <div className="flex flex-wrap gap-1.5">
                {onTogglePoliceLayer && (
                  <button
                    type="button"
                    onClick={onTogglePoliceLayer}
                    className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-medium transition ${
                      showPoliceLayer
                        ? "border-[#2563EB] bg-blue-50 text-[#1D4ED8]"
                        : "border-slate-200 bg-white text-[#4B5563] hover:bg-[#F9FAFB]"
                    }`}
                  >
                    <span className="h-2 w-2 rounded-full bg-[#2563EB]" />
                    {t.legend.police}
                    {showPoliceLayer && policeCount > 0 ? ` ${policeCount}` : ""}
                  </button>
                )}
                {onToggleConvenienceLayer && (
                  <button
                    type="button"
                    onClick={onToggleConvenienceLayer}
                    className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-medium transition ${
                      showConvenienceLayer
                        ? "border-[#059669] bg-emerald-50 text-[#047857]"
                        : "border-slate-200 bg-white text-[#4B5563] hover:bg-[#F9FAFB]"
                    }`}
                  >
                    <span className="h-2 w-2 rounded-full bg-[#059669]" />
                    {t.legend.convenience}
                    {showConvenienceLayer && convenienceCount > 0
                      ? ` ${convenienceCount}`
                      : ""}
                  </button>
                )}
              </div>
            </div>
          )}

          {/* 보조 레이어: 치안사고통계 */}
          <div className="border-t border-slate-100 pt-2">
            <button
              type="button"
              onClick={() => setAuxOpen((v) => !v)}
              className="flex w-full items-center justify-between text-[11px] font-semibold text-[#4B5563]"
            >
              <span>
                보조 레이어 · 치안사고통계
                {wmsErrors?.crimeStats ? " (미승인/오류)" : ""}
              </span>
              {auxOpen ? (
                <ChevronUp className="h-3.5 w-3.5" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5" />
              )}
            </button>
            {auxOpen && (
              <div className="mt-1.5 space-y-1.5">
                <div className="flex flex-wrap gap-1">
                  {ORDERED_CRIME_STATS_TYPES.map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => onChangeCrimeStatsType(st)}
                      className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${
                        crimeStatsType === st
                          ? "bg-[#111827] text-white"
                          : "bg-slate-100 text-[#4B5563]"
                      }`}
                    >
                      {st === "off" ? "끄기" : CRIME_STATS_WMS_CONFIG[st].label}
                    </button>
                  ))}
                </div>
                <p className="text-[10px] text-[#6B7280]">
                  최근 3년 지구대·파출소 관할 5등급 (지역 간 직접 비교 불가 ·
                  총점 미반영)
                </p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* 기본 접힘 슬림 버튼 */}
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="inline-flex items-center gap-1.5 rounded-full border border-slate-200/90 bg-white/95 px-3 py-2 text-xs font-semibold text-[#111827] shadow-[0_2px_8px_rgba(15,23,42,0.08)] backdrop-blur transition hover:bg-[#F9FAFB]"
      >
        <Layers className="h-3.5 w-3.5 text-[#4B5563]" />
        <span>{t.legend.button}</span>
        {activeCount > 0 && (
          <span className="rounded-full bg-[#2563EB] px-1.5 py-0.5 text-[10px] font-bold leading-none text-white tabular-nums">
            {activeCount}
          </span>
        )}
      </button>
    </div>
  );
}
