"use client";

import { MousePointerClick } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import type { SafePlaceItem } from "@/app/api/safe-places/route";
import { NeighborhoodCompareView } from "@/components/compare/NeighborhoodCompareView";
import { Header } from "@/components/layout/Header";
import {
  IntroModal,
  saveIntroModalHideUntil,
  shouldShowIntroModal,
} from "@/components/layout/IntroModal";
import { SearchBar } from "@/components/layout/SearchBar";
import { MapLegend } from "@/components/map/MapLegend";
import { SafetyMapWrapper } from "@/components/map/SafetyMapWrapper";
import { SafetyScorePanel } from "@/components/report/SafetyScorePanel";
import { NightRouteView } from "@/components/route/NightRouteView";
import { useI18n } from "@/components/providers/LanguageProvider";
import { IOS_COPY } from "@/lib/i18nExtra";
import {
  isSamePlace,
  loadFavoritePlaces,
  removeFavoritePlace,
  toggleFavoritePlace,
  type FavoritePlace,
} from "@/lib/favorites";
import { formatRadiusLabel } from "@/lib/safety/scoring";
import { buildCompareShareUrl, buildSingleShareUrl } from "@/lib/shareCard";
import type {
  AppTab,
  BaseMapKey,
  ChildAccidentZone,
  ChildShelter,
  CompareLocation,
  CrimeStatsSubtypeKey,
  CrimeSubtypeKey,
  LatLng,
  MapMode,
  RoutePoint,
  SafetyCategory,
  SafetyScoreResponse,
  SchoolZoneItem,
  WmsLayerKey,
} from "@/types/safety";

/** 초기 기본 위치 (강남역 일대 - 위치 권한 거부/미지원 시 폴백) */
const DEFAULT_CENTER: LatLng = {
  lat: 37.497942,
  lng: 127.027621,
};
const DEFAULT_LOCATION_NAME = "강남역";
const DEFAULT_RADIUS_METERS = 500;
const SAVED_LOCATION_STORAGE_KEY = "safe-neighborhood-default-location";
const AUTO_GEO_TRIED_KEY = "safety_auto_geo_tried";

const BASE_MAP_OPTIONS: Array<{
  key: BaseMapKey;
  label: string;
  vworldOnly?: boolean;
}> = [
  { key: "base", label: "일반", vworldOnly: true },
  { key: "gray", label: "회색", vworldOnly: true },
  { key: "midnight", label: "야간", vworldOnly: true },
  { key: "satellite", label: "위성", vworldOnly: true },
  { key: "osm", label: "OSM" },
];

export interface InitialRouteState {
  tab: AppTab;
  mapMode?: MapMode;
  hasExplicitCoords: boolean;
  center?: LatLng;
  locationName?: string;
  radiusMeters?: number;
  crimeType?: CrimeSubtypeKey;
  compareA?: CompareLocation | null;
  compareB?: CompareLocation | null;
  routeOrigin?: RoutePoint | null;
  routeDestination?: RoutePoint | null;
}

/**
 * 동네 안전 지도 & 동네 비교(A vs B) 메인 클라이언트
 */
