"use client";

import { Loader2 } from "lucide-react";
import dynamic from "next/dynamic";
import type { AnalyzedRoute, LatLng, RoutePoint } from "@/types/safety";

const DynamicRouteMapClient = dynamic(
  () =>
    import("@/components/route/RouteMapClient").then(
      (mod) => mod.RouteMapClient
    ),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-full w-full items-center justify-center bg-slate-100 text-sm text-slate-500">
        <Loader2 className="mr-2 h-5 w-5 animate-spin text-slate-400" />
        경로 지도를 불러오는 중입니다...
      </div>
    ),
  }
);

interface RouteMapWrapperProps {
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

export function RouteMapWrapper(props: RouteMapWrapperProps) {
  return <DynamicRouteMapClient {...props} />;
}
