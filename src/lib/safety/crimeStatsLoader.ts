import fs from "node:fs";
import path from "node:path";
import {
  ensurePopulationLoaded,
  lookupPopulation,
} from "@/lib/safety/populationLoader";

export interface RegionCrimeCategoryStat {
  name: string;
  count: number;
  ratio: number; // 전체 대비 %
  per10k?: number; // 인구 1만 명당 건수
}

export interface RegionCrimeStats {
  regionKey: string;
  sourceFile: string;
  year: number;
  total: number;
  population: number | null;
  populationMonth: string | null;
  populationIsProvinceOnly: boolean;
  per10kTotal: number | null;
  nationalMedianPer10k: number | null;
  vsMedianRatio: number | null;
  /** 주요 범죄 대분류 (강력·절도·폭력·지능 등) */
  majorCategories: RegionCrimeCategoryStat[];
  /** 건수 상위 5개 대분류 (미니 막대용) */
  topCategories: RegionCrimeCategoryStat[];
  /** 전체 범죄대분류 합계 맵 */
  allCategories: Record<string, number>;
}

interface CrimeStatsIndex {
  initialized: boolean;
  fileSignature: string;
  sourceFile: string;
  headers: string[];
  rows: Array<{ category: string; subCategory: string; values: number[] }>;
}

declare global {
  var __crimeStatsIndex: CrimeStatsIndex | undefined;
}

const MAJOR_ORDER = ["강력범죄", "절도범죄", "폭력범죄", "지능범죄", "교통범죄"];

function decodeCsvBuffer(buf: Buffer): string {
  const sample = buf.subarray(0, Math.min(buf.length, 8192));
  try {
    new TextDecoder("utf-8", { fatal: true }).decode(sample);
    return new TextDecoder("utf-8").decode(buf);
  } catch {
    return new TextDecoder("euc-kr").decode(buf);
  }
}

function parseCsvLine(line: string): string[] {
  const fields: string[] = [];
  let current = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"') {
        if (line[i + 1] === '"') {
          current += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        current += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      fields.push(current);
      current = "";
    } else {
      current += ch;
    }
  }
  fields.push(current);
  return fields;
}

function findCrimeStatsCsv(dataDir: string): string | null {
  if (!fs.existsSync(dataDir)) return null;
  const files = fs
    .readdirSync(dataDir)
    .filter((f) => f.toLowerCase().endsWith(".csv") && f.includes("범죄 발생 지역별"))
    .sort()
    .reverse();
  return files[0] ?? null;
}

function ensureCrimeStatsLoaded(): CrimeStatsIndex | null {
  const dataDir =
    process.env.DATA_DIR?.trim() || path.join(process.cwd(), "data");
  const fileName = findCrimeStatsCsv(dataDir);
  if (!fileName) return null;

  const fullPath = path.join(dataDir, fileName);
  let fileSignature = fileName;
  try {
    const st = fs.statSync(fullPath);
    fileSignature = `${fileName}:${st.size}:${Math.floor(st.mtimeMs)}`;
  } catch {
    return null;
  }

  if (
    globalThis.__crimeStatsIndex?.initialized &&
    globalThis.__crimeStatsIndex.fileSignature === fileSignature
  ) {
    return globalThis.__crimeStatsIndex;
  }

  const buf = fs.readFileSync(fullPath);
  const text = decodeCsvBuffer(buf);
  const lines = text.split(/\r?\n/).filter(Boolean);
  if (lines.length < 2) return null;

  const rawHeaders = parseCsvLine(lines[0].replace(/^\uFEFF/, "")).map((h) =>
    h.trim()
  );
  const regionHeaders = rawHeaders.slice(2);
  const rows: CrimeStatsIndex["rows"] = [];

  for (let i = 1; i < lines.length; i++) {
    const cols = parseCsvLine(lines[i]);
    const category = cols[0]?.trim() || "기타범죄";
    const subCategory = cols[1]?.trim() || "";
    const values = regionHeaders.map((_, idx) => {
      const n = Number(String(cols[idx + 2] ?? "").replace(/,/g, "").trim());
      return Number.isFinite(n) && n >= 0 ? n : 0;
    });
    rows.push({ category, subCategory, values });
  }

  const idx: CrimeStatsIndex = {
    initialized: true,
    fileSignature,
    sourceFile: fileName,
    headers: regionHeaders,
    rows,
  };
  globalThis.__crimeStatsIndex = idx;
  return idx;
}

/**
 * 카카오 역지오코딩 (region_1depth_name, region_2depth_name) -> 경찰청 CSV 헤더 후보 생성
 */
