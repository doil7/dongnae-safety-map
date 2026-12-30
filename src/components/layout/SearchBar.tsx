"use client";

import { LocateFixed, Loader2, MapPin, Search, Star, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useI18n } from "@/components/providers/LanguageProvider";
import {
  POPULAR_REGION_PRESETS,
  type FavoritePlace,
} from "@/lib/favorites";
import {
  loadRecentRegions,
  removeRecentRegion,
  upsertRecentRegion,
  type RecentRegion,
} from "@/lib/recentRegions";
import type { GeocodeResult } from "@/types/safety";

interface SearchBarProps {
  /** 위치 선택 시 호출되는 콜백 */
  onSelectLocation: (location: {
    lat: number;
    lng: number;
    name: string;
  }) => void;
  /** 현재 위치 불러오기 버튼 핸들러 */
  onRequestCurrentLocation: () => void;
  /** 현재 위치 탐색 중 여부 */
  isLocating?: boolean;
  /** 위치 권한/탐색 오류 안내 */
  locationError?: string | null;
  /** 위치 오류 배너 닫기 콜백 */
  onClearLocationError?: () => void;
  /** 현재 선택된 지역명 */
  currentLocationName?: string;
  /** 저장된 관심 동네 즐겨찾기 (최대 5개) */
  favorites?: FavoritePlace[];
  /** 관심 동네 삭제 콜백 */
  onDeleteFavorite?: (place: FavoritePlace) => void;
}

/**
 * 주소/지역 검색창 + 내 위치 버튼 + 관심 동네/최근 검색/인기 지역 칩
 */
