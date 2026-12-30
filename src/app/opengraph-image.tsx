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
    const match = css.match(
      /src:\s*url\(([^)]+)\)\s*format\(['"](?:truetype|opentype|woff)['"]\)/
    );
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
  const subtitleLine1 = "공공데이터 기반 반경 500m 안전 점수";
  const subtitleLine2 = "방범 시설 · 4대 범죄 비교 · 야간 안전 경로 분석";
  const badges = ["반경 500m 안전 점수", "동네 비교", "야간 안전 경로"];
  const domainText = "dongnae-safety-map.vercel.app";
  const cardMetrics = [
    { label: "CCTV 밀도", pct: "84%", color: "#059669" },
    { label: "보안등 커버리지", pct: "76%", color: "#2563EB" },
    { label: "야간 안심 경로", pct: "91%", color: "#0284C7" },
  ];

  const allText = `${titleText}${subtitleLine1}${subtitleLine2}${badges.join("")}${domainText}안전점수78양호${cardMetrics
    .map((m) => m.label)
    .join("")}반경500m`;

  const fontData = await loadKoreanFont(allText);

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          background:
            "linear-gradient(135deg, #F8FAFC 0%, #EFF6FF 60%, #DBEAFE 100%)",
          fontFamily: fontData ? '"Noto Sans KR"' : "sans-serif",
          borderTop: "8px solid #2563EB",
          padding: "56px 64px",
        }}
      >
        {/* 좌우 2단 분할 컨테이너 */}
        <div
          style={{
            flex: 1,
            display: "flex",
            flexDirection: "row",
            justifyContent: "space-between",
            alignItems: "center",
            gap: 40,
          }}
        >
          {/* 좌측 영역 (브랜드 + 핵심 메시지) */}
          <div
            style={{
              width: "56%",
              display: "flex",
              flexDirection: "column",
              justifyContent: "space-between",
              height: "100%",
              paddingTop: 18,
              paddingBottom: 8,
            }}
          >
            <div style={{ display: "flex", flexDirection: "column", gap: 26 }}>
              {/* 로고 + 타이틀 */}
              <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
                <div
                  style={{
                    width: 56,
                    height: 56,
                    borderRadius: 16,
                    background: "#2563EB",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    boxShadow: "0 8px 20px rgba(37, 99, 235, 0.25)",
                  }}
                >
                  <svg
                    width="32"
                    height="32"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="#FFFFFF"
                    strokeWidth="2.4"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
                    <path d="m9 12 2 2 4-4" />
                  </svg>
                </div>
                <div
                  style={{
                    fontSize: 56,
                    fontWeight: 700,
                    color: "#0F172A",
                    letterSpacing: -1.5,
                    lineHeight: 1.1,
                  }}
                >
                  {titleText}
                </div>
              </div>

              {/* 서브 타이틀 2줄 */}
              <div
                style={{
                  display: "flex",
                  flexDirection: "column",
                  gap: 8,
                  fontSize: 24,
                  color: "#475569",
                  lineHeight: 1.45,
                }}
              >
                <span>{subtitleLine1}</span>
                <span>{subtitleLine2}</span>
              </div>

              {/* 3개 기능 뱃지 */}
              <div
                style={{
                  display: "flex",
                  flexWrap: "wrap",
                  gap: 12,
                  marginTop: 10,
                }}
              >
                {badges.map((label) => (
                  <div
                    key={label}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      padding: "10px 20px",
                      borderRadius: 999,
                      background: "#FFFFFF",
                      border: "1.5px solid #BFDBFE",
                      color: "#1D4ED8",
                      fontSize: 19,
                      fontWeight: 700,
                      boxShadow: "0 4px 10px rgba(15, 23, 42, 0.04)",
                    }}
                  >
                    {label}
                  </div>
                ))}
              </div>
            </div>

            {/* 하단 도메인 */}
            <div
              style={{
                display: "flex",
                fontSize: 18,
                color: "#64748B",
                letterSpacing: 0.2,
              }}
            >
              {domainText}
            </div>
          </div>

          {/* 우측 영역 (미니 대시보드 미리보기 카드) */}
          <div
            style={{
              width: "42%",
              display: "flex",
              flexDirection: "column",
              justifyContent: "space-between",
              background: "#FFFFFF",
              borderRadius: 28,
              border: "1px solid #E2E8F0",
              boxShadow: "0 20px 40px rgba(15, 23, 42, 0.08)",
              padding: 32,
              gap: 24,
            }}
          >
            {/* 카드 상단: 미니 500m 레이더 그래픽 + 샘플 점수 배지 */}
            <div
              style={{
                display: "flex",
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 20,
              }}
            >
              {/* 미니 반경 500m 레이더/지도 SVG */}
              <div
                style={{
                  width: 176,
                  height: 176,
                  borderRadius: 22,
                  background: "#F0F7FF",
                  border: "1px solid #DBEAFE",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <svg width="160" height="160" viewBox="0 0 160 160" fill="none">
                  {/* 은은한 지도 격자선 */}
                  <line x1="20" y1="54" x2="140" y2="54" stroke="#DBEAFE" strokeWidth="1.5" />
                  <line x1="20" y1="106" x2="140" y2="106" stroke="#DBEAFE" strokeWidth="1.5" />
                  <line x1="54" y1="20" x2="54" y2="140" stroke="#DBEAFE" strokeWidth="1.5" />
                  <line x1="106" y1="20" x2="106" y2="140" stroke="#DBEAFE" strokeWidth="1.5" />

                  {/* 반경 500m 점선 원 */}
                  <circle
                    cx="80"
                    cy="80"
                    r="60"
                    fill="#2563EB"
                    fillOpacity="0.07"
                    stroke="#2563EB"
                    strokeWidth="2"
                    strokeDasharray="6 5"
                  />
                  <circle
                    cx="80"
                    cy="80"
                    r="34"
                    fill="#2563EB"
                    fillOpacity="0.08"
                    stroke="#60A5FA"
                    strokeWidth="1.5"
                    strokeDasharray="4 4"
                  />

                  {/* 방범 시설 컬러 점 (CCTV / 보안등 / 비상벨) */}
                  <circle cx="52" cy="52" r="7" fill="#059669" stroke="#FFFFFF" strokeWidth="2.5" />
                  <circle cx="114" cy="58" r="6.5" fill="#F59E0B" stroke="#FFFFFF" strokeWidth="2.5" />
                  <circle cx="48" cy="108" r="6.5" fill="#7C3AED" stroke="#FFFFFF" strokeWidth="2.5" />
                  <circle cx="112" cy="108" r="7" fill="#059669" stroke="#FFFFFF" strokeWidth="2.5" />
                  <circle cx="80" cy="30" r="5.5" fill="#F59E0B" stroke="#FFFFFF" strokeWidth="2" />

                  {/* 중앙 위치 핀 */}
                  <circle cx="80" cy="80" r="14" fill="#2563EB" fillOpacity="0.18" />
                  <circle cx="80" cy="80" r="8" fill="#2563EB" stroke="#FFFFFF" strokeWidth="3" />
                </svg>
              </div>

              {/* 우측 샘플 점수 */}
              <div
                style={{
                  flex: 1,
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "flex-start",
                  gap: 8,
                }}
              >
                <span
                  style={{
                    fontSize: 18,
                    color: "#64748B",
                    fontWeight: 700,
                  }}
                >
                  안전 점수
                </span>
                <div
                  style={{
                    display: "flex",
                    alignItems: "baseline",
                    gap: 4,
                  }}
                >
                  <span
                    style={{
                      fontSize: 54,
                      fontWeight: 700,
                      color: "#0F172A",
                      lineHeight: 1,
                    }}
                  >
                    78
                  </span>
                  <span
                    style={{
                      fontSize: 24,
                      fontWeight: 700,
                      color: "#475569",
                    }}
                  >
                    점
                  </span>
                </div>
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    padding: "6px 14px",
                    borderRadius: 999,
                    background: "#ECFDF5",
                    border: "1px solid #A7F3D0",
                    color: "#059669",
                    fontSize: 18,
                    fontWeight: 700,
                    marginTop: 2,
                  }}
                >
                  양호
                </div>
              </div>
            </div>

            {/* 구분선 */}
            <div
              style={{
                width: "100%",
                height: 1,
                background: "#E2E8F0",
                display: "flex",
              }}
            />

            {/* 카드 하단: 3개 핵심 지표 프로그레스 바 */}
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                gap: 16,
              }}
            >
              {cardMetrics.map((m) => (
                <div
                  key={m.label}
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    gap: 7,
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                    }}
                  >
                    <span
                      style={{
                        fontSize: 17,
                        fontWeight: 700,
                        color: "#334155",
                      }}
                    >
                      {m.label}
                    </span>
                    <span
                      style={{
                        fontSize: 16,
                        fontWeight: 700,
                        color: m.color,
                      }}
                    >
                      {m.pct}
                    </span>
                  </div>
                  <div
                    style={{
                      width: "100%",
                      height: 10,
                      borderRadius: 999,
                      background: "#E2E8F0",
                      display: "flex",
                      overflow: "hidden",
                    }}
                  >
                    <div
                      style={{
                        width: m.pct,
                        height: "100%",
                        borderRadius: 999,
                        background: m.color,
                        display: "flex",
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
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
