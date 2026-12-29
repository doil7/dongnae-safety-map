import { CATEGORY_META, type SafetyCategory } from "@/types/safety";

/**
 * MetricBreakdown 우측 안전 분석 카드와 동일한 Lucide 기반 SVG 내부 path
 * (viewBox="0 0 24 24", 흰색 stroke 아이콘)
 */
const CATEGORY_SVG_PATHS: Record<SafetyCategory, string> = {
  // ShieldAlert
  crime:
    '<path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"/><path d="M12 8v4"/><path d="M12 16h.01"/>',
  // CloudRain
  flood:
    '<path d="M4 14.899A7 7 0 1 1 15.71 8h1.79a4.5 4.5 0 0 1 2.5 8.242"/><path d="M16 14v6"/><path d="M8 14v6"/><path d="M12 16v6"/>',
  // Camera
  cctv:
    '<path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z"/><circle cx="12" cy="13" r="3"/>',
  // BellRing
  emergencyBell:
    '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/><path d="M4 2C2.8 3.7 2 5.7 2 8"/><path d="M22 8c0-2.3-.8-4.3-2-6"/>',
  // Lightbulb
  streetLight:
    '<path d="M15 14c.2-1 .7-1.7 1.5-2.5 1-.9 1.5-2.2 1.5-3.5A6 6 0 0 0 6 8c0 1 .2 2.2 1.5 3.5.7.7 1.3 1.5 1.5 2.5"/><path d="M9 18h6"/><path d="M10 22h4"/>',
};

/**
 * Leaflet L.divIcon용 원형 컬러 배지 + 흰색 SVG 아이콘 HTML 문자열 생성
 */
export function buildCategoryMarkerHtml(category: SafetyCategory): string {
  const meta = CATEGORY_META[category];
  const paths = CATEGORY_SVG_PATHS[category];
  const isHazard = meta.group === "hazard";
  const size = isHazard ? 24 : 22;
  const iconSize = isHazard ? 13 : 12;

  return `<div style="
    width:${size}px;
    height:${size}px;
    border-radius:9999px;
    background:${meta.color};
    border:1.75px solid #ffffff;
    box-shadow:0 2px 6px rgba(15,23,42,0.32);
    display:flex;
    align-items:center;
    justify-content:center;
  ">
    <svg xmlns="http://www.w3.org/2000/svg" width="${iconSize}" height="${iconSize}" viewBox="0 0 24 24" fill="none" stroke="#ffffff" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round">
      ${paths}
    </svg>
  </div>`;
}
