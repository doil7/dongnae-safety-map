import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import zlib from "node:zlib";
import { calculateDistanceMeters } from "@/lib/geo";
import type {
  CategoryCounts,
  FacilityCategory,
  LatLng,
  SafetyFeature,
} from "@/types/safety";

/** 격자 셀 크기 (도 단위, 약 500m) */
const GRID_CELL_DEG = 0.005;

/** 지도 렌더링 과부하 방지용 카테고리별 최대 반환 마커 수 */
const MAX_MARKERS_PER_CATEGORY = 250;

interface IndexedFacility {
  category: FacilityCategory;
  id: string;
  lat: number;
  lng: number;
  title: string;
  description: string;
  /** 보안등 설치개수 등 가중 수량 (기본 1) */
  quantity: number;
}

interface LocalFacilityIndex {
  initialized: boolean;
  hasData: boolean;
  hasStreetLightSource: boolean;
  grid: Map<string, IndexedFacility[]>;
  /** 보안등 데이터가 1건 이상 존재하는 격자 셀 집합 (권역 미적재 판별용) */
  streetLightCells: Set<string>;
  loadedFiles: string[];
  fileSignature: string;
  totalRecords: Record<FacilityCategory, number>;
  loadTimeMs: number;
}

declare global {
  var __safeNeighborhoodCsvIndex: LocalFacilityIndex | undefined;
  var __safeNeighborhoodRemotePromise: Promise<void> | undefined;
}

const REMOTE_TMP_CACHE_DIR = path.join(os.tmpdir(), "safety-data-cache");
const REMOTE_FETCH_TIMEOUT_MS = 30_000;
const REMOTE_ASSET_FILES = {
  cctv: "cctv.compact.json.gz",
  bell: "bell.compact.json.gz",
  streetlights: "streetlights.compact.json.gz",
} as const;

interface CompactPayload {
  v?: number;
  t?: string;
  rows?: unknown[];
}

function getLocalFacilityPresence(): {
  dataDir: string;
  apiStreetLightPath: string;
  hasApiStreetLightFile: boolean;
  facilityCsvFiles: string[];
  hasAnyLocal: boolean;
} {
  const dataDir =
    process.env.DATA_DIR?.trim() || path.join(process.cwd(), "data");
  const apiStreetLightPath = path.join(dataDir, "streetlights-api.json");
  const hasApiStreetLightFile = fs.existsSync(apiStreetLightPath);
  const allCsv = fs.existsSync(dataDir)
    ? fs
        .readdirSync(dataDir)
        .filter((f) => f.toLowerCase().endsWith(".csv"))
        .sort()
    : [];
  const facilityCsvFiles = allCsv.filter(
    (f) => detectCategoryFromFilename(f) !== null
  );
  return {
    dataDir,
    apiStreetLightPath,
    hasApiStreetLightFile,
    facilityCsvFiles,
    hasAnyLocal: hasApiStreetLightFile || facilityCsvFiles.length > 0,
  };
}

