import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "동네 안전 지도",
    short_name: "동네안전지도",
    description:
      "우리 동네와 이사 예정지의 반경 500m 안전 점수, 4대 범죄 유형 비교, 야간 안전 경로를 공공데이터로 한눈에 확인하세요.",
    start_url: "/",
    display: "standalone",
    background_color: "#ffffff",
    theme_color: "#2563EB",
    icons: [
      {
        src: "/icon",
        sizes: "32x32",
        type: "image/png",
      },
      {
        src: "/apple-icon",
        sizes: "180x180",
        type: "image/png",
      },
    ],
  };
}
