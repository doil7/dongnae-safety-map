import type { LatLng } from "@/types/safety";

/** 지구 평균 반지름 (미터) */
const EARTH_RADIUS_METERS = 6_371_000;

/** 도(degree)를 라디안(radian)으로 변환 */
function toRadians(deg: number): number {
  return (deg * Math.PI) / 180;
}

/**
 * 하버사인(Haversine) 공식을 이용한 두 위경도 좌표 간 직선 거리(미터) 계산
 */
export function calculateDistanceMeters(a: LatLng, b: LatLng): number {
  const dLat = toRadians(b.lat - a.lat);
  const dLng = toRadians(b.lng - a.lng);
  const lat1 = toRadians(a.lat);
  const lat2 = toRadians(b.lat);

  const sinLat = Math.sin(dLat / 2);
  const sinLng = Math.sin(dLng / 2);
  const h =
    sinLat * sinLat + Math.cos(lat1) * Math.cos(lat2) * sinLng * sinLng;
  const c = 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));

  return EARTH_RADIUS_METERS * c;
}

/**
 * 중심 좌표와 반경(m)을 기준으로 OpenAPI 조회용 BBOX(minLng, minLat, maxLng, maxLat) 생성
 */
export function buildBoundingBox(
  center: LatLng,
  radiusMeters: number
): { minLat: number; minLng: number; maxLat: number; maxLng: number } {
  // 위도 1도 ≈ 111,320m
  const latDelta = radiusMeters / 111_320;
  // 경도 1도 ≈ 111,320m * cos(위도)
  const lngDelta =
    radiusMeters / (111_320 * Math.max(Math.cos(toRadians(center.lat)), 0.1));

  return {
    minLat: center.lat - latDelta,
    maxLat: center.lat + latDelta,
    minLng: center.lng - lngDelta,
    maxLng: center.lng + lngDelta,
  };
}

/**
 * 중심 좌표에서 특정 거리(m)와 방위각(rad)만큼 떨어진 좌표 계산
 * (Mock 샘플 데이터 배치 시 반경 500m 내부에 정확히 위치시키기 위해 사용)
 */
export function offsetLatLng(
  center: LatLng,
  distanceMeters: number,
  angleRadians: number
): LatLng {
  const dLat = (distanceMeters * Math.cos(angleRadians)) / 111_320;
  const dLng =
    (distanceMeters * Math.sin(angleRadians)) /
    (111_320 * Math.max(Math.cos(toRadians(center.lat)), 0.1));

  return {
    lat: Number((center.lat + dLat).toFixed(6)),
    lng: Number((center.lng + dLng).toFixed(6)),
  };
}

/**
 * 좌표값이 대한민국 서비스 영역(위도 32~39, 경도 124~132) 내 유효한 위경도인지 검사
 */
export function isValidLatLng(lat: number, lng: number): boolean {
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= 32 &&
    lat <= 39 &&
    lng >= 124 &&
    lng <= 132
  );
}
