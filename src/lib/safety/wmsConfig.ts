import type {
  CrimeStatsSubtypeKey,
  CrimeSubtypeKey,
  WmsLayerKey,
} from "@/types/safety";

/**
 * 행정안전부 생활안전지도 OpenAPI WMS 레이어 설정 파일
 * - 사용 신청 후 다른 IF_xxxx_WMS 엔드포인트나 styles 값으로 교체할 때는
 *   이 파일만 수정하면 /api/safemap-wms 와 지도 UI에 자동 반영됩니다.
 */
export interface SafemapWmsLayerConfig {
  key: WmsLayerKey;
  label: string;
  shortLabel: string;
  endpoint: string;
  layers: string;
  styles: string;
  color: string;
  bgColor: string;
  borderColor: string;
  description: string;
}

export interface CrimeSubtypeWmsConfig {
  key: CrimeSubtypeKey;
  label: string;
  endpoint: string;
  layers: string;
  styles: string;
  description: string;
}

/** 기본 WMS 오버레이 레이어 매핑 */
export const SAFEMAP_WMS_LAYERS: Record<WmsLayerKey, SafemapWmsLayerConfig> = {
  crimeTotal: {
    key: "crimeTotal",
    label: "범죄주의구간",
    shortLabel: "범죄주의구간",
    endpoint: "https://www.safemap.go.kr/openapi2/IF_0087_WMS",
    layers: "A2SM_CRMNLHSPOT_TOT",
    styles: "A2SM_CrmnlHspot_Tot_Tot",
    color: "#dc2626",
    bgColor: "#fef2f2",
    borderColor: "#fecaca",
    description: "경찰청 범죄 밀도 분석 도로/구간 (IF_0087_WMS)",
  },
  womenNight: {
    key: "womenNight",
    label: "여성밤길치안안전",
    shortLabel: "여성밤길",
    endpoint: "https://www.safemap.go.kr/openapi2/IF_0080_WMS",
    layers: "A2SM_CRMNLHSPOT_F1_TOT",
    styles: "",
    color: "#9333ea",
    bgColor: "#faf5ff",
    borderColor: "#e9d5ff",
    description: "야간(20~24시) 여성 치안 안전 등급 (IF_0080_WMS)",
  },
  floodTrace: {
    key: "floodTrace",
    label: "침수흔적도",
    shortLabel: "침수흔적도",
    endpoint: "https://www.safemap.go.kr/openapi2/IF_0092_WMS",
    layers: "A2SM_FLUDMARKS",
    styles: "",
    color: "#2563eb",
    bgColor: "#eff6ff",
    borderColor: "#bfdbfe",
    description: "과거 태풍·호우 침수 피해 이력 (IF_0092_WMS)",
  },
  kidCrime: {
    key: "kidCrime",
    label: "어린이대상범죄주의구간",
    shortLabel: "어린이범죄",
    endpoint: "https://www.safemap.go.kr/openapi2/IF_0081_WMS",
    layers: "A2SM_ODBLRCRMNLHSPOT_KID",
    styles: "A2SM_OdblrCrmnlHspot_Kid",
    color: "#db2777",
    bgColor: "#fdf2f8",
    borderColor: "#fbcfe8",
    description: "어린이 대상 범죄 밀도 분석 도로 (IF_0081_WMS · 공공누리 4유형)",
  },
  crimeStats: {
    key: "crimeStats",
    label: "치안사고통계(지구대·파출소)",
    shortLabel: "치안사고통계",
    endpoint: "https://www.safemap.go.kr/openapi2/IF_0075_WMS",
    layers: "A2SM_CRMNLSTATS",
    styles: "A2SM_CrmnlStats_Tot",
    color: "#475569",
    bgColor: "#f8fafc",
    borderColor: "#cbd5e1",
    description: "최근 3년 관할 5등급 통계 (총점 미반영 · 공공누리 4유형)",
  },
};

export interface CrimeStatsWmsConfig {
  key: CrimeStatsSubtypeKey;
  label: string;
  endpoint: string;
  layers: string;
  styles: string;
}

/**
 * 보조 레이어: 생활안전지도 치안사고통계 WMS 7종 (최근 3년, 관할 5등급, 공공누리 4유형)
 */
export const CRIME_STATS_WMS_CONFIG: Record<
  Exclude<CrimeStatsSubtypeKey, "off">,
  CrimeStatsWmsConfig
