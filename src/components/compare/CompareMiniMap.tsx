"use client";

import L from "leaflet";
import { Maximize2 } from "lucide-react";
import { useEffect, useMemo } from "react";
import { useI18n } from "@/components/providers/LanguageProvider";
import {
  Circle,
  CircleMarker,
  MapContainer,
  Marker,
  Pane,
  TileLayer,
  WMSTileLayer,
  useMap,
} from "react-leaflet";
import {
  CRIME_SUBTYPE_WMS_CONFIG,
  SAFEMAP_WMS_LAYERS,
} from "@/lib/safety/wmsConfig";
import {
  CATEGORY_META,
  type CrimeSubtypeKey,
  type LatLng,
  type SafetyFeature,
} from "@/types/safety";

interface CompareMiniMapProps {
  center: LatLng;
  radiusMeters: number;
  accentColor: string;
  crimeType: CrimeSubtypeKey;
  features: SafetyFeature[];
  onExpand: () => void;
}

function MiniMapFit({ center, radiusMeters }: { center: LatLng; radiusMeters: number }) {
  const map = useMap();
  useEffect(() => {
    const zoom =
      radiusMeters <= 250
        ? 16
        : radiusMeters <= 550
          ? 15
          : radiusMeters <= 1100
            ? 14
            : 13;
    map.setView([center.lat, center.lng], zoom, { animate: false });
  }, [center.lat, center.lng, radiusMeters, map]);
  return null;
}

/**
 * 동네 비교 카드 내부 미니 지도 (높이 230px, dragging/scrollWheelZoom 기본 OFF)
 */
export function CompareMiniMap({
  center,
  radiusMeters,
  accentColor,
  crimeType,
  features,
  onExpand,
}: CompareMiniMapProps) {
  const { lang } = useI18n();
  const expandLabel =
    lang === "en"
      ? "Expand map"
      : lang === "ja"
        ? "大きく見る"
        : lang === "zh"
          ? "查看大图"
          : "지도에서 크게 보기";
  const centerIcon = useMemo(
    () =>
      L.divIcon({
        className: "",
        html: `<div style="width:14px;height:14px;border-radius:9999px;background:${accentColor};border:2.5px solid #fff;box-shadow:0 2px 6px rgba(15,23,42,.35);"></div>`,
        iconSize: [14, 14],
        iconAnchor: [7, 7],
      }),
    [accentColor]
  );

  const crimeCfg =
    CRIME_SUBTYPE_WMS_CONFIG[crimeType] ?? CRIME_SUBTYPE_WMS_CONFIG.all;
  const wmsUrl = `/api/safemap-wms?layerKey=crimeTotal&crimeType=${crimeType}`;
  const miniFacilities = useMemo(
    () =>
      features
        .filter(
          (f) =>
            f.category === "cctv" ||
            f.category === "emergencyBell" ||
            f.category === "streetLight"
        )
        .slice(0, 120),
    [features]
  );

  return (
    <div className="relative h-[230px] w-full overflow-hidden rounded-xl border border-slate-200 bg-slate-100">
      <MapContainer
        center={[center.lat, center.lng]}
        zoom={15}
        dragging={false}
        scrollWheelZoom={false}
        doubleClickZoom={false}
        zoomControl={false}
        attributionControl={false}
        className="h-full w-full"
      >
        <MiniMapFit center={center} radiusMeters={radiusMeters} />

        <TileLayer
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          zIndex={1}
          keepBuffer={2}
          updateWhenZooming={false}
        />

        <Pane
          name="compareWmsPane"
          style={{ zIndex: 350, pointerEvents: "none" }}
        >
          <WMSTileLayer
            key={`mini-crime-${crimeType}`}
            pane="compareWmsPane"
            url={wmsUrl}
            layers={crimeCfg.layers || SAFEMAP_WMS_LAYERS.crimeTotal.layers}
            styles={crimeCfg.styles}
            format="image/png"
            transparent
            opacity={0.72}
            tileSize={512}
            updateWhenIdle
            updateWhenZooming={false}
            version="1.1.1"
          />
        </Pane>

        <Circle
          center={[center.lat, center.lng]}
          radius={radiusMeters}
          pathOptions={{
            color: accentColor,
            weight: 2,
            dashArray: "5 5",
            fillColor: accentColor,
            fillOpacity: 0.08,
          }}
        />

        <Marker position={[center.lat, center.lng]} icon={centerIcon} />

        {miniFacilities.map((f) => (
          <CircleMarker
            key={f.id}
            center={[f.lat, f.lng]}
            radius={2}
            pathOptions={{
              color: "#ffffff",
              weight: 0.5,
              fillColor: CATEGORY_META[f.category].color,
              fillOpacity: 0.55,
            }}
          />
        ))}
      </MapContainer>

      <button
        type="button"
        onClick={onExpand}
        className="absolute top-2 right-2 z-[500] inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white/95 px-2 py-1 text-[11px] font-semibold text-slate-700 shadow-sm backdrop-blur transition hover:bg-white hover:text-slate-900"
      >
        <Maximize2 className="h-3 w-3" />
        <span>{expandLabel}</span>
      </button>
    </div>
  );
}
