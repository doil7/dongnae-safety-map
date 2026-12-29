import { calculateDistanceMeters, offsetLatLng } from "@/lib/geo";
import type { GeocodeResult, LatLng, SafetyFeature } from "@/types/safety";

/** 서울/수도권 기본 검색 프리셋 및 지역별 특성 프로필 */
export interface PresetArea extends GeocodeResult {
  /** 지역 식별 키 */
  id: string;
  /** Mock 데이터 생성 시 사용할 지역 안전 특성 */
  profile: {
    crimeCount: number;
    floodCount: number;
    cctvCount: number;
    streetLightCount: number;
    emergencyBellCount: number;
    /** 일부 위험 지점 주변에 방범 시설을 의도적으로 비워 사각지대를 재현할지 여부 */
    forceBlindSpot?: boolean;
    /** 지역 설명 (퀵 선택 버튼 툴팁용) */
    tag: string;
  };
}

export const SEOUL_PRESET_AREAS: PresetArea[] = [
  {
    id: "gangnam",
    name: "강남역",
    address: "서울특별시 강남구 역삼동 강남역 일대",
    lat: 37.497942,
    lng: 127.027621,
    source: "preset",
    profile: {
      crimeCount: 4,
      floodCount: 4,
      cctvCount: 16,
      streetLightCount: 12,
      emergencyBellCount: 7,
      forceBlindSpot: false,
      tag: "집중 방범 · 침수이력",
    },
  },
  {
    id: "hongdae",
    name: "홍대입구",
    address: "서울특별시 마포구 서교동 홍대입구역 일대",
    lat: 37.557192,
    lng: 126.925381,
    source: "preset",
    profile: {
      crimeCount: 6,
      floodCount: 1,
      cctvCount: 8,
      streetLightCount: 6,
      emergencyBellCount: 2,
      forceBlindSpot: true,
      tag: "야간 유동인구 · 사각지대 주의",
    },
  },
  {
    id: "sillim",
    name: "신림동",
    address: "서울특별시 관악구 신림동 신림역 일대",
    lat: 37.484201,
    lng: 126.929715,
    source: "preset",
    profile: {
      crimeCount: 7,
      floodCount: 3,
      cctvCount: 6,
      streetLightCount: 5,
      emergencyBellCount: 2,
      forceBlindSpot: true,
      tag: "사각지대 경고 · 방범 보강 필요",
    },
  },
  {
    id: "jamsil",
    name: "잠실역",
    address: "서울특별시 송파구 신천동 잠실역 일대",
    lat: 37.513261,
    lng: 127.100133,
    source: "preset",
    profile: {
      crimeCount: 1,
      floodCount: 1,
      cctvCount: 19,
      streetLightCount: 15,
      emergencyBellCount: 10,
      forceBlindSpot: false,
      tag: "방범 시설 우수",
    },
  },
  {
    id: "jongno",
    name: "종로3가",
    address: "서울특별시 종로구 종로3가역 일대",
    lat: 37.571607,
    lng: 126.991806,
    source: "preset",
    profile: {
      crimeCount: 4,
      floodCount: 2,
      cctvCount: 10,
      streetLightCount: 8,
      emergencyBellCount: 4,
      forceBlindSpot: true,
      tag: "구도심 골목 · 일부 사각지대",
    },
  },
  {
    id: "pangyo",
    name: "판교역",
    address: "경기도 성남시 분당구 판교역 일대",
    lat: 37.394761,
    lng: 127.111217,
    source: "preset",
    profile: {
      crimeCount: 1,
      floodCount: 0,
      cctvCount: 17,
      streetLightCount: 16,
      emergencyBellCount: 9,
      forceBlindSpot: false,
      tag: "신도시 · 안전 우수",
    },
  },
];

/**
 * 좌표 기반 결정론적 난수 생성기 (Mulberry32)
 * 동일한 위치를 다시 클릭했을 때 항상 일관된 Mock 데이터가 반환되도록 보장합니다.
 */
function createSeededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state += 0x6d2b79f5;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** 위경도를 정수 시드로 변환 */
function latLngToSeed(center: LatLng): number {
  const latInt = Math.round((center.lat + 90) * 10_000);
  const lngInt = Math.round((center.lng + 180) * 10_000);
  return (latInt * 73856093) ^ (lngInt * 19349663);
}

/** 가장 가까운 프리셋 지역을 탐색 (350m 이내 매칭 시 해당 프로필 적용) */
function findNearbyPreset(center: LatLng): PresetArea | null {
  let closest: PresetArea | null = null;
  let minDistance = Infinity;

  for (const area of SEOUL_PRESET_AREAS) {
    const d = calculateDistanceMeters(center, { lat: area.lat, lng: area.lng });
    if (d < minDistance) {
      minDistance = d;
      closest = area;
    }
  }

  return closest && minDistance <= 450 ? closest : null;
}

const CRIME_TITLES = [
  "야간 범죄주의구간 (골목길)",
  "절도·폭력 주의 구역",
  "유흥가 인접 범죄주의지점",
  "심야 보행자 주의 구간",
  "다세대 주택가 밀집 주의구역",
];

const FLOOD_TITLES = [
  "저지대 침수흔적 구역",
  "집중호우 배수불량 이력",
  "지하차도·반지하 침수주의",
  "과거 도로 침수 발생지점",
];

const CCTV_TITLES = [
  "방범용 다목적 CCTV",
  "어린이보호구역 CCTV",
  "지능형 골목길 CCTV",
  "주정차·방범 통합 CCTV",
];

const LIGHT_TITLES = [
  "LED 스마트 보안등",
  "골목길 태양광 보안등",
  "이면도로 고휘도 보안등",
  "공원 산책로 보안등",
];

const BELL_TITLES = [
  "안심 비상벨 (112 직통)",
  "공중화장실/골목 비상벨",
  "CCTV 연계 안전비상벨",
  "여성안심귀갓길 비상벨",
];

/**
 * API 키가 없을 때 서울/수도권 및 임의 좌표 반경 500m 내 Mock 데이터를 생성합니다.
 */
