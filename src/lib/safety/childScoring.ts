import { calculateDensityFacilityBonus } from "@/lib/safety/scoring";
import type { CategoryCounts, SafetyGrade } from "@/types/safety";

export interface ChildSafetyScoreResult {
  score: number;
  grade: SafetyGrade;
  baseScore: number;
  facilityBonus: number;
  shelterBonus: number;
  kidCrimePenalty: number;
  generalCrimePenalty: number;
  pedestrianPenalty: number;
  schoolzonePenalty: number;
  totalPenalty: number;
  summary: string;
}

/**
 * 아이·학부모 모드 전용 안전 점수 계산 (기본·밤길 `scoring.ts` 미변경)
 * - 가점: CCTV·비상벨·보안등(기존 P99 기준 재사용) + 아동안전지킴이집(가용 시만 가점)
 * - 감점: 어린이대상범죄주의구간(IF_0081_WMS) + 일반 범죄주의구간 보조 감점(기본·밤길의 38%)
 *         + 보행어린이/스쿨존 사고다발지역 수
 */
export function calculateChildSafetyScore(params: {
  counts: CategoryCounts;
  radiusMeters: number;
  kidCrimePercent: number;
  generalCrimePenaltyRaw?: number; // 기본·밤길 IF_0087_WMS 감점 (음수)
  pedestrianZoneCount: number;
  schoolzoneZoneCount: number;
  shelterAvailable: boolean;
  shelterCount: number;
}): ChildSafetyScoreResult {
  const {
    counts,
    radiusMeters,
    kidCrimePercent,
    generalCrimePenaltyRaw = 0,
    pedestrianZoneCount,
    schoolzoneZoneCount,
    shelterAvailable,
    shelterCount,
  } = params;

  const baseScore = 70;
  const fac = calculateDensityFacilityBonus(counts, radiusMeters);
  const rawFacBonus = fac.facilityBonus; // max 30

  let facilityBonus = rawFacBonus;
  let shelterBonus = 0;
  if (shelterAvailable) {
    shelterBonus = Math.min(shelterCount * 1.5, 6);
    facilityBonus = Math.min((rawFacBonus / 30) * 24 + shelterBonus, 30);
  }

  // 감점 밸런스 강화: 상권·유흥 밀집지가 과도하게 높은 안전 점수를 받지 않도록 일반 범죄 보조 감점(38%) 병합
  const kidCrimePenalty = -Math.min(kidCrimePercent * 2.2, 24);
  const generalCrimePenalty = Number((generalCrimePenaltyRaw * 0.38).toFixed(1));
  const pedestrianPenalty = -Math.min(pedestrianZoneCount * 9, 24);
  const schoolzonePenalty = -Math.min(schoolzoneZoneCount * 10, 24);
  const totalPenalty = Math.max(
    kidCrimePenalty + generalCrimePenalty + pedestrianPenalty + schoolzonePenalty,
    -60
  );

  const score = Math.round(
    Math.max(0, Math.min(100, baseScore + facilityBonus + totalPenalty))
  );
  const grade: SafetyGrade =
    score >= 80
      ? "안전"
      : score >= 65
        ? "양호"
        : score >= 45
          ? "주의"
          : "위험";

  const accidentSum = pedestrianZoneCount + schoolzoneZoneCount;
  const summary =
    accidentSum > 0
      ? `반경 내 어린이 사고다발지역 ${accidentSum}곳(보행 ${pedestrianZoneCount}·스쿨존 ${schoolzoneZoneCount})이 확인되어 등하굣길 각별한 주의가 필요합니다.`
      : `어린이·일반 범죄주의 및 방범시설 기준 ${grade}(${score}점) 수준입니다. (반경 내 사고다발지역 없음)`;

  return {
    score,
    grade,
    baseScore,
    facilityBonus: Number(facilityBonus.toFixed(1)),
    shelterBonus: Number(shelterBonus.toFixed(1)),
    kidCrimePenalty: Number(kidCrimePenalty.toFixed(1)),
    generalCrimePenalty,
    pedestrianPenalty: Number(pedestrianPenalty.toFixed(1)),
    schoolzonePenalty: Number(schoolzonePenalty.toFixed(1)),
    totalPenalty: Number(totalPenalty.toFixed(1)),
    summary,
  };
}
