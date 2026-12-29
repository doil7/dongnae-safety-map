import { NextRequest, NextResponse } from "next/server";
import { isValidLatLng } from "@/lib/geo";
import {
  ensureLocalFacilitiesReady,
  queryLocalFacilities,
} from "@/lib/safety/localDataLoader";
import { generateMockSafetyData } from "@/lib/safety/mockData";
import { fetchLiveSafemapFeatures } from "@/lib/safety/safemapClient";
import {
  analyzeBlindSpots,
  buildOneLineSummary,
  calculateDensityFacilityBonus,
  calculateSafetyScore,
  countByCategory,
  formatRadiusLabel,
} from "@/lib/safety/scoring";
import { CRIME_SUBTYPE_WMS_CONFIG } from "@/lib/safety/wmsConfig";
import { analyzeWmsRisks } from "@/lib/safety/wmsRiskAnalyzer";
import type {
  BlindSpotAnalysis,
  CrimeSubtypeKey,
  SafetyGrade,
  SafetyScoreResponse,
} from "@/types/safety";

/**
 * GET /api/safety-score?lat=37.4979&lng=127.0276&radius=500&crimeType=all&locationName=강남역
 *
 * 1순위: 로컬 공공데이터 CSV(CCTV·비상벨·보안등) 격자 인덱스 +
 *        생활안전지도 WMS(범죄주의구간·침수흔적도) 내접원 픽셀 분석 병렬 수행
 * 2순위: 로컬 CSV가 없을 때만 기존 REST OpenAPI -> Mock 폴백
 */
