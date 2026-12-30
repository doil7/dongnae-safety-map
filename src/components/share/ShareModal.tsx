"use client";

import {
  Check,
  Copy,
  Instagram,
  Link2,
  MessageCircle,
  Share2,
  X,
} from "lucide-react";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useI18n } from "@/components/providers/LanguageProvider";
import type { Lang } from "@/lib/i18n";

const SHARE_COPY: Record<
  Lang,
  {
    modalTitle: string;
    linkSection: string;
    copyLink: string;
    copied: string;
    nativeShare: string;
    quickShare: string;
    kakao: string;
    kakaoToast: string;
    instagram: string;
    instaToast: string;
    copyAll: string;
    copiedAll: string;
    close: string;
  }
> = {
  ko: {
    modalTitle: "공유하기",
    linkSection: "공유 링크",
    copyLink: "링크 복사",
    copied: "복사됨",
    nativeShare: "다른 앱으로 공유",
    quickShare: "바로 공유하기",
    kakao: "카카오톡",
    kakaoToast: "요약+링크가 복사되었습니다. 카카오톡에 붙여넣기 하세요.",
    instagram: "인스타",
    instaToast: "요약+링크가 복사되었습니다. Instagram에 붙여넣기 하세요.",
    copyAll: "요약+링크 복사",
    copiedAll: "복사 완료",
    close: "닫기",
  },
  en: {
    modalTitle: "Share",
    linkSection: "Share link",
    copyLink: "Copy Link",
    copied: "Copied",
    nativeShare: "Share to apps",
    quickShare: "Quick share",
    kakao: "KakaoTalk",
    kakaoToast: "Summary & link copied. Paste it in KakaoTalk.",
    instagram: "Instagram",
    instaToast: "Summary & link copied. Paste it in Instagram.",
    copyAll: "Copy summary + link",
    copiedAll: "Copied",
    close: "Close",
  },
  ja: {
    modalTitle: "共有する",
    linkSection: "共有リンク",
    copyLink: "リンクコピー",
    copied: "コピー済",
    nativeShare: "他のアプリで共有",
    quickShare: "すぐに共有",
    kakao: "カカオ",
    kakaoToast: "要約とリンクをコピーしました。カカオトークに貼り付けてください。",
    instagram: "Instagram",
    instaToast: "要約とリンクをコピーしました。Instagramに貼り付けてください。",
    copyAll: "要約+リンク",
    copiedAll: "コピー済",
    close: "閉じる",
  },
  zh: {
    modalTitle: "分享",
    linkSection: "分享链接",
    copyLink: "复制链接",
    copied: "已复制",
    nativeShare: "分享到其他应用",
    quickShare: "快速分享",
    kakao: "KakaoTalk",
    kakaoToast: "已复制摘要和链接，请在 KakaoTalk 中粘贴。",
    instagram: "Instagram",
    instaToast: "已复制摘要和链接，请在 Instagram 中粘贴。",
    copyAll: "复制摘要+链接",
    copiedAll: "已复制",
    close: "关闭",
  },
};

interface ShareModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  summary: string;
  url: string;
}

/**
 * 공용 공유 모달/시트 (z-[2000], 시스템 공유 + 링크 복사 + X/카카오톡/Threads/인스타/요약+링크)
 */
