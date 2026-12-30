import { DICT, buildLocalizedSummary, type Lang } from "@/lib/i18n";
import { formatRadiusLabel } from "@/lib/safety/scoring";
import { CRIME_SUBTYPE_WMS_CONFIG } from "@/lib/safety/wmsConfig";
import type {
  CompareLocation,
  CrimeSubtypeKey,
  SafetyGrade,
  SafetyScoreResponse,
} from "@/types/safety";

const FONT_STACK =
  '"Pretendard Variable", "Pretendard", "Apple SD Gothic Neo", "Malgun Gothic", "Noto Sans KR", sans-serif';

const GRADE_COLORS: Record<
  SafetyGrade,
  { main: string; soft: string; border: string }
> = {
  안전: { main: "#059669", soft: "#ecfdf5", border: "#a7f3d0" },
  양호: { main: "#0284c7", soft: "#f0f9ff", border: "#bae6fd" },
  주의: { main: "#d97706", soft: "#fffbeb", border: "#fde68a" },
  위험: { main: "#dc2626", soft: "#fef2f2", border: "#fecaca" },
};

const WATERMARK_TITLE = "동네 안전 지도 · dongnae-safety-map.vercel.app";
const SOURCE_FOOTER =
  "공공데이터 기반 참고 지표 · 행정안전부 생활안전지도 · 공공데이터포털";

/** 단일 동네 공유 URL 생성 (좌표 소수점 5자리) */
export function buildSingleShareUrl(params: {
  lat: number;
  lng: number;
  radius: number;
  crimeType: CrimeSubtypeKey;
  name?: string;
}): string {
  const qs = new URLSearchParams({
    lat: params.lat.toFixed(5),
    lng: params.lng.toFixed(5),
    radius: String(params.radius),
    crimeType: params.crimeType,
  });
  if (params.name) qs.set("name", params.name);
  if (typeof window === "undefined") return `/?${qs.toString()}`;
  return `${window.location.origin}/?${qs.toString()}`;
}

/** 두 동네 비교 공유 URL 생성 */
export function buildCompareShareUrl(params: {
  a: CompareLocation;
  b: CompareLocation;
  radius: number;
  crimeType: CrimeSubtypeKey;
}): string {
  const qs = new URLSearchParams({
    tab: "compare",
    aLat: params.a.lat.toFixed(5),
    aLng: params.a.lng.toFixed(5),
    aName: params.a.name,
    bLat: params.b.lat.toFixed(5),
    bLng: params.b.lng.toFixed(5),
    bName: params.b.name,
    radius: String(params.radius),
    crimeType: params.crimeType,
  });
  if (typeof window === "undefined") return `/?${qs.toString()}`;
  return `${window.location.origin}/?${qs.toString()}`;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const words = text.split(" ");
  const lines: string[] = [];
  let line = "";
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = word;
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);
  return lines;
}

