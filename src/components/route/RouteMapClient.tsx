"use client";

import L from "leaflet";
import { useEffect, useMemo, useState } from "react";
import { useI18n } from "@/components/providers/LanguageProvider";
import { escapeHtml } from "@/lib/escapeHtml";
import {
  CircleMarker,
  MapContainer,
  Marker,
  Pane,
  Polyline,
  Popup,
  TileLayer,
  WMSTileLayer,
  useMap,
  useMapEvents,
} from "react-leaflet";
import { SAFEMAP_WMS_LAYERS } from "@/lib/safety/wmsConfig";
import {
  CATEGORY_META,
  type AnalyzedRoute,
  type LatLng,
  type RoutePoint,
  type SafetyFeature,
} from "@/types/safety";

interface RouteMapClientProps {
  origin: RoutePoint | null;
  destination: RoutePoint | null;
  routes: AnalyzedRoute[];
  selectedRouteId: string | null;
  onSelectRoute: (routeId: string) => void;
  pickMode: "origin" | "destination" | null;
  onPickPoint: (coords: LatLng) => void;
  showFacilities: boolean;
  showCrimeWms: boolean;
  showWomenWms: boolean;
}

const SEGMENT_COLORS = {
  safe: "#10b981",
  caution: "#f59e0b",
  danger: "#ef4444",
} as const;

interface DangerGroup {
  key: string;
  midpoint: LatLng;
  count: number;
  maxGrade: number;
  missingLight: boolean;
  missingCctv: boolean;
}

interface FacilityCluster {
  key: string;
  category: "cctv" | "emergencyBell" | "streetLight";
  lat: number;
  lng: number;
  items: SafetyFeature[];
}

function RouteMapResize({
  onZoomChange,
}: {
  onZoomChange: (zoom: number) => void;
}) {
  const map = useMap();
  useEffect(() => {
    const container = map.getContainer();
    const timer = setTimeout(() => map.invalidateSize({ animate: false }), 120);
    const observer = new ResizeObserver(() => {
      map.invalidateSize({ animate: false });
    });
    observer.observe(container);
    return () => {
      clearTimeout(timer);
      observer.disconnect();
    };
  }, [map]);

  useMapEvents({
    zoomend() {
      onZoomChange(map.getZoom());
    },
  });
  return null;
}

function RouteBoundsFitter({
  origin,
  destination,
  selectedRoute,
}: {
  origin: RoutePoint | null;
  destination: RoutePoint | null;
  selectedRoute: AnalyzedRoute | null;
}) {
  const map = useMap();
  useEffect(() => {
    const isMobile =
      typeof window !== "undefined" && window.innerWidth < 1024;
    const paddingTopLeft: [number, number] = [36, 44];
    const paddingBottomRight: [number, number] = [
      36,
      isMobile ? 200 : 44,
    ];

    const runFit = () => {
      map.invalidateSize({ animate: false });
      if (selectedRoute && selectedRoute.coordinates.length >= 2) {
        map.fitBounds(L.latLngBounds(selectedRoute.coordinates), {
          paddingTopLeft,
          paddingBottomRight,
          maxZoom: 16,
        });
        return;
      }
      const pts: [number, number][] = [];
      if (origin) pts.push([origin.lat, origin.lng]);
      if (destination) pts.push([destination.lat, destination.lng]);
      if (pts.length === 2) {
        map.fitBounds(L.latLngBounds(pts), {
          paddingTopLeft,
          paddingBottomRight,
          maxZoom: 16,
        });
      } else if (pts.length === 1) {
        map.setView(pts[0], 15);
      }
    };

    const t = setTimeout(runFit, 80);
    return () => clearTimeout(t);
  }, [origin, destination, selectedRoute?.id, map]);
  return null;
}

function RouteClickHandler({
  pickMode,
  onPickPoint,
}: {
  pickMode: "origin" | "destination" | null;
  onPickPoint: (coords: LatLng) => void;
}) {
  useMapEvents({
    click(e) {
      if (!pickMode) return;
      onPickPoint({
        lat: Number(e.latlng.lat.toFixed(6)),
        lng: Number(e.latlng.lng.toFixed(6)),
      });
    },
  });
  return null;
}