> = {
  all: {
    key: "all",
    label: "전체",
    endpoint: "https://www.safemap.go.kr/openapi2/IF_0075_WMS",
    layers: "A2SM_CRMNLSTATS",
    styles: "A2SM_CrmnlStats_Tot",
  },
  violence: {
    key: "violence",
    label: "폭력",
    endpoint: "https://www.safemap.go.kr/openapi2/IF_0067_WMS",
    layers: "A2SM_CRMNLSTATS",
    styles: "A2SM_CrmnlStats_Violn",
  },
  theft: {
    key: "theft",
    label: "절도",
    endpoint: "https://www.safemap.go.kr/openapi2/IF_0069_WMS",
    layers: "A2SM_CRMNLSTATS",
    styles: "A2SM_CrmnlStats_Theft",
  },
  sexual: {
    key: "sexual",
    label: "성폭력",
    endpoint: "https://www.safemap.go.kr/openapi2/IF_0070_WMS",
    layers: "A2SM_CRMNLSTATS",
    styles: "A2SM_CrmnlStats_Rape",
  },
  arson: {
    key: "arson",
    label: "방화",
    endpoint: "https://www.safemap.go.kr/openapi2/IF_0066_WMS",
    layers: "A2SM_CRMNLSTATS",
    styles: "A2SM_CrmnlStats_Arson",
  },
  robbery: {
    key: "robbery",
    label: "강도",
    endpoint: "https://www.safemap.go.kr/openapi2/IF_0071_WMS",
    layers: "A2SM_CRMNLSTATS",
    styles: "A2SM_CrmnlStats_Brglr",
  },
  murder: {
    key: "murder",
    label: "살인",
    endpoint: "https://www.safemap.go.kr/openapi2/IF_0073_WMS",
    layers: "A2SM_CRMNLSTATS",
    styles: "A2SM_CrmnlStats_Murder",
  },
};

export const ORDERED_CRIME_STATS_TYPES: CrimeStatsSubtypeKey[] = [
  "off",
  "all",
  "violence",
  "theft",
  "sexual",
  "arson",
  "robbery",
  "murder",
];

/**
 * 범죄주의구간 세부 유형별 WMS 설정
 * - 모든 유형이 IF_0087_WMS에서 HTTP 200 image/png 응답이 확인된 styles 값을 기본으로 사용합니다.
 * - 별도 OpenAPI(IF_xxxx_WMS)를 추가 신청한 경우 해당 endpoint / layers / styles 값으로 교체하세요.
 */
export const CRIME_SUBTYPE_WMS_CONFIG: Record<
  CrimeSubtypeKey,
  CrimeSubtypeWmsConfig
> = {
  all: {
    key: "all",
    label: "전체",
    endpoint: "https://www.safemap.go.kr/openapi2/IF_0087_WMS",
    layers: "A2SM_CRMNLHSPOT_TOT",
    styles: "A2SM_CrmnlHspot_Tot_Tot",
    description: "범죄주의구간(전체)",
  },
  violence: {
    key: "violence",
    label: "폭력",
    endpoint: "https://www.safemap.go.kr/openapi2/IF_0087_WMS",
    layers: "A2SM_CRMNLHSPOT_TOT",
    styles: "A2SM_CrmnlHspot_Tot_Violn",
    description: "범죄주의구간(폭력)",
  },
  theft: {
    key: "theft",
    label: "절도",
    endpoint: "https://www.safemap.go.kr/openapi2/IF_0087_WMS",
    layers: "A2SM_CRMNLHSPOT_TOT",
    styles: "A2SM_CrmnlHspot_Tot_Theft",
    description: "범죄주의구간(절도)",
  },
  sexual: {
    key: "sexual",
    label: "성폭력",
    endpoint: "https://www.safemap.go.kr/openapi2/IF_0087_WMS",
    layers: "A2SM_CRMNLHSPOT_TOT",
    styles: "A2SM_CrmnlHspot_Tot_Rape",
    description: "범죄주의구간(성폭력)",
  },
  robbery: {
    key: "robbery",
    label: "강도",
    endpoint: "https://www.safemap.go.kr/openapi2/IF_0087_WMS",
    layers: "A2SM_CRMNLHSPOT_TOT",
    styles: "A2SM_CrmnlHspot_Tot_Brglr",
    description: "범죄주의구간(강도)",
  },
};

export const ORDERED_CRIME_SUBTYPES: CrimeSubtypeKey[] = [
  "all",
  "violence",
  "theft",
  "sexual",
  "robbery",
];
