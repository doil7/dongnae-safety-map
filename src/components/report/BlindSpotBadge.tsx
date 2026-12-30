"use client";

import { useI18n } from "@/components/providers/LanguageProvider";
import { buildLocalizedBlindSpotReasons } from "@/lib/i18n";
import type {
  BlindSpotAnalysis,
  CrimeSubtypeKey,
  SafetyScoreResponse,
} from "@/types/safety";

interface BlindSpotBadgeProps {
  blindSpot: BlindSpotAnalysis;
  report?: SafetyScoreResponse;
  crimeType?: CrimeSubtypeKey;
}

/**
 * 절제된 화이트 유틸리티 톤 사각지대 요약 행 (왼쪽 3px 상태 액센트 바, 다국어 대응)
 */
export function BlindSpotBadge({
  blindSpot,
  report,
  crimeType = "all",
}: BlindSpotBadgeProps) {
  const { lang, t } = useI18n();
  const isCritical = blindSpot.level === "critical";
  const isCaution = blindSpot.isWarning && !isCritical;

  const dotColor = isCritical
    ? "bg-[#DC2626]"
    : isCaution
      ? "bg-[#D97706]"
      : "bg-[#059669]";
  const textColor = isCritical
    ? "text-[#DC2626]"
    : isCaution
      ? "text-[#D97706]"
      : "text-[#059669]";
  const accentBorder = isCritical
    ? "border-rose-500"
    : isCaution
      ? "border-amber-500"
      : "border-emerald-500";

  const reasons = report
    ? buildLocalizedBlindSpotReasons(report, crimeType, lang)
    : blindSpot.reasons;

  return (
    <div className={`space-y-1.5 border-l-[3px] pl-3 ${accentBorder}`}>
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className={`h-2 w-2 rounded-full ${dotColor}`} />
          <span className={`text-xs font-bold ${textColor}`}>
            {t.panel.blindSpotLabel(blindSpot.level)}
          </span>
        </div>
        <span className="text-xs font-semibold tabular-nums text-[#4B5563]">
          {t.panel.coverage(blindSpot.coverageRatio)}
        </span>
      </div>

      {reasons.length > 0 ? (
        <ul className="space-y-0.5 text-xs leading-relaxed text-[#4B5563]">
          {reasons.map((reason, idx) => (
            <li key={idx}>{reason}</li>
          ))}
        </ul>
      ) : (
        <p className="text-xs text-[#6B7280]">{t.panel.blindSpotOkDesc}</p>
      )}
    </div>
  );
}
