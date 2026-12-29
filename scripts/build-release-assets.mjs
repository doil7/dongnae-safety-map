import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";

const ROOT = process.cwd();
const DATA_DIR = process.env.DATA_DIR?.trim() || path.join(ROOT, "data");
const OUT_DIR = path.join(ROOT, "release-assets");

function decodeCsvBuffer(buf) {
  const sample = buf.subarray(0, Math.min(buf.length, 8192));
  try {
    new TextDecoder("utf-8", { fatal: true }).decode(sample);
    return new TextDecoder("utf-8").decode(buf);
  } catch {
    return new TextDecoder("euc-kr").decode(buf);
  }
}

function parseCsvLine(line) {
  const fields = [];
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

function findColumnIndex(headers, candidates) {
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

function round6(n) {
  return Math.round(n * 1e6) / 1e6;
}

function isValidKoreaCoord(lat, lng) {
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= 33 &&
    lat <= 39 &&
    lng >= 124 &&
    lng <= 132
  );
}

function writeGzipAsset(filename, payloadObj) {
  const jsonBuf = Buffer.from(JSON.stringify(payloadObj), "utf8");
  const gzBuf = zlib.gzipSync(jsonBuf, { level: 9 });
  const outPath = path.join(OUT_DIR, filename);
  fs.writeFileSync(outPath, gzBuf);
  return { outPath, jsonBytes: jsonBuf.length, gzBytes: gzBuf.length };
}

function formatMB(bytes) {
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function buildCsvCompact(fileName, category) {
  const fullPath = path.join(DATA_DIR, fileName);
  const rawBuf = fs.readFileSync(fullPath);
  const text = decodeCsvBuffer(rawBuf);
  const lines = text.split(/\r?\n/);
  if (lines.length < 2) {
    throw new Error(`${fileName}: 데이터 행이 없습니다.`);
  }

  const headers = parseCsvLine(lines[0].replace(/^\uFEFF/, "")).map((h) =>
    h.trim()
  );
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
    throw new Error(`${fileName}: 위도/경도 컬럼을 찾지 못했습니다.`);
  }

  const idIdx = findColumnIndex(headers, ["관리번호", "안전비상벨관리번호"]);
  const roadAddrIdx = findColumnIndex(headers, ["소재지도로명주소", "도로명주소"]);
  const lotAddrIdx = findColumnIndex(headers, ["소재지지번주소", "지번주소"]);
  const agencyIdx = findColumnIndex(headers, ["관리기관명"]);
  const purposeIdx = findColumnIndex(headers, ["설치목적구분", "설치목적"]);
  const camCountIdx = findColumnIndex(headers, ["카메라대수"]);
  const placeTypeIdx = findColumnIndex(headers, ["설치장소유형"]);
  const installLocIdx = findColumnIndex(headers, ["설치위치"]);
  const linkTypeIdx = findColumnIndex(headers, ["연계방식"]);

  const rows = [];
  for (let i = 1; i < lines.length; i++) {
    const line = lines[i];
    if (!line) continue;
    const cols = parseCsvLine(line);
    const lat = Number(cols[latIdx]?.trim());
    const lng = Number(cols[lngIdx]?.trim());
    if (!isValidKoreaCoord(lat, lng)) continue;

    const roadAddr = roadAddrIdx !== -1 ? cols[roadAddrIdx]?.trim() : "";
    const lotAddr = lotAddrIdx !== -1 ? cols[lotAddrIdx]?.trim() : "";
    const address = roadAddr || lotAddr || "";
    const agency = agencyIdx !== -1 ? cols[agencyIdx]?.trim() : "";
    const purpose = purposeIdx !== -1 ? cols[purposeIdx]?.trim() : "";
    const rowId =
      idIdx !== -1 && cols[idIdx]?.trim() ? cols[idIdx].trim() : `${i}`;

    let title = "안전 시설";
    const descParts = [];
    if (category === "cctv") {
      const camCount = camCountIdx !== -1 ? cols[camCountIdx]?.trim() : "";
      title = `${purpose || "방범"} CCTV${camCount ? ` (${camCount}대)` : ""}`;
      if (address) descParts.push(address);
      if (agency) descParts.push(`관리: ${agency}`);
    } else {
      const placeType = placeTypeIdx !== -1 ? cols[placeTypeIdx]?.trim() : "";
      const installLoc =
        installLocIdx !== -1 ? cols[installLocIdx]?.trim() : "";
      const linkType = linkTypeIdx !== -1 ? cols[linkTypeIdx]?.trim() : "";
      title = `안전비상벨${placeType ? ` (${placeType})` : ""}`;
      if (installLoc) descParts.push(installLoc);
      if (address && address !== installLoc) descParts.push(address);
      if (linkType) descParts.push(`연계: ${linkType}`);
      if (agency) descParts.push(`관리: ${agency}`);
    }

    rows.push([
      round6(lat),
      round6(lng),
      title,
      descParts.join(" · ") || "공공데이터포털 실데이터",
      rowId,
    ]);
  }

  return {
    sourceBytes: rawBuf.length,
    count: rows.length,
    payload: { v: 1, t: category, rows },
  };
}

function buildStreetLightsCompact() {
  const fullPath = path.join(DATA_DIR, "streetlights-api.json");
  const rawBuf = fs.readFileSync(fullPath);
  const parsed = JSON.parse(rawBuf.toString("utf8"));
  const rawRows = Array.isArray(parsed.rows) ? parsed.rows : [];
  const rows = [];
  let qtySum = 0;

  for (let i = 0; i < rawRows.length; i++) {
    const [lat, lng, qtyRaw, insttCode] = rawRows[i];
    if (!isValidKoreaCoord(lat, lng)) continue;
    const qty = Number.isFinite(qtyRaw) && qtyRaw > 0 ? Math.round(qtyRaw) : 1;
    rows.push(
      insttCode ? [round6(lat), round6(lng), qty, insttCode] : [round6(lat), round6(lng), qty]
    );
    qtySum += qty;
  }

  return {
    sourceBytes: rawBuf.length,
    count: qtySum,
    rowCount: rows.length,
    payload: { v: 1, t: "streetLight", rows },
  };
}

function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const summary = [];

  // 1) CCTV
  const cctv = buildCsvCompact("CCTV정보.csv", "cctv");
  const cctvOut = writeGzipAsset("cctv.compact.json.gz", cctv.payload);
  summary.push({
    asset: "cctv.compact.json.gz",
    source: `CCTV정보.csv (${formatMB(cctv.sourceBytes)})`,
    compactJson: formatMB(cctvOut.jsonBytes),
    gz: formatMB(cctvOut.gzBytes),
    count: cctv.count.toLocaleString(),
  });

  // 2) 안전비상벨
  const bell = buildCsvCompact("안전비상벨위치정보.csv", "emergencyBell");
  const bellOut = writeGzipAsset("bell.compact.json.gz", bell.payload);
  summary.push({
    asset: "bell.compact.json.gz",
    source: `안전비상벨위치정보.csv (${formatMB(bell.sourceBytes)})`,
    compactJson: formatMB(bellOut.jsonBytes),
    gz: formatMB(bellOut.gzBytes),
    count: bell.count.toLocaleString(),
  });

  // 3) 보안등 (OpenAPI 전체 수집분)
  const light = buildStreetLightsCompact();
  const lightOut = writeGzipAsset("streetlights.compact.json.gz", light.payload);
  summary.push({
    asset: "streetlights.compact.json.gz",
    source: `streetlights-api.json (${formatMB(light.sourceBytes)})`,
    compactJson: formatMB(lightOut.jsonBytes),
    gz: formatMB(lightOut.gzBytes),
    count: `${light.count.toLocaleString()} (행 ${light.rowCount.toLocaleString()})`,
  });

  console.table(summary);
}

main();