async function downloadOrReadCompactAsset(
  baseUrl: string,
  filename: string
): Promise<CompactPayload> {
  const cachePath = path.join(REMOTE_TMP_CACHE_DIR, filename);
  let gzBuf: Buffer | null = null;

  // 1) /tmp 캐시 우선 재사용
  try {
    if (fs.existsSync(cachePath)) {
      const st = fs.statSync(cachePath);
      if (st.size > 0) {
        gzBuf = fs.readFileSync(cachePath);
      }
    }
  } catch {
    gzBuf = null;
  }

  // 2) 캐시가 없으면 GitHub Releases에서 다운로드 (리다이렉트 자동 추적)
  if (!gzBuf) {
    const cleanBase = baseUrl.replace(/\/+$/, "");
    const url = `${cleanBase}/${filename}`;
    const res = await fetch(url, {
      redirect: "follow",
      signal: AbortSignal.timeout(REMOTE_FETCH_TIMEOUT_MS),
      cache: "no-store",
    });
    if (!res.ok) {
      throw new Error(`원격 데이터 다운로드 실패 (${filename}): HTTP ${res.status}`);
    }

    const expectedLenRaw = res.headers.get("content-length");
    const contentEncoding = res.headers.get("content-encoding") || "";
    const arrayBuf = await res.arrayBuffer();
    if (arrayBuf.byteLength === 0) {
      throw new Error(`원격 데이터가 비어 있습니다 (${filename})`);
    }
    if (
      expectedLenRaw &&
      !contentEncoding &&
      Number.isFinite(Number(expectedLenRaw)) &&
      Number(expectedLenRaw) > 0 &&
      arrayBuf.byteLength !== Number(expectedLenRaw)
    ) {
      throw new Error(
        `원격 데이터 크기 불일치 (${filename}): 수신 ${arrayBuf.byteLength}B != Content-Length ${expectedLenRaw}B`
      );
    }

    gzBuf = Buffer.from(arrayBuf);

    // /tmp 캐시 저장 (실패해도 메모리 처리로 계속 진행)
    try {
      fs.mkdirSync(REMOTE_TMP_CACHE_DIR, { recursive: true });
      const tmpWritePath = `${cachePath}.${process.pid}.tmp`;
      fs.writeFileSync(tmpWritePath, gzBuf);
      fs.renameSync(tmpWritePath, cachePath);
    } catch (err) {
      console.warn(`[RemoteData] /tmp 캐시 저장 생략 (${filename}):`, err);
    }
  }

  // 3) gzip 해제 (이미 서버가 자동 해제한 경우 fallback JSON 파싱)
  let jsonText: string;
  const isGzipMagic = gzBuf.length >= 2 && gzBuf[0] === 0x1f && gzBuf[1] === 0x8b;
  if (isGzipMagic) {
    jsonText = zlib.gunzipSync(gzBuf).toString("utf8");
  } else {
    jsonText = gzBuf.toString("utf8");
  }

  const parsed = JSON.parse(jsonText) as CompactPayload;
  if (!parsed || !Array.isArray(parsed.rows)) {
    throw new Error(`원격 데이터 JSON 스키마 오류 (${filename}): rows 배열 없음`);
  }
  return parsed;
}

/**
 * 로컬 data/에 원본 시설 파일이 없고 REMOTE_DATA_BASE_URL이 설정된 경우
 * GitHub Releases의 경량 .json.gz 3개를 single-flight로 1회 내려받아 공간 격자에 적재합니다.
 */
