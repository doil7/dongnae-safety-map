import { ImageResponse } from "next/og";

export const alt = "동네 안전 지도 | CCTV·보안등·범죄주의구간 기반 안전 점수";
export const size = {
  width: 1200,
  height: 630,
};
export const contentType = "image/png";

async function loadKoreanFont(text: string): Promise<ArrayBuffer | null> {
  try {
    const cssUrl = `https://fonts.googleapis.com/css2?family=Noto+Sans+KR:wght@700&text=${encodeURIComponent(text)}`;
    const cssRes = await fetch(cssUrl, {
      signal: AbortSignal.timeout(5000),
      headers: {
        // Satori는 woff2 대신 ttf/woff 포맷을 요구하므로 구형 UA 사용
        "User-Agent": "Mozilla/5.0 (compatible; MSIE 10.0; Windows NT 6.1)",
      },
    });
    if (!cssRes.ok) return null;
    const css = await cssRes.text();
    const match = css.match(/src:\s*url\(([^)]+)\)\s*format\(['"](?:truetype|opentype|woff)['"]\)/);
    if (!match?.[1]) return null;
    const fontRes = await fetch(match[1], {
      signal: AbortSignal.timeout(5000),
    });
    if (!fontRes.ok) return null;
    return await fontRes.arrayBuffer();
  } catch {
    return null;
  }
}

export default async function OpenGraphImage() {
  const titleText = "동네 안전 지도";
  const subtitleText =
    "공공데이터 기반 반경 500m 안전 점수 · 방범 시설 · 범죄주의구간 분석";
  const badges = ["반경 500m 안전 점수", "동네 비교", "야간 안전 경로"];
  const allText = `${titleText}${subtitleText}${badges.join("")}`;

  const fontData = await loadKoreanFont(allText);

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          background: "#FFFFFF",
          padding: "72px 84px",
          fontFamily: fontData ? '"Noto Sans KR"' : "sans-serif",
          borderTop: "14px solid #2563EB",
        }}
      >
        <div style={{ display: "flex", flexDirection: "column", gap: 28 }}>
          {/* 브랜드 로고 + 방패 아이콘 */}
          <div style={{ display: "flex", alignItems: "center", gap: 20 }}>
            <div
              style={{
                width: 72,
                height: 72,
                borderRadius: 18,
                background: "#2563EB",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <svg
                width="42"
                height="42"
                viewBox="0 0 24 24"
                fill="none"
                stroke="#FFFFFF"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
                <path d="m9 12 2 2 4-4" />
              </svg>
            </div>
            <div
              style={{
                fontSize: 64,
                fontWeight: 700,
                color: "#111827",
                letterSpacing: -1.5,
              }}
            >
              {titleText}
            </div>
          </div>

          <div
            style={{
              fontSize: 30,
              color: "#4B5563",
              lineHeight: 1.4,
            }}
          >
            {subtitleText}
          </div>
        </div>

        {/* 키워드 뱃지 3개 */}
        <div style={{ display: "flex", gap: 16 }}>
          {badges.map((label) => (
            <div
              key={label}
              style={{
                display: "flex",
                alignItems: "center",
                padding: "14px 26px",
                borderRadius: 999,
                background: "#EFF6FF",
                border: "1.5px solid #BFDBFE",
                color: "#1D4ED8",
                fontSize: 24,
                fontWeight: 700,
              }}
            >
              {label}
            </div>
          ))}
        </div>
      </div>
    ),
    {
      ...size,
      ...(fontData
        ? {
            fonts: [
              {
                name: "Noto Sans KR",
                data: fontData,
                style: "normal",
                weight: 700,
              },
            ],
          }
        : {}),
    }
  );
}
