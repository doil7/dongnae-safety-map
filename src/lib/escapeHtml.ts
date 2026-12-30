/**
 * HTML 특수문자 이스케이프 유틸 (Leaflet divIcon HTML 템플릿 등 XSS 방지용)
 */
export function escapeHtml(value: string | number): string {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}
