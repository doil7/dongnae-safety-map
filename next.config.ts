import type { NextConfig } from "next";

const LARGE_DATA_EXCLUDES = [
  "./data/CCTV정보.csv",
  "./data/안전비상벨위치정보.csv",
  "./data/전국보안등정보표준데이터.csv",
  "./data/streetlights-api.json",
  "./release-assets/**/*",
];

const nextConfig: NextConfig = {
  // React 19 + Leaflet 개발 모드 이중 마운트 충돌 방지 (react-leaflet v5 안정화용)
  reactStrictMode: false,
  // Vercel Serverless Function 번들에 작은 CSV 3개는 명시 포함하고 대용량 원본/릴리즈 파일은 제외
  outputFileTracingIncludes: {
    "/*": [
      "./data/전국어린이보호구역표준데이터.csv",
      "./data/202501_202512_주민등록인구및세대현황_월간.csv",
      "./data/경찰청_범죄 발생 지역별 통계_20251231.csv",
    ],
  },
  outputFileTracingExcludes: {
    "/*": LARGE_DATA_EXCLUDES,
    "next-server": LARGE_DATA_EXCLUDES,
  },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=(self)",
          },
        ],
      },
    ];
  },
};

export default nextConfig;
