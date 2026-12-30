"use client";

import L from "leaflet";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  Circle,
  CircleMarker,
  MapContainer,
  Marker,
  Pane,
  Popup,
  TileLayer,
  WMSTileLayer,
  useMap,
  useMapEvents,
} from "react-leaflet";
import type { SafePlaceItem } from "@/app/api/safe-places/route";
import { buildCategoryMarkerHtml } from "@/components/map/categoryIcons";
import { formatRadiusLabel } from "@/lib/safety/scoring";
import {
  CRIME_STATS_WMS_CONFIG,
  CRIME_SUBTYPE_WMS_CONFIG,
  SAFEMAP_WMS_LAYERS,
} from "@/lib/safety/wmsConfig";
import {
  CATEGORY_META,
  type BaseMapKey,
  type ChildAccidentZone,
  type ChildShelter,
  type CrimeStatsSubtypeKey,
  type CrimeSubtypeKey,
  type LatLng,
  type MapMode,
  type SafetyCategory,
  type SafetyFeature,
  type SchoolZoneItem,
  type WmsLayerKey,
} from "@/types/safety";

interface SafetyMapClientProps {
  center: LatLng;
  radiusMeters: number;
  features: SafetyFeature[];
  baseMap: BaseMapKey;
  vworldAvailable: boolean;
  visibility: Record<SafetyCategory, boolean>;
  wmsVisibility: Record<WmsLayerKey, boolean>;
  crimeType: CrimeSubtypeKey;
  crimeStatsType: CrimeStatsSubtypeKey;
  mapMode: MapMode;
  childAccidents: ChildAccidentZone[];
  childShelters: ChildShelter[];
  schoolZones: SchoolZoneItem[];
  dataSource?: "live" | "mock";
  onWmsError?: (layerKey: WmsLayerKey, message: string) => void;
  onMapClick: (coords: LatLng) => void;
  locationAccuracy?: number | null;
  locationName?: string;
  policePlaces?: SafePlaceItem[];
  conveniencePlaces?: SafePlaceItem[];
  resetTick?: number;
}

interface FacilityCluster {
  key: string;
  category: "cctv" | "emergencyBell" | "streetLight";
  lat: number;
  lng: number;
  items: SafetyFeature[];
}

function MapRecenter({
  center,
  resetTick = 0,
}: {
  center: LatLng;
  resetTick?: number;
}) {
  const map = useMap();
  useEffect(() => {
    const targetZoom = resetTick > 0 ? 15 : Math.max(map.getZoom(), 15);
    const isMobile = typeof window !== "undefined" && window.innerWidth < 1024;
    if (isMobile) {
      // 모바일 하단 바텀시트를 감안해 핀이 시트 위로 보이도록 약 50px 위로 오프셋
      const pt = map.project([center.lat, center.lng], targetZoom);
      pt.y += 50;
      const offsetCenter = map.unproject(pt, targetZoom);
      if (resetTick > 0) {
        map.setView(offsetCenter, 15, { animate: true });
      } else {
        map.flyTo(offsetCenter, targetZoom, { duration: 0.55 });
      }
    } else if (resetTick > 0) {
      map.setView([center.lat, center.lng], 15, { animate: true });
    } else {
      map.flyTo([center.lat, center.lng], targetZoom, { duration: 0.65 });
    }
  }, [center.lat, center.lng, resetTick, map]);
  return null;
}

/** 컨테이너 크기 변화(PC ↔ 모바일 전환, 주소창 숨김 등) 시 지도 타일을 즉시 재계산 */
function MapAutoResize() {
  const map = useMap();
  useEffect(() => {
    const container = map.getContainer();
    const timer = setTimeout(() => {
      map.invalidateSize({ animate: false });
    }, 120);

    const observer = new ResizeObserver(() => {
      map.invalidateSize({ animate: false });
    });
    observer.observe(container);

    return () => {
      clearTimeout(timer);
      observer.disconnect();
    };
  }, [map]);
  return null;
}