export async function ensureLocalFacilitiesReady(): Promise<void> {
  const local = getLocalFacilityPresence();
  if (local.hasAnyLocal) return;

  const baseUrl = process.env.REMOTE_DATA_BASE_URL?.trim();
  if (!baseUrl) return;

  const remoteSignature = `remote:${baseUrl.replace(/\/+$/, "")}`;
  if (
    globalThis.__safeNeighborhoodCsvIndex?.initialized &&
    globalThis.__safeNeighborhoodCsvIndex.hasData &&
    globalThis.__safeNeighborhoodCsvIndex.fileSignature === remoteSignature
  ) {
    return;
  }

  if (globalThis.__safeNeighborhoodRemotePromise) {
    await globalThis.__safeNeighborhoodRemotePromise;
    return;
  }

  const loadPromise = (async () => {
    const startMs = Date.now();
    const [cctvData, bellData, lightData] = await Promise.all([
      downloadOrReadCompactAsset(baseUrl, REMOTE_ASSET_FILES.cctv),
      downloadOrReadCompactAsset(baseUrl, REMOTE_ASSET_FILES.bell),
      downloadOrReadCompactAsset(baseUrl, REMOTE_ASSET_FILES.streetlights),
    ]);

    const grid = new Map<string, IndexedFacility[]>();
    const streetLightCells = new Set<string>();
    const totalRecords: Record<FacilityCategory, number> = {
      cctv: 0,
      emergencyBell: 0,
      streetLight: 0,
    };

    const pushRow = (key: string, rec: IndexedFacility) => {
      let bucket = grid.get(key);
      if (!bucket) {
        bucket = [];
        grid.set(key, bucket);
      }
      bucket.push(rec);
    };

    // CCTV
    const cctvRows = cctvData.rows as Array<[number, number, string, string, string?]>;
    for (let i = 0; i < cctvRows.length; i++) {
      const [lat, lng, title, description, rowId] = cctvRows[i];
      if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < 33 || lat > 39 || lng < 124 || lng > 132) {
        continue;
      }
      const key = getCellKey(Math.floor(lat / GRID_CELL_DEG), Math.floor(lng / GRID_CELL_DEG));
      pushRow(key, {
        category: "cctv",
        id: `csv-cctv-${rowId ?? i}-${i}`,
        lat,
        lng,
        title: title || "방범 CCTV",
        description: description || "공공데이터포털 실데이터",
        quantity: 1,
      });
      totalRecords.cctv += 1;
    }

    // 안전비상벨
    const bellRows = bellData.rows as Array<[number, number, string, string, string?]>;
    for (let i = 0; i < bellRows.length; i++) {
      const [lat, lng, title, description, rowId] = bellRows[i];
      if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < 33 || lat > 39 || lng < 124 || lng > 132) {
        continue;
      }
      const key = getCellKey(Math.floor(lat / GRID_CELL_DEG), Math.floor(lng / GRID_CELL_DEG));
      pushRow(key, {
        category: "emergencyBell",
        id: `csv-emergencyBell-${rowId ?? i}-${i}`,
        lat,
        lng,
        title: title || "안전비상벨",
        description: description || "공공데이터포털 실데이터",
        quantity: 1,
      });
      totalRecords.emergencyBell += 1;
    }

    // 보안등
    const lightRows = lightData.rows as Array<[number, number, number, string?]>;
    for (let i = 0; i < lightRows.length; i++) {
      const [lat, lng, qtyRaw, insttCode] = lightRows[i];
      if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < 33 || lat > 39 || lng < 124 || lng > 132) {
        continue;
      }
      const quantity = Number.isFinite(qtyRaw) && qtyRaw > 0 ? Math.round(qtyRaw) : 1;
      const key = getCellKey(Math.floor(lat / GRID_CELL_DEG), Math.floor(lng / GRID_CELL_DEG));
      pushRow(key, {
        category: "streetLight",
        id: `api-streetLight-${i}`,
        lat,
        lng,
        title: quantity > 1 ? `보안등 (${quantity}개)` : "보안등",
        description: insttCode
          ? `전국보안등표준데이터 OpenAPI (기관코드: ${insttCode})`
          : "전국보안등표준데이터 OpenAPI",
        quantity,
      });
      streetLightCells.add(key);
      totalRecords.streetLight += quantity;
    }

    if (totalRecords.cctv + totalRecords.emergencyBell + totalRecords.streetLight === 0) {
      throw new Error("원격 경량 데이터에 유효한 레코드가 없습니다.");
    }

    globalThis.__safeNeighborhoodCsvIndex = {
      initialized: true,
      hasData: true,
      hasStreetLightSource: totalRecords.streetLight > 0,
      grid,
      streetLightCells,
      loadedFiles: [
        `${REMOTE_ASSET_FILES.cctv} (${totalRecords.cctv.toLocaleString()}건)`,
        `${REMOTE_ASSET_FILES.bell} (${totalRecords.emergencyBell.toLocaleString()}건)`,
        `${REMOTE_ASSET_FILES.streetlights} (${totalRecords.streetLight.toLocaleString()}개)`,
      ],
      fileSignature: remoteSignature,
      totalRecords,
      loadTimeMs: Date.now() - startMs,
    };
  })().catch((err) => {
    console.error("[RemoteData] 원격 Release 데이터 로드 실패:", err);
    // 실패 시 빈 상태를 영구 캐시하지 않도록 초기화하지 않음
  }).finally(() => {
    globalThis.__safeNeighborhoodRemotePromise = undefined;
  });

  globalThis.__safeNeighborhoodRemotePromise = loadPromise;
  await loadPromise;
}

function getCellKey(latIdx: number, lngIdx: number): string {
  return `${latIdx}:${lngIdx}`;
}

/** 버퍼 앞부분으로 UTF-8 / EUC-KR 인코딩 자동 판별 */
function decodeCsvBuffer(buf: Buffer): string {
  const sample = buf.subarray(0, Math.min(buf.length, 8192));
  try {
    new TextDecoder("utf-8", { fatal: true }).decode(sample);
    return new TextDecoder("utf-8").decode(buf);
  } catch {
    return new TextDecoder("euc-kr").decode(buf);
  }
}