export function HomePageClient({
  initialState,
}: {
  initialState: InitialRouteState;
}) {
  const { lang, t } = useI18n();
  const [activeTab, setActiveTab] = useState<AppTab>(initialState.tab);
  const [center, setCenter] = useState<LatLng>(
    initialState.center ?? DEFAULT_CENTER
  );
  const [locationName, setLocationName] = useState<string | undefined>(
    initialState.hasExplicitCoords
      ? initialState.locationName
      : DEFAULT_LOCATION_NAME
  );
  const [radiusMeters, setRadiusMeters] = useState<number>(
    initialState.radiusMeters ?? DEFAULT_RADIUS_METERS
  );
  const [debouncedRadius, setDebouncedRadius] = useState<number>(
    initialState.radiusMeters ?? DEFAULT_RADIUS_METERS
  );
  const [crimeType, setCrimeType] = useState<CrimeSubtypeKey>(
    initialState.crimeType ?? "all"
  );
  const [crimeStatsType, setCrimeStatsType] =
    useState<CrimeStatsSubtypeKey>("off");
  const [mapMode, setMapMode] = useState<MapMode>(
    initialState.mapMode ?? "default"
  );
  const [childAccidents, setChildAccidents] = useState<ChildAccidentZone[]>([]);
  const [childAccidentStatus, setChildAccidentStatus] = useState<{
    pedestrian: string;
    schoolzone: string;
    pedestrianYear: string | null;
    schoolzoneYear: string | null;
  }>();
  const [childShelters, setChildShelters] = useState<ChildShelter[]>([]);
  const [shelterAvailable, setShelterAvailable] = useState(false);
  const [shelterReason, setShelterReason] = useState<string | undefined>();
  const [schoolZones, setSchoolZones] = useState<SchoolZoneItem[]>([]);
  const [schoolZoneAvailable, setSchoolZoneAvailable] = useState(false);

  // 동네 비교 (A vs B) 상태
  const [compareA, setCompareA] = useState<CompareLocation | null>(
    initialState.compareA ?? null
  );
  const [compareB, setCompareB] = useState<CompareLocation | null>(
    initialState.compareB ?? null
  );

  const [report, setReport] = useState<SafetyScoreResponse | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  // 현재 위치 탐색 상태 및 오차 범위 (미터)
  const [isLocating, setIsLocating] = useState<boolean>(false);
  const [locationError, setLocationError] = useState<string | null>(null);
  const [locationAccuracy, setLocationAccuracy] = useState<number | null>(null);
  const [savedDefaultLoc, setSavedDefaultLoc] =
    useState<CompareLocation | null>(null);
  const didAutoLocateRef = useRef<boolean>(false);
  const scoreAbortRef = useRef<AbortController | null>(null);

  // 지도 레이어별 표시/숨김 상태
  const [visibility, setVisibility] = useState<
    Record<SafetyCategory, boolean>
  >({
    crime: true,
    flood: true,
    cctv: true,
    streetLight: true,
    emergencyBell: true,
  });

  // 생활안전지도 WMS 이미지 오버레이 표시 상태 (범죄주의구간(전체) 기본 ON)
  const [wmsVisibility, setWmsVisibility] = useState<
    Record<WmsLayerKey, boolean>
  >({
    crimeTotal: (initialState.mapMode ?? "default") !== "child",
    womenNight: false,
    floodTrace: false,
    kidCrime: (initialState.mapMode ?? "default") === "child",
    crimeStats: false,
  });

  // WMS 타일 오류 메시지
  const [wmsErrors, setWmsErrors] = useState<
    Partial<Record<WmsLayerKey, string>>
  >({});

  // 배경지도 상태 (초기 기본값은 OSM, 브이월드 키가 있으면 우상단 전환 버튼 활성화)
  const [vworldAvailable, setVworldAvailable] = useState<boolean>(false);
  const [baseMap, setBaseMap] = useState<BaseMapKey>("osm");
  const [mobileBaseMapOpen, setMobileBaseMapOpen] = useState<boolean>(false);
  // 초기 자동 위치 확인이 끝날 때까지 기본 지역(강남역) 중복 fetch 방지
  const [readyToFetch, setReadyToFetch] = useState<boolean>(
    initialState.hasExplicitCoords || initialState.tab !== "score"
  );
  // 첫 진입 안내 팝업 (SSR 하이드레이션 안전을 위해 초기값 false)
  const [introModalOpen, setIntroModalOpen] = useState<boolean>(false);
  const didMountIntroRef = useRef(false);
  // 로고 클릭 시 SPA 리셋용 키 (SearchBar / MapLegend / SafetyScorePanel / NightRouteView)
  const [resetNonce, setResetNonce] = useState<number>(0);
  const [resetToast, setResetToast] = useState<boolean>(false);
  const resetToastTimerRef = useRef<number | null>(null);
  const skipUrlSyncOnceRef = useRef<boolean>(false);

  // 관심 동네 즐겨찾기 (최대 5개, localStorage)
  const [favorites, setFavorites] = useState<FavoritePlace[]>([]);
  const [favoriteLimitMsg, setFavoriteLimitMsg] = useState<string | null>(null);

  // 안심 거점 참고 레이어 (지구대·파출소, 편의점 — 기본 OFF, ON 시에만 lazy fetch)
  const [showPoliceLayer, setShowPoliceLayer] = useState<boolean>(false);
  const [showConvenienceLayer, setShowConvenienceLayer] =
    useState<boolean>(false);
  const [policePlaces, setPolicePlaces] = useState<SafePlaceItem[]>([]);
  const [conveniencePlaces, setConveniencePlaces] = useState<SafePlaceItem[]>(
    []
  );

  useEffect(() => {
    setFavorites(loadFavoritePlaces());
  }, []);

  useEffect(() => {
    if (!showPoliceLayer && !showConvenienceLayer) {
      return;
    }
    const controller = new AbortController();
    const qs = new URLSearchParams({
      lat: String(center.lat),
      lng: String(center.lng),
      radius: String(debouncedRadius),
      kind:
        showPoliceLayer && showConvenienceLayer
          ? "all"
          : showPoliceLayer
            ? "police"
            : "convenience",
    });
    fetch(`/api/safe-places?${qs.toString()}`, { signal: controller.signal })
      .then((r) => (r.ok ? r.json() : null))
      .then(
        (
          data: {
            police?: SafePlaceItem[];
            convenience?: SafePlaceItem[];
          } | null
        ) => {
          if (!data || controller.signal.aborted) return;
          if (showPoliceLayer && Array.isArray(data.police)) {
            setPolicePlaces(data.police);
          }
          if (showConvenienceLayer && Array.isArray(data.convenience)) {
            setConveniencePlaces(data.convenience);
          }
        }
      )
      .catch(() => {
        // 무시
      });
    return () => controller.abort();
  }, [showPoliceLayer, showConvenienceLayer, center.lat, center.lng, debouncedRadius]);

  // 슬라이더 드래그 시 과도한 API 호출 방지를 위한 디바운스 (280ms)
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedRadius(radiusMeters);
    }, 280);
    return () => clearTimeout(timer);
  }, [radiusMeters]);

  // 주소창 URL 조용히 동기화 (window.history.replaceState)
  useEffect(() => {
    if (typeof window === "undefined") return;
    if (skipUrlSyncOnceRef.current) {
      skipUrlSyncOnceRef.current = false;
      window.history.replaceState(null, "", "/");
      return;
    }
    if (activeTab === "compare" && compareA && compareB) {
      const nextUrl = buildCompareShareUrl({
        a: compareA,
        b: compareB,
        radius: debouncedRadius,
        crimeType,
      });
      window.history.replaceState(null, "", nextUrl);
    } else if (activeTab === "score") {
      const baseShare = buildSingleShareUrl({
        lat: center.lat,
        lng: center.lng,
        radius: debouncedRadius,
        crimeType,
        name: locationName,
      });
      const u = new URL(baseShare);
      if (mapMode === "child") u.searchParams.set("mode", "child");
      window.history.replaceState(null, "", `${u.pathname}${u.search}`);
    }
  }, [
    activeTab,
    center.lat,
    center.lng,
    debouncedRadius,
    crimeType,
    locationName,
    mapMode,
    compareA,
    compareB,
  ]);

  // 아이·학부모 모드일 때만 어린이 사고다발지역 + 아동안전지킴이집 조회
  useEffect(() => {
    if (mapMode !== "child" || activeTab !== "score") return;
    const ac = new AbortController();
    void Promise.all([
      fetch(
        `/api/child-accidents?lat=${center.lat}&lng=${center.lng}&radius=${debouncedRadius}`,
        { signal: ac.signal }
      ).then((r) => r.json()),
      fetch(
        `/api/child-shelters?lat=${center.lat}&lng=${center.lng}&radius=${debouncedRadius}`,
        { signal: ac.signal }
      ).then((r) => r.json()),
    ])
      .then(([acc, sh]) => {
        if (ac.signal.aborted) return;
        setChildAccidents([...(acc.pedestrian ?? []), ...(acc.schoolzone ?? [])]);
        setChildAccidentStatus(acc.status);
        setSchoolZones(acc.schoolZones ?? []);
        setSchoolZoneAvailable(Boolean(acc.schoolZoneAvailable));
        setShelterAvailable(Boolean(sh.available));
        setShelterReason(sh.reason);
        setChildShelters(sh.shelters ?? []);
      })
      .catch(() => {});
    return () => ac.abort();
  }, [mapMode, activeTab, center.lat, center.lng, debouncedRadius]);

  const handleChangeMapMode = useCallback((nextMode: MapMode) => {
    setMapMode(nextMode);
    setWmsVisibility((prev) => ({
      ...prev,
      crimeTotal: nextMode === "default",
      kidCrime: nextMode === "child",
    }));
  }, []);

  // 브이월드 프록시 사용 가능 여부만 확인 (기본값 OSM 유지)
  useEffect(() => {
    void fetch("/api/vworld-tile?check=1")
      .then((res) => res.json())
      .then((data: { available?: boolean }) => {
        if (data.available) {
          setVworldAvailable(true);
        }
      })
      .catch(() => {
        setVworldAvailable(false);
      });
  }, []);

  // 좌표 → 실제 행정동/법정동 이름 변환 (카카오 역지오코딩)
  const resolveDongName = useCallback(
    async (coords: LatLng, prefix?: string): Promise<string | undefined> => {
      try {
        const res = await fetch(
          `/api/reverse-geocode?lat=${coords.lat}&lng=${coords.lng}`
        );
        if (!res.ok) return undefined;
        const data = (await res.json()) as { name?: string | null };
        if (!data.name) return undefined;
        return prefix ? `${prefix} · ${data.name}` : data.name;
      } catch {
        return undefined;
      }
    },
    []
  );

  // /api/safety-score 조회 함수 (연속 클릭/슬라이더 조작 시 이전 요청 AbortController 취소)
  const fetchSafetyScore = useCallback(
    async (
      targetCenter: LatLng,
      targetRadius: number,
      targetCrimeType: CrimeSubtypeKey,
      targetName?: string
    ) => {
      scoreAbortRef.current?.abort();
      const controller = new AbortController();
      scoreAbortRef.current = controller;

      setIsLoading(true);
      setError(null);

      try {
        const params = new URLSearchParams({
          lat: String(targetCenter.lat),
          lng: String(targetCenter.lng),
          radius: String(targetRadius),
          crimeType: targetCrimeType,
        });
        if (targetName) {
          params.set("locationName", targetName);
        }

        const response = await fetch(`/api/safety-score?${params.toString()}`, {
          signal: controller.signal,
        });
        if (!response.ok) {
          const body = (await response.json().catch(() => ({}))) as {
            error?: string;
          };
          throw new Error(body.error ?? `요청 실패 (HTTP ${response.status})`);
        }

        const data = (await response.json()) as SafetyScoreResponse;
        if (controller.signal.aborted) return;

        if (data.dataSource === "mock") {
          console.warn("[SafeMap Fallback] Mock 데이터로 전환됨:", {
            location:
              data.locationName ?? `${targetCenter.lat},${targetCenter.lng}`,
            fallbackReason: data.fallbackReason,
            debugInfo: data.debugInfo,
          });
        }
        setReport(data);
        if (data.locationName && !targetName) {
          setLocationName(data.locationName);
        }
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") {
          return;
        }
        setError(
          err instanceof Error
            ? err.message
            : "데이터를 가져오는 중 오류가 발생했습니다."
        );
      } finally {
        if (scoreAbortRef.current === controller) {
          setIsLoading(false);
        }
      }
    },
    []
  );

  // 중심 좌표, 반경(디바운스), 범죄 유형이 바뀔 때마다 재계산 (초기 자동 위치 대기 중에는 보류)
  useEffect(() => {
    if (!readyToFetch) return;
    void fetchSafetyScore(center, debouncedRadius, crimeType, locationName);
    // locationName을 의존성에 넣으면 역지오코딩 세팅 시 중복 호출되므로 제외
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [readyToFetch, center, debouncedRadius, crimeType, fetchSafetyScore]);

  // 브라우저 현재 위치 요청
  const requestCurrentLocation = useCallback(
    (isAuto = false) => {
      if (typeof navigator === "undefined" || !navigator.geolocation) {
        if (!isAuto) {
          setLocationError("이 브라우저에서는 위치 정보를 지원하지 않습니다.");
        }
        setReadyToFetch(true);
        return;
      }

      setIsLocating(true);
      setLocationError(null);

      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const coords: LatLng = {
            lat: Number(pos.coords.latitude.toFixed(6)),
            lng: Number(pos.coords.longitude.toFixed(6)),
          };
          const acc = Number.isFinite(pos.coords.accuracy)
            ? pos.coords.accuracy
            : null;
          // PC IP 기반 고오차(>3km) 자동 위치 응답 시 엉뚱한 지역 이동 방지 -> 기본 지역 유지
          if (isAuto && acc !== null && acc > 3000) {
            setIsLocating(false);
            try {
              window.sessionStorage.setItem(AUTO_GEO_TRIED_KEY, "1");
            } catch {
              // 무시
            }
            setReadyToFetch(true);
            return;
          }
          setIsLocating(false);
          setLocationAccuracy(acc);
          setLocationName("내 위치");
          setCenter(coords);
          setReadyToFetch(true);

          void resolveDongName(coords, "내 위치").then((resolved) => {
            if (resolved) {
              setLocationName(resolved);
              setReport((prev) =>
                prev &&
                Math.abs(prev.center.lat - coords.lat) < 0.0001 &&
                Math.abs(prev.center.lng - coords.lng) < 0.0001
                  ? { ...prev, locationName: resolved }
                  : prev
              );
            }
          });
        },
        (err) => {
          setIsLocating(false);
          if (isAuto) {
            try {
              window.sessionStorage.setItem(AUTO_GEO_TRIED_KEY, "1");
            } catch {
              // sessionStorage 차단 무시
            }
            setReadyToFetch(true);
            return;
          }
          if (err.code === err.PERMISSION_DENIED) {
            const ua = typeof navigator !== "undefined" ? navigator.userAgent : "";
            const isInApp =
              /Instagram|KAKAOTALK|FBAN|FBAV|Line|NAVER|Threads/i.test(ua);
            const isIOS = /iPhone|iPad|iPod/i.test(ua);
            const msg = isInApp
              ? IOS_COPY[lang].geoInApp
              : isIOS
                ? IOS_COPY[lang].geoIosSafari
                : IOS_COPY[lang].geoDefault;
            setLocationError(msg);
          } else if (err.code === err.TIMEOUT) {
            setLocationError("현재 위치를 찾는 시간이 초과되었습니다.");
          } else {
            setLocationError("현재 위치를 가져오지 못했습니다.");
          }
        },
        isAuto
          ? {
              enableHighAccuracy: false,
              timeout: 5000,
              maximumAge: 0,
            }
          : {
              enableHighAccuracy: true,
              timeout: 10000,
              maximumAge: 0,
            }
      );
    },
    [resolveDongName, lang]
  );

  const handleSyncRouteUrl = useCallback(
    (o: RoutePoint | null, d: RoutePoint | null) => {
      if (typeof window === "undefined") return;
      const qs = new URLSearchParams({ tab: "route" });
      if (o) {
        qs.set("oLat", o.lat.toFixed(5));
        qs.set("oLng", o.lng.toFixed(5));
        qs.set("oName", o.name);
      }
      if (d) {
        qs.set("dLat", d.lat.toFixed(5));
        qs.set("dLng", d.lng.toFixed(5));
        qs.set("dName", d.name);
      }
      window.history.replaceState(null, "", `/?${qs.toString()}`);
    },
    []
  );

  // 초기 진입 우선순위: URL 공유 좌표 > 저장된 기본 위치 > 브라우저 내 위치 > 강남역 폴백
  const startInitialLocationFlow = useCallback(() => {
    if (didAutoLocateRef.current) return;
    didAutoLocateRef.current = true;

    let stored: CompareLocation | null = null;
    try {
      const raw = window.localStorage.getItem(SAVED_LOCATION_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<CompareLocation>;
        if (
          typeof parsed.lat === "number" &&
          typeof parsed.lng === "number" &&
          Number.isFinite(parsed.lat) &&
          Number.isFinite(parsed.lng)
        ) {
          stored = {
            lat: parsed.lat,
            lng: parsed.lng,
            name: parsed.name?.trim() || "저장된 기본 위치",
          };
          setSavedDefaultLoc(stored);
        }
      }
    } catch {
      // localStorage 접근 불가 무시
    }

    if (
      initialState.hasExplicitCoords ||
      initialState.tab === "compare" ||
      initialState.tab === "nightRoute"
    ) {
      setReadyToFetch(true);
      return;
    }

    if (stored) {
      setLocationAccuracy(null);
      setLocationName(stored.name);
      setCenter({ lat: stored.lat, lng: stored.lng });
      setReadyToFetch(true);
      return;
    }

    // 같은 세션에서 이미 자동 요청을 거절/실패했으면 팝업을 다시 띄우지 않음
    let alreadyTried = false;
    try {
      alreadyTried = window.sessionStorage.getItem(AUTO_GEO_TRIED_KEY) === "1";
    } catch {
      alreadyTried = false;
    }
    if (
      alreadyTried ||
      typeof navigator === "undefined" ||
      !navigator.geolocation
    ) {
      setReadyToFetch(true);
      return;
    }

    // Permissions API로 denied 상태 사전 확인 (미지원 브라우저는 바로 요청)
    if (navigator.permissions?.query) {
      navigator.permissions
        .query({ name: "geolocation" })
        .then((status) => {
          if (status.state === "denied") {
            try {
              window.sessionStorage.setItem(AUTO_GEO_TRIED_KEY, "1");
            } catch {
              // 무시
            }
            setReadyToFetch(true);
          } else {
            requestCurrentLocation(true);
          }
        })
        .catch(() => {
          requestCurrentLocation(true);
        });
    } else {
      requestCurrentLocation(true);
    }
  }, [initialState.hasExplicitCoords, initialState.tab, requestCurrentLocation]);

  // 안내 팝업이 보이면 닫힌 직후 위치 요청 실행, 숨김 기간이면 즉시 위치 요청 실행
  useEffect(() => {
    if (didMountIntroRef.current) return;
    didMountIntroRef.current = true;
    if (shouldShowIntroModal()) {
      setIntroModalOpen(true);
    } else {
      startInitialLocationFlow();
    }
  }, [startInitialLocationFlow]);

  const handleCloseIntroModal = useCallback(
    (hideDuration?: "day" | "week") => {
      if (hideDuration) {
        saveIntroModalHideUntil(hideDuration);
      }
      setIntroModalOpen(false);
      startInitialLocationFlow();
    },
    [startInitialLocationFlow]
  );

  // 지도 직접 클릭 / 핀 드래그 핸들러 (오차 원 숨김 + 카카오 역지오코딩)
  const handleMapClick = useCallback(
    (coords: LatLng) => {
      setLocationError(null);
      setLocationAccuracy(null);
      setLocationName(undefined);
      setCenter(coords);

      void resolveDongName(coords).then((resolved) => {
        if (resolved) {
          setLocationName(resolved);
          setReport((prev) =>
            prev &&
            Math.abs(prev.center.lat - coords.lat) < 0.0001 &&
            Math.abs(prev.center.lng - coords.lng) < 0.0001
              ? { ...prev, locationName: resolved }
              : prev
          );
        }
      });
    },
    [resolveDongName]
  );

  const handleSelectLocation = useCallback(
    (loc: { lat: number; lng: number; name: string }) => {
      setLocationError(null);
      setLocationAccuracy(null);
      setLocationName(loc.name);
      setCenter({ lat: loc.lat, lng: loc.lng });
    },
    []
  );

  const handleSaveDefaultLocation = useCallback(() => {
    const loc: CompareLocation = {
      lat: Number(center.lat.toFixed(6)),
      lng: Number(center.lng.toFixed(6)),
      name: report?.locationName ?? locationName ?? "저장된 기본 위치",
    };
    try {
      window.localStorage.setItem(
        SAVED_LOCATION_STORAGE_KEY,
        JSON.stringify(loc)
      );
      setSavedDefaultLoc(loc);
    } catch {
      // 무시
    }
  }, [center.lat, center.lng, locationName, report?.locationName]);

  const handleClearDefaultLocation = useCallback(() => {
    try {
      window.localStorage.removeItem(SAVED_LOCATION_STORAGE_KEY);
    } catch {
      // 무시
    }
    setSavedDefaultLoc(null);
  }, []);

  const isDefaultSaved = Boolean(
    savedDefaultLoc &&
      Math.abs(savedDefaultLoc.lat - center.lat) < 0.0002 &&
      Math.abs(savedDefaultLoc.lng - center.lng) < 0.0002
  );

  const handleViewOnMap = useCallback((loc: CompareLocation) => {
    setLocationName(loc.name);
    setCenter({ lat: loc.lat, lng: loc.lng });
    setActiveTab("score");
  }, []);

  const handleToggleCategory = useCallback((category: SafetyCategory) => {
    setVisibility((prev) => ({
      ...prev,
      [category]: !prev[category],
    }));
  }, []);

  const handleToggleWms = useCallback((layerKey: WmsLayerKey) => {
    setWmsVisibility((prev) => {
      const next = !prev[layerKey];
      if (!next) {
        setWmsErrors((errs) => {
          const copy = { ...errs };
          delete copy[layerKey];
          return copy;
        });
      }
      return { ...prev, [layerKey]: next };
    });
  }, []);

  const handleWmsError = useCallback((layerKey: WmsLayerKey, message: string) => {
    setWmsErrors((prev) => ({ ...prev, [layerKey]: message }));
  }, []);

  const isCurrentFavorite = favorites.some((f) => isSamePlace(f, center));

  const handleToggleFavorite = useCallback(() => {
    setFavoriteLimitMsg(null);
    const { list, limitReached } = toggleFavoritePlace(favorites, {
      name: report?.locationName ?? locationName ?? "지도 선택 위치",
      lat: Number(center.lat.toFixed(6)),
      lng: Number(center.lng.toFixed(6)),
      radius: radiusMeters,
      lastScore: report?.score,
    });
    if (limitReached) {
      setFavoriteLimitMsg("관심 동네는 최대 5개까지 저장할 수 있습니다.");
      window.setTimeout(() => setFavoriteLimitMsg(null), 2500);
      return;
    }
    setFavorites(list);
  }, [center.lat, center.lng, favorites, locationName, radiusMeters, report?.locationName, report?.score]);

  const handleDeleteFavorite = useCallback((place: FavoritePlace) => {
    setFavorites((prev) => removeFavoritePlace(prev, place));
  }, []);

  // 로고 클릭 시 SPA 상태 즉시 초기화 (즐겨찾기·안내 팝업 숨김 기간은 유지, 안내 팝업 재노출 금지)
  const handleResetApp = useCallback(() => {
    skipUrlSyncOnceRef.current = true;
    setActiveTab("score");
    setMapMode("default");
    setRadiusMeters(DEFAULT_RADIUS_METERS);
    setDebouncedRadius(DEFAULT_RADIUS_METERS);
    setCrimeType("all");
    setCrimeStatsType("off");
    setVisibility({
      crime: true,
      flood: true,
      cctv: true,
      streetLight: true,
      emergencyBell: true,
    });
    setWmsVisibility({
      crimeTotal: true,
      womenNight: false,
      floodTrace: false,
      kidCrime: false,
      crimeStats: false,
    });
    setWmsErrors({});
    setShowPoliceLayer(false);
    setShowConvenienceLayer(false);
    setPolicePlaces([]);
    setConveniencePlaces([]);
    setBaseMap("osm");
    setMobileBaseMapOpen(false);
    setCompareA(null);
    setCompareB(null);
    setLocationError(null);
    setLocationAccuracy(null);
    setFavoriteLimitMsg(null);
    setResetNonce((n) => n + 1);
    setResetToast(true);
    if (resetToastTimerRef.current !== null) {
      window.clearTimeout(resetToastTimerRef.current);
    }
    resetToastTimerRef.current = window.setTimeout(
      () => setResetToast(false),
      1500
    );

    if (typeof window !== "undefined") {
      window.history.replaceState(null, "", "/");
    }

    const resetToDefault = () => {
      setLocationName(DEFAULT_LOCATION_NAME);
      setCenter(DEFAULT_CENTER);
      setReadyToFetch(true);
    };

    if (typeof navigator !== "undefined" && navigator.permissions?.query) {
      navigator.permissions
        .query({ name: "geolocation" })
        .then((status) => {
          if (status.state === "granted") {
            requestCurrentLocation(true);
          } else {
            resetToDefault();
          }
        })
        .catch(() => {
          resetToDefault();
        });
    } else {
      resetToDefault();
    }
  }, [requestCurrentLocation]);

  const radiusLabel = formatRadiusLabel(radiusMeters);

  return (
    <div className="flex min-h-screen flex-col bg-slate-50">
      <Header
        activeTab={activeTab}
        onTabChange={setActiveTab}
        onLogoClick={handleResetApp}
        radiusMeters={radiusMeters}
        dataSource={report?.dataSource}
        fallbackReason={report?.fallbackReason}
      />

      {activeTab === "nightRoute" ? (
        <NightRouteView
          key={`route-${resetNonce}`}
          initialOrigin={resetNonce > 0 ? null : (initialState.routeOrigin ?? null)}
          initialDestination={
            resetNonce > 0 ? null : (initialState.routeDestination ?? null)
          }
          onSyncRouteUrl={handleSyncRouteUrl}
        />
      ) : activeTab === "compare" ? (
        <NeighborhoodCompareView
          key={`compare-${resetNonce}`}
          currentMapLocation={{
            name: report?.locationName ?? locationName ?? "현재 지도 위치",
            lat: center.lat,
            lng: center.lng,
          }}
          currentMapReport={report}
          favorites={favorites}
          radiusMeters={radiusMeters}
          onChangeRadius={setRadiusMeters}
          crimeType={crimeType}
          onChangeCrimeType={setCrimeType}
          locationA={compareA}
          locationB={compareB}
          onChangeLocationA={setCompareA}
          onChangeLocationB={setCompareB}
          onViewOnMap={handleViewOnMap}
        />
      ) : (
        <main className="mx-auto flex h-[calc(100dvh-3.5rem)] w-full max-w-[1600px] flex-col overflow-hidden bg-white lg:grid lg:grid-cols-[1fr_390px] xl:grid-cols-[1fr_410px]">
          {/* 좌측/중앙 지도 뷰 영역 */}
          <section className="relative min-h-[320px] w-full flex-1 overflow-hidden bg-[#F9FAFB] lg:min-h-0">
            {/* 지도는 absolute inset-0 z-0 으로 부모 section의 실제 픽셀 높이를 그대로 채움 */}
            <div className="absolute inset-0 z-0 h-full w-full">
              <SafetyMapWrapper
                center={center}
                radiusMeters={radiusMeters}
                features={report?.features ?? []}
                baseMap={baseMap}
                vworldAvailable={vworldAvailable}
                visibility={visibility}
                wmsVisibility={wmsVisibility}
                crimeType={crimeType}
                crimeStatsType={crimeStatsType}
                mapMode={mapMode}
                childAccidents={childAccidents}
                childShelters={childShelters}
                schoolZones={schoolZones}
                dataSource={report?.dataSource}
                onWmsError={handleWmsError}
                onMapClick={handleMapClick}
                locationAccuracy={locationAccuracy}
                locationName={report?.locationName ?? locationName}
                policePlaces={showPoliceLayer ? policePlaces : []}
                conveniencePlaces={showConvenienceLayer ? conveniencePlaces : []}
                resetTick={resetNonce}
              />
            </div>

            {/* 상단 플로팅 검색바 + 모드 토글 (기본·밤길 ↔ 아이·학부모) */}
            <div className="pointer-events-none absolute top-3 left-3 right-3 z-[400] max-w-lg sm:top-4 sm:left-4">
              <div className="pointer-events-auto space-y-1.5">
                <SearchBar
                  key={`search-${resetNonce}`}
                  onSelectLocation={handleSelectLocation}
                  onRequestCurrentLocation={() => requestCurrentLocation(false)}
                  isLocating={isLocating}
                  locationError={locationError}
                  onClearLocationError={() => setLocationError(null)}
                  currentLocationName={report?.locationName ?? locationName}
                  favorites={favorites}
                  onDeleteFavorite={handleDeleteFavorite}
                />
                <div className="inline-flex items-center gap-0.5 rounded-full border border-slate-200/90 bg-white/95 p-0.5 shadow-[0_2px_8px_rgba(15,23,42,0.08)] backdrop-blur">
                  <button
                    type="button"
                    onClick={() => handleChangeMapMode("default")}
                    className={`rounded-full px-2.5 py-1 text-[11px] font-semibold transition ${
                      mapMode === "default"
                        ? "bg-[#2563EB] text-white"
                        : "text-[#4B5563] hover:bg-slate-100"
                    }`}
                  >
                    {t.modes.default}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleChangeMapMode("child")}
                    className={`rounded-full px-2.5 py-1 text-[11px] font-semibold transition ${
                      mapMode === "child"
                        ? "bg-[#0F766E] text-white"
                        : "text-[#4B5563] hover:bg-slate-100"
                    }`}
                  >
                    {t.modes.child}
                  </button>
                </div>
              </div>
            </div>

            {/* 데스크톱(md+) 우상단 배경지도 전환 + 지도 클릭 안내 칩 */}
            <div className="pointer-events-none absolute top-4 right-4 z-[400] hidden flex-col items-end gap-2 md:flex">
              <div className="pointer-events-auto flex items-center gap-0.5 rounded-full border border-slate-200/90 bg-white/95 p-1 shadow-[0_2px_8px_rgba(15,23,42,0.08)] backdrop-blur">
                {BASE_MAP_OPTIONS.filter(
                  (opt) => !opt.vworldOnly || vworldAvailable
                ).map((opt) => {
                  const isActive = baseMap === opt.key;
                  return (
                    <button
                      key={opt.key}
                      type="button"
                      onClick={() => setBaseMap(opt.key)}
                      className={`rounded-full px-2.5 py-1 text-[11px] font-semibold transition ${
                        isActive
                          ? "bg-slate-900 text-white shadow-xs"
                          : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                      }`}
                    >
                      {t.baseMaps[opt.key]}
                    </button>
                  );
                })}
              </div>

              <div className="hidden items-center gap-1.5 rounded-full border border-slate-200 bg-white/95 px-3 py-1.5 text-xs font-medium text-slate-600 shadow-sm backdrop-blur xl:flex">
                <MousePointerClick className="h-3.5 w-3.5 text-sky-600" />
                <span>{t.baseMaps.clickMapHint(radiusLabel)}</span>
              </div>
            </div>

            {/* 모바일(< md) 우하단 배경지도 단일 토글 버튼 (검색창 겹침 완전 해소) */}
            <div className="pointer-events-none absolute right-3 bottom-3 z-[400] md:hidden">
              <div className="pointer-events-auto relative">
                {mobileBaseMapOpen && (
                  <div className="absolute right-0 bottom-full mb-2 flex flex-col gap-1 rounded-2xl border border-slate-200 bg-white/95 p-1.5 shadow-xl backdrop-blur">
                    {BASE_MAP_OPTIONS.filter(
                      (opt) => !opt.vworldOnly || vworldAvailable
                    ).map((opt) => {
                      const isActive = baseMap === opt.key;
                      return (
                        <button
                          key={opt.key}
                          type="button"
                          onClick={() => {
                            setBaseMap(opt.key);
                            setMobileBaseMapOpen(false);
                          }}
                          className={`whitespace-nowrap rounded-xl px-3 py-1.5 text-left text-xs font-semibold transition ${
                            isActive
                              ? "bg-slate-900 text-white"
                              : "text-slate-700 hover:bg-slate-100"
                          }`}
                        >
                          {t.baseMaps[opt.key]}
                        </button>
                      );
                    })}
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => setMobileBaseMapOpen((prev) => !prev)}
                  className="inline-flex items-center gap-1.5 rounded-full border border-slate-200/90 bg-white/95 px-3 py-2 text-xs font-bold text-slate-800 shadow-[0_2px_8px_rgba(15,23,42,0.08)] backdrop-blur"
                >
                  <span>
                    {t.baseMaps.mobilePrefix}: {t.baseMaps[baseMap]}
                  </span>
                </button>
              </div>
            </div>

            {/* 좌하단 레이어 범례 필터 */}
            <div className="pointer-events-none absolute bottom-3 left-3 right-3 z-[400] sm:right-auto sm:bottom-4 sm:left-4">
              <div className="pointer-events-auto">
                <MapLegend
                  key={`legend-${resetNonce}`}
                  visibility={visibility}
                  onToggleCategory={handleToggleCategory}
                  wmsVisibility={wmsVisibility}
                  onToggleWms={handleToggleWms}
                  crimeType={crimeType}
                  onChangeCrimeType={setCrimeType}
                  crimeStatsType={crimeStatsType}
                  onChangeCrimeStatsType={setCrimeStatsType}
                  mapMode={mapMode}
                  wmsErrors={wmsErrors}
                  counts={report?.counts}
                  showPoliceLayer={showPoliceLayer}
                  onTogglePoliceLayer={() => setShowPoliceLayer((v) => !v)}
                  showConvenienceLayer={showConvenienceLayer}
                  onToggleConvenienceLayer={() =>
                    setShowConvenienceLayer((v) => !v)
                  }
                  policeCount={policePlaces.length}
                  convenienceCount={conveniencePlaces.length}
                />
              </div>
            </div>
          </section>

          {/* 우측 안전 분석 패널 (모바일: 하단 접이식 바텀시트) */}
          <div className="shrink-0 lg:min-h-0">
            <SafetyScorePanel
              key={`panel-${resetNonce}`}
              report={report}
              isLoading={isLoading}
              error={error}
              radiusMeters={radiusMeters}
              onChangeRadius={setRadiusMeters}
              crimeType={crimeType}
              mapMode={mapMode}
              childAccidents={childAccidents}
              childAccidentStatus={childAccidentStatus}
              childShelters={childShelters}
              shelterAvailable={shelterAvailable}
              shelterReason={shelterReason}
              schoolZones={schoolZones}
              schoolZoneAvailable={schoolZoneAvailable}
              onFocusZone={(z) => setCenter({ lat: z.lat, lng: z.lng })}
              locationAccuracy={locationAccuracy}
              isDefaultSaved={isDefaultSaved}
              onSaveDefaultLocation={handleSaveDefaultLocation}
              onClearDefaultLocation={handleClearDefaultLocation}
              isFavorite={isCurrentFavorite}
              favoriteLimitMsg={favoriteLimitMsg}
              onToggleFavorite={handleToggleFavorite}
              onRetry={() =>
                void fetchSafetyScore(
                  center,
                  debouncedRadius,
                  crimeType,
                  locationName
                )
              }
            />
          </div>
        </main>
      )}

      <IntroModal isOpen={introModalOpen} onClose={handleCloseIntroModal} />

      {resetToast && (
        <div
          role="status"
          aria-live="polite"
          className="pointer-events-none fixed top-[68px] left-1/2 z-[1500] -translate-x-1/2 whitespace-nowrap rounded-full bg-[#111827]/90 px-3.5 py-1.5 text-xs font-semibold text-white shadow-lg"
        >
          {lang === "en"
            ? "Reset to default"
            : lang === "ja"
              ? "初期化しました"
              : lang === "zh"
                ? "已重置"
                : "초기화되었습니다"}
        </div>
      )}
    </div>
  );
}
