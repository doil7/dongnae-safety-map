import fs from "node:fs";
import path from "node:path";

interface PopulationIndex {
  initialized: boolean;
  fileSignature: string;
  sourceFile: string;
  monthLabel: string;
  /** 정규화된 키("서울 강남구", "세종시", "경기도 부천시" 등) -> 총인구수 */
  byRegionKey: Map<string, number>;
  /** 시·도 단위 여부 판별용 (총 행 수) */
  rowCount: number;
  isProvinceOnly: boolean;
}

declare global {
  var __populationIndex: PopulationIndex | undefined;
}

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

function findPopulationCsv(dataDir: string): string | null {
  if (!fs.existsSync(dataDir)) return null;
  const files = fs
    .readdirSync(dataDir)
    .filter(
      (f) =>
        f.toLowerCase().endsWith(".csv") &&
        (f.includes("주민등록") || f.includes("인구"))
    )
    .map((f) => {
      try {
        const st = fs.statSync(path.join(dataDir, f));
        return { f, size: st.size, mtime: st.mtimeMs };
      } catch {
        return { f, size: 0, mtime: 0 };
      }
    })
    // 전체 시·군·구 파일이 시·도 요약 파일보다 항상 크므로 크기 우선, 동일하면 최신 mtime 선택
    .sort((a, b) => b.size - a.size || b.mtime - a.mtime);
  return files[0]?.f ?? null;
}

/**
 * 행안부 `행정구역` 셀 값을 경찰청 범죄통계 헤더 형식에 맞게 정규화
 * 예: "서울특별시 강남구 (1168000000)" -> ["서울 강남구", "서울특별시 강남구"]
 *     "세종특별자치시 (3600000000)" -> ["세종시", "세종"]
 */
function normalizeAdminKeys(rawName: string): string[] {
  const clean = rawName.replace(/\([^)]*\)/g, "").replace(/\s+/g, " ").trim();
  if (!clean || clean === "전국") return [];

  if (clean.startsWith("세종특별자치시") && !clean.includes(" ")) {
    return ["세종시", "세종"];
  }

  const parts = clean.split(" ");
  const r1 = parts[0] ?? "";
  const rest = parts.slice(1).join(" ");

  const shortMap: Record<string, string[]> = {
    서울특별시: ["서울"],
    부산광역시: ["부산"],
    대구광역시: ["대구"],
    인천광역시: ["인천"],
    광주광역시: ["광주"],
    대전광역시: ["대전"],
    울산광역시: ["울산"],
    충청북도: ["충북", "충청북도"],
    충청남도: ["충남", "충청남도"],
    전라남도: ["전남", "전라남도"],
    경상북도: ["경북", "경상북도"],
    경상남도: ["경남", "경상남도"],
    강원특별자치도: ["강원도", "강원특별자치도", "강원"],
    강원도: ["강원도", "강원"],
    전북특별자치도: ["전라북도", "전북특별자치도", "전북"],
    전라북도: ["전라북도", "전북"],
    제주특별자치도: ["제주도", "제주특별자치도", "제주"],
  };

  const keys = new Set<string>([clean]);
  if (rest) {
    const prefixes = shortMap[r1] ?? [r1];
    for (const p of prefixes) {
      keys.add(`${p} ${rest}`);
    }
    if (parts.length >= 2 && rest.includes("군위군")) {
      keys.add("대구 군위군");
    }
    if (r1 === "부산광역시" && rest === "부산진구") {
      keys.add("부산 진구");
    }
  }
  return Array.from(keys);
}

export function ensurePopulationLoaded(): PopulationIndex | null {
  const dataDir =
    process.env.DATA_DIR?.trim() || path.join(process.cwd(), "data");
  const fileName = findPopulationCsv(dataDir);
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
    globalThis.__populationIndex?.initialized &&
    globalThis.__populationIndex.fileSignature === fileSignature
  ) {
    return globalThis.__populationIndex;
  }

  const buf = fs.readFileSync(fullPath);
  const text = decodeCsvBuffer(buf);
  const lines = text.split(/\r?\n/).filter(Boolean);
  if (lines.length < 2) return null;

  const headers = parseCsvLine(lines[0].replace(/^\uFEFF/, "")).map((h) =>
    h.trim()
  );

  // 가장 최근 월의 *_총인구수 컬럼 우선 선택 (예: 2025년12월_총인구수)
  let popIdx = -1;
  for (let i = headers.length - 1; i >= 0; i--) {
    if (headers[i].includes("총인구수")) {
      popIdx = i;
      break;
    }
  }
  if (popIdx === -1) return null;

  const monthLabel = headers[popIdx].split("_")[0] || "2025년12월";
  const byRegionKey = new Map<string, number>();
  let rowCount = 0;

  for (let i = 1; i < lines.length; i++) {
    const cols = parseCsvLine(lines[i]);
    const rawName = cols[0]?.trim() || "";
    const popRaw = String(cols[popIdx] ?? "").replace(/[,"\s]/g, "");
    const pop = Number(popRaw);
    if (!Number.isFinite(pop) || pop <= 0) continue;

    rowCount++;
    const keys = normalizeAdminKeys(rawName);
    for (const k of keys) {
      byRegionKey.set(k, pop);
    }
  }

  const isProvinceOnly = rowCount <= 20;
  const idx: PopulationIndex = {
    initialized: true,
    fileSignature,
    sourceFile: fileName,
    monthLabel,
    byRegionKey,
    rowCount,
    isProvinceOnly,
  };
  globalThis.__populationIndex = idx;
  return idx;
}

export function lookupPopulation(regionKey: string): {
  population: number | null;
  monthLabel: string | null;
  isProvinceOnly: boolean;
  sourceFile: string | null;
} {
  const index = ensurePopulationLoaded();
  if (!index) {
    return {
      population: null,
      monthLabel: null,
      isProvinceOnly: false,
      sourceFile: null,
    };
  }
  const pop = index.byRegionKey.get(regionKey) ?? null;
  return {
    population: pop,
    monthLabel: index.monthLabel,
    isProvinceOnly: index.isProvinceOnly,
    sourceFile: index.sourceFile,
  };
}