/** RFC-4180 따옴표 대응 CSV 단일 행 파서 */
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

/** 파일명으로 카테고리 판별 */
function detectCategoryFromFilename(filename: string): FacilityCategory | null {
  const lower = filename.toLowerCase();
  if (lower.includes("cctv")) return "cctv";
  if (lower.includes("비상벨") || lower.includes("bell")) {
    return "emergencyBell";
  }
  if (
    lower.includes("보안등") ||
    lower.includes("가로등") ||
    lower.includes("light")
  ) {
    return "streetLight";
  }
  return null;
}

/** 헤더 배열에서 첫 번째로 매칭되는 컬럼 인덱스 반환 */
function findColumnIndex(headers: string[], candidates: string[]): number {
  for (const candidate of candidates) {
    const exact = headers.indexOf(candidate);
    if (exact !== -1) return exact;
  }
  for (const candidate of candidates) {
    const partial = headers.findIndex((h) => h.includes(candidate));
    if (partial !== -1) return partial;
  }
  return -1;
}

/**
 * data/ 폴더(또는 DATA_DIR 환경변수)의 공공데이터 CSV/JSON을 1회 읽어 메모리에 격자 인덱싱합니다.
 */
function ensureIndexLoaded(): LocalFacilityIndex {
  const local = getLocalFacilityPresence();
  // 로컬 원본 파일이 없고 이미 원격 Release 데이터가 메모리에 적재된 경우 그대로 사용
  if (
    !local.hasAnyLocal &&
    globalThis.__safeNeighborhoodCsvIndex?.initialized &&
    globalThis.__safeNeighborhoodCsvIndex.hasData &&
    globalThis.__safeNeighborhoodCsvIndex.fileSignature.startsWith("remote:")
  ) {
    return globalThis.__safeNeighborhoodCsvIndex;
  }

  const dataDir = local.dataDir;
  const apiStreetLightPath = local.apiStreetLightPath;
  const hasApiStreetLightFile = local.hasApiStreetLightFile;

  const currentFiles = fs.existsSync(dataDir)
    ? fs
        .readdirSync(dataDir)
        .filter((f) => f.toLowerCase().endsWith(".csv"))
        .sort()
    : [];

  const sigParts = currentFiles.map((f) => {
    try {
      const st = fs.statSync(path.join(dataDir, f));
      return `${f}:${st.size}:${Math.floor(st.mtimeMs)}`;
    } catch {
      return f;
    }
  });
  if (hasApiStreetLightFile) {
    try {
      const st = fs.statSync(apiStreetLightPath);
      sigParts.push(`streetlights-api.json:${st.size}:${Math.floor(st.mtimeMs)}`);
    } catch {
      sigParts.push("streetlights-api.json");
    }
  }
  const fileSignature = sigParts.join("|");

  if (
    globalThis.__safeNeighborhoodCsvIndex?.initialized &&
    globalThis.__safeNeighborhoodCsvIndex.fileSignature === fileSignature
  ) {
    return globalThis.__safeNeighborhoodCsvIndex;
  }

  const startMs = Date.now();
  const grid = new Map<string, IndexedFacility[]>();
  const streetLightCells = new Set<string>();
  const loadedFiles: string[] = [];
  const totalRecords: Record<FacilityCategory, number> = {
    cctv: 0,
    emergencyBell: 0,
    streetLight: 0,
  };

  if (currentFiles.length === 0 && !hasApiStreetLightFile) {
    const empty: LocalFacilityIndex = {
      initialized: true,
      hasData: false,
      hasStreetLightSource: false,
      grid,
      streetLightCells,
      loadedFiles,
      fileSignature,
      totalRecords,
      loadTimeMs: Date.now() - startMs,
    };
    globalThis.__safeNeighborhoodCsvIndex = empty;
    return empty;
  }

  // 1) API 경량 JSON 캐시(data/streetlights-api.json)가 있으면 보안등은 이를 우선 사용 (CSV 중복 방지)
  let usedApiStreetLights = false;
  if (hasApiStreetLightFile) {
    try {
      const parsed = JSON.parse(
        fs.readFileSync(apiStreetLightPath, "utf8")
      ) as {
        rows?: Array<[number, number, number, string?]>;
      };
      const rows = Array.isArray(parsed.rows) ? parsed.rows : [];
      let qtySum = 0;
      for (let i = 0; i < rows.length; i++) {
        const [lat, lng, qtyRaw, insttCode] = rows[i];
        if (
          !Number.isFinite(lat) ||
          !Number.isFinite(lng) ||
          lat < 33 ||
          lat > 39 ||
          lng < 124 ||
          lng > 132
        ) {
          continue;
        }
        const quantity =
          Number.isFinite(qtyRaw) && qtyRaw > 0 ? Math.round(qtyRaw) : 1;
        const latCell = Math.floor(lat / GRID_CELL_DEG);
        const lngCell = Math.floor(lng / GRID_CELL_DEG);
        const key = getCellKey(latCell, lngCell);
        let bucket = grid.get(key);
        if (!bucket) {
          bucket = [];
          grid.set(key, bucket);
        }
        bucket.push({
          category: "streetLight",
          id: `api-streetLight-${i}`,
          lat,
          lng,
          title: quantity > 1 ? `보안등 (${quantity}개)` : "보안등",
          description: insttCode
            ? `전국보안등표준데이터 OpenAPI (기관코드: ${insttCode})`
            : "전국보안등표준데이터 OpenAPI",
          quantity,
        });
        streetLightCells.add(key);
        qtySum += quantity;
      }
      if (qtySum > 0) {
        usedApiStreetLights = true;
        totalRecords.streetLight = qtySum;
        loadedFiles.push(
          `streetlights-api.json (${qtySum.toLocaleString()}개)`
        );
      }
    } catch (err) {
      console.error("[LocalData] streetlights-api.json 로드 실패:", err);
    }
  }

  const files = currentFiles;

  for (const file of files) {
    const category = detectCategoryFromFilename(file);
    if (!category) continue;
    // API 캐시가 있으면 CSV 보안등은 건너뛰어 중복 집계 방지
    if (category === "streetLight" && usedApiStreetLights) {
      continue;
    }

    const fullPath = path.join(dataDir, file);
    try {
      const buf = fs.readFileSync(fullPath);
      const text = decodeCsvBuffer(buf);
      const lines = text.split(/\r?\n/);
      if (lines.length < 2) continue;

      const rawHeader = lines[0].replace(/^\uFEFF/, "");
      const headers = parseCsvLine(rawHeader).map((h) => h.trim());

      const latIdx = findColumnIndex(headers, ["WGS84위도", "위도", "LAT", "lat"]);
      const lngIdx = findColumnIndex(headers, [
        "WGS84경도",
        "경도",
        "LON",
        "LNG",
        "lon",
        "lng",
      ]);

      if (latIdx === -1 || lngIdx === -1) {
        console.warn(`[LocalCSV] ${file}: 위도/경도 컬럼을 찾지 못했습니다.`);
        continue;
      }

      const idIdx = findColumnIndex(headers, [
        "관리번호",
        "안전비상벨관리번호",
        "보안등위치명",
      ]);
      const roadAddrIdx = findColumnIndex(headers, ["소재지도로명주소", "도로명주소"]);
      const lotAddrIdx = findColumnIndex(headers, ["소재지지번주소", "지번주소"]);
      const agencyIdx = findColumnIndex(headers, ["관리기관명"]);
      const purposeIdx = findColumnIndex(headers, ["설치목적구분", "설치목적"]);
      const camCountIdx = findColumnIndex(headers, ["카메라대수"]);
      const placeTypeIdx = findColumnIndex(headers, ["설치장소유형"]);
      const installLocIdx = findColumnIndex(headers, ["설치위치"]);
      const linkTypeIdx = findColumnIndex(headers, ["연계방식"]);
      const qtyIdx = findColumnIndex(headers, ["설치개수"]);

      let fileCount = 0;

      for (let i = 1; i < lines.length; i++) {
        const line = lines[i];
        if (!line) continue;

        const cols = parseCsvLine(line);
        const lat = Number(cols[latIdx]?.trim());
        const lng = Number(cols[lngIdx]?.trim());

        // 대한민국 유효 WGS84 좌표 범위 검증 (위도 33~39, 경도 124~132)
        if (
          !Number.isFinite(lat) ||
          !Number.isFinite(lng) ||
          lat < 33 ||
          lat > 39 ||
          lng < 124 ||
          lng > 132
        ) {
          continue;
        }

        const roadAddr = roadAddrIdx !== -1 ? cols[roadAddrIdx]?.trim() : "";
        const lotAddr = lotAddrIdx !== -1 ? cols[lotAddrIdx]?.trim() : "";
        const address = roadAddr || lotAddr || "";
        const agency = agencyIdx !== -1 ? cols[agencyIdx]?.trim() : "";
        const purpose = purposeIdx !== -1 ? cols[purposeIdx]?.trim() : "";
        const rowId =
          idIdx !== -1 && cols[idIdx]?.trim() ? cols[idIdx].trim() : `${i}`;

        let title = "안전 시설";
        const descParts: string[] = [];
        let quantity = 1;

        if (category === "cctv") {
          const camCount =
            camCountIdx !== -1 ? cols[camCountIdx]?.trim() : "";
          title = `${purpose || "방범"} CCTV${camCount ? ` (${camCount}대)` : ""}`;
          if (address) descParts.push(address);
          if (agency) descParts.push(`관리: ${agency}`);
        } else if (category === "emergencyBell") {
          const placeType =
            placeTypeIdx !== -1 ? cols[placeTypeIdx]?.trim() : "";
          const installLoc =
            installLocIdx !== -1 ? cols[installLocIdx]?.trim() : "";
          const linkType = linkTypeIdx !== -1 ? cols[linkTypeIdx]?.trim() : "";
          title = `안전비상벨${placeType ? ` (${placeType})` : ""}`;
          if (installLoc) descParts.push(installLoc);
          if (address && address !== installLoc) descParts.push(address);
          if (linkType) descParts.push(`연계: ${linkType}`);
          if (agency) descParts.push(`관리: ${agency}`);
        } else {
          const qtyRaw = qtyIdx !== -1 ? Number(cols[qtyIdx]?.trim()) : 1;
          quantity = Number.isFinite(qtyRaw) && qtyRaw > 0 ? Math.round(qtyRaw) : 1;
          title = quantity > 1 ? `보안등 (${quantity}개)` : "보안등";
          if (address) descParts.push(address);
          if (agency) descParts.push(`관리: ${agency}`);
        }

        const record: IndexedFacility = {
          category,
          id: `csv-${category}-${rowId}-${i}`,
          lat,
          lng,
          title,
          description: descParts.join(" · ") || "공공데이터포털 실데이터",
          quantity,
        };

        const latCell = Math.floor(lat / GRID_CELL_DEG);
        const lngCell = Math.floor(lng / GRID_CELL_DEG);
        const key = getCellKey(latCell, lngCell);
        let bucket = grid.get(key);
        if (!bucket) {
          bucket = [];
          grid.set(key, bucket);
        }
        bucket.push(record);
        if (category === "streetLight") {
          streetLightCells.add(key);
        }
        fileCount += category === "streetLight" ? quantity : 1;
      }

      totalRecords[category] += fileCount;
      loadedFiles.push(`${file} (${fileCount.toLocaleString()}건)`);
    } catch (error) {
      console.error(`[LocalCSV] ${file} 로드 실패:`, error);
    }
  }

  const hasData =
    totalRecords.cctv +
      totalRecords.emergencyBell +
      totalRecords.streetLight >
    0;
  const loadTimeMs = Date.now() - startMs;

  const index: LocalFacilityIndex = {
    initialized: true,
    hasData,
    hasStreetLightSource: usedApiStreetLights || totalRecords.streetLight > 0,
    grid,
    streetLightCells,
    loadedFiles,
    fileSignature,
    totalRecords,
    loadTimeMs,
  };
  globalThis.__safeNeighborhoodCsvIndex = index;
  return index;
}

