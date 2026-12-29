import fs from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const ENV_PATH = path.join(ROOT, ".env.local");
const DATA_DIR = path.join(ROOT, "data");
const OUTPUT_PATH = path.join(DATA_DIR, "streetlights-api.json");
const PARTIAL_PATH = path.join(DATA_DIR, "streetlights-api.partial.json");

const API_URL = "https://api.data.go.kr/openapi/tn_pubr_public_scrty_lmp_api";
const NUM_OF_ROWS = 1000;
const CONCURRENCY = 4;
const MAX_RETRIES = 4;
const CHECKPOINT_EVERY_PAGES = 25;

// Parse CLI args
const args = process.argv.slice(2);
const insttCodeArg = args.find((a) => a.startsWith("--instt-code="));
const insttCodeFilter = insttCodeArg ? insttCodeArg.split("=")[1].trim() : "";
const maxPagesArg = args.find((a) => a.startsWith("--max-pages="));
const maxPagesLimit = maxPagesArg ? Number(maxPagesArg.split("=")[1]) : Infinity;

function loadApiKey() {
  if (process.env.DATA_GO_KR_API_KEY?.trim()) {
    return process.env.DATA_GO_KR_API_KEY.trim();
  }
  if (!fs.existsSync(ENV_PATH)) {
    throw new Error(".env.local 파일을 찾을 수 없습니다.");
  }
  for (const line of fs.readFileSync(ENV_PATH, "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*DATA_GO_KR_API_KEY\s*=\s*(.*)\s*$/);
    if (m) return m[1].replace(/^['"]|['"]$/g, "").trim();
  }
  throw new Error(".env.local에 DATA_GO_KR_API_KEY가 없습니다.");
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function fetchPage(serviceKeyParam, pageNo, numOfRows = NUM_OF_ROWS) {
  const qs =
    `serviceKey=${serviceKeyParam}&pageNo=${pageNo}&numOfRows=${numOfRows}&type=json` +
    (insttCodeFilter ? `&instt_code=${encodeURIComponent(insttCodeFilter)}` : "");
  const url = `${API_URL}?${qs}`;

  let lastErr;
  for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(20000) });
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      const json = await res.json();
      const code = json?.header?.resultCode;
      if (code && code !== "00") {
        throw new Error(`API code=${code} ${json?.header?.resultMsg ?? ""}`);
      }
      return json;
    } catch (err) {
      lastErr = err;
      const waitMs = 600 * Math.pow(2, attempt - 1);
      await sleep(waitMs);
    }
  }
  throw new Error(`pageNo=${pageNo} 실패: ${lastErr?.message ?? "unknown"}`);
}

function extractCompactRows(json) {
  const raw = json?.body?.items?.item;
  const items = Array.isArray(raw) ? raw : raw ? [raw] : [];
  const compact = [];
  for (let i = 0; i < items.length; i++) {
    const it = items[i];
    const lat = Number(it.latitude);
    const lng = Number(it.longitude);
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
    const qtyRaw = Number(it.installationCo);
    const qty = Number.isFinite(qtyRaw) && qtyRaw > 0 ? Math.round(qtyRaw) : 1;
    const insttCode = String(it.insttCode ?? "").trim();
    compact.push([
      Math.round(lat * 1e6) / 1e6,
      Math.round(lng * 1e6) / 1e6,
      qty,
      insttCode,
    ]);
  }
  return compact;
}

