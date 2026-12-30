"use client";

import { ShieldCheck } from "lucide-react";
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
 * 화이트 실서비스 유틸리티 톤 상단 헤더 (h-14, 코발트 포인트 + 하단 2px 밑줄 탭)
 */
export function Header({ activeTab, onTabChange, onLogoClick }: HeaderProps) {
  const tabs: Array<{
    key: AppTab;
    desktopLabel: string;
    mobileLabel: string;
  }> = [
    { key: "score", desktopLabel: "안전 지도", mobileLabel: "지도" },
    { key: "compare", desktopLabel: "동네 비교", mobileLabel: "비교" },
    { key: "nightRoute", desktopLabel: "야간 안전 경로", mobileLabel: "경로" },
  ];

  return (
    <header className="sticky top-0 z-30 h-14 border-b border-slate-200 bg-white">
      <div className="mx-auto flex h-full max-w-[1600px] items-center justify-between gap-4 px-4 sm:px-6">
        {/* 좌측 심볼 + 텍스트 로고 (클릭 시 앱 상태 초기화) */}
        <button
          type="button"
          onClick={onLogoClick ?? (() => onTabChange("score"))}
          aria-label="동네 안전 지도 초기화"
          className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap text-base font-bold tracking-tight text-[#111827] transition-opacity active:opacity-75 sm:text-lg"
        >
          <ShieldCheck
            className="h-5 w-5 shrink-0 text-[#2563EB]"
            strokeWidth={2}
            aria-hidden="true"
          />
          <span>동네 안전 지도</span>
        </button>

        {/* 우측 3탭 (코발트 하단 2px 밑줄 active) */}
        <nav className="flex h-full items-center gap-4 sm:gap-7">
          {tabs.map((tab) => {
            const isActive = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => onTabChange(tab.key)}
                className={`relative flex h-full items-center whitespace-nowrap border-b-2 text-[13px] font-semibold transition sm:text-sm ${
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
      </div>
    </header>
  );
}