function formatDateKR(iso?: string): string {
  const d = iso ? new Date(iso) : new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}.${m}.${day}`;
}

function calcDensity(count: number, radiusMeters: number): string {
  const areaKm2 = Math.max(Math.PI * (radiusMeters / 1000) ** 2, 0.01);
  return (count / areaKm2).toFixed(1);
}

/**
 * 단일 동네 안전 지도 리포트 카드 (1080×1350 PNG Data URL)
 */
export async function renderSingleReportCardDataUrl(
  report: SafetyScoreResponse,
  crimeType: CrimeSubtypeKey,
  lang: Lang = "ko"
): Promise<string> {
  if (typeof document !== "undefined" && document.fonts?.ready) {
    await document.fonts.ready;
  }

  const t = DICT[lang];
  const width = 1080;
  const height = 1350;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas 2D 컨텍스트를 생성할 수 없습니다.");

  const gradeColor = GRADE_COLORS[report.grade];
  const radiusLabel = formatRadiusLabel(report.radiusMeters);
  const crimeLabel = t.crimeTypes[crimeType] ?? t.crimeTypes.all;
  const locationTitle = report.locationName ?? t.panel.defaultLocationName;
  const localizedSummary = buildLocalizedSummary(report, crimeType, lang);

  // 배경
  ctx.fillStyle = "#f8fafc";
  ctx.fillRect(0, 0, width, height);

  // 상단 다크 헤더
  ctx.fillStyle = "#0f172a";
  ctx.fillRect(0, 0, width, 200);

  ctx.fillStyle = "#94a3b8";
  ctx.font = `600 24px ${FONT_STACK}`;
  ctx.fillText(t.appName, 72, 74);

  ctx.fillStyle = "#ffffff";
  ctx.font = `800 52px ${FONT_STACK}`;
  ctx.fillText(locationTitle.slice(0, 18), 72, 138);

  // 헤더 메타 칩 (반경 · 범죄 유형 · 날짜)
  const metaText = `반경 ${radiusLabel} · 범죄유형: ${crimeLabel} · ${formatDateKR(report.analyzedAt)}`;
  ctx.fillStyle = "#cbd5e1";
  ctx.font = `500 24px ${FONT_STACK}`;
  ctx.fillText(metaText, 72, 178);

  // 핵심 점수 카드
  drawRoundedRect(ctx, 64, 240, width - 128, 300, 32);
  ctx.fillStyle = gradeColor.soft;
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = gradeColor.border;
  ctx.stroke();

  // 원형 점수 게이지
  const gx = 216;
  const gy = 390;
  const gr = 96;
  ctx.beginPath();
  ctx.arc(gx, gy, gr, 0, Math.PI * 2);
  ctx.strokeStyle = "#e2e8f0";
  ctx.lineWidth = 22;
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(
    gx,
    gy,
    gr,
    -Math.PI / 2,
    -Math.PI / 2 + (Math.PI * 2 * Math.max(0, Math.min(100, report.score))) / 100
  );
  ctx.strokeStyle = gradeColor.main;
  ctx.lineWidth = 22;
  ctx.lineCap = "round";
  ctx.stroke();

  ctx.textAlign = "center";
  ctx.fillStyle = gradeColor.main;
  ctx.font = `800 68px ${FONT_STACK}`;
  ctx.fillText(String(report.score), gx, gy + 16);
  ctx.fillStyle = "#64748b";
  ctx.font = `600 22px ${FONT_STACK}`;
  ctx.fillText("/ 100점", gx, gy + 50);
  ctx.textAlign = "left";

  // 등급 배지
  drawRoundedRect(ctx, 356, 300, 240, 48, 24);
  ctx.fillStyle = "#ffffff";
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = gradeColor.border;
  ctx.stroke();
  ctx.fillStyle = gradeColor.main;
  ctx.font = `700 24px ${FONT_STACK}`;
  ctx.fillText(t.grades[report.grade], 386, 333);

  // 한 줄 요약 (줄바꿈)
  ctx.fillStyle = "#1e293b";
  ctx.font = `600 27px ${FONT_STACK}`;
  const summaryLines = wrapText(ctx, localizedSummary, 600).slice(0, 3);
  summaryLines.forEach((line, idx) => {
    ctx.fillText(line, 356, 396 + idx * 38);
  });

  // 위험 요소 섹션
  ctx.fillStyle = "#334155";
  ctx.font = `700 28px ${FONT_STACK}`;
  ctx.fillText(`위험 요소 (반경 ${radiusLabel})`, 68, 602);

  const crimeMetric = report.wmsRisk?.crime;
  const floodMetric = report.wmsRisk?.flood;

  // 범죄주의 카드
  drawRoundedRect(ctx, 64, 626, 464, 190, 24);
  ctx.fillStyle = "#fef2f2";
  ctx.fill();
  ctx.strokeStyle = "#fecaca";
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.fillStyle = "#991b1b";
  ctx.font = `700 26px ${FONT_STACK}`;
  ctx.fillText(`범죄주의 (${crimeLabel})`, 96, 676);

  ctx.fillStyle = "#dc2626";
  ctx.font = `800 52px ${FONT_STACK}`;
  ctx.fillText(
    crimeMetric ? `${crimeMetric.areaPercent.toFixed(1)}%` : `${report.counts.crime}건`,
    96,
    744
  );

  ctx.fillStyle = "#475569";
  ctx.font = `600 24px ${FONT_STACK}`;
  ctx.fillText(
    crimeMetric
      ? `${crimeMetric.level} · 평균 ${crimeMetric.avgGrade}등급 · ${crimeMetric.penalty.toFixed(1)}점`
      : `${report.breakdown.crimePenalty.toFixed(1)}점`,
    96,
    788
  );

  // 침수흔적 카드
  drawRoundedRect(ctx, 552, 626, 464, 190, 24);
  ctx.fillStyle = "#eff6ff";
  ctx.fill();
  ctx.strokeStyle = "#bfdbfe";
  ctx.stroke();

  ctx.fillStyle = "#1e40af";
  ctx.font = `700 26px ${FONT_STACK}`;
  ctx.fillText("침수흔적", 584, 676);

  ctx.fillStyle = "#2563eb";
  ctx.font = `800 52px ${FONT_STACK}`;
  ctx.fillText(
    floodMetric ? `${floodMetric.areaPercent.toFixed(1)}%` : `${report.counts.flood}건`,
    584,
    744
  );

  ctx.fillStyle = "#475569";
  ctx.font = `600 24px ${FONT_STACK}`;
  ctx.fillText(
    floodMetric
      ? `${floodMetric.level} · 평균 ${floodMetric.avgGrade}등급 · ${floodMetric.penalty.toFixed(1)}점`
      : `${report.breakdown.floodPenalty.toFixed(1)}점`,
    584,
    788
  );

  // 방범 시설 섹션
  ctx.fillStyle = "#334155";
  ctx.font = `700 28px ${FONT_STACK}`;
  ctx.fillText(`방범 시설 (반경 ${radiusLabel})`, 68, 878);

  const facilities = [
    {
      label: "CCTV",
      value: `${report.counts.cctv}대`,
      bonus: `+${report.breakdown.cctvBonus.toFixed(1)}점`,
      bg: "#ecfdf5",
      border: "#a7f3d0",
      text: "#059669",
    },
    {
      label: "안전비상벨",
      value: `${report.counts.emergencyBell}개`,
      bonus: `+${report.breakdown.emergencyBellBonus.toFixed(1)}점`,
      bg: "#f5f3ff",
      border: "#ddd6fe",
      text: "#7c3aed",
    },
    {
      label: "보안등",
      value: `${report.counts.streetLight}개`,
      bonus: `+${report.breakdown.streetLightBonus.toFixed(1)}점`,
      bg: "#fffbeb",
      border: "#fde68a",
      text: "#d97706",
    },
  ];

  facilities.forEach((f, idx) => {
    const x = 64 + idx * 324;
    drawRoundedRect(ctx, x, 902, 304, 156, 24);
    ctx.fillStyle = f.bg;
    ctx.fill();
    ctx.strokeStyle = f.border;
    ctx.stroke();

    ctx.fillStyle = "#334155";
    ctx.font = `700 24px ${FONT_STACK}`;
    ctx.fillText(f.label, x + 28, 948);

    ctx.fillStyle = f.text;
    ctx.font = `800 44px ${FONT_STACK}`;
    ctx.fillText(f.value, x + 28, 1004);

    ctx.fillStyle = "#64748b";
    ctx.font = `600 21px ${FONT_STACK}`;
    ctx.fillText(f.bonus, x + 28, 1036);
  });

  // 사각지대/커버리지 요약 카드
  drawRoundedRect(ctx, 64, 1094, width - 128, 130, 24);
  ctx.fillStyle = report.blindSpot.isWarning ? "#fffbeb" : "#ecfdf5";
  ctx.fill();
  ctx.strokeStyle = report.blindSpot.isWarning ? "#fde68a" : "#a7f3d0";
  ctx.stroke();

  ctx.fillStyle = report.blindSpot.isWarning ? "#b45309" : "#047857";
  ctx.font = `700 28px ${FONT_STACK}`;
  ctx.fillText(
    `${report.blindSpot.label} · 커버리지 ${report.blindSpot.coverageRatio}%`,
    96,
    1146
  );

  ctx.fillStyle = "#334155";
  ctx.font = `500 22px ${FONT_STACK}`;
  const reasonText =
    report.blindSpot.reasons[0] ??
    "위험 면적 대비 방범 시설 밀도가 균형 있게 유지되고 있습니다.";
  ctx.fillText(reasonText.slice(0, 48), 96, 1192);

  // 하단 워터마크 + 참고 안내
  ctx.textAlign = "center";
  ctx.fillStyle = "#0f172a";
  ctx.font = `700 22px ${FONT_STACK}`;
  ctx.fillText(t.share.watermark, width / 2, 1278);

  ctx.fillStyle = "#64748b";
  ctx.font = `500 19px ${FONT_STACK}`;
  ctx.fillText(t.share.footer, width / 2, 1312);
  ctx.textAlign = "left";

  return canvas.toDataURL("image/png");
}

/**
 * 두 동네 비교(A vs B) 리포트 카드 (1080×1350 PNG Data URL)
 */
export async function renderCompareReportCardDataUrl(params: {
  reportA: SafetyScoreResponse;
  reportB: SafetyScoreResponse;
  nameA: string;
  nameB: string;
  radiusMeters: number;
  crimeType: CrimeSubtypeKey;
}): Promise<string> {
  if (typeof document !== "undefined" && document.fonts?.ready) {
    await document.fonts.ready;
  }

  const { reportA, reportB, nameA, nameB, radiusMeters, crimeType } = params;
  const width = 1080;
  const height = 1350;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas 2D 컨텍스트를 생성할 수 없습니다.");

  const radiusLabel = formatRadiusLabel(radiusMeters);
  const crimeLabel = CRIME_SUBTYPE_WMS_CONFIG[crimeType]?.label ?? "전체";
  const diff = reportA.score - reportB.score;

  // 배경
  ctx.fillStyle = "#f8fafc";
  ctx.fillRect(0, 0, width, height);

  // 헤더
  ctx.fillStyle = "#0f172a";
  ctx.fillRect(0, 0, width, 180);
  ctx.fillStyle = "#94a3b8";
  ctx.font = `600 24px ${FONT_STACK}`;
  ctx.fillText("동네 안전 비교 리포트 (A vs B)", 64, 68);
  ctx.fillStyle = "#ffffff";
  ctx.font = `800 44px ${FONT_STACK}`;
  ctx.fillText(`${nameA.slice(0, 10)} vs ${nameB.slice(0, 10)}`, 64, 126);
  ctx.fillStyle = "#cbd5e1";
  ctx.font = `500 22px ${FONT_STACK}`;
  ctx.fillText(
    `반경 ${radiusLabel} · 범죄유형: ${crimeLabel} · ${formatDateKR(reportA.analyzedAt)}`,
    64,
    160
  );

  // 종합 승자 배너
  drawRoundedRect(ctx, 64, 212, width - 128, 76, 20);
  ctx.fillStyle = diff === 0 ? "#f1f5f9" : "#ecfdf5";
  ctx.fill();
  ctx.strokeStyle = diff === 0 ? "#cbd5e1" : "#a7f3d0";
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.textAlign = "center";
  ctx.fillStyle = diff === 0 ? "#334155" : "#047857";
  ctx.font = `700 30px ${FONT_STACK}`;
  ctx.fillText(
    diff === 0
      ? `두 동네의 안전 점수가 ${reportA.score}점으로 동일합니다`
      : diff > 0
        ? `${nameA}가 ${nameB}보다 총점 +${diff}점 높습니다`
        : `${nameB}가 ${nameA}보다 총점 +${Math.abs(diff)}점 높습니다`,
    width / 2,
    262
  );
  ctx.textAlign = "left";

  // A / B 상단 점수 카드
  const renderScoreBox = (x: number, title: string, r: SafetyScoreResponse) => {
    const gc = GRADE_COLORS[r.grade];
    drawRoundedRect(ctx, x, 316, 464, 180, 24);
    ctx.fillStyle = gc.soft;
    ctx.fill();
    ctx.strokeStyle = gc.border;
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = "#0f172a";
    ctx.font = `700 28px ${FONT_STACK}`;
    ctx.fillText(title.slice(0, 14), x + 28, 366);

    ctx.fillStyle = gc.main;
    ctx.font = `800 68px ${FONT_STACK}`;
    ctx.fillText(`${r.score}점`, x + 28, 452);

    ctx.fillStyle = "#475569";
    ctx.font = `700 26px ${FONT_STACK}`;
    ctx.fillText(`등급 · ${r.grade}`, x + 240, 446);
  };

  renderScoreBox(64, nameA, reportA);
  renderScoreBox(552, nameB, reportB);

  // 비교 테이블 행
  const tableRows: Array<{ label: string; a: string; b: string }> = [
    {
      label: `범죄주의 (${crimeLabel})`,
      a: reportA.wmsRisk
        ? `${reportA.wmsRisk.crime.areaPercent.toFixed(1)}% (${reportA.wmsRisk.crime.level})`
        : `${reportA.counts.crime}건`,
      b: reportB.wmsRisk
        ? `${reportB.wmsRisk.crime.areaPercent.toFixed(1)}% (${reportB.wmsRisk.crime.level})`
        : `${reportB.counts.crime}건`,
    },
    {
      label: "범죄 감점",
      a: `${reportA.breakdown.crimePenalty.toFixed(1)}점`,
      b: `${reportB.breakdown.crimePenalty.toFixed(1)}점`,
    },
    {
      label: "침수흔적",
      a: reportA.wmsRisk
        ? `${reportA.wmsRisk.flood.areaPercent.toFixed(1)}% (${reportA.wmsRisk.flood.penalty.toFixed(1)}점)`
        : `${reportA.counts.flood}건`,
      b: reportB.wmsRisk
        ? `${reportB.wmsRisk.flood.areaPercent.toFixed(1)}% (${reportB.wmsRisk.flood.penalty.toFixed(1)}점)`
        : `${reportB.counts.flood}건`,
    },
    {
      label: "CCTV (개/km²)",
      a: `${reportA.counts.cctv}대 (${calcDensity(reportA.counts.cctv, radiusMeters)})`,
      b: `${reportB.counts.cctv}대 (${calcDensity(reportB.counts.cctv, radiusMeters)})`,
    },
    {
      label: "안전비상벨 (개/km²)",
      a: `${reportA.counts.emergencyBell}개 (${calcDensity(reportA.counts.emergencyBell, radiusMeters)})`,
      b: `${reportB.counts.emergencyBell}개 (${calcDensity(reportB.counts.emergencyBell, radiusMeters)})`,
    },
    {
      label: "보안등 (개/km²)",
      a: `${reportA.counts.streetLight}개 (${calcDensity(reportA.counts.streetLight, radiusMeters)})`,
      b: `${reportB.counts.streetLight}개 (${calcDensity(reportB.counts.streetLight, radiusMeters)})`,
    },
    {
      label: "사각지대 커버리지",
      a: `${reportA.blindSpot.coverageRatio}% (${reportA.blindSpot.label})`,
      b: `${reportB.blindSpot.coverageRatio}% (${reportB.blindSpot.label})`,
    },
  ];

  drawRoundedRect(ctx, 64, 528, width - 128, 700, 24);
  ctx.fillStyle = "#ffffff";
  ctx.fill();
  ctx.strokeStyle = "#e2e8f0";
  ctx.stroke();

  // 테이블 헤더
  ctx.fillStyle = "#64748b";
  ctx.font = `700 22px ${FONT_STACK}`;
  ctx.fillText("비교 항목", 96, 580);
  ctx.fillText(nameA.slice(0, 12), 410, 580);
  ctx.fillText(nameB.slice(0, 12), 720, 580);

  tableRows.forEach((row, idx) => {
    const y = 636 + idx * 84;
    ctx.strokeStyle = "#f1f5f9";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(88, y - 34);
    ctx.lineTo(width - 88, y - 34);
    ctx.stroke();

    ctx.fillStyle = "#334155";
    ctx.font = `700 23px ${FONT_STACK}`;
    ctx.fillText(row.label, 96, y + 12);

    ctx.fillStyle = "#0f172a";
    ctx.font = `600 22px ${FONT_STACK}`;
    ctx.fillText(row.a, 410, y + 12);
    ctx.fillText(row.b, 720, y + 12);
  });

  // 하단 워터마크 + 참고 안내
  ctx.textAlign = "center";
  ctx.fillStyle = "#0f172a";
  ctx.font = `700 22px ${FONT_STACK}`;
  ctx.fillText(WATERMARK_TITLE, width / 2, 1278);

  ctx.fillStyle = "#64748b";
  ctx.font = `500 19px ${FONT_STACK}`;
  ctx.fillText(SOURCE_FOOTER, width / 2, 1312);
  ctx.textAlign = "left";

  return canvas.toDataURL("image/png");
}
