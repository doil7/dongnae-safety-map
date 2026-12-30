"use client";

import { Check, Copy, Download, Loader2, Share2, X } from "lucide-react";
import { useState } from "react";
import { useI18n } from "@/components/providers/LanguageProvider";
import { ShareModal } from "@/components/share/ShareModal";
import { buildLocalizedSummary } from "@/lib/i18n";
import { SHARE_LABEL, localizePlaceName } from "@/lib/i18nExtra";
import { formatRadiusLabel } from "@/lib/safety/scoring";
import {
  buildSingleShareUrl,
  renderSingleReportCardDataUrl,
} from "@/lib/shareCard";
import type { CrimeSubtypeKey, SafetyScoreResponse } from "@/types/safety";

interface ReportShareSlotProps {
  report: SafetyScoreResponse;
  crimeType?: CrimeSubtypeKey;
}

/**
 * 깔끔한 1줄 공유 버튼 그룹 (핵심 액션 1개만 다크 채움)
 */
export function ReportShareSlot({
  report,
  crimeType = "all",
}: ReportShareSlotProps) {
  const { lang, t } = useI18n();
  const [copiedSummary, setCopiedSummary] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [copiedImage, setCopiedImage] = useState(false);
  const [imageCopyHint, setImageCopyHint] = useState<string | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  const handleCopySummary = async () => {
    const title = report.locationName ?? "선택한 지역";
    const radiusLabel = formatRadiusLabel(report.radiusMeters);
    const crimeLine = report.wmsRisk
      ? `범죄주의 ${report.wmsRisk.crime.areaPercent.toFixed(1)}%(${report.wmsRisk.crime.level}, ${report.wmsRisk.crime.penalty.toFixed(1)}점) / 침수흔적 ${report.wmsRisk.flood.areaPercent.toFixed(1)}%(${report.wmsRisk.flood.level}, ${report.wmsRisk.flood.penalty.toFixed(1)}점)`
      : `범죄주의 ${report.counts.crime}건 / 침수흔적 ${report.counts.flood}건`;

    const text = [
      `[동네 안전 지도] ${title} (반경 ${radiusLabel})`,
      `안전 점수: ${report.score}점 (${report.grade})`,
      `요약: ${report.summary}`,
      `위험 요소: ${crimeLine}`,
      `방범 시설: CCTV ${report.counts.cctv}대 / 비상벨 ${report.counts.emergencyBell}개 / 보안등 ${report.counts.streetLight}개`,
      `사각지대 진단: ${report.blindSpot.label} (커버리지 ${report.blindSpot.coverageRatio}%)`,
    ].join("\n");

    try {
      await navigator.clipboard.writeText(text);
      setCopiedSummary(true);
      setTimeout(() => setCopiedSummary(false), 2000);
    } catch {
      // ignore
    }
  };

  const shareUrl = buildSingleShareUrl({
    lat: report.center.lat,
    lng: report.center.lng,
    radius: report.radiusMeters,
    crimeType,
    name: report.locationName,
  });
  const displayPlace = localizePlaceName(report.locationName, lang);
  const shareTitle = `${t.appName} · ${displayPlace}`;
  const shareSummary = buildLocalizedSummary(report, crimeType, lang);

  const handleOpenCardPreview = async () => {
    setIsGenerating(true);
    setImageCopyHint(null);
    try {
      const dataUrl = await renderSingleReportCardDataUrl(
        report,
        crimeType,
        lang
      );
      setPreviewUrl(dataUrl);
    } finally {
      setIsGenerating(false);
    }
  };

  const handleDownloadPng = () => {
    if (!previewUrl) return;
    const a = document.createElement("a");
    const safeName = (report.locationName ?? "동네안전").replace(
      /[^\w가-힣-]+/g,
      "_"
    );
    a.href = previewUrl;
    a.download = `동네안전지도_${safeName}_${formatRadiusLabel(report.radiusMeters)}.png`;
    a.click();
  };

  const handleCopyImage = async () => {
    if (!previewUrl) return;
    setImageCopyHint(null);
    try {
      if (
        typeof ClipboardItem === "undefined" ||
        !navigator.clipboard?.write
      ) {
        setImageCopyHint(
          "이 브라우저에서는 이미지 복사를 지원하지 않습니다. PNG 다운로드를 이용해 주세요."
        );
        return;
      }
      const res = await fetch(previewUrl);
      const blob = await res.blob();
      await navigator.clipboard.write([
        new ClipboardItem({ "image/png": blob }),
      ]);
      setCopiedImage(true);
      setTimeout(() => setCopiedImage(false), 2000);
    } catch {
      setImageCopyHint("이미지 복사에 실패했습니다. PNG 다운로드를 이용해 주세요.");
    }
  };

  return (
    <>
      <div className="grid grid-cols-3 gap-2">
        <button
          type="button"
          onClick={() => void handleCopySummary()}
          className="inline-flex items-center justify-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-2 text-xs font-medium text-[#111827] transition hover:bg-[#F9FAFB]"
        >
          {copiedSummary ? (
            <>
              <Check className="h-3.5 w-3.5 text-[#059669]" />
              <span>{t.share.copied}</span>
            </>
          ) : (
            <>
              <Copy className="h-3.5 w-3.5 text-[#6B7280]" />
              <span>{t.share.copySummary}</span>
            </>
          )}
        </button>

        <button
          type="button"
          onClick={() => setShareOpen(true)}
          className="inline-flex min-h-[38px] items-center justify-center gap-1 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-2 py-2 text-xs font-medium text-[#111827] transition hover:bg-[#F9FAFB]"
        >
          <Share2 className="h-3.5 w-3.5 text-[#6B7280]" />
          <span>{SHARE_LABEL[lang]}</span>
        </button>

        <button
          type="button"
          onClick={() => void handleOpenCardPreview()}
          disabled={isGenerating}
          className="inline-flex min-h-[38px] items-center justify-center gap-1 whitespace-nowrap rounded-lg bg-[#2563EB] px-2 py-2 text-xs font-semibold text-white transition hover:bg-blue-700 disabled:opacity-60"
        >
          {isGenerating ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Download className="h-3.5 w-3.5" />
          )}
          <span>{t.share.saveCard}</span>
        </button>
      </div>

      {previewUrl && (
        <div
          className="fixed inset-0 z-[1000] flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[2px]"
          onClick={() => setPreviewUrl(null)}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-4 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#111827]">
                공유용 리포트 카드 미리보기
              </h3>
              <button
                type="button"
                onClick={() => setPreviewUrl(null)}
                aria-label="닫기"
                className="rounded-lg p-1 text-[#6B7280] hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="overflow-hidden rounded-xl border border-slate-200 bg-[#F9FAFB]">
              <img
                src={previewUrl}
                alt="동네 안전 지도 카드 미리보기"
                className="max-h-[60vh] w-full object-contain"
              />
            </div>

            {imageCopyHint && (
              <p className="mt-2 text-[11px] text-[#D97706]">{imageCopyHint}</p>
            )}

            <div className="mt-3 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={handleDownloadPng}
                className="flex items-center justify-center gap-1.5 rounded-lg bg-[#2563EB] px-3 py-2.5 text-xs font-semibold text-white hover:bg-blue-700"
              >
                <Download className="h-4 w-4" />
                <span>PNG 다운로드</span>
              </button>
              <button
                type="button"
                onClick={() => void handleCopyImage()}
                className="flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-xs font-semibold text-[#111827] hover:bg-[#F9FAFB]"
              >
                {copiedImage ? (
                  <>
                    <Check className="h-4 w-4 text-[#059669]" />
                    <span>복사 완료</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-4 w-4 text-[#6B7280]" />
                    <span>이미지 복사</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
      <ShareModal
        isOpen={shareOpen}
        onClose={() => setShareOpen(false)}
        title={shareTitle}
        summary={shareSummary}
        url={shareUrl}
      />
    </>
  );
}
