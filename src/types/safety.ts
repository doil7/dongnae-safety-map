/**
 * 동네 안전 지도 & 사각지대 분석 웹앱 공통 타입 정의
 * - 1단계: 안전 지도 및 사각지대 분석
 * - 향후 확장: 야간 안전 경로 탭, 공유용 리포트 카드에서 동일 타입 재사용
 */

/** 생활안전지도 데이터 카테고리 5종 */
export type SafetyCategory =
  | "crime" // 범죄주의구간 (위험 요소)
  | "flood" // 침수흔적 (위험 요소)
  | "cctv" // CCTV (방범 시설)
  | "streetLight" // 보안등 (방범 시설)
  | "emergencyBell"; // 안전비상벨 (방범 시설)

/** 위험 요소 여부 */
export type HazardCategory = "crime" | "flood";

/** 방범 시설 여부 */
export type FacilityCategory = "cctv" | "streetLight" | "emergencyBell";

/** 위경도 좌표 */
export interface LatLng {
  lat: number;
  lng: number;
}

/** 개별 안전/위험 지점 피처 */
export interface SafetyFeature {
  /** 고유 식별자 */
  id: string;
  /** 데이터 분류 */
  category: SafetyCategory;
  /** 위도 */
  lat: number;
  /** 경도 */
  lng: number;
  /** 지점 이름 또는 설명 제목 */
  title: string;
  /** 상세 설명 (팝업 노출용) */
  description?: string;
  /** 위험도 등급 (1: 낮음, 2: 보통, 3: 높음) - 위험 요소에만 사용 */
  severity?: 1 | 2 | 3;
  /** 기준 좌표로부터의 직선 거리(미터) */
  distanceMeters?: number;
  /** 사각지대 경고 대상 지점 여부 */
  isBlindSpot?: boolean;
  /** 원본 데이터 출처 표시 */
  source?: "live" | "mock";
}

/** 안전 등급 */
export type SafetyGrade = "안전" | "양호" | "주의" | "위험";

/** 카테고리별 집계 결과 */
export interface CategoryCounts {
  crime: number;
  flood: number;
  cctv: number;
  streetLight: number;
  emergencyBell: number;
}

/** 점수 세부 내역 (투명한 점수 산출 근거 제공) */
export interface ScoreBreakdown {
  /** 기준 점수 (기본 70점) */
  baseScore: number;
  /** 방범 시설 가점 합계 (최대 +30점) */
  facilityBonus: number;
  /** CCTV 가점 */
  cctvBonus: number;
  /** 안전비상벨 가점 */
  emergencyBellBonus: number;
  /** 보안등 가점 */
  streetLightBonus: number;
  /** 위험 요소 감점 합계 (음수, 최소 -55점) */
  hazardPenalty: number;
  /** 범죄주의구간 감점 */
  crimePenalty: number;
  /** 침수흔적 감점 */
  floodPenalty: number;
}

/** 사각지대 분석 결과 */
export interface BlindSpotAnalysis {
  /** 사각지대 경고 활성화 여부 */
  isWarning: boolean;
  /** 경고 심각도 */
  level: "none" | "caution" | "critical";
  /** 배지 문구 */
  label: string;
  /** 사각지대 판별 사유 목록 */
  reasons: string[];
  /** 주변 150m 내 방범 시설이 부족한 고립 위험 지점 ID 목록 */
  isolatedHazardIds: string[];
  /** 위험 가중치 대비 방범 커버리지 비율 (0~100%) */
  coverageRatio: number;
}

/** 배경지도 선택 키 */
export type BaseMapKey = "base" | "gray" | "midnight" | "satellite" | "osm";

/** 안전 지도 분석 모드 (기본·밤길 ↔ 아이·학부모) */
export type MapMode = "default" | "child";

/** 생활안전지도 WMS 이미지 오버레이 레이어 키 */
export type WmsLayerKey =
  | "crimeTotal"
  | "womenNight"
  | "floodTrace"
  | "kidCrime"
  | "crimeStats";

/** 보조 레이어: 치안사고통계 WMS 선택 유형 */
export type CrimeStatsSubtypeKey =
  | "off"
  | "all"
  | "violence"
  | "theft"
  | "sexual"
  | "arson"
  | "robbery"
  | "murder";

