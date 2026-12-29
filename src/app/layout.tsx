import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "동네 안전 지도 | 생활안전지도 기반 사각지대 분석",
  description:
    "행정안전부 생활안전지도 데이터를 기반으로 반경 내 위험 요소와 방범 시설을 분석해 안전 점수와 사각지대를 알려주는 웹앱입니다.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  interactiveWidget: "resizes-content",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ko">
      <head>
        <link
          rel="stylesheet"
          as="style"
          crossOrigin="anonymous"
          href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css"
        />
      </head>
      <body className="min-h-screen bg-white text-[#111827] antialiased">
        {children}
      </body>
    </html>
  );
}
