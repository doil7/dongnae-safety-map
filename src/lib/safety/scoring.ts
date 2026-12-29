import { calculateDistanceMeters } from "@/lib/geo";
import type {
  BlindSpotAnalysis,
  CategoryCounts,
  SafetyFeature,
  SafetyGrade,
  ScoreBreakdown,
} from "@/types/safety";

/** 사각지대 공간 탐색 반경 (미터) */
const BLIND_SPOT_CHECK_RADIUS_METERS = 150;

/** 분석 반경(m)을 UI 표시 문자열(예: 500m, 1km, 1.5km)로 변환 */
export function formatRadiusLabel(radiusMeters: number): string {
  if (radiusMeters >= 1000) {
    const km = radiusMeters / 1000;
    return `${Number.isInteger(km) ? km : km.toFixed(1)}km`;
  }
  return `${radiusMeters}m`;
}

/**
 * 단위 면적당 밀도(km²당 개수) 기준으로 방범 시설 가점을 계산합니다.
 * 반경 500m(면적 ≈ 0.785km²) 기준 기존 감각과 일치하도록 스케일을 보정했습니다.
 */
export function calculateDensityFacilityBonus(
  counts: CategoryCounts,
  radiusMeters: number
): {
  cctvBonus: number;
  emergencyBellBonus: number;
  streetLightBonus: number;
  facilityBonus: number;
} {
  const areaKm2 = Math.max(Math.PI * (radiusMeters / 1000) ** 2, 0.01);
  const cctvPerKm2 = counts.cctv / areaKm2;
  const bellPerKm2 = counts.emergencyBell / areaKm2;
  const lightPerKm2 = counts.streetLight / areaKm2;

  // 전국 격자 밀도 P99 기준 보정:
  // - CCTV: 약 242개/km²에서 +14.0 만점 (14 / 242.3 ≈ 0.0578)
  // - 안전비상벨: 약 141개/km²에서 +8.0 만점 (8 / 141.4 ≈ 0.0566)
  // - 보안등: 약 650개/km²에서 +8.0 만점 (8 / 650 ≈ 0.0123)
  const cctvBonus = Math.min(cctvPerKm2 * (14 / 242.3), 14);
  const emergencyBellBonus = Math.min(bellPerKm2 * (8 / 141.4), 8);
  const streetLightBonus = Math.min(lightPerKm2 * 0.0123, 8);
  const facilityBonus = Math.min(
    cctvBonus + emergencyBellBonus + streetLightBonus,
    30
  );

  return {
    cctvBonus: Number(cctvBonus.toFixed(1)),
    emergencyBellBonus: Number(emergencyBellBonus.toFixed(1)),
    streetLightBonus: Number(streetLightBonus.toFixed(1)),
    facilityBonus: Number(facilityBonus.toFixed(1)),
  };
}

/**
 * 피처 목록에서 카테고리별 개수를 집계합니다.
 */
export function countByCategory(features: SafetyFeature[]): CategoryCounts {
  return features.reduce<CategoryCounts>(
    (acc, feature) => {
      acc[feature.category] += 1;
      return acc;
    },
    {
      crime: 0,
      flood: 0,
      cctv: 0,
      streetLight: 0,
      emergencyBell: 0,
    }
  );
}

/**
 * 100점 만점 안전 점수와 세부 가감점 내역을 산출합니다.
 * - 기준 점수: 70점
 * - 방범 시설 가점: 최대 +30점 (CCTV +14, 비상벨 +8, 보안등 +8)
 * - 위험 요소 감점: 최대 -55점 (범죄주의구간 -35, 침수흔적 -20)
 */
export function calculateSafetyScore(features: SafetyFeature[]): {
  score: number;
  grade: SafetyGrade;
  breakdown: ScoreBreakdown;
} {
  const counts = countByCategory(features);
  const baseScore = 70;

  // 방범 시설 가점 계산
  const cctvBonus = Math.min(counts.cctv * 1.1, 14);
  const emergencyBellBonus = Math.min(counts.emergencyBell * 1.4, 8);
  const streetLightBonus = Math.min(counts.streetLight * 0.7, 8);
  const facilityBonus = Math.min(
    cctvBonus + emergencyBellBonus + streetLightBonus,
    30
  );

  // 위험 요소 위험도 가중 감점 계산
  let crimeWeightSum = 0;
  let floodWeightSum = 0;
  for (const f of features) {
    const sev = f.severity ?? 2;
    if (f.category === "crime") {
      crimeWeightSum += sev === 3 ? 1.5 : sev === 2 ? 1.0 : 0.7;
    } else if (f.category === "flood") {
      floodWeightSum += sev === 3 ? 1.4 : sev === 2 ? 1.0 : 0.6;
    }
  }

  const crimePenalty = -Math.min(crimeWeightSum * 4.5, 35);
  const floodPenalty = -Math.min(floodWeightSum * 4.2, 20);
  const hazardPenalty = Math.max(crimePenalty + floodPenalty, -55);

  const rawScore = baseScore + facilityBonus + hazardPenalty;
  const score = Math.round(Math.max(0, Math.min(100, rawScore)));

  const grade: SafetyGrade =
    score >= 80 ? "안전" : score >= 65 ? "양호" : score >= 45 ? "주의" : "위험";

  return {
    score,
    grade,
    breakdown: {
      baseScore,
      facilityBonus: Number(facilityBonus.toFixed(1)),
      cctvBonus: Number(cctvBonus.toFixed(1)),
      emergencyBellBonus: Number(emergencyBellBonus.toFixed(1)),
      streetLightBonus: Number(streetLightBonus.toFixed(1)),
      hazardPenalty: Number(hazardPenalty.toFixed(1)),
      crimePenalty: Number(crimePenalty.toFixed(1)),
      floodPenalty: Number(floodPenalty.toFixed(1)),
    },
  };
}