export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const lat = Number(searchParams.get("lat"));
  const lng = Number(searchParams.get("lng"));
  const rawRadius = Number(searchParams.get("radius") ?? 500);
  const locationName = searchParams.get("locationName")?.trim() || undefined;
  const rawCrimeType = (searchParams.get("crimeType") ?? "all") as CrimeSubtypeKey;
  const crimeType: CrimeSubtypeKey =
    rawCrimeType in CRIME_SUBTYPE_WMS_CONFIG ? rawCrimeType : "all";

  if (!isValidLatLng(lat, lng)) {
    return NextResponse.json(
      { error: "유효한 위도(lat)와 경도(lng) 파라미터가 필요합니다." },
      { status: 400 }
    );
  }

  // WMS BBOX 허용 범위 보호를 위해 최대 2000m로 제한
  const radiusMeters = Number.isFinite(rawRadius)
    ? Math.max(100, Math.min(2000, Math.round(rawRadius)))
    : 500;

  const center = { lat, lng };
  const radiusLabel = formatRadiusLabel(radiusMeters);

  // 1) 원격 Release 데이터 준비(로컬 원본이 없을 때만 동작) 후 로컬 조회 + WMS 픽셀 분석 병렬 실행
  const [localResult, wmsRisk] = await Promise.all([
    ensureLocalFacilitiesReady().then(() =>
      queryLocalFacilities(center, radiusMeters)
    ),
    analyzeWmsRisks(center, radiusMeters, crimeType),
  ]);

  if (localResult.hasData) {
    const counts = localResult.exactCounts;
    const baseScore = 70;

    // 반경 면적 변화에도 공정하도록 km²당 밀도 기준 가점 계산
    const { cctvBonus, emergencyBellBonus, streetLightBonus, facilityBonus } =
      calculateDensityFacilityBonus(counts, radiusMeters);

    const crimePenalty = wmsRisk.crime.penalty;
    const floodPenalty = wmsRisk.flood.penalty;
    const hazardPenalty = Number(
      Math.max(crimePenalty + floodPenalty, -55).toFixed(1)
    );

    const rawScore = baseScore + facilityBonus + hazardPenalty;
    const score = Math.round(Math.max(0, Math.min(100, rawScore)));
    const grade: SafetyGrade =
      score >= 80
        ? "안전"
        : score >= 65
          ? "양호"
          : score >= 45
            ? "주의"
            : "위험";

    // WMS 위험도와 방범 밀도 가점을 결합한 사각지대/커버리지 판정
    const totalRiskMag = Math.abs(hazardPenalty);
    const coverageRatio =
      totalRiskMag < 1
        ? 100
        : Math.min(
            100,
            Math.round((facilityBonus / Math.max(totalRiskMag * 1.1, 1)) * 100)
          );

    const reasons: string[] = [];
    const crimeLabel = CRIME_SUBTYPE_WMS_CONFIG[crimeType].label;
    if (
      (wmsRisk.crime.level === "높음" || wmsRisk.crime.level === "매우 높음") &&
      coverageRatio < 85
    ) {
      reasons.push(
        `반경 ${radiusLabel} 내 범죄주의구간(${crimeLabel}) 면적 비율이 ${wmsRisk.crime.areaPercent}%로 높아 주의가 필요합니다.`
      );
    } else if (wmsRisk.crime.level === "보통" && coverageRatio < 65) {
      reasons.push(
        `범죄주의구간(${crimeLabel}) 비율(${wmsRisk.crime.areaPercent}%) 대비 방범 시설 밀도가 다소 부족합니다.`
      );
    }
    if (
      wmsRisk.flood.level === "보통" ||
      wmsRisk.flood.level === "높음" ||
      wmsRisk.flood.level === "매우 높음"
    ) {
      reasons.push(
        `과거 침수흔적 면적 비율이 ${wmsRisk.flood.areaPercent}%로 집중호우 시 대비가 필요합니다.`
      );
    }

    const isCritical =
      (wmsRisk.crime.level === "매우 높음" && coverageRatio < 80) ||
      (wmsRisk.crime.level === "높음" && coverageRatio < 55);
    const isWarning = reasons.length > 0;

    const blindSpot: BlindSpotAnalysis = {
      isWarning,
      level: isCritical ? "critical" : isWarning ? "caution" : "none",
      label: isCritical
        ? "사각지대 경고 (높음)"
        : isWarning
          ? "사각지대 경고 (주의)"
          : "방범 커버리지 양호",
      reasons,
      isolatedHazardIds: [],
      coverageRatio,
    };

    const facilityParts = [
      counts.cctv > 0 ? `CCTV ${counts.cctv}대` : null,
      counts.emergencyBell > 0 ? `비상벨 ${counts.emergencyBell}개` : null,
      counts.streetLight > 0 ? `보안등 ${counts.streetLight}개` : null,
    ].filter(Boolean);

    const summary =
      wmsRisk.crime.areaPercent > 0
        ? `반경 ${radiusLabel} 내 범죄주의(${crimeLabel}) 비율 ${wmsRisk.crime.areaPercent}%(${wmsRisk.crime.level})${wmsRisk.flood.areaPercent > 0 ? `·침수 ${wmsRisk.flood.areaPercent}%` : ""}이며, ${facilityParts.length > 0 ? facilityParts.join("·") : "방범 시설"} 기준 ${grade}(${score}점) 수준입니다.`
        : `${facilityParts.length > 0 ? facilityParts.join("·") : "방범 시설"}가 분포하며 반경 ${radiusLabel} 내 범죄주의·침수 위험 면적이 낮아 ${grade} 수준입니다.`;

    const payload: SafetyScoreResponse = {
      center,
      radiusMeters,
      locationName,
      dataSource: "live",
      wmsRisk,
      crimeType,
      score,
      grade,
      summary,
      counts,
      totalHazards: counts.crime + counts.flood,
      totalFacilities:
        counts.cctv + counts.streetLight + counts.emergencyBell,
      hasStreetLightData: localResult.hasStreetLightData,
      breakdown: {
        baseScore,
        facilityBonus,
        cctvBonus,
        emergencyBellBonus,
        streetLightBonus,
        hazardPenalty,
        crimePenalty,
        floodPenalty,
      },
      blindSpot,
      features: localResult.features,
      analyzedAt: new Date().toISOString(),
    };

    return NextResponse.json(payload, {
      headers: {
        "Cache-Control": "public, s-maxage=3600, stale-while-revalidate=86400",
      },
    });
  }

  // 2) 로컬 CSV가 없을 때만 기존 REST OpenAPI -> Mock 폴백
  const liveResult = await fetchLiveSafemapFeatures(center, radiusMeters);
  let dataSource: "live" | "mock" = "live";
  let fallbackReason: string | undefined;
  const debugInfo = liveResult.debugInfo;
  let features = liveResult.features;
  let matchedPresetName: string | undefined;

  if (!features) {
    dataSource = "mock";
    fallbackReason = liveResult.fallbackReason;
    const mockResult = generateMockSafetyData(center, radiusMeters);
    features = mockResult.features;
    matchedPresetName = mockResult.matchedPresetName;
  }

  const { analysis: blindSpot, annotatedFeatures } =
    analyzeBlindSpots(features);
  const counts = countByCategory(annotatedFeatures);
  const { score, grade, breakdown } = calculateSafetyScore(annotatedFeatures);
  const summary = buildOneLineSummary({ grade, counts, blindSpot });

  const payload: SafetyScoreResponse = {
    center,
    radiusMeters,
    locationName: locationName ?? matchedPresetName,
    dataSource,
    fallbackReason,
    debugInfo,
    wmsRisk,
    crimeType,
    score,
    grade,
    summary,
    counts,
    totalHazards: counts.crime + counts.flood,
    totalFacilities: counts.cctv + counts.streetLight + counts.emergencyBell,
    breakdown,
    blindSpot,
    features: annotatedFeatures,
    analyzedAt: new Date().toISOString(),
  };

  return NextResponse.json(payload, {
    headers: {
      "Cache-Control": "public, s-maxage=3600, stale-while-revalidate=86400",
    },
  });
}