function buildHeaderCandidates(region1: string, region2: string): string[] {
  const r1 = region1.trim();
  const r2 = region2.trim();

  // 2025년 기준 군위군은 대구 군위군으로 분류
  if (r2.includes("군위군")) {
    return ["대구 군위군"];
  }
  if (r1.includes("세종")) {
    return ["세종시", "세종"];
  }

  const prefixMap: Record<string, string[]> = {
    서울특별시: ["서울"],
    부산광역시: ["부산"],
    대구광역시: ["대구"],
    인천광역시: ["인천"],
    광주광역시: ["광주"],
    대전광역시: ["대전"],
    울산광역시: ["울산"],
    강원특별자치도: ["강원도", "강원특별자치도", "강원"],
    강원도: ["강원도", "강원"],
    전북특별자치도: ["전라북도", "전북특별자치도", "전북"],
    전라북도: ["전라북도", "전북"],
    제주특별자치도: ["제주도", "제주특별자치도", "제주"],
  };

  const prefixes = prefixMap[r1] ?? [r1];
  const r2Variants: string[] = [];
  if (r2) {
    r2Variants.push(r2);
    // "부천시 원미구" -> "부천시"
    const firstWord = r2.split(/\s+/)[0];
    if (firstWord && firstWord !== r2) r2Variants.push(firstWord);
  }

  const candidates: string[] = [];
  for (const p of prefixes) {
    for (const s of r2Variants) {
      candidates.push(`${p} ${s}`);
    }
  }
  return candidates;
}

/**
 * 시·도 / 시·군·구 이름으로 경찰청 2025년 연간 범죄 통계 조회
 */
export function lookupRegionCrimeStats(
  region1: string,
  region2: string
): RegionCrimeStats | null {
  const index = ensureCrimeStatsLoaded();
  if (!index) return null;

  const candidates = buildHeaderCandidates(region1, region2);
  let colIdx = -1;
  let matchedKey = "";

  for (const cand of candidates) {
    const exact = index.headers.indexOf(cand);
    if (exact !== -1) {
      colIdx = exact;
      matchedKey = index.headers[exact];
      break;
    }
  }

  if (colIdx === -1) {
    // 부분 매칭 fallback (예: '부천시'만 포함된 경우)
    const r2Main = region2.trim().split(/\s+/)[0];
    if (r2Main) {
      const partial = index.headers.findIndex(
        (h) =>
          h.endsWith(` ${r2Main}`) &&
          (region1.slice(0, 2) ? h.startsWith(region1.slice(0, 2)) : true)
      );
      if (partial !== -1) {
        colIdx = partial;
        matchedKey = index.headers[partial];
      }
    }
  }

  if (colIdx === -1) {
    console.warn("[CrimeStats] CSV 헤더 매칭 실패:", {
      region1,
      region2,
      candidates,
    });
    return null;
  }

  const allCategories: Record<string, number> = {};
  let total = 0;

  for (const row of index.rows) {
    const val = row.values[colIdx] ?? 0;
    allCategories[row.category] = (allCategories[row.category] ?? 0) + val;
    total += val;
  }

  // 인구수 조회 및 전국 매칭 시·군·구 중앙값 계산
  const popInfo = lookupPopulation(matchedKey);
  const population = popInfo.population;
  const per10kTotal =
    population && population > 0
      ? Number(((total / population) * 10000).toFixed(1))
      : null;

  const popIdx = ensurePopulationLoaded();
  let nationalMedianPer10k: number | null = null;
  if (popIdx) {
    const per10kValues: number[] = [];
    for (let c = 0; c < index.headers.length; c++) {
      const h = index.headers[c];
      const p = popIdx.byRegionKey.get(h);
      if (!p || p <= 0) continue;
      let colTotal = 0;
      for (const row of index.rows) {
        colTotal += row.values[c] ?? 0;
      }
      per10kValues.push((colTotal / p) * 10000);
    }
    if (per10kValues.length > 0) {
      per10kValues.sort((a, b) => a - b);
      const mid = Math.floor(per10kValues.length / 2);
      const med =
        per10kValues.length % 2 === 1
          ? per10kValues[mid]
          : (per10kValues[mid - 1] + per10kValues[mid]) / 2;
      nationalMedianPer10k = Number(med.toFixed(1));
    }
  }

  const vsMedianRatio =
    per10kTotal !== null && nationalMedianPer10k && nationalMedianPer10k > 0
      ? Number((per10kTotal / nationalMedianPer10k).toFixed(2))
      : null;

  const toStat = (name: string): RegionCrimeCategoryStat => {
    const count = allCategories[name] ?? 0;
    return {
      name,
      count,
      ratio: total > 0 ? Number(((count / total) * 100).toFixed(1)) : 0,
      per10k:
        population && population > 0
          ? Number(((count / population) * 10000).toFixed(1))
          : undefined,
    };
  };

  const majorCategories = MAJOR_ORDER.filter(
    (name) => name in allCategories
  ).map(toStat);

  const topCategories = Object.keys(allCategories)
    .map(toStat)
    .sort((a, b) => b.count - a.count)
    .slice(0, 5);

  const yearMatch = index.sourceFile.match(/(20\d{2})/);
  const year = yearMatch ? Number(yearMatch[1]) : 2025;

  return {
    regionKey: matchedKey,
    sourceFile: index.sourceFile,
    year,
    total,
    population,
    populationMonth: popInfo.monthLabel,
    populationIsProvinceOnly: popInfo.isProvinceOnly,
    per10kTotal,
    nationalMedianPer10k,
    vsMedianRatio,
    majorCategories,
    topCategories,
    allCategories,
  };
}