/** 보행어린이 / 스쿨존 어린이 교통사고 다발지역 */
export interface ChildAccidentZone {
  id: string;
  type: "pedestrian" | "schoolzone";
  name: string;
  lat: number;
  lng: number;
  radiusMeters: number; // 200m / 300m
  occrrncCnt: number;
  casltCnt: number;
  dthDnvCnt: number;
  seDnvCnt: number;
  slDnvCnt: number;
  year: string;
}

/** 아동안전지킴이집 (safe182) */
export interface ChildShelter {
  id: string;
  name: string;
  address: string;
  tel: string;
  lat: number;
  lng: number;
  typeName: string;
}

/** 어린이보호구역(스쿨존) 표준데이터 */
export interface SchoolZoneItem {
  id: string;
  facilityType: string;
  name: string;
  address: string;
  lat: number;
  lng: number;
  agency: string;
  policeStation: string;
}

/** 범죄주의구간 WMS 세부 유형 키 */
export type CrimeSubtypeKey =
  | "all"
  | "violence"
  | "theft"
  | "sexual"
  | "robbery";

/** 생활안전지도 API 오류/폴백 디버깅 정보 */
export interface SafemapDebugEntry {
  target: string;
  endpoint: string;
  status?: number;
  resultCode?: string;
  resultMsg?: string;
  errorMsg?: string;
  message: string;
}

/** WMS 픽셀 분석 기반 위험 등급 */
export type RiskLevel = "없음" | "낮음" | "보통" | "높음" | "매우 높음";

/** 개별 WMS 레이어(범죄주의/침수흔적) 반경 원 내 픽셀 분석 결과 */
export interface WmsRiskMetric {
  /** 위험 면적 비율 (%) - 내접원 기준 */
  areaPercent: number;
  /** 평균 등급 (범죄 1~10, 침수 1~6, 없으면 0) */
  avgGrade: number;
  /** 최대 등급 */
  maxGrade: number;
  /** 위험 등급 라벨 */
  level: RiskLevel;
  /** 점수 감점 (음수) */
  penalty: number;
  /** WMS 호출 실패 시 오류 사유 */
  error?: string;
}

/** 범죄주의구간·침수흔적도 WMS 픽셀 위험도 분석 결과 */
export interface WmsRiskAnalysis {
  crime: WmsRiskMetric;
  flood: WmsRiskMetric;
  crimeType: CrimeSubtypeKey;
  analyzedBy: "pixel";
}

/** /api/safety-score 최종 응답 DTO */
export interface SafetyScoreResponse {
  /** 분석 기준 좌표 */
  center: LatLng;
  /** 분석 반경 (미터, 기본 500) */
  radiusMeters: number;
  /** 지역명 (선택, 검색 또는 역지오코딩 결과) */
  locationName?: string;
  /** 데이터 출처 (실시간 OpenAPI / Mock 폴백) */
  dataSource: "live" | "mock";
  /** 폴백 발생 시 사유 (안내 배너/툴팁용) */
  fallbackReason?: string;
  /** Mock 폴백 시 상세 디버깅 정보 */
  debugInfo?: SafemapDebugEntry[];
  /** WMS 픽셀 기반 범죄·침수 위험도 분석 결과 */
  wmsRisk?: WmsRiskAnalysis;
  /** 분석에 사용된 범죄 유형 */
  crimeType?: CrimeSubtypeKey;
  /** 최종 안전 점수 (0~100) */
  score: number;
  /** 안전 등급 */
  grade: SafetyGrade;
  /** 한 줄 요약 문구 */
  summary: string;
  /** 카테고리별 개수 집계 */
  counts: CategoryCounts;
  /** 위험 요소 총합 */
  totalHazards: number;
  /** 방범 시설 총합 */
  totalFacilities: number;
  /** 해당 권역의 보안등 데이터 적재 여부 (false면 '데이터 미적재' 표시) */
  hasStreetLightData?: boolean;
  /** 점수 세부 산출 내역 */
  breakdown: ScoreBreakdown;
  /** 사각지대 경고 분석 결과 */
  blindSpot: BlindSpotAnalysis;
  /** 반경 내 개별 피처 목록 (지도 마커 렌더링용) */
  features: SafetyFeature[];
  /** 분석 시각 (ISO 문자열) */
  analyzedAt: string;
}