async function main() {
  const rawKey = loadApiKey();
  // 이중 URL 인코딩 방지
  const serviceKeyParam = rawKey.includes("%")
    ? rawKey
    : encodeURIComponent(rawKey);

  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }

  console.log("[sync:streetlights] 1페이지 메타 조회 중...");
  const first = await fetchPage(serviceKeyParam, 1, NUM_OF_ROWS);
  const totalCount = Number(first?.body?.totalCount ?? 0);
  const totalPages = Math.min(
    Math.ceil(totalCount / NUM_OF_ROWS),
    maxPagesLimit
  );

  console.log(
    `[sync:streetlights] totalCount=${totalCount.toLocaleString()}, 예상 페이지=${totalPages.toLocaleString()} (numOfRows=${NUM_OF_ROWS}, 동시성=${CONCURRENCY}${insttCodeFilter ? `, instt_code=${insttCodeFilter}` : ""})`
  );

  if (totalPages > 9500) {
    console.warn(
      `[sync:streetlights] 주의: 예상 호출 수(${totalPages})가 일일 개발계정 한도(10,000건)에 근접/초과합니다.`
    );
  }

  // Resume 지원
  let completedPages = new Set([1]);
  let rows = extractCompactRows(first);
  if (fs.existsSync(PARTIAL_PATH)) {
    try {
      const partial = JSON.parse(fs.readFileSync(PARTIAL_PATH, "utf8"));
      if (
        partial?.insttCodeFilter === insttCodeFilter &&
        Array.isArray(partial?.completedPages) &&
        Array.isArray(partial?.rows)
      ) {
        completedPages = new Set(partial.completedPages);
        rows = partial.rows;
        console.log(
          `[sync:streetlights] 이어받기(resume): 완료된 페이지 ${completedPages.size}개, 기존 유효 행 ${rows.length.toLocaleString()}건`
        );
      }
    } catch {
      console.warn("[sync:streetlights] partial 파일 파싱 실패, 처음부터 진행");
    }
  }

  const pendingPages = [];
  for (let p = 1; p <= totalPages; p++) {
    if (!completedPages.has(p)) pendingPages.push(p);
  }

  const startMs = Date.now();
  let nextIdx = 0;
  let pagesDoneSinceSave = 0;

  async function worker() {
    while (true) {
      const idx = nextIdx++;
      if (idx >= pendingPages.length) return;
      const pageNo = pendingPages[idx];
      const json = await fetchPage(serviceKeyParam, pageNo, NUM_OF_ROWS);
      const batch = extractCompactRows(json);
      for (let i = 0; i < batch.length; i++) rows.push(batch[i]);
      completedPages.add(pageNo);
      pagesDoneSinceSave++;

      if (
        completedPages.size % CHECKPOINT_EVERY_PAGES === 0 ||
        completedPages.size === totalPages
      ) {
        const elapsedSec = ((Date.now() - startMs) / 1000).toFixed(1);
        const pct = ((completedPages.size / totalPages) * 100).toFixed(1);
        console.log(
          `[sync:streetlights] ${completedPages.size}/${totalPages} (${pct}%) · 유효 ${rows.length.toLocaleString()}건 · ${elapsedSec}s`
        );
      }

      if (pagesDoneSinceSave >= CHECKPOINT_EVERY_PAGES) {
        pagesDoneSinceSave = 0;
        fs.writeFileSync(
          PARTIAL_PATH,
          JSON.stringify({
            insttCodeFilter,
            totalCount,
            completedPages: Array.from(completedPages),
            rows,
          })
        );
      }
    }
  }

  await Promise.all(
    Array.from({ length: Math.min(CONCURRENCY, pendingPages.length || 1) }, () =>
      worker()
    )
  );

  const output = {
    meta: {
      source: "tn_pubr_public_scrty_lmp_api",
      totalCount,
      validRowCount: rows.length,
      insttCodeFilter: insttCodeFilter || null,
      syncedAt: new Date().toISOString(),
    },
    rows,
  };

  fs.writeFileSync(OUTPUT_PATH, JSON.stringify(output));
  if (fs.existsSync(PARTIAL_PATH)) fs.unlinkSync(PARTIAL_PATH);

  const sizeMB = (fs.statSync(OUTPUT_PATH).size / 1024 / 1024).toFixed(2);
  console.log(
    `[sync:streetlights] 완료! 저장: ${OUTPUT_PATH} (${sizeMB} MB, 유효 행 ${rows.length.toLocaleString()}건)`
  );
}

main().catch((err) => {
  console.error("[sync:streetlights] 오류:", err);
  process.exit(1);
});
