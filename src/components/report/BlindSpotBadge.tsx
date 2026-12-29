"use client";

import type { BlindSpotAnalysis } from "@/types/safety";

interface BlindSpotBadgeProps {
  blindSpot: BlindSpotAnalysis;
}

/**
 * 절제된 화이트 유틸리티 톤 사각지대 요약 행
 */
export function BlindSpotBadge({ blindSpot }: BlindSpotBadgeProps) {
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

  return (
    <div className={`space-y-1.5 border-l-[3px] pl-3 ${accentBorder}`}>
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className={`h-2 w-2 rounded-full ${dotColor}`} />
          <span className={`text-xs font-bold ${textColor}`}>
            {blindSpot.label}
          </span>
        </div>
        <span className="text-xs font-semibold tabular-nums text-[#4B5563]">
          커버리지 {blindSpot.coverageRatio}%
        </span>
      </div>

      {blindSpot.reasons.length > 0 ? (
        <ul className="space-y-0.5 text-xs leading-relaxed text-[#4B5563]">
          {blindSpot.reasons.map((reason, idx) => (
            <li key={idx}>{reason}</li>
          ))}
        </ul>
      ) : (
        <p className="text-xs text-[#6B7280]">
          위험 면적 대비 방범 시설 밀도가 균형 있게 유지되고 있습니다.
        </p>
      )}
    </div>
  );
}
