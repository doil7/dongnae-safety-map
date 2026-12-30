"use client";

import { useState } from "react";
import { useI18n } from "@/components/providers/LanguageProvider";

export interface RadarAxis {
  key: string;
  label: string;
  scoreA: number; // 0~100 정규화
  scoreB: number; // 0~100 정규화
  rawA: string;
  rawB: string;
}

interface CompareRadarChartProps {
  nameA: string;
  nameB: string;
  axes: RadarAxis[];
}

const COLOR_A = "#1e293b"; // 딥 슬레이트
const COLOR_B = "#2563eb"; // 뮤트 코발트

/**
 * 외부 패키지 없이 순수 SVG로 그린 5축 밸런스 레이더 차트
 */
export function CompareRadarChart({
  nameA,
  nameB,
  axes,
}: CompareRadarChartProps) {
  const { lang } = useI18n();
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const hoverHint =
    lang === "en"
      ? "Hover over a point or label to view exact values."
      : lang === "ja"
        ? "各軸の点またはラベルにカーソルを合わせて詳細を確認。"
        : lang === "zh"
          ? "将鼠标悬停在顶点或标签上查看原始数值。"
          : "각 축의 점이나 라벨에 마우스를 올려 원수치를 확인하세요.";

  const width = 320;
  const height = 248;
  const cx = width / 2;
  const cy = height / 2 + 8;
  const maxR = 80;
  const levels = [25, 50, 75, 100];

  const getPoint = (idx: number, value: number) => {
    const angle = (-Math.PI / 2) + (idx * 2 * Math.PI) / axes.length;
    const r = (Math.max(0, Math.min(100, value)) / 100) * maxR;
    return {
      x: cx + r * Math.cos(angle),
      y: cy + r * Math.sin(angle),
    };
  };

  const polygonPoints = (values: number[]) =>
    values
      .map((v, idx) => {
        const pt = getPoint(idx, v);
        return `${pt.x.toFixed(1)},${pt.y.toFixed(1)}`;
      })
      .join(" ");

  const pointsA = polygonPoints(axes.map((a) => a.scoreA));
  const pointsB = polygonPoints(axes.map((a) => a.scoreB));

  return (
    <div className="flex flex-col items-center">
      <div className="relative w-full max-w-[300px]">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="h-auto w-full overflow-visible"
        >
          {/* 동심 오각형 격자 */}
          {levels.map((lv) => (
            <polygon
              key={lv}
              points={polygonPoints(axes.map(() => lv))}
              fill="none"
              stroke="#e2e8f0"
              strokeWidth={lv === 100 ? 1.5 : 1}
              strokeDasharray={lv === 100 ? undefined : "3 3"}
            />
          ))}

          {/* 축 선 */}
          {axes.map((axis, idx) => {
            const outer = getPoint(idx, 100);
            return (
              <line
                key={axis.key}
                x1={cx}
                y1={cy}
                x2={outer.x}
                y2={outer.y}
                stroke="#e2e8f0"
                strokeWidth={1}
              />
            );
          })}

          {/* A 영역 (딥 슬레이트 반투명) */}
          <polygon
            points={pointsA}
            fill={COLOR_A}
            fillOpacity={0.2}
            stroke={COLOR_A}
            strokeWidth={2}
          />

          {/* B 영역 (코발트 반투명) */}
          <polygon
            points={pointsB}
            fill={COLOR_B}
            fillOpacity={0.2}
            stroke={COLOR_B}
            strokeWidth={2}
          />

          {/* 꼭짓점 점 & 인터랙티브 영역 */}
          {axes.map((axis, idx) => {
            const ptA = getPoint(idx, axis.scoreA);
            const ptB = getPoint(idx, axis.scoreB);
            const lbl = getPoint(idx, 134);
            const isHovered = hoveredIdx === idx;
            const textAnchor =
              lbl.x < cx - 18 ? "end" : lbl.x > cx + 18 ? "start" : "middle";
            return (
              <g
                key={axis.key}
                className="cursor-pointer"
                onMouseEnter={() => setHoveredIdx(idx)}
                onMouseLeave={() => setHoveredIdx(null)}
              >
                <circle
                  cx={ptA.x}
                  cy={ptA.y}
                  r={isHovered ? 5 : 3.5}
                  fill={COLOR_A}
                  stroke="#ffffff"
                  strokeWidth={1.5}
                />
                <circle
                  cx={ptB.x}
                  cy={ptB.y}
                  r={isHovered ? 5 : 3.5}
                  fill={COLOR_B}
                  stroke="#ffffff"
                  strokeWidth={1.5}
                />
                <text
                  x={lbl.x}
                  y={lbl.y}
                  textAnchor={textAnchor}
                  dominantBaseline="middle"
                  fontSize="11"
                  fontWeight={isHovered ? 800 : 600}
                  fill={isHovered ? "#0f172a" : "#475569"}
                >
                  {axis.label}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      {/* 범례 및 호버 수치 */}
      <div className="mt-1 flex flex-wrap items-center justify-center gap-3 text-[11px] font-semibold">
        <span className="inline-flex items-center gap-1.5 text-slate-800">
          <span className="h-2.5 w-2.5 rounded-full bg-[#1E293B]" />
          A · {nameA}
        </span>
        <span className="inline-flex items-center gap-1.5 text-[#2563EB]">
          <span className="h-2.5 w-2.5 rounded-full bg-[#2563EB]" />
          B · {nameB}
        </span>
      </div>

      <div className="mt-2 min-h-[32px] w-full rounded-lg bg-slate-50 px-3 py-1.5 text-center text-[11px] text-slate-600">
        {hoveredIdx !== null ? (
          <>
            <strong className="text-slate-900">{axes[hoveredIdx].label}:</strong>{" "}
            <span className="font-semibold text-slate-800">
              A {axes[hoveredIdx].rawA}
            </span>{" "}
            vs{" "}
            <span className="font-semibold text-[#2563EB]">
              B {axes[hoveredIdx].rawB}
            </span>
          </>
        ) : (
          <span>{hoverHint}</span>
        )}
      </div>
    </div>
  );
}
