import fs from "node:fs";
import path from "node:path";
import { calculateDistanceMeters } from "@/lib/geo";
import type { LatLng, SchoolZoneItem } from "@/types/safety";

interface SchoolZoneIndex {
  initialized: boolean;
  available: boolean;
  fileSignature: string;
  items: SchoolZoneItem[];
}

declare global {
  var __schoolZoneIndex: SchoolZoneIndex | undefined;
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

function ensureSchoolZonesLoaded(): SchoolZoneIndex {
  const dataDir =
    process.env.DATA_DIR?.trim() || path.join(process.cwd(), "data");
  const fileName = fs.existsSync(dataDir)
    ? fs
        .readdirSync(dataDir)
        .filter(
          (f) => f.toLowerCase().endsWith(".csv") && f.includes("어린이보호구역")
        )
        .sort()
        .reverse()[0] ?? null
    : null;

  if (!fileName) {
    return {
      initialized: true,
      available: false,
      fileSignature: "none",
      items: [],
    };
  }

  const fullPath = path.join(dataDir, fileName);
  let sig = fileName;
  try {
    const st = fs.statSync(fullPath);
    sig = `${fileName}:${st.size}:${Math.floor(st.mtimeMs)}`;
  } catch {
    return {
      initialized: true,
      available: false,
      fileSignature: "err",
      items: [],
    };
  }

  if (
    globalThis.__schoolZoneIndex?.initialized &&
    globalThis.__schoolZoneIndex.fileSignature === sig
  ) {
    return globalThis.__schoolZoneIndex;
  }

  const buf = fs.readFileSync(fullPath);
  const text = decodeCsvBuffer(buf);
  const lines = text.split(/\r?\n/).filter(Boolean);
  if (lines.length < 2) {
    return { initialized: true, available: false, fileSignature: sig, items: [] };
  }

  const headers = parseCsvLine(lines[0].replace(/^\uFEFF/, "")).map((h) =>
    h.trim()
  );
  const find = (names: string[]) => headers.findIndex((h) => names.some((n) => h.includes(n)));

  const typeIdx = find(["시설종류"]);
  const nameIdx = find(["대상시설명"]);
  const roadIdx = find(["소재지도로명주소", "도로명주소"]);
  const lotIdx = find(["소재지지번주소", "지번주소"]);
  const latIdx = find(["위도"]);
  const lngIdx = find(["경도"]);
  const agencyIdx = find(["관리기관명"]);
  const policeIdx = find(["관할경찰서명"]);

  const items: SchoolZoneItem[] = [];
  if (latIdx !== -1 && lngIdx !== -1) {
    for (let i = 1; i < lines.length; i++) {
      const cols = parseCsvLine(lines[i]);
      const lat = Number(cols[latIdx]?.trim());
      const lng = Number(cols[lngIdx]?.trim());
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
      items.push({
        id: `sz-${i}`,
        facilityType: cols[typeIdx]?.trim() || "어린이보호구역",
        name: cols[nameIdx]?.trim() || "보호구역",
        address: cols[roadIdx]?.trim() || cols[lotIdx]?.trim() || "",
        lat,
        lng,
        agency: cols[agencyIdx]?.trim() || "",
        policeStation: cols[policeIdx]?.trim() || "",
      });
    }
  }

  const idx: SchoolZoneIndex = {
    initialized: true,
    available: items.length > 0,
    fileSignature: sig,
    items,
  };
  globalThis.__schoolZoneIndex = idx;
  return idx;
}

export function querySchoolZones(
  center: LatLng,
  radiusMeters: number
): { available: boolean; items: SchoolZoneItem[]; reason?: string } {
  const idx = ensureSchoolZonesLoaded();
  if (!idx.available) {
    return {
      available: false,
      items: [],
      reason: "어린이보호구역 CSV 미적재 (G:\\안전\\data)",
    };
  }
  const items = idx.items.filter(
    (sz) => calculateDistanceMeters(center, { lat: sz.lat, lng: sz.lng }) <= radiusMeters
  );
  return { available: true, items };
}