function RouteClusterBadge({ cluster }: { cluster: FacilityCluster }) {
  const map = useMap();
  const meta = CATEGORY_META[cluster.category];
  const count = cluster.items.length;
  const size = count >= 30 ? 28 : count >= 10 ? 24 : 20;
  const icon = useMemo(
    () =>
      L.divIcon({
        className: "",
        html: `<div style="width:${size}px;height:${size}px;border-radius:9999px;background:${meta.color};color:#fff;border:1.8px solid #fff;box-shadow:0 2px 5px rgba(15,23,42,.28);display:flex;align-items:center;justify-content:center;font-size:10px;font-weight:800;opacity:0.9;">${count}</div>`,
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
            duration: 0.35,
          });
        },
      }}
    />
  );
}

/**
 * 야간 안전 경로 전용 Leaflet 지도
 * - 연속된 danger 세그먼트를 단일 경고 배지("! N구간")로 병합해 경로 선 가림 해소
 * - 주변 시설 ON 시 줌 <= 15 클러스터 숫자 배지, 줌 >= 16 Canvas 구분 점
 */
export function RouteMapClient({
  origin,
  destination,
  routes,
  selectedRouteId,
  onSelectRoute,
  pickMode,
  onPickPoint,
  showFacilities,
  showCrimeWms,
  showWomenWms,
}: RouteMapClientProps) {
  const { lang } = useI18n();
  const [zoom, setZoom] = useState(15);

  const pinText =
    lang === "en"
      ? {
          start: "Start",
          end: "End",
          seg: (n: number) => `! ${n} seg`,
          dangerTitle: (n: number) => `Caution: ${n} consecutive seg`,
          noLightBoth: "Low lighting & CCTV",
          noLight: "Low lighting",
          noCctv: "Low CCTV",
          highRisk: "High risk density",
          maxGrade: (g: number) => `Max Crime Grade ${g}`,
          startPop: (name: string) => `Start: ${name}`,
          endPop: (name: string) => `End: ${name}`,
        }
      : lang === "ja"
        ? {
            start: "出発",
            end: "到着",
            seg: (n: number) => `! ${n}区間`,
            dangerTitle: (n: number) => `夜間注意 連続${n}区間`,
            noLightBoth: "保安灯・CCTV不足",
            noLight: "保安灯不足",
            noCctv: "CCTV不足",
            highRisk: "高リスク密度区間",
            maxGrade: (g: number) => `犯罪注意 最高${g}等級`,
            startPop: (name: string) => `出発: ${name}`,
            endPop: (name: string) => `到着: ${name}`,
          }
        : lang === "zh"
          ? {
              start: "起点",
              end: "终点",
              seg: (n: number) => `! ${n}段`,
              dangerTitle: (n: number) => `夜间注意 连续${n}段`,
              noLightBoth: "路灯・监控不足",
              noLight: "路灯不足",
              noCctv: "监控不足",
              highRisk: "高风险密度段",
              maxGrade: (g: number) => `犯罪关注 最高${g}级`,
              startPop: (name: string) => `起点: ${name}`,
              endPop: (name: string) => `终点: ${name}`,
            }
          : {
              start: "출발",
              end: "도착",
              seg: (n: number) => `! ${n}구간`,
              dangerTitle: (n: number) => `야간 주의 연속 ${n}구간`,
              noLightBoth: "보안등·CCTV 부족",
              noLight: "보안등 부족",
              noCctv: "CCTV 부족",
              highRisk: "고위험 밀도 구간",
              maxGrade: (g: number) => `범죄주의 최고 ${g}등급`,
              startPop: (name: string) => `출발: ${name}`,
              endPop: (name: string) => `도착: ${name}`,
            };

  const selectedRoute = useMemo(
    () => routes.find((r) => r.id === selectedRouteId) ?? routes[0] ?? null,
    [routes, selectedRouteId]
  );

  const startIcon = useMemo(
    () =>
      L.divIcon({
        className: "",
        html: `<div style="background:#059669;color:#fff;font-size:10px;font-weight:800;padding:3px 8px;border-radius:9999px;border:2px solid #fff;box-shadow:0 2px 8px rgba(0,0,0,.3);white-space:nowrap;line-height:1;">${escapeHtml(pinText.start)}</div>`,
        iconSize: [44, 22],
        iconAnchor: [22, 11],
      }),
    [pinText.start]
  );

  const endIcon = useMemo(
    () =>
      L.divIcon({
        className: "",
        html: `<div style="background:#3730a3;color:#fff;font-size:10px;font-weight:800;padding:3px 8px;border-radius:9999px;border:2px solid #fff;box-shadow:0 2px 8px rgba(0,0,0,.3);white-space:nowrap;line-height:1;">${escapeHtml(pinText.end)}</div>`,
        iconSize: [44, 22],
        iconAnchor: [22, 11],
      }),
    [pinText.end]
  );

  // 연속된 danger 세그먼트를 단일 대표 경고 배지로 병합
  const dangerGroups = useMemo<DangerGroup[]>(() => {
    if (!selectedRoute) return [];
    const groups: DangerGroup[] = [];
    let current: typeof selectedRoute.segments = [];

    const flush = () => {
      if (current.length === 0) return;
      const mid = current[Math.floor(current.length / 2)];
      groups.push({
        key: `${selectedRoute.id}-dg-${current[0].index}`,
        midpoint: mid.midpoint,
        count: current.length,
        maxGrade: Math.max(
          ...current.map((s) => Math.max(s.crimeGrade, s.womenNightGrade))
        ),
        missingLight: current.some((s) => !s.hasLight),
        missingCctv: current.some((s) => !s.hasCctv),
      });
      current = [];
    };

    for (const seg of selectedRoute.segments) {
      if (seg.level === "danger") {
        if (
          current.length > 0 &&
          seg.index !== current[current.length - 1].index + 1
        ) {
          flush();
        }
        current.push(seg);
      } else {
        flush();
      }
    }
    flush();
    return groups;
  }, [selectedRoute]);

  // 주변 시설 클러스터링 (zoom <= 15)
  const { clusters, singles } = useMemo(() => {
    const list = (selectedRoute?.nearbyFacilities ?? []).filter(
      (f): f is SafetyFeature & { category: "cctv" | "emergencyBell" | "streetLight" } =>
        f.category === "cctv" ||
        f.category === "emergencyBell" ||
        f.category === "streetLight"
    );
    if (!showFacilities || list.length === 0) {
      return { clusters: [] as FacilityCluster[], singles: [] };
    }
    if (zoom >= 16) {
      return { clusters: [] as FacilityCluster[], singles: list };
    }

    const cellDeg = zoom <= 13 ? 0.008 : zoom === 14 ? 0.0045 : 0.0022;
    const map = new Map<string, FacilityCluster>();
    for (const f of list) {
      const k = `${f.category}:${Math.floor(f.lat / cellDeg)}:${Math.floor(f.lng / cellDeg)}`;
      const ex = map.get(k);
      if (ex) {
        const n = ex.items.length;
        ex.lat = (ex.lat * n + f.lat) / (n + 1);
        ex.lng = (ex.lng * n + f.lng) / (n + 1);
        ex.items.push(f);
      } else {
        map.set(k, { key: k, category: f.category, lat: f.lat, lng: f.lng, items: [f] });
      }
    }
    const cl: FacilityCluster[] = [];
    const sg: Array<SafetyFeature & { category: "cctv" | "emergencyBell" | "streetLight" }> = [];
    for (const b of map.values()) {
      if (b.items.length >= 2) cl.push(b);
      else sg.push(b.items[0] as SafetyFeature & { category: "cctv" | "emergencyBell" | "streetLight" });
    }
    return { clusters: cl, singles: sg };
  }, [selectedRoute?.nearbyFacilities, showFacilities, zoom]);

  const initialCenter: [number, number] = origin
    ? [origin.lat, origin.lng]
    : destination
      ? [destination.lat, destination.lng]
      : [37.497942, 127.027621];

  return (
    <MapContainer
      center={initialCenter}
      zoom={15}
      scrollWheelZoom
      preferCanvas
      className="h-full w-full"
      style={{
        height: "100%",
        width: "100%",
        cursor: pickMode ? "crosshair" : undefined,
      }}
    >
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        zIndex={1}
        keepBuffer={4}
        updateWhenZooming={false}
      />

      <Pane name="routeWmsPane" style={{ zIndex: 320, pointerEvents: "none" }}>
        {showCrimeWms && (
          <WMSTileLayer
            pane="routeWmsPane"
            url="/api/safemap-wms?layerKey=crimeTotal&crimeType=all"
            layers={SAFEMAP_WMS_LAYERS.crimeTotal.layers}
            styles={SAFEMAP_WMS_LAYERS.crimeTotal.styles}
            format="image/png"
            transparent
            opacity={0.62}
            tileSize={512}
            updateWhenIdle
            updateWhenZooming={false}
            version="1.1.1"
          />
        )}
        {showWomenWms && (
          <WMSTileLayer
            pane="routeWmsPane"
            url="/api/safemap-wms?layerKey=womenNight"
            layers={SAFEMAP_WMS_LAYERS.womenNight.layers}
            styles={SAFEMAP_WMS_LAYERS.womenNight.styles}
            format="image/png"
            transparent
            opacity={0.58}
            tileSize={512}
            updateWhenIdle
            updateWhenZooming={false}
            version="1.1.1"
          />
        )}
      </Pane>

      <RouteMapResize onZoomChange={setZoom} />
      <RouteBoundsFitter
        origin={origin}
        destination={destination}
        selectedRoute={selectedRoute}
      />
      <RouteClickHandler pickMode={pickMode} onPickPoint={onPickPoint} />

      {/* 비선택 후보 경로 (회색 점선) */}
      {routes
        .filter((r) => r.id !== selectedRoute?.id)
        .map((r) => (
          <Polyline
            key={r.id}
            positions={r.coordinates}
            pathOptions={{
              color: "#64748b",
              weight: 4,
              opacity: 0.65,
              dashArray: "7 7",
            }}
            eventHandlers={{
              click: () => onSelectRoute(r.id),
            }}
          />
        ))}

      {/* 선택된 경로 구간별 색상 폴리라인 */}
      {selectedRoute?.segments.map((seg) => (
        <Polyline
          key={`${selectedRoute.id}-seg-${seg.index}`}
          positions={seg.coords}
          pathOptions={{
            color: SEGMENT_COLORS[seg.level],
            weight: 6,
            opacity: 0.92,
            lineCap: "round",
            lineJoin: "round",
          }}
        />
      ))}

      {/* 주변 시설 클러스터/마커 (기본 OFF) */}
      {clusters.map((c) => (
        <RouteClusterBadge key={c.key} cluster={c} />
      ))}
      {singles.map((f) => {
        const isLight = f.category === "streetLight";
        return (
          <CircleMarker
            key={`rf-${selectedRoute?.id}-${f.id}`}
            center={[f.lat, f.lng]}
            radius={isLight ? 3 : 4.5}
            pathOptions={{
              color: "#ffffff",
              weight: isLight ? 0.8 : 1.2,
              fillColor: CATEGORY_META[f.category].color,
              fillOpacity: isLight ? 0.55 : 0.88,
            }}
          >
            <Popup>
              <div className="text-xs">
                <p className="font-bold text-slate-900">{f.title}</p>
                {f.description && (
                  <p className="mt-0.5 text-slate-600">{f.description}</p>
                )}
              </div>
            </Popup>
          </CircleMarker>
        );
      })}

      {/* 병합된 사각지대 대표 경고 배지 */}
      {dangerGroups.map((dg) => {
        const label = dg.count > 1 ? pinText.seg(dg.count) : "!";
        const width = dg.count > 1 ? 58 : 20;
        const icon = L.divIcon({
          className: "",
          html: `<div style="height:20px;min-width:${width}px;padding:0 5px;border-radius:9999px;background:#ef4444;color:#fff;border:1.8px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,.32);display:flex;align-items:center;justify-content:center;font-size:10px;font-weight:800;white-space:nowrap;">${escapeHtml(label)}</div>`,
          iconSize: [width, 20],
          iconAnchor: [width / 2, 10],
        });
        return (
          <Marker
            key={`${dg.key}-${lang}`}
            position={[dg.midpoint.lat, dg.midpoint.lng]}
            icon={icon}
          >
            <Popup>
              <div className="text-xs">
                <p className="font-bold text-red-700">
                  {pinText.dangerTitle(dg.count)}
                </p>
                <p className="mt-0.5 text-slate-600">
                  {dg.missingLight && dg.missingCctv
                    ? pinText.noLightBoth
                    : dg.missingLight
                      ? pinText.noLight
                      : dg.missingCctv
                        ? pinText.noCctv
                        : pinText.highRisk}{" "}
                  / {pinText.maxGrade(dg.maxGrade)}
                </p>
              </div>
            </Popup>
          </Marker>
        );
      })}

      {/* 출발 / 도착 핀 */}
      {origin && (
        <Marker
          key={`start-${lang}`}
          position={[origin.lat, origin.lng]}
          icon={startIcon}
        >
          <Popup>
            <p className="text-xs font-bold text-slate-900">
              {pinText.startPop(origin.name)}
            </p>
          </Popup>
        </Marker>
      )}
      {destination && (
        <Marker
          key={`end-${lang}`}
          position={[destination.lat, destination.lng]}
          icon={endIcon}
        >
          <Popup>
            <p className="text-xs font-bold text-slate-900">
              {pinText.endPop(destination.name)}
            </p>
          </Popup>
        </Marker>
      )}
    </MapContainer>
  );
}
