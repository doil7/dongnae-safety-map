"use client";

import { ExternalLink, Loader2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useI18n } from "@/components/providers/LanguageProvider";
import type { LatLng } from "@/types/safety";

interface RegionCrimeStatItem {
  name: string;
  count: number;
  ratio: number;
  per10k?: number;
}

interface RegionCrimeStatsResponse {
  region1?: string;
  region2?: string;
  stats: {
    regionKey: string;
    year: number;
    total: number;
    population: number | null;
    populationMonth: string | null;
    populationIsProvinceOnly: boolean;
    per10kTotal: number | null;
    nationalMedianPer10k: number | null;
    vsMedianRatio: number | null;
    majorCategories: RegionCrimeStatItem[];
    topCategories: RegionCrimeStatItem[];
  } | null;
}

interface RegionSafetyInfoCardProps {
  center: LatLng;
  regionHint?: string;
}

/**
 * 관할 시·군·구 연간 범죄 통계 (화이트 유틸리티 톤, 총점 미반영)
 */
export function RegionSafetyInfoCard({
  center,
  regionHint,
}: RegionSafetyInfoCardProps) {
  const { t } = useI18n();
  const [data, setData] = useState<RegionCrimeStatsResponse | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const lastRegionKeyRef = useRef<string>("");
  const abortRef = useRef<AbortController | null>(null);
  const regionCacheRef = useRef<Map<string, RegionCrimeStatsResponse>>(
    new Map()
  );
  const coordToRegionRef = useRef<Map<string, string>>(new Map());

  useEffect(() => {
    const coordKey = `${center.lat.toFixed(3)}:${center.lng.toFixed(3)}`;
    const mappedRegionKey = coordToRegionRef.current.get(coordKey);
    const hintKey = regionHint?.trim() || "";
    const lookupKey = mappedRegionKey || (hintKey.includes("|") ? hintKey : "");

    if (lookupKey) {
      if (lastRegionKeyRef.current === lookupKey && data) return;
      const cached = regionCacheRef.current.get(lookupKey);
      if (cached) {
        lastRegionKeyRef.current = lookupKey;
        setData(cached);
        return;
      }
    }

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setIsLoading(true);

    void fetch(`/api/region-stats?lat=${center.lat}&lng=${center.lng}`, {
      signal: controller.signal,
    })
      .then((res) => res.json() as Promise<RegionCrimeStatsResponse>)
      .then((json) => {
        if (controller.signal.aborted) return;
        const rKey =
          json.region1 && json.region2
            ? `${json.region1}|${json.region2}`
            : json.stats?.regionKey || coordKey;
        regionCacheRef.current.set(rKey, json);
        coordToRegionRef.current.set(coordKey, rKey);
        lastRegionKeyRef.current = rKey;
        setData(json);
      })
      .catch((err) => {
        if (err instanceof DOMException && err.name === "AbortError") return;
        setData(null);
      })
      .finally(() => {
        if (abortRef.current === controller) setIsLoading(false);
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [center.lat, center.lng, regionHint]);

  const stats = data?.stats;
  const maxCount = stats
    ? Math.max(...stats.majorCategories.map((c) => c.count), 1)
    : 1;

  return (
    <section className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-xs font-bold text-[#111827]">
          {t.regionStats.title}
        </h3>
        {stats && (
          <span className="text-[11px] font-medium text-[#6B7280]">
            {stats.regionKey} · {stats.year}
          </span>
        )}
      </div>

      {isLoading && !stats ? (
        <div className="flex items-center gap-1.5 py-2 text-[11px] text-[#6B7280]">
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
          {t.regionStats.loading}
        </div>
      ) : stats ? (
        <div className="space-y-3">
          {stats.per10kTotal !== null && stats.population !== null ? (
            <div className="flex items-baseline justify-between gap-2 border-b border-slate-100 pb-2.5">
              <div>
                <p className="text-[11px] text-[#6B7280]">
                  {t.regionStats.per10kLabel}
                  {stats.vsMedianRatio !== null
                    ? ` · ${t.regionStats.vsMedian(stats.vsMedianRatio)}`
                    : ""}
                </p>
                <p className="mt-0.5 text-[10px] tabular-nums text-[#6B7280]">
                  {t.regionStats.totalPop(
                    stats.total.toLocaleString(),
                    stats.population.toLocaleString()
                  )}
                </p>
              </div>
              <span className="text-xl font-bold tabular-nums text-[#111827]">
                {stats.per10kTotal.toFixed(1)}
                <span className="ml-0.5 text-xs font-medium text-[#6B7280]">
                  {t.regionStats.unitCase}
                </span>
              </span>
            </div>
          ) : (
            <div className="flex items-baseline justify-between border-b border-slate-100 pb-2.5">
              <span className="text-xs text-[#6B7280]">
                {t.regionStats.totalOnly}
              </span>
              <span className="text-lg font-bold tabular-nums text-[#111827]">
                {stats.total.toLocaleString()} {t.regionStats.unitCase}
              </span>
            </div>
          )}

          <div className="space-y-2">
            {stats.majorCategories.map((item) => (
              <div key={item.name} className="space-y-1">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-[#4B5563]">
                    {t.regionStats.categories[item.name] ?? item.name}
                  </span>
                  <span className="tabular-nums text-[#6B7280]">
                    {item.per10k !== undefined ? (
                      <>
                        <strong className="font-semibold text-[#111827]">
                          {item.per10k.toFixed(1)}
                        </strong>
                        {t.regionStats.unitPer10k}{" "}
                        <span className="text-[10px]">
                          ({item.count.toLocaleString()})
                        </span>
                      </>
                    ) : (
                      <strong className="font-semibold text-[#111827]">
                        {item.count.toLocaleString()} {t.regionStats.unitCase}
                      </strong>
                    )}
                  </span>
                </div>
                <div className="h-1 w-full overflow-hidden rounded-full bg-slate-100">
                  <div
                    className="h-full rounded-full bg-slate-500 transition-all duration-300"
                    style={{ width: `${(item.count / maxCount) * 100}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <p className="text-[11px] text-[#6B7280]">{t.regionStats.empty}</p>
      )}

      <a
        href="https://www.sexoffender.go.kr"
        target="_blank"
        rel="noopener noreferrer"
        className="flex w-full items-center justify-between rounded-lg border border-slate-200 bg-[#F9FAFB] px-3 py-2 text-xs font-medium text-[#111827] transition hover:bg-slate-100"
      >
        <span>{t.regionStats.sexOffenderLink}</span>
        <ExternalLink className="h-3.5 w-3.5 text-[#6B7280]" />
      </a>

      <p className="text-[11px] leading-relaxed text-[#6B7280]">
        {t.regionStats.sourceNote}
      </p>
    </section>
  );
}
