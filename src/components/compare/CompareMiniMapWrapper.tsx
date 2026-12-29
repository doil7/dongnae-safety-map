"use client";

import { Loader2 } from "lucide-react";
import dynamic from "next/dynamic";
import type { CrimeSubtypeKey, LatLng, SafetyFeature } from "@/types/safety";

const DynamicCompareMiniMap = dynamic(
  () =>
    import("@/components/compare/CompareMiniMap").then(
      (mod) => mod.CompareMiniMap
    ),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-[230px] w-full items-center justify-center rounded-xl border border-slate-200 bg-slate-100 text-xs text-slate-500">
        <Loader2 className="mr-1.5 h-4 w-4 animate-spin text-slate-400" />
        미니 지도 불러오는 중...
      </div>
    ),
  }
);

interface CompareMiniMapWrapperProps {
  center: LatLng;
  radiusMeters: number;
  accentColor: string;
  crimeType: CrimeSubtypeKey;
  features: SafetyFeature[];
  onExpand: () => void;
}

export function CompareMiniMapWrapper(props: CompareMiniMapWrapperProps) {
  return <DynamicCompareMiniMap {...props} />;
}