export function generateMockSafetyData(
  center: LatLng,
  radiusMeters: number
): { features: SafetyFeature[]; matchedPresetName?: string } {
  const rand = createSeededRandom(latLngToSeed(center));
  const preset = findNearbyPreset(center);

  // 프리셋 지역이면 지정 프로필 사용, 그 외 좌표는 시드 기반 다양성 있는 분포 생성
  const counts = preset
    ? preset.profile
    : {
        crimeCount: Math.floor(rand() * 6) + 1, // 1~6
        floodCount: Math.floor(rand() * 4), // 0~3
        cctvCount: Math.floor(rand() * 14) + 4, // 4~17
        streetLightCount: Math.floor(rand() * 12) + 4, // 4~15
        emergencyBellCount: Math.floor(rand() * 7) + 1, // 1~7
        forceBlindSpot: rand() > 0.55,
      };

  const features: SafetyFeature[] = [];
  const safeRadius = Math.max(radiusMeters - 25, 100);

  // 사각지대 재현용 고립 섹터(방위각)
  const blindSpotAngle = rand() * Math.PI * 2;
  const blindSpotPoint = offsetLatLng(
    center,
    Math.min(safeRadius * 0.72, 340),
    blindSpotAngle
  );

  // 1) 범죄주의구간 생성
  for (let i = 0; i < counts.crimeCount; i++) {
    const isForcedIsolated = Boolean(counts.forceBlindSpot && i === 0);
    const point = isForcedIsolated
      ? blindSpotPoint
      : offsetLatLng(
          center,
          60 + Math.sqrt(rand()) * (safeRadius - 60),
          rand() * Math.PI * 2
        );

    const severity = (
      isForcedIsolated ? 3 : Math.floor(rand() * 3) + 1
    ) as 1 | 2 | 3;

    features.push({
      id: `mock-crime-${i}`,
      category: "crime",
      lat: point.lat,
      lng: point.lng,
      title: CRIME_TITLES[i % CRIME_TITLES.length],
      description: `생활안전지도 치안 위험도 ${severity === 3 ? "높음" : severity === 2 ? "보통" : "낮음"} 구간 (Mock 샘플)`,
      severity,
      distanceMeters: Math.round(calculateDistanceMeters(center, point)),
      source: "mock",
    });
  }

  // 2) 침수흔적 생성
  for (let i = 0; i < counts.floodCount; i++) {
    const point = offsetLatLng(
      center,
      70 + Math.sqrt(rand()) * (safeRadius - 70),
      rand() * Math.PI * 2
    );
    const severity = (Math.floor(rand() * 2) + 1) as 1 | 2 | 3;

    features.push({
      id: `mock-flood-${i}`,
      category: "flood",
      lat: point.lat,
      lng: point.lng,
      title: FLOOD_TITLES[i % FLOOD_TITLES.length],
      description: `집중호우 시 침수 이력(${severity >= 2 ? "중위험" : "경미"}) 구역 (Mock 샘플)`,
      severity,
      distanceMeters: Math.round(calculateDistanceMeters(center, point)),
      source: "mock",
    });
  }

  // 사각지대 강제 모드일 때 해당 위험 지점 160m 내 방범 시설 배치를 피해 현실적인 사각지대 구성
  const pickFacilityPoint = (minDistFromCenter = 35): LatLng => {
    for (let attempt = 0; attempt < 10; attempt++) {
      const candidate = offsetLatLng(
        center,
        minDistFromCenter + Math.sqrt(rand()) * (safeRadius - minDistFromCenter),
        rand() * Math.PI * 2
      );
      if (
        counts.forceBlindSpot &&
        calculateDistanceMeters(candidate, blindSpotPoint) < 165
      ) {
        continue;
      }
      return candidate;
    }
    // 폴백: 반대편 방위에 배치
    return offsetLatLng(
      center,
      120 + rand() * 180,
      blindSpotAngle + Math.PI + (rand() - 0.5) * 0.8
    );
  };

  // 3) CCTV 생성
  for (let i = 0; i < counts.cctvCount; i++) {
    const point = pickFacilityPoint();
    features.push({
      id: `mock-cctv-${i}`,
      category: "cctv",
      lat: point.lat,
      lng: point.lng,
      title: CCTV_TITLES[i % CCTV_TITLES.length],
      description: "24시간 관제센터 연동 방범 카메라 (Mock 샘플)",
      distanceMeters: Math.round(calculateDistanceMeters(center, point)),
      source: "mock",
    });
  }

  // 4) 보안등 생성
  for (let i = 0; i < counts.streetLightCount; i++) {
    const point = pickFacilityPoint(25);
    features.push({
      id: `mock-light-${i}`,
      category: "streetLight",
      lat: point.lat,
      lng: point.lng,
      title: LIGHT_TITLES[i % LIGHT_TITLES.length],
      description: "일몰~일출 자동 점등 야간 보행 조명 (Mock 샘플)",
      distanceMeters: Math.round(calculateDistanceMeters(center, point)),
      source: "mock",
    });
  }

  // 5) 안전비상벨 생성
  for (let i = 0; i < counts.emergencyBellCount; i++) {
    const point = pickFacilityPoint(45);
    features.push({
      id: `mock-bell-${i}`,
      category: "emergencyBell",
      lat: point.lat,
      lng: point.lng,
      title: BELL_TITLES[i % BELL_TITLES.length],
      description: "비상시 누르면 관할 경찰·관제센터에 즉시 연결 (Mock 샘플)",
      distanceMeters: Math.round(calculateDistanceMeters(center, point)),
      source: "mock",
    });
  }

  return {
    features,
    matchedPresetName: preset?.name,
  };
}
