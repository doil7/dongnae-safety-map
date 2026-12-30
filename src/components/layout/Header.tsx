"use client";

import { ChevronDown, Globe, ShieldCheck } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useI18n } from "@/components/providers/LanguageProvider";
import { SUPPORTED_LANGS } from "@/lib/i18n";
import type { AppTab } from "@/types/safety";

interface HeaderProps {
  activeTab: AppTab;
  onTabChange: (tab: AppTab) => void;
  onLogoClick?: () => void;
  radiusMeters: number;
  dataSource?: "live" | "mock";
  fallbackReason?: string;
}

/**
 * 화이트 실서비스 유틸리티 톤 상단 헤더 (h-14, 코발트 포인트 + 하단 2px 밑줄 탭 + 4개 국어 스위처)
 */
export function Header({ activeTab, onTabChange, onLogoClick }: HeaderProps) {
  const { lang, setLang, t } = useI18n();
  const [langOpen, setLangOpen] = useState(false);
  const langRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!langOpen) return;
    const onOutside = (e: MouseEvent | TouchEvent) => {
      if (langRef.current && !langRef.current.contains(e.target as Node)) {
        setLangOpen(false);
      }
    };
    document.addEventListener("mousedown", onOutside);
    document.addEventListener("touchstart", onOutside, { passive: true });
    return () => {
      document.removeEventListener("mousedown", onOutside);
      document.removeEventListener("touchstart", onOutside);
    };
  }, [langOpen]);

  const tabs: Array<{
    key: AppTab;
    desktopLabel: string;
    mobileLabel: string;
  }> = [
    {
      key: "score",
      desktopLabel: t.tabs.scoreDesktop,
      mobileLabel: t.tabs.scoreMobile,
    },
    {
      key: "compare",
      desktopLabel: t.tabs.compareDesktop,
      mobileLabel: t.tabs.compareMobile,
    },
    {
      key: "nightRoute",
      desktopLabel: t.tabs.routeDesktop,
      mobileLabel: t.tabs.routeMobile,
    },
  ];

  const currentLangObj =
    SUPPORTED_LANGS.find((l) => l.code === lang) ?? SUPPORTED_LANGS[0];

  return (
    <header className="sticky top-0 z-[1200] h-14 border-b border-slate-200 bg-white">
      <div className="mx-auto flex h-full max-w-[1600px] items-center justify-between gap-2 px-3 sm:gap-4 sm:px-6">
        {/* 좌측 심볼 + 텍스트 로고 (클릭 시 앱 상태 초기화) */}
        <button
          type="button"
          onClick={() => {
            setLangOpen(false);
            (onLogoClick ?? (() => onTabChange("score")))();
          }}
          aria-label="동네 안전 지도 초기화"
          className="relative z-10 inline-flex min-h-[44px] min-w-0 shrink cursor-pointer touch-manipulation select-none items-center gap-1.5 whitespace-nowrap pr-1 text-[13px] font-bold tracking-tight text-[#111827] transition-opacity active:opacity-60 sm:text-lg"
        >
          <ShieldCheck
            className="pointer-events-none h-[18px] w-[18px] shrink-0 text-[#2563EB] sm:h-5 sm:w-5"
            strokeWidth={2}
            aria-hidden="true"
          />
          <span className="pointer-events-none truncate">{t.appName}</span>
        </button>

        {/* 우측 3탭 + 언어 선택 드롭다운 */}
        <div className="flex h-full shrink-0 items-center gap-2.5 sm:gap-6">
          <nav className="flex h-full items-center gap-2.5 sm:gap-7">
            {tabs.map((tab) => {
              const isActive = activeTab === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => onTabChange(tab.key)}
                  className={`relative flex h-full shrink-0 items-center whitespace-nowrap border-b-2 text-[12px] font-semibold transition sm:text-sm ${
                    isActive
                      ? "border-[#2563EB] text-[#111827]"
                      : "border-transparent text-[#6B7280] hover:text-[#111827]"
                  }`}
                >
                  <span className="hidden sm:inline">{tab.desktopLabel}</span>
                  <span className="sm:hidden">{tab.mobileLabel}</span>
                </button>
              );
            })}
          </nav>

          {/* 언어 선택 드롭다운 (z-[600]) */}
          <div ref={langRef} className="relative shrink-0">
            <button
              type="button"
              onClick={() => setLangOpen((v) => !v)}
              aria-label="Select language"
              className="inline-flex min-h-[32px] items-center gap-1 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-1.5 py-1 text-[11px] font-semibold text-[#111827] transition hover:bg-slate-50 sm:min-h-[34px] sm:px-2 sm:text-xs"
            >
              <Globe className="h-3.5 w-3.5 text-[#4B5563]" />
              <span>{currentLangObj.shortLabel}</span>
              <ChevronDown className="hidden h-3 w-3 text-slate-400 sm:block" />
            </button>

            {langOpen && (
              <div className="absolute right-0 top-full z-[1300] mt-1.5 w-32 overflow-hidden rounded-xl border border-slate-200 bg-white py-1 shadow-lg">
                {SUPPORTED_LANGS.map((item) => {
                  const active = item.code === lang;
                  return (
                    <button
                      key={item.code}
                      type="button"
                      onClick={() => {
                        setLang(item.code);
                        setLangOpen(false);
                      }}
                      className={`flex w-full items-center justify-between px-3 py-2 text-left text-xs transition hover:bg-slate-50 ${
                        active
                          ? "font-bold text-[#2563EB]"
                          : "font-medium text-[#111827]"
                      }`}
                    >
                      <span>{item.label}</span>
                      <span className="text-[10px] text-slate-400">
                        {item.shortLabel}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </header>
  );
}
