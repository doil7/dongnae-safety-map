"use client";

import { Loader2 } from "lucide-react";
import dynamic from "next/dynamic";
import type { SafePlaceItem } from "@/app/api/safe-places/route";
import type {
  BaseMapKey,
  ChildAccidentZone,
  ChildShelter,
  CrimeStatsSubtypeKey,
  CrimeSubtypeKey,
  LatLng,
  MapMode,
  SafetyCategory,
  SafetyFeature,
  SchoolZoneItem,
  WmsLayerKey,
} from "@/types/safety";

/**
 * Leaflet은 브라우저 window 객체를 사용하므로 SSR을 비활성화해 동적 임포트합니다.
 */
const DynamicSafetyMapClient = dynamic(
  () =>
    import("@/components/map/SafetyMapClient").then(
      (mod) => mod.SafetyMapClient
    ),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-full w-full flex-col items-center justify-center gap-2 bg-slate-100 text-slate-500">
        <Loader2 className="h-6 w-6 animate-spin text-slate-400" />
        <p className="text-sm font-medium">지도를 불러오는 중입니다...</p>
      </div>
    ),
  }
);

interface SafetyMapWrapperProps {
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

export function SafetyMapWrapper(props: SafetyMapWrapperProps) {
  return <DynamicSafetyMapClient {...props} />;
}