export function ShareModal({
  isOpen,
  onClose,
  title,
  summary,
  url,
}: ShareModalProps) {
  const { lang } = useI18n();
  const c = SHARE_COPY[lang];
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedAll, setCopiedAll] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [canNativeShare, setCanNativeShare] = useState(false);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
    setCanNativeShare(
      typeof navigator !== "undefined" && typeof navigator.share === "function"
    );
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [isOpen, onClose]);

  if (!isOpen || !mounted) return null;

  const fullText = `${title}\n${summary}`;
  const fullWithUrl = `${fullText}\n${url}`;

  const showToast = (msg: string) => {
    setToastMsg(msg);
    window.setTimeout(() => setToastMsg(null), 2600);
  };

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      // 무시
    }
  };

  const handleCopyAll = async () => {
    try {
      await navigator.clipboard.writeText(fullWithUrl);
      setCopiedAll(true);
      setTimeout(() => setCopiedAll(false), 2000);
    } catch {
      // 무시
    }
  };

  const handleNativeShare = async () => {
    try {
      await navigator.share({ title, text: summary, url });
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") return;
    }
  };

  const handleKakaoShare = () => {
    // iOS Safari 사용자 제스처 만료 방지: navigator.share 지원 시 await 없이 즉시 호출
    if (canNativeShare) {
      void handleNativeShare();
      return;
    }
    void navigator.clipboard?.writeText(fullWithUrl).catch(() => {});
    showToast(c.kakaoToast);
  };

  const handleInstagramShare = () => {
    if (canNativeShare) {
      void handleNativeShare();
      return;
    }
    void navigator.clipboard?.writeText(fullWithUrl).catch(() => {});
    showToast(c.instaToast);
    window.open("https://www.instagram.com/", "_blank", "noopener,noreferrer");
  };

  const xUrl = `https://twitter.com/intent/tweet?text=${encodeURIComponent(fullText)}&url=${encodeURIComponent(url)}`;
  const threadsUrl = `https://www.threads.net/intent/post?text=${encodeURIComponent(fullWithUrl)}`;

  return createPortal(
    <div
      className="fixed inset-0 z-[2000] flex items-end justify-center bg-black/50 p-0 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      onClick={onClose}
      onTouchStart={(e) => e.stopPropagation()}
      onTouchMove={(e) => e.stopPropagation()}
      onTouchEnd={(e) => e.stopPropagation()}
      onPointerDown={(e) => e.stopPropagation()}
      onWheel={(e) => e.stopPropagation()}
    >
      <div
        className="max-h-[85dvh] w-full touch-auto space-y-4 overflow-y-auto overscroll-contain rounded-t-2xl border border-slate-200 bg-white p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] shadow-2xl sm:max-w-md sm:rounded-2xl sm:pb-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <h3 className="text-base font-bold text-[#111827]">
              {c.modalTitle}
            </h3>
            <p className="mt-0.5 truncate text-xs font-medium text-[#4B5563]">
              {title}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={c.close}
            className="shrink-0 rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <p className="break-keep rounded-xl bg-[#F9FAFB] px-3 py-2 text-xs leading-relaxed text-[#4B5563]">
          {summary}
        </p>

        {/* 시스템 공유 (지원 브라우저) */}
        {canNativeShare && (
          <button
            type="button"
            onClick={() => void handleNativeShare()}
            className="flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl bg-[#2563EB] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-700"
          >
            <Share2 className="h-4 w-4" />
            <span>{c.nativeShare}</span>
          </button>
        )}

        {/* 링크 복사 영역 */}
        <div className="space-y-1.5">
          <p className="text-[11px] font-semibold text-[#6B7280]">
            {c.linkSection}
          </p>
          <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-[#F9FAFB] p-1.5 pl-3">
            <span className="min-w-0 flex-1 truncate text-xs text-[#4B5563]">
              {url}
            </span>
            <button
              type="button"
              onClick={() => void handleCopyLink()}
              className="inline-flex min-h-[34px] shrink-0 items-center gap-1 whitespace-nowrap rounded-lg bg-[#111827] px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-700"
            >
              {copiedLink ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-300" />
                  <span>{c.copied}</span>
                </>
              ) : (
                <>
                  <Link2 className="h-3.5 w-3.5" />
                  <span>{c.copyLink}</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* 바로 공유하기 (X / 카카오톡 / Threads / 인스타 / 요약+링크 복사) */}
        <div className="space-y-2">
          <p className="text-[11px] font-semibold text-[#6B7280]">
            {c.quickShare}
          </p>
          <div className="grid grid-cols-5 gap-1.5 text-[10px] font-semibold text-[#4B5563]">
            <a
              href={xUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex flex-col items-center gap-1 rounded-xl border border-slate-200 bg-white py-2.5 transition hover:bg-slate-50"
            >
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-slate-900 text-xs font-bold text-white">
                X
              </span>
              <span>X</span>
            </a>

            <button
              type="button"
              onClick={() => void handleKakaoShare()}
              className="flex flex-col items-center gap-1 rounded-xl border border-slate-200 bg-white py-2.5 transition hover:bg-slate-50"
            >
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#FEE500] text-[#3C1E1E]">
                <MessageCircle className="h-3.5 w-3.5 fill-[#3C1E1E]" />
              </span>
              <span className="whitespace-nowrap">{c.kakao}</span>
            </button>

            <a
              href={threadsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex flex-col items-center gap-1 rounded-xl border border-slate-200 bg-white py-2.5 transition hover:bg-slate-50"
            >
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-slate-800 text-xs font-bold text-white">
                @
              </span>
              <span>Threads</span>
            </a>

            <button
              type="button"
              onClick={() => void handleInstagramShare()}
              className="flex flex-col items-center gap-1 rounded-xl border border-slate-200 bg-white py-2.5 transition hover:bg-slate-50"
            >
              <span
                className="flex h-7 w-7 items-center justify-center rounded-full text-white"
                style={{
                  background:
                    "linear-gradient(135deg, #f58529 0%, #dd2a7b 55%, #8134af 100%)",
                }}
              >
                <Instagram className="h-3.5 w-3.5" />
              </span>
              <span className="whitespace-nowrap">{c.instagram}</span>
            </button>

            <button
              type="button"
              onClick={() => void handleCopyAll()}
              className="flex flex-col items-center gap-1 rounded-xl border border-slate-200 bg-white py-2.5 transition hover:bg-slate-50"
            >
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-slate-100 text-slate-700">
                {copiedAll ? (
                  <Check className="h-3.5 w-3.5 text-emerald-600" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
              </span>
              <span className="truncate">
                {copiedAll ? c.copiedAll : c.copyAll}
              </span>
            </button>
          </div>
        </div>

        {toastMsg && (
          <p className="rounded-lg bg-slate-900 px-3 py-2 text-center text-[11px] font-medium text-white">
            {toastMsg}
          </p>
        )}
      </div>
    </div>,
    document.body
  );
}