/**
 * 위험 구역 대비 방범 시설이 부족한 '사각지대 경고' 여부를 판별합니다.
 * 1) 공간적 사각지대: 범죄주의구간 150m 내 CCTV/비상벨이 2개 미만인 고립 지점 존재
 * 2) 밀도 불균형: 위험 가중치 합계 대비 방범 시설 커버리지 비율이 임계치(55%) 미만
 */
export function analyzeBlindSpots(features: SafetyFeature[]): {
  analysis: BlindSpotAnalysis;
  annotatedFeatures: SafetyFeature[];
} {
  const crimeHazards = features.filter((f) => f.category === "crime");
  const floodHazards = features.filter((f) => f.category === "flood");
  const protectiveFacilities = features.filter(
    (f) => f.category === "cctv" || f.category === "emergencyBell"
  );

  const isolatedHazardIds: string[] = [];

  for (const hazard of crimeHazards) {
    const nearbyCount = protectiveFacilities.filter(
      (facility) =>
        calculateDistanceMeters(
          { lat: hazard.lat, lng: hazard.lng },
          { lat: facility.lat, lng: facility.lng }
        ) <= BLIND_SPOT_CHECK_RADIUS_METERS
    ).length;

    if (nearbyCount < 2) {
      isolatedHazardIds.push(hazard.id);
    }
  }

  // 위험 요소 대비 방범 커버리지 지수 계산
  const hazardDemand = crimeHazards.length * 3 + floodHazards.length * 1.5;
  const facilitySupply =
    features.filter((f) => f.category === "cctv").length * 1.2 +
    features.filter((f) => f.category === "emergencyBell").length * 1.8 +
    features.filter((f) => f.category === "streetLight").length * 0.5;

  const coverageRatio =
    hazardDemand === 0
      ? 100
      : Math.min(100, Math.round((facilitySupply / Math.max(hazardDemand * 1.6, 1)) * 100));

  const reasons: string[] = [];
  if (isolatedHazardIds.length > 0) {
    reasons.push(
      `범죄주의구간 ${isolatedHazardIds.length}곳의 반경 ${BLIND_SPOT_CHECK_RADIUS_METERS}m 내 CCTV·비상벨이 부족합니다.`
    );
  }
  if (crimeHazards.length >= 2 && coverageRatio < 60) {
    reasons.push(
      `위험 요소 밀도 대비 방범 시설 커버리지(${coverageRatio}%)가 권장 기준(60%) 미만입니다.`
    );
  }

  const isCritical =
    isolatedHazardIds.length >= 2 || (crimeHazards.length >= 4 && coverageRatio < 45);
  const isWarning = reasons.length > 0;

  const annotatedFeatures = features.map((feature) => ({
    ...feature,
    isBlindSpot: isolatedHazardIds.includes(feature.id),
  }));

  return {
    analysis: {
      isWarning,
      level: isCritical ? "critical" : isWarning ? "caution" : "none",
      label: isCritical
        ? "사각지대 경고 (높음)"
        : isWarning
          ? "사각지대 경고 (주의)"
          : "사각지대 양호",
      reasons,
      isolatedHazardIds,
      coverageRatio,
    },
    annotatedFeatures,
  };
}

/**
 * 집계 결과와 사각지대 분석을 바탕으로 사용자에게 보여줄 한 줄 요약을 생성합니다.
 */
export function buildOneLineSummary(params: {
  grade: SafetyGrade;
  counts: CategoryCounts;
  blindSpot: BlindSpotAnalysis;
}): string {
  const { grade, counts, blindSpot } = params;

  if (blindSpot.level === "critical") {
    return `범죄주의구간(${counts.crime}건) 대비 CCTV·비상벨 배치가 취약해 야간 사각지대 주의가 필요합니다.`;
  }

  if (blindSpot.isWarning) {
    if (counts.flood >= 3) {
      return `침수흔적(${counts.flood}건)과 일부 방범 사각지대가 혼재해 우천·야간 이동 시 주의가 필요합니다.`;
    }
    return `일부 범죄주의구간 주변에 방범 시설이 부족하므로 야간 이동 시 주요 큰길 이용을 권장합니다.`;
  }

  if (grade === "안전") {
    const parts = [
      counts.cctv > 0 ? `CCTV ${counts.cctv}대` : null,
      counts.emergencyBell > 0 ? `비상벨 ${counts.emergencyBell}개` : null,
      counts.streetLight > 0 ? `보안등 ${counts.streetLight}개` : null,
    ].filter(Boolean);
    return `${parts.join("·")}가 촘촘히 배치된 안심 구역입니다.`;
  }

  if (counts.flood >= 3) {
    return `방범 시설은 양호한 편이나 과거 침수흔적(${counts.flood}건)이 있어 집중호우 시 대비가 필요합니다.`;
  }

  return `반경 500m 내 방범 시설(${counts.cctv + counts.emergencyBell + counts.streetLight}개)이 균형 있게 분포해 전반적으로 ${grade} 수준입니다.`;
}