function MapEventBridge({
  onMapClick,
  onZoomChange,
}: {
  onMapClick: (coords: LatLng) => void;
  onZoomChange: (zoom: number) => void;
}) {
  const map = useMapEvents({
    click(event) {
      onMapClick({
        lat: Number(event.latlng.lat.toFixed(6)),
        lng: Number(event.latlng.lng.toFixed(6)),
      });
    },
    zoomend() {
      onZoomChange(map.getZoom());
    },
  });
  return null;
}

function ClusterMarkerItem({
  cluster,
}: {
  cluster: FacilityCluster;
}) {
  const map = useMap();
  const meta = CATEGORY_META[cluster.category];
  const count = cluster.items.length;
  const size = count >= 50 ? 30 : count >= 10 ? 26 : 22;

  const icon = useMemo(
    () =>
      L.divIcon({
        className: "",
        html: `<div style="
          width:${size}px;
          height:${size}px;
          border-radius:9999px;
          background:${meta.color};
          color:#ffffff;
          border:2px solid #ffffff;
          box-shadow:0 2px 6px rgba(15,23,42,0.28);
          display:flex;
          align-items:center;
          justify-content:center;
          font-size:${count >= 50 ? 10 : 11}px;
          font-weight:800;
          opacity:0.9;
        ">${count}</div>`,
        iconSize: [size, size],
        iconAnchor: [size / 2, size / 2],
      }),
    [meta.color, count, size]
  );

  return (
    <Marker
      position={[cluster.lat, cluster.lng]}
      icon={icon}
      eventHandlers={{
        click(e) {
          L.DomEvent.stopPropagation(e);
          map.flyTo([cluster.lat, cluster.lng], Math.min(map.getZoom() + 2, 18), {
            duration: 0.4,
          });
        },
      }}
    />
  );
}

/**
 * react-leaflet 기반 안전 지도 컴포넌트
 * - preferCanvas: true 로 대량 방범시설(CCTV·비상벨·보안등) DOM 노드 폭증 방지
 * - 줌 <= 15: 격자 클러스터 숫자 배지(클릭 시 확대)
 * - 줌 >= 16: 작은 반투명 Canvas CircleMarker (보안등은 특히 작고 은은하게)
 */