export interface LocalFacilityQueryResult {
  hasData: boolean;
  /** 해당 좌표 권역(주변 약 2km)에 보안등 데이터가 적재되어 있는지 여부 */
  hasStreetLightData: boolean;
  /** 지도 마커 표시용 피처 (거리순 정렬, 카테고리당 최대 MAX_MARKERS_PER_CATEGORY개) */
  features: SafetyFeature[];
  /** 점수 산출용 반경 내 실제 전체 개수 (캡 미적용) */
  exactCounts: CategoryCounts;
  loadedFiles: string[];
  totalRecords: Record<FacilityCategory, number>;
  loadTimeMs: number;
}

/**
 * 격자 인덱스에서 중심 좌표 반경(radiusMeters) 내 CCTV·안전비상벨·보안등을 O(1) 근접 탐색으로 조회합니다.
 */
export function queryLocalFacilities(
  center: LatLng,
  radiusMeters: number
): LocalFacilityQueryResult {
  const index = ensureIndexLoaded();

  const exactCounts: CategoryCounts = {
    crime: 0,
    flood: 0,
    cctv: 0,
    streetLight: 0,
    emergencyBell: 0,
  };

  if (!index.hasData) {
    return {
      hasData: false,
      hasStreetLightData: false,
      features: [],
      exactCounts,
      loadedFiles: index.loadedFiles,
      totalRecords: index.totalRecords,
      loadTimeMs: index.loadTimeMs,
    };
  }

  // 반경에 따른 탐색 격자 범위 계산 (여유 1셀 포함)
  const latDegRadius = radiusMeters / 111000;
  const lngDegRadius =
    radiusMeters / (111000 * Math.max(Math.cos((center.lat * Math.PI) / 180), 0.1));

  const minLatCell = Math.floor((center.lat - latDegRadius) / GRID_CELL_DEG);
  const maxLatCell = Math.floor((center.lat + latDegRadius) / GRID_CELL_DEG);
  const minLngCell = Math.floor((center.lng - lngDegRadius) / GRID_CELL_DEG);
  const maxLngCell = Math.floor((center.lng + lngDegRadius) / GRID_CELL_DEG);

  const matched: SafetyFeature[] = [];

  for (let latCell = minLatCell; latCell <= maxLatCell; latCell++) {
    for (let lngCell = minLngCell; lngCell <= maxLngCell; lngCell++) {
      const bucket = index.grid.get(getCellKey(latCell, lngCell));
      if (!bucket) continue;

      for (let i = 0; i < bucket.length; i++) {
        const rec = bucket[i];
        const distance = calculateDistanceMeters(center, {
          lat: rec.lat,
          lng: rec.lng,
        });
        if (distance <= radiusMeters) {
          exactCounts[rec.category] +=
            rec.category === "streetLight" ? rec.quantity : 1;
          matched.push({
            id: rec.id,
            category: rec.category,
            lat: rec.lat,
            lng: rec.lng,
            title: rec.title,
            description: rec.description,
            distanceMeters: Math.round(distance),
            source: "live",
          });
        }
      }
    }
  }

  // 거리순 정렬 후 카테고리당 최대 개수까지만 지도 마커로 반환
  matched.sort((a, b) => (a.distanceMeters ?? 0) - (b.distanceMeters ?? 0));
  const pickedCount: Record<FacilityCategory, number> = {
    cctv: 0,
    emergencyBell: 0,
    streetLight: 0,
  };
  const features: SafetyFeature[] = [];
  for (const item of matched) {
    const cat = item.category as FacilityCategory;
    if (pickedCount[cat] >= MAX_MARKERS_PER_CATEGORY) continue;
    pickedCount[cat] += 1;
    features.push(item);
  }

  // 주변 약 2km(±4셀) 안에 보안등 셀이 있는지 확인해 '미적재 vs 실제 0개' 판별
  let hasStreetLightData = exactCounts.streetLight > 0;
  if (!hasStreetLightData && index.hasStreetLightSource) {
    const cLat = Math.floor(center.lat / GRID_CELL_DEG);
    const cLng = Math.floor(center.lng / GRID_CELL_DEG);
    outer: for (let dl = -4; dl <= 4; dl++) {
      for (let dg = -4; dg <= 4; dg++) {
        if (index.streetLightCells.has(getCellKey(cLat + dl, cLng + dg))) {
          hasStreetLightData = true;
          break outer;
        }
      }
    }
  }

  return {
    hasData: true,
    hasStreetLightData,
    features,
    exactCounts,
    loadedFiles: index.loadedFiles,
    totalRecords: index.totalRecords,
    loadTimeMs: index.loadTimeMs,
  };
}
