"use client";

import { ArrowLeft, Compass, Lightbulb, Route, Shield } from "lucide-react";

interface NightRoutePlaceholderProps {
  onBackToScore: () => void;
}

/**
 * 2단계 '야간 안전 경로' 탭 연결을 위한 모듈형 플레이스홀더 컴포넌트
 * 향후 OSRM/Valhalla 경로 탐색 + CCTV·보안등 가중치 라우팅 로직을 이곳에 연결합니다.
 */
export function NightRoutePlaceholder({
  onBackToScore,
}: NightRoutePlaceholderProps) {
  return (
    <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col items-center justify-center px-4 py-12 text-center">
      <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600 shadow-sm">
        <Route className="h-8 w-8" />
      </div>
      <span className="mt-4 rounded-full bg-indigo-100 px-3 py-1 text-xs font-bold text-indigo-700">
        2단계 확장 예정 모듈
      </span>
      <h2 className="mt-3 text-2xl font-bold tracking-tight text-slate-900">
        야간 안전 경로 추천
      </h2>
      <p className="mt-2 max-w-lg text-sm leading-relaxed text-slate-600">
        출발지와 도착지를 입력하면 최단 경로 대신 CCTV·보안등·안전비상벨이
        밀집하고 범죄주의구간을 우회하는 안심 귀갓길을 비교·추천할 예정입니다.
      </p>

      <div className="mt-8 grid w-full max-w-2xl grid-cols-1 gap-3 text-left sm:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <Lightbulb className="h-5 w-5 text-amber-500" />
          <h3 className="mt-2 text-sm font-bold text-slate-900">
            밝은 길 우선 탐색
          </h3>
          <p className="mt-1 text-xs text-slate-500">
            보안등 밀도가 높은 도로 구간에 경로 가중치를 부여합니다.
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <Shield className="h-5 w-5 text-emerald-600" />
          <h3 className="mt-2 text-sm font-bold text-slate-900">
            CCTV·비상벨 연계
          </h3>
          <p className="mt-1 text-xs text-slate-500">
            이동 경로 주변 방범 시설 개수와 사각지대 통과 횟수를 비교합니다.
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <Compass className="h-5 w-5 text-indigo-600" />
          <h3 className="mt-2 text-sm font-bold text-slate-900">
            사각지대 자동 우회
          </h3>
          <p className="mt-1 text-xs text-slate-500">
            1단계에서 탐지한 사각지대 경고 구역을 피해 경로를 제안합니다.
          </p>
        </div>
      </div>

      <button
        type="button"
        onClick={onBackToScore}
        className="mt-8 inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-700"
      >
        <ArrowLeft className="h-4 w-4" />
        안전 지도 탭으로 돌아가기
      </button>
    </main>
  );
}