export function SafetyMapClient({
  center,
  radiusMeters,
  features,
  baseMap,
  vworldAvailable,
  visibility,
  wmsVisibility,
  crimeType,
  crimeStatsType,
  mapMode,
  childAccidents,
  childShelters,
  schoolZones,
  dataSource,
  onWmsError,
  onMapClick,
  locationAccuracy,
  locationName,
  policePlaces = [],
  conveniencePlaces = [],
  resetTick = 0,
}: SafetyMapClientProps) {
  const [zoom, setZoom] = useState<number>(15);
  const wmsErrorLoggedRef = useRef<Partial<Record<WmsLayerKey, boolean>>>({});

  const centerIcon = useMemo(
    () =>
      L.divIcon({
        className: "",
        html: `<div class="center-pin-marker"></div>`,
        iconSize: [24, 24],
        iconAnchor: [12, 12],
      }),
    []
  );

  const blindSpotIcon = useMemo(
    () =>
      L.divIcon({
        className: "",
        html: `<div class="blind-spot-marker"><div class="blind-spot-marker-dot"></div></div>`,
        iconSize: [20, 20],
        iconAnchor: [10, 10],
      }),
    []
  );

  const hazardIcons = useMemo(
    () => ({
      crime: L.divIcon({
        className: "",
        html: buildCategoryMarkerHtml("crime"),
        iconSize: [24, 24],
        iconAnchor: [12, 12],
      }),
      flood: L.divIcon({
        className: "",
        html: buildCategoryMarkerHtml("flood"),
        iconSize: [24, 24],
        iconAnchor: [12, 12],
      }),
    }),
    []
  );

  const facilityIcons = useMemo(
    () => ({
      cctv: L.divIcon({
        className: "",
        html: buildCategoryMarkerHtml("cctv"),
        iconSize: [22, 22],
        iconAnchor: [11, 11],
      }),
      emergencyBell: L.divIcon({
        className: "",
        html: buildCategoryMarkerHtml("emergencyBell"),
        iconSize: [22, 22],
        iconAnchor: [11, 11],
      }),
    }),
    []
  );

  const activeWmsLayers = useMemo(
    () =>
      (Object.keys(SAFEMAP_WMS_LAYERS) as WmsLayerKey[]).filter((key) => {
        if (key === "crimeStats") return crimeStatsType !== "off";
        return wmsVisibility[key];
      }),
    [wmsVisibility, crimeStatsType]
  );

  useEffect(() => {
    for (const key of Object.keys(SAFEMAP_WMS_LAYERS) as WmsLayerKey[]) {
      if (!wmsVisibility[key]) {
        wmsErrorLoggedRef.current[key] = false;
      }
    }
  }, [wmsVisibility]);

  // 실데이터 모드 또는 WMS 레이어가 활성화된 경우 가짜(Mock) 범죄/침수 점을 숨김
  const visibleFeatures = useMemo(
    () =>
      features.filter((item) => {
        if (!visibility[item.category]) return false;
        if (item.category === "crime") {
          if (dataSource === "live" || wmsVisibility.crimeTotal) return false;
        }
        if (item.category === "flood") {
          if (dataSource === "live" || wmsVisibility.floodTrace) return false;
        }
        return true;
      }),
    [
      features,
      visibility,
      dataSource,
      wmsVisibility.crimeTotal,
      wmsVisibility.floodTrace,
    ]
  );

  const hazardFeatures = useMemo(
    () =>
      visibleFeatures.filter(
        (f) => f.category === "crime" || f.category === "flood"
      ),
    [visibleFeatures]
  );

  const facilityFeatures = useMemo(
    () =>
      visibleFeatures.filter(
        (f): f is SafetyFeature & { category: "cctv" | "emergencyBell" | "streetLight" } =>
          f.category === "cctv" ||
          f.category === "emergencyBell" ||
          f.category === "streetLight"
      ),
    [visibleFeatures]
  );

  // 저배율(줌 <= 15)에서 격자 클러스터링 적용
  const { clusters, singles } = useMemo(() => {
    if (zoom >= 16) {
      return { clusters: [] as FacilityCluster[], singles: facilityFeatures };
    }

    const cellDeg = zoom <= 13 ? 0.008 : zoom === 14 ? 0.0045 : 0.0022;
    const buckets = new Map<string, FacilityCluster>();

    for (let i = 0; i < facilityFeatures.length; i++) {
      const f = facilityFeatures[i];
      const latIdx = Math.floor(f.lat / cellDeg);
      const lngIdx = Math.floor(f.lng / cellDeg);
      const key = `${f.category}:${latIdx}:${lngIdx}`;
      const existing = buckets.get(key);
      if (existing) {
        const n = existing.items.length;
        existing.lat = (existing.lat * n + f.lat) / (n + 1);
        existing.lng = (existing.lng * n + f.lng) / (n + 1);
        existing.items.push(f);
      } else {
        buckets.set(key, {
          key,
          category: f.category,
          lat: f.lat,
          lng: f.lng,
          items: [f],
        });
      }
    }

    const cl: FacilityCluster[] = [];
    const sg: Array<
      SafetyFeature & { category: "cctv" | "emergencyBell" | "streetLight" }
    > = [];
    for (const bucket of buckets.values()) {
      if (bucket.items.length >= 2) {
        cl.push(bucket);
      } else {
        sg.push(
          bucket.items[0] as SafetyFeature & {
            category: "cctv" | "emergencyBell" | "streetLight";
          }
        );
      }
    }
    return { clusters: cl, singles: sg };
  }, [facilityFeatures, zoom]);

  return (
    <MapContainer
      center={[center.lat, center.lng]}
      zoom={15}
      scrollWheelZoom
      preferCanvas
      className="h-full w-full"
      style={{ height: "100%", width: "100%" }}
    >
      {/* 배경지도 */}
      {vworldAvailable && baseMap !== "osm" ? (
        <>
          <TileLayer
            key={`vworld-${baseMap}`}
            attribution='&copy; <a href="https://www.vworld.kr" target="_blank" rel="noreferrer">VWorld</a>'
            url={`/api/vworld-tile?layer=${baseMap}&z={z}&x={x}&y={y}`}
            maxZoom={19}
            zIndex={1}
            keepBuffer={4}
            updateWhenZooming={false}
          />
          {baseMap === "satellite" && (
            <TileLayer
              key="vworld-hybrid"
              url="/api/vworld-tile?layer=hybrid&z={z}&x={x}&y={y}"
              maxZoom={19}
              opacity={0.9}
              zIndex={2}
              keepBuffer={4}
              updateWhenZooming={false}
            />
          )}
        </>
      ) : (
        <TileLayer
          key="osm"
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          zIndex={1}
          keepBuffer={4}
          updateWhenZooming={false}
        />
      )}

      {/* 생활안전지도 WMS 전용 Pane */}
      <Pane name="safemapWmsPane" style={{ zIndex: 350, pointerEvents: "none" }}>
        {activeWmsLayers.map((layerKey) => {
          const config = SAFEMAP_WMS_LAYERS[layerKey];
          const crimeConfig =
            layerKey === "crimeTotal" ? CRIME_SUBTYPE_WMS_CONFIG[crimeType] : null;
          const statsConfig =
            layerKey === "crimeStats" && crimeStatsType !== "off"
              ? CRIME_STATS_WMS_CONFIG[crimeStatsType]
              : null;
          const wmsLayers =
            statsConfig?.layers ?? crimeConfig?.layers ?? config.layers;
          const wmsStyles =
            statsConfig?.styles ?? crimeConfig?.styles ?? config.styles;
          const wmsUrl =
            layerKey === "crimeTotal"
              ? `/api/safemap-wms?layerKey=${layerKey}&crimeType=${crimeType}`
              : layerKey === "crimeStats"
                ? `/api/safemap-wms?layerKey=crimeStats&statsType=${crimeStatsType}`
                : `/api/safemap-wms?layerKey=${layerKey}`;

          return (
            <WMSTileLayer
              key={`${layerKey}-${layerKey === "crimeTotal" ? crimeType : layerKey === "crimeStats" ? crimeStatsType : "default"}`}
              pane="safemapWmsPane"
              url={wmsUrl}
              layers={wmsLayers}
              styles={wmsStyles}
              format="image/png"
              transparent
              opacity={0.78}
              zIndex={20}
              version="1.1.1"
              tileSize={512}
              updateWhenIdle
              updateWhenZooming={false}
              keepBuffer={2}
              eventHandlers={{
                tileerror: () => {
                  if (wmsErrorLoggedRef.current[layerKey]) return;
                  wmsErrorLoggedRef.current[layerKey] = true;

                  void fetch(
                    `${wmsUrl}&service=WMS&version=1.1.1&request=GetMap&srs=EPSG:3857&bbox=14139800,4508200,14141800,4510200&width=256&height=256&format=image/png&transparent=true`
                  )
                    .then(async (res) => {
                      const detail = (await res.json().catch(() => null)) as {
                        upstreamStatus?: number;
                        resultCode?: string;
                        resultMsg?: string;
                        errorMsg?: string;
                        error?: string;
                      } | null;

                      const reason = [
                        detail?.upstreamStatus
                          ? `HTTP ${detail.upstreamStatus}`
                          : `HTTP ${res.status}`,
                        detail?.resultCode && `code=${detail.resultCode}`,
                        detail?.resultMsg,
                        detail?.errorMsg ?? detail?.error,
                      ]
                        .filter(Boolean)
                        .join(" / ");

                      console.error(
                        `[SafeMap WMS] ${config.label}(${wmsLayers}/${wmsStyles}) 타일 로드 실패:`,
                        detail ?? reason
                      );
                      onWmsError?.(layerKey, reason || "WMS 타일 로드 실패");
                    })
                    .catch((err) => {
                      const msg =
                        err instanceof Error ? err.message : "WMS 네트워크 오류";
                      onWmsError?.(layerKey, msg);
                    });
                },
              }}
            />
          );
        })}
      </Pane>

      <MapRecenter center={center} resetTick={resetTick} />
      <MapAutoResize />
      <MapEventBridge onMapClick={onMapClick} onZoomChange={setZoom} />

      {/* 내 위치 오차 범위 원 */}
      {locationAccuracy && locationAccuracy > 0 && (
        <Circle
          center={[center.lat, center.lng]}
          radius={locationAccuracy}
          pathOptions={{
            color: "#0284c7",
            weight: 1.5,
            opacity: 0.65,
            fillColor: "#38bdf8",
            fillOpacity: 0.08,
          }}
        />
      )}

      {/* 분석 반경 원 */}
      <Circle
        center={[center.lat, center.lng]}
        radius={radiusMeters}
        pathOptions={{
          color: "#0f172a",
          weight: 2,
          dashArray: "6 6",
          fillColor: "#38bdf8",
          fillOpacity: 0.1,
        }}
      />

      {/* 드래그 가능한 중심 핀 */}
      <Marker
        position={[center.lat, center.lng]}
        icon={centerIcon}
        draggable
        eventHandlers={{
          dragend(event) {
            const marker = event.target as L.Marker;
            const pos = marker.getLatLng();
            onMapClick({
              lat: Number(pos.lat.toFixed(6)),
              lng: Number(pos.lng.toFixed(6)),
            });
          },
        }}
      >
        <Popup>
          <div className="text-xs">
            <p className="font-bold text-slate-900">
              {locationName ?? "선택한 분석 지점"}
            </p>
            <p className="mt-0.5 text-slate-500">
              위도 {center.lat.toFixed(5)}, 경도 {center.lng.toFixed(5)}
            </p>
            <p className="mt-1 font-medium text-sky-700">
              분석 반경 {formatRadiusLabel(radiusMeters)}
            </p>
            <p className="mt-0.5 text-[10px] text-slate-400">
              핀을 드래그해서 위치를 미세 조정할 수 있습니다.
            </p>
          </div>
        </Popup>
      </Marker>

      {/* 위험 요소 마커 (Mock 모드 등에서 표시) */}
      {hazardFeatures.map((feature) => {
        const meta = CATEGORY_META[feature.category];
        if (feature.isBlindSpot) {
          return (
            <Marker
              key={feature.id}
              position={[feature.lat, feature.lng]}
              icon={blindSpotIcon}
            >
              <Popup>
                <div className="max-w-[220px] text-xs">
                  <span className="inline-flex items-center rounded-full bg-red-100 px-2 py-0.5 text-[10px] font-bold text-red-700">
                    사각지대 경고 지점
                  </span>
                  <p className="mt-1 font-bold text-slate-900">{feature.title}</p>
                  {feature.description && (
                    <p className="mt-0.5 text-slate-600">{feature.description}</p>
                  )}
                </div>
              </Popup>
            </Marker>
          );
        }
        return (
          <Marker
            key={feature.id}
            position={[feature.lat, feature.lng]}
            icon={
              feature.category === "crime"
                ? hazardIcons.crime
                : hazardIcons.flood
            }
          >
            <Popup>
              <div className="max-w-[210px] text-xs">
                <span
                  className="inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-bold"
                  style={{ backgroundColor: meta.bgColor, color: meta.color }}
                >
                  {meta.label}
                </span>
                <p className="mt-1 font-bold text-slate-900">{feature.title}</p>
                {feature.description && (
                  <p className="mt-0.5 text-slate-600">{feature.description}</p>
                )}
              </div>
            </Popup>
          </Marker>
        );
      })}

      {/* 아이·학부모 모드: 보행어린이(200m 주황 원) / 스쿨존(300m 빨강 원) 사고다발지역 */}
      {mapMode === "child" &&
        childAccidents.map((z) => {
          const isSchool = z.type === "schoolzone";
          const color = isSchool ? "#dc2626" : "#ea580c";
          return (
            <Circle
              key={z.id}
              center={[z.lat, z.lng]}
              radius={z.radiusMeters}
              pathOptions={{
                color,
                weight: 2,
                fillColor: color,
                fillOpacity: 0.22,
              }}
            >
              <Popup>
                <div className="max-w-[230px] text-xs">
                  <span
                    className="inline-flex rounded-full px-2 py-0.5 text-[10px] font-bold text-white"
                    style={{ backgroundColor: color }}
                  >
                    {isSchool ? "스쿨존 어린이 사고다발" : "보행어린이 사고다발"} ({z.year})
                  </span>
                  <p className="mt-1 font-bold text-slate-900">{z.name}</p>
                  <p className="mt-0.5 text-slate-600">
                    발생 {z.occrrncCnt}건 · 사상 {z.casltCnt}명 (사망 {z.dthDnvCnt} / 중상 {z.seDnvCnt} / 경상 {z.slDnvCnt})
                  </p>
                </div>
              </Popup>
            </Circle>
          );
        })}

      {/* 아이·학부모 모드: 아동안전지킴이집 (초록 원) */}
      {mapMode === "child" &&
        childShelters.map((s) => (
          <CircleMarker
            key={s.id}
            center={[s.lat, s.lng]}
            radius={6}
            pathOptions={{
              color: "#ffffff",
              weight: 1.5,
              fillColor: "#16a34a",
              fillOpacity: 0.9,
            }}
          >
            <Popup>
              <div className="max-w-[220px] text-xs">
                <span className="inline-flex rounded-full bg-green-100 px-2 py-0.5 text-[10px] font-bold text-green-800">
                  {s.typeName}
                </span>
                <p className="mt-1 font-bold text-slate-900">{s.name}</p>
                {s.address && <p className="mt-0.5 text-slate-600">{s.address}</p>}
                {s.tel && <p className="mt-0.5 text-slate-500">전화: {s.tel}</p>}
                <p className="mt-1 text-[10px] text-slate-400">[자료 출처: 경찰청]</p>
              </div>
            </Popup>
          </CircleMarker>
        ))}

      {/* 아이·학부모 모드: 어린이보호구역 마커 */}
      {mapMode === "child" &&
        schoolZones.map((sz) => (
          <CircleMarker
            key={sz.id}
            center={[sz.lat, sz.lng]}
            radius={5.5}
            pathOptions={{
              color: "#ffffff",
              weight: 1.5,
              fillColor: "#eab308",
              fillOpacity: 0.9,
            }}
          >
            <Popup>
              <div className="max-w-[220px] text-xs">
                <span className="inline-flex rounded-full bg-yellow-100 px-2 py-0.5 text-[10px] font-bold text-yellow-800">
                  {sz.facilityType}
                </span>
                <p className="mt-1 font-bold text-slate-900">{sz.name}</p>
                {sz.address && <p className="mt-0.5 text-slate-600">{sz.address}</p>}
                {sz.policeStation && (
                  <p className="mt-0.5 text-[10px] text-slate-500">관할: {sz.policeStation}</p>
                )}
              </div>
            </Popup>
          </CircleMarker>
        ))}

      {/* 저배율 클러스터 숫자 배지 */}
      {clusters.map((cluster) => (
        <ClusterMarkerItem key={cluster.key} cluster={cluster} />
      ))}

      {/* 고배율 / 단독 방범 시설: CCTV·비상벨은 고배율에서 구분 SVG 아이콘, 보안등은 은은한 Canvas 점 유지 */}
      {singles.map((feature) => {
        const meta = CATEGORY_META[feature.category];
        const useIcon =
          zoom >= 16 &&
          (feature.category === "cctv" || feature.category === "emergencyBell");

        if (useIcon) {
          return (
            <Marker
              key={`${radiusMeters}-ico-${feature.id}`}
              position={[feature.lat, feature.lng]}
              icon={
                feature.category === "cctv"
                  ? facilityIcons.cctv
                  : facilityIcons.emergencyBell
              }
            >
              <Popup>
                <div className="max-w-[210px] text-xs">
                  <span
                    className="inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-bold"
                    style={{ backgroundColor: meta.bgColor, color: meta.color }}
                  >
                    {meta.label}
                  </span>
                  <p className="mt-1 font-bold text-slate-900">{feature.title}</p>
                  {feature.description && (
                    <p className="mt-0.5 text-slate-600">{feature.description}</p>
                  )}
                  {feature.distanceMeters !== undefined && (
                    <p className="mt-1 text-[11px] text-slate-500">
                      중심으로부터 약 {feature.distanceMeters}m
                    </p>
                  )}
                </div>
              </Popup>
            </Marker>
          );
        }

        const isLight = feature.category === "streetLight";
        return (
          <CircleMarker
            key={`${radiusMeters}-${feature.id}`}
            center={[feature.lat, feature.lng]}
            radius={isLight ? 3 : 4.5}
            pathOptions={{
              color: "#ffffff",
              weight: isLight ? 0.8 : 1.2,
              fillColor: meta.color,
              fillOpacity: isLight ? 0.52 : 0.85,
            }}
          >
            <Popup>
              <div className="max-w-[210px] text-xs">
                <span
                  className="inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-bold"
                  style={{ backgroundColor: meta.bgColor, color: meta.color }}
                >
                  {meta.label}
                </span>
                <p className="mt-1 font-bold text-slate-900">{feature.title}</p>
                {feature.description && (
                  <p className="mt-0.5 text-slate-600">{feature.description}</p>
                )}
                {feature.distanceMeters !== undefined && (
                  <p className="mt-1 text-[11px] text-slate-500">
                    중심으로부터 약 {feature.distanceMeters}m
                  </p>
                )}
              </div>
            </Popup>
          </CircleMarker>
        );
      })}

      {/* 안심 거점 참고 레이어: 지구대·파출소 */}
      {policePlaces.map((place) => (
        <CircleMarker
          key={`police-${place.id}`}
          center={[place.lat, place.lng]}
          radius={7}
          pathOptions={{
            color: "#ffffff",
            weight: 2,
            fillColor: "#2563EB",
            fillOpacity: 0.95,
          }}
        >
          <Popup>
            <div className="max-w-[210px] text-xs">
              <span className="inline-flex items-center rounded-full bg-blue-50 px-2 py-0.5 text-[10px] font-bold text-blue-700">
                치안 거점
              </span>
              <p className="mt-1 font-bold text-slate-900">{place.name}</p>
              {place.address && (
                <p className="mt-0.5 text-slate-600">{place.address}</p>
              )}
              {place.phone && (
                <p className="mt-0.5 text-slate-500">{place.phone}</p>
              )}
              <p className="mt-1 text-[11px] text-slate-500">
                중심으로부터 약 {place.distanceMeters}m
              </p>
            </div>
          </Popup>
        </CircleMarker>
      ))}

      {/* 안심 거점 참고 레이어: 편의점 (CS2) */}
      {conveniencePlaces.map((place) => (
        <CircleMarker
          key={`cs-${place.id}`}
          center={[place.lat, place.lng]}
          radius={5.5}
          pathOptions={{
            color: "#ffffff",
            weight: 1.5,
            fillColor: "#059669",
            fillOpacity: 0.9,
          }}
        >
          <Popup>
            <div className="max-w-[210px] text-xs">
              <span className="inline-flex items-center rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                편의점 (안심 대피처)
              </span>
              <p className="mt-1 font-bold text-slate-900">{place.name}</p>
              {place.address && (
                <p className="mt-0.5 text-slate-600">{place.address}</p>
              )}
              <p className="mt-1 text-[11px] text-slate-500">
                중심으로부터 약 {place.distanceMeters}m
              </p>
            </div>
          </Popup>
        </CircleMarker>
      ))}
    </MapContainer>
  );
}
