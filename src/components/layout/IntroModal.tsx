"use client";

import { GitCompareArrows, MapPin, Route, X } from "lucide-react";
import { useEffect } from "react";

export const INTRO_MODAL_HIDE_UNTIL_KEY = "safety_intro_modal_hide_until";

const DAY_MS = 24 * 60 * 60 * 1000;
const WEEK_MS = 7 * DAY_MS;

export function shouldShowIntroModal(): boolean {
  if (typeof window === "undefined") return false;
  try {
    const raw = window.localStorage.getItem(INTRO_MODAL_HIDE_UNTIL_KEY);
    if (!raw) return true;
    const hideUntil = Number(raw);
    if (!Number.isFinite(hideUntil)) return true;
    return Date.now() >= hideUntil;
  } catch {
    return true;
  }
}

export function saveIntroModalHideUntil(duration: "day" | "week"): void {
  if (typeof window === "undefined") return;
  try {
    const ttl = duration === "day" ? DAY_MS : WEEK_MS;
    window.localStorage.setItem(
      INTRO_MODAL_HIDE_UNTIL_KEY,
      String(Date.now() + ttl)
    );
  } catch {
    // localStorage 차단 환경 무시
  }
}

interface IntroModalProps {
  isOpen: boolean;
  onClose: (hideDuration?: "day" | "week") => void;
}

const GUIDE_ITEMS = [
  {
    icon: MapPin,
    label: "안전 지도",
    desc: "동네 검색이나 '내 위치'로 반경 500m 안전 점수·CCTV·보안등 확인",
  },
  {
    icon: GitCompareArrows,
    label: "동네 비교",
    desc: "이사 예정지나 자주 가는 두 동네의 안전 인프라·4대 범죄 유형 비교",
  },
  {
    icon: Route,
    label: "야간 경로",
    desc: "밤길 이동 시 가로등과 CCTV가 많은 구간 위주로 경로 확인",
  },
];

/**
 * 첫 진입 안내 팝업 모달 (z-[2000], ESC/배경/X 닫기 지원)
 */
export function IntroModal({ isOpen, onClose }: IntroModalProps) {
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[2000] flex items-center justify-center bg-black/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="intro-modal-title"
      onClick={() => onClose()}
    >
      <div
        className="max-h-[85dvh] w-[calc(100%-2rem)] max-w-md overflow-y-auto rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* 상단 제목 + X 닫기 */}
        <div className="flex items-start justify-between gap-3">
          <h2
            id="intro-modal-title"
            className="break-keep text-base font-bold tracking-tight text-[#111827] sm:text-lg"
          >
            동네 안전 지도, 이렇게 활용해 보세요
          </h2>
          <button
            type="button"
            onClick={() => onClose()}
            aria-label="닫기"
            className="-mt-0.5 -mr-1 shrink-0 rounded-lg p-1 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* 본문 리스트 */}
        <ul className="mt-4 space-y-3">
          {GUIDE_ITEMS.map(({ icon: Icon, label, desc }) => (
            <li
              key={label}
              className="flex items-start gap-3 rounded-xl bg-[#F9FAFB] p-3"
            >
              <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-[#2563EB]">
                <Icon className="h-4 w-4" strokeWidth={2} />
              </span>
              <p className="break-keep text-[13px] leading-relaxed text-[#4B5563]">
                <strong className="font-bold text-[#111827]">{label}:</strong>{" "}
                {desc}
              </p>
            </li>
          ))}
        </ul>

        {/* 하단 참고 문구 */}
        <p className="mt-4 break-keep text-[11px] text-[#6B7280]">
          모든 분석 결과는 공공데이터 기반 참고용 정보입니다.
        </p>

        {/* 하단 버튼 영역 */}
        <div className="mt-4 flex items-center justify-between gap-2 border-t border-slate-100 pt-3.5">
          <div className="flex items-center gap-2.5 text-[11px] font-medium text-[#6B7280]">
            <button
              type="button"
              onClick={() => onClose("day")}
              className="whitespace-nowrap transition hover:text-[#111827]"
            >
              오늘 하루 안 보기
            </button>
            <span className="h-3 w-px bg-slate-200" aria-hidden="true" />
            <button
              type="button"
              onClick={() => onClose("week")}
              className="whitespace-nowrap transition hover:text-[#111827]"
            >
              1주일 안 보기
            </button>
          </div>

          <button
            type="button"
            onClick={() => onClose()}
            className="shrink-0 whitespace-nowrap rounded-lg bg-[#2563EB] px-4 py-2 text-xs font-semibold text-white transition hover:bg-blue-700"
          >
            닫기
          </button>
        </div>
      </div>
    </div>
  );
}