/** 메인 화면 상단 탭 식별자 */
export type AppTab = "score" | "compare" | "nightRoute";

/** 경로 출발/도착/경유 지점 */
export interface RoutePoint {
  name: string;
  lat: number;
  lng: number;
}

/** 경로 개별 세그먼트(약 45m) 안전도 분석 결과 */
export interface RouteSegment {
  index: number;
  coords: [number, number][]; // [lat, lng][]
  midpoint: LatLng;
  lengthMeters: number;
  crimeGrade: number; // 0~10
  womenNightGrade: number; // 0~10
  hasLight: boolean;
  hasCctv: boolean;
  hasBell: boolean;
  level: "safe" | "caution" | "danger";
}

export type RouteLabel = "recommended" | "shortest" | "alternative";

/** 안전도 분석이 완료된 단일 후보 경로 */
export interface AnalyzedRoute {
  id: string;
  label: RouteLabel;
  labelText: string;
  provider: "osrm" | "valhalla";
  distanceMeters: number;
  durationMinutes: number; // 분속 67m 기준
  score: number;
  grade: SafetyGrade;
  lightCoverage: number; // %
  cctvCoverage: number; // %
  bellCoverage: number; // %
  darkSpotCount: number;
  avgCrimeGrade: number;
  avgWomenNightGrade: number;
  coordinates: [number, number][]; // [lat, lng][]
  segments: RouteSegment[];
  nearbyFacilities: SafetyFeature[]; // 경로 60m 이내 방범시설 마커
}

/** 최단 vs 추천 안전 경로 비교 요약 */
export interface RouteComparisonSummary {
  extraMeters: number;
  extraMinutes: number;
  scoreDiff: number;
  darkSpotReduction: number;
  isSameRoute: boolean;
}

/** /api/safe-route 응답 DTO */
export interface SafeRouteResponse {
  origin: RoutePoint;
  destination: RoutePoint;
  provider: "osrm" | "valhalla";
  routes: AnalyzedRoute[];
  recommendedId: string;
  shortestId: string;
  comparison: RouteComparisonSummary;
  wmsAnalyzed: { crime: boolean; womenNight: boolean };
  analyzedAt: string;
}

/** 동네 비교용 선택 위치 */
export interface CompareLocation {
  name: string;
  lat: number;
  lng: number;
}

/** 지오코딩 검색 결과 항목 */
export interface GeocodeResult {
  name: string;
  address: string;
  lat: number;
  lng: number;
  source: "kakao" | "nominatim" | "preset";
}

/** 카테고리별 UI 메타데이터 (색상, 라벨, 아이콘 키) */
export const CATEGORY_META: Record<
  SafetyCategory,
  {
    label: string;
    shortLabel: string;
    group: "hazard" | "facility";
    color: string;
    bgColor: string;
    borderColor: string;
  }
> = {
  crime: {
    label: "범죄주의구간",
    shortLabel: "범죄주의",
    group: "hazard",
    color: "#dc2626",
    bgColor: "#fef2f2",
    borderColor: "#fecaca",
  },
  flood: {
    label: "침수흔적",
    shortLabel: "침수흔적",
    group: "hazard",
    color: "#2563eb",
    bgColor: "#eff6ff",
    borderColor: "#bfdbfe",
  },
  cctv: {
    label: "CCTV",
    shortLabel: "CCTV",
    group: "facility",
    color: "#059669",
    bgColor: "#ecfdf5",
    borderColor: "#a7f3d0",
  },
  emergencyBell: {
    label: "안전비상벨",
    shortLabel: "비상벨",
    group: "facility",
    color: "#7c3aed",
    bgColor: "#f5f3ff",
    borderColor: "#ddd6fe",
  },
  streetLight: {
    label: "보안등",
    shortLabel: "보안등",
    group: "facility",
    color: "#d97706",
    bgColor: "#fffbeb",
    borderColor: "#fde68a",
  },
};