export function SearchBar({
  onSelectLocation,
  onRequestCurrentLocation,
  isLocating = false,
  locationError = null,
  onClearLocationError,
  currentLocationName,
  favorites = [],
  onDeleteFavorite,
}: SearchBarProps) {
  const { lang, t } = useI18n();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<GeocodeResult[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [isOpen, setIsOpen] = useState(false);
  // SSR 하이드레이션 에러 방지를 위해 초기값은 빈 배열, 마운트 후 useEffect에서만 로드
  const [recentRegions, setRecentRegions] = useState<RecentRegion[]>([]);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setRecentRegions(loadRecentRegions());
  }, []);

  // 바깥 영역 클릭 시 검색 결과 드롭다운 닫기
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setIsOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // 위치 오류 배너 6초 후 자동 해제
  useEffect(() => {
    if (!locationError || !onClearLocationError) return;
    const timer = window.setTimeout(() => {
      onClearLocationError();
    }, 6000);
    return () => window.clearTimeout(timer);
  }, [locationError, onClearLocationError]);

  // 검색 결과 확정 시 위치 이동 + 최근 검색 기록 저장
  const commitSearchedLocation = (item: {
    name: string;
    lat: number;
    lng: number;
  }) => {
    onClearLocationError?.();
    setRecentRegions((prev) => upsertRecentRegion(prev, item));
    onSelectLocation({ lat: item.lat, lng: item.lng, name: item.name });
    setQuery(item.name);
    setIsOpen(false);
  };

  // 검색 API 호출
  const handleSearch = async (keyword: string) => {
    const trimmed = keyword.trim();
    if (!trimmed) {
      setResults([]);
      setIsOpen(false);
      return;
    }

    setIsSearching(true);
    try {
      const res = await fetch(
        `/api/geocode?q=${encodeURIComponent(trimmed)}&lang=${lang}`
      );
      if (res.ok) {
        const data = (await res.json()) as { results?: GeocodeResult[] };
        const items = data.results ?? [];
        setResults(items);
        setIsOpen(true);
        // 정확한 결과가 있을 때 사용자가 Enter/검색 버튼으로 확정하면 첫 항목 바로 기록?
        // → 드롭다운에서 선택할 때 기록되도록 유지해 오검색이 쌓이지 않게 함
      }
    } finally {
      setIsSearching(false);
    }
  };

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    void handleSearch(query);
  };

  const handlePickRecent = (region: RecentRegion) => {
    // /api/geocode 재호출 없이 저장된 좌표로 즉시 이동 + 맨 앞으로 재정렬
    commitSearchedLocation(region);
  };

  const handleDeleteRecent = (
    event: React.MouseEvent,
    region: RecentRegion
  ) => {
    event.stopPropagation();
    setRecentRegions((prev) => removeRecentRegion(prev, region));
  };

  return (
    <div ref={containerRef} className="w-full space-y-2">
      {/* 검색 입력 폼 */}
      <form
        onSubmit={handleSubmit}
        className="relative flex items-center rounded-2xl border border-slate-200/90 bg-white/95 shadow-[0_2px_8px_rgba(15,23,42,0.08)] backdrop-blur"
      >
        <Search className="ml-3.5 h-4 w-4 shrink-0 text-slate-400" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onFocus={() => {
            if (results.length > 0) setIsOpen(true);
          }}
          placeholder={t.search.placeholder}
          className="h-11 w-full bg-transparent px-3 text-base text-slate-900 placeholder:text-slate-400 focus:outline-none sm:text-sm"
        />
        {query && (
          <button
            type="button"
            onClick={() => {
              setQuery("");
              setResults([]);
              setIsOpen(false);
            }}
            aria-label="검색어 지우기"
            className="mr-1 rounded-full p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
          >
            <X className="h-4 w-4" />
          </button>
        )}
        <button
          type="submit"
          disabled={isSearching}
          className="mr-1.5 shrink-0 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-slate-700 disabled:opacity-50"
        >
          {isSearching ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            t.search.button
          )}
        </button>
      </form>

      {/* 검색 결과 드롭다운 */}
      {isOpen && (
        <div className="max-h-64 overflow-y-auto rounded-2xl border border-slate-200 bg-white p-1.5 shadow-xl">
          {results.length === 0 ? (
            <p className="px-3 py-4 text-center text-xs text-slate-500">
              {t.search.noResults}
            </p>
          ) : (
            <ul className="space-y-0.5">
              {results.map((item, idx) => (
                <li key={`${item.name}-${idx}`}>
                  <button
                    type="button"
                    onClick={() => commitSearchedLocation(item)}
                    className="flex w-full items-start gap-2.5 rounded-xl px-3 py-2 text-left transition hover:bg-slate-100"
                  >
                    <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="truncate text-sm font-semibold text-slate-900">
                          {item.name}
                        </span>
                        {item.source === "kakao" && (
                          <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-medium text-amber-800">
                            {t.search.kakaoBadge}
                          </span>
                        )}
                        {item.source === "preset" && (
                          <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600">
                            추천
                          </span>
                        )}
                      </div>
                      <p className="truncate text-xs text-slate-500">
                        {item.address}
                      </p>
                    </div>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {/* 내 위치 버튼 + 관심 동네 즐겨찾기 + 최근 검색 / 인기 지역 프리셋 */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        <button
          type="button"
          onClick={onRequestCurrentLocation}
          disabled={isLocating}
          className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border border-sky-200 bg-sky-50/95 px-2.5 py-1 text-xs font-semibold text-sky-700 shadow-sm transition hover:bg-sky-100 disabled:opacity-60"
        >
          {isLocating ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <LocateFixed className="h-3.5 w-3.5" />
          )}
          <span>{isLocating ? t.search.locating : t.search.myLocation}</span>
        </button>

        {favorites.map((fav) => (
          <div
            key={`fav-${fav.name}-${fav.lat.toFixed(4)}`}
            className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border border-amber-200 bg-amber-50/95 py-1 pr-1.5 pl-2 text-xs font-semibold text-amber-800 shadow-sm"
          >
            <button
              type="button"
              onClick={() =>
                onSelectLocation({ name: fav.name, lat: fav.lat, lng: fav.lng })
              }
              className="inline-flex items-center gap-1"
            >
              <Star className="h-3 w-3 fill-amber-500 text-amber-500" />
              <span className="max-w-[96px] truncate">{fav.name}</span>
            </button>
            {onDeleteFavorite && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onDeleteFavorite(fav);
                }}
                aria-label={`${fav.name} 즐겨찾기 삭제`}
                className="rounded-full p-0.5 text-amber-500 hover:bg-amber-100 hover:text-amber-800"
              >
                <X className="h-3 w-3" />
              </button>
            )}
          </div>
        ))}

        {recentRegions.length === 0 ? (
          POPULAR_REGION_PRESETS.map((preset) => (
            <button
              key={`preset-${preset.name}`}
              type="button"
              onClick={() => {
                onClearLocationError?.();
                onSelectLocation(preset);
              }}
              className="shrink-0 whitespace-nowrap rounded-full border border-slate-200 bg-white/95 px-2.5 py-1 text-xs font-medium text-slate-700 shadow-sm transition hover:border-slate-400 hover:bg-white"
            >
              {t.presets[preset.name] ?? preset.name}
            </button>
          ))
        ) : (
          recentRegions.map((region) => {
            const isActive = currentLocationName === region.name;
            return (
              <div
                key={`${region.name}-${region.lat.toFixed(4)}-${region.lng.toFixed(4)}`}
                className={`group inline-flex shrink-0 items-center gap-1 rounded-full border py-1 pr-1.5 pl-2.5 text-xs font-medium shadow-sm transition ${
                  isActive
                    ? "border-slate-900 bg-slate-900 text-white"
                    : "border-slate-200 bg-white/95 text-slate-700 hover:border-slate-400 hover:bg-white"
                }`}
              >
                <button
                  type="button"
                  onClick={() => handlePickRecent(region)}
                  className="max-w-[120px] truncate text-left"
                  title={region.name}
                >
                  {region.name}
                </button>
                <button
                  type="button"
                  onClick={(e) => handleDeleteRecent(e, region)}
                  aria-label={`${region.name} 삭제`}
                  className={`rounded-full p-0.5 transition ${
                    isActive
                      ? "text-slate-300 hover:bg-white/20 hover:text-white"
                      : "text-slate-400 opacity-70 hover:bg-slate-100 hover:text-slate-700 sm:opacity-0 sm:group-hover:opacity-100"
                  }`}
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
            );
          })
        )}
      </div>

      {locationError && (
        <div className="inline-flex max-w-full items-start gap-2 rounded-xl border border-amber-200 bg-amber-50/95 px-2.5 py-1.5 text-[11px] font-medium leading-snug text-amber-800 shadow-sm backdrop-blur">
          <span className="break-keep">{locationError}</span>
          {onClearLocationError && (
            <button
              type="button"
              onClick={onClearLocationError}
              aria-label="Close"
              className="-mr-0.5 shrink-0 rounded p-0.5 text-amber-600 hover:bg-amber-100 hover:text-amber-900"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      )}
    </div>
  );
}
