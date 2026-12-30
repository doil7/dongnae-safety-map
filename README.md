# 동네 안전 지도

행정안전부 생활안전지도와 공공데이터포털 데이터를 기반으로 반경 500m(100m~2km 조절 가능) 동네 안전 점수, 두 동네 비교, 야간 안전 경로를 제공하는 웹 애플리케이션입니다.

- **배포 URL:** https://dongnae-safety-map.vercel.app
- **디자인 시스템:** [DESIGN.md](./DESIGN.md) (Apple HIG + Material Design 3 기반 화이트 + 코발트 `#2563EB`)

---

## 주요 기능

1. **안전 지도 (`기본·밤길` / `아이·학부모` 모드)**
   - 반경 `100m ~ 2km` 조절 및 밀도(`개/km²`) 기반 방범 시설(CCTV·안전비상벨·보안등) 가점 계산
   - 생활안전지도 WMS(`IF_0087_WMS` 범죄주의구간, `IF_0092_WMS` 침수흔적도, `IF_0081_WMS` 어린이대상범죄주의구간, `IF_0080_WMS` 여성밤길, `IF_0075_WMS` 등 치안사고통계 보조 레이어) 실시간 오버레이 및 내접원 픽셀 면적 분석
   - `아이·학부모` 모드에서 보행어린이·스쿨존 사고다발지역 및 전국 어린이보호구역(14,613곳) 표시
   - 관할 시·군·구 연간 범죄 통계(인구 1만 명당 환산 및 전국 중앙값 대비 배수) 참고 카드
   - 안심 거점 참고 레이어(지구대·파출소, 편의점 `CS2`, lazy fetch)
   - 관심 동네 즐겨찾기(`localStorage`, 최대 5개) 및 최근 검색/인기 지역 퀵 프리셋

2. **동네 비교 (A vs B)**
   - 두 동네의 총점·등급·미니 지도 나란히 비교
   - 순수 SVG 5축 안전 밸런스 레이더 차트 및 핵심 격차 TOP 3 요약
   - 중앙 VS 양방향 막대 비교(모바일 왼쪽 정렬 통일) 및 4대 범죄 유형(폭력·절도·성폭력·강도) 비교

3. **야간 안전 경로**
   - FOSSGIS OSRM 도보 라우터(실패 시 Valhalla 자동 폴백)로 최대 3개 후보 경로 탐색
   - 약 45m 구간별 범죄주의·여성밤길·보안등·CCTV·비상벨 커버리지를 분석해 추천 안전 경로 vs 최단 경로 비교
   - 출발/도착 검색, 지도 클릭 지정, 연속 사각지대 경고 배지 병합 표시

4. **4개 국어 지원 (`KO` / `EN` / `JA` / `ZH` 간체)**
   - URL 경로 변경 없이 클라이언트 사전(`src/lib/i18n.ts`, `src/lib/i18nExtra.ts`)으로 전환해 기존 공유 링크 유지
   - 비한글 외국어 검색어는 OpenStreetMap Nominatim을 우선 조회하고 실패 시 카카오 로컬 API로 폴백

5. **공유 · 리포트 카드 · PWA**
   - HTML5 Canvas 2D 기반 공유용 리포트 카드(1080×1350 PNG) 생성 및 다운로드/이미지 복사
   - 공용 `ShareModal` (시스템 공유 `navigator.share`, 링크 복사, X·카카오톡·Threads·Instagram·요약+링크 복사)
   - `manifest.ts`, 동적 파비콘/앱 아이콘(`icon.tsx`, `apple-icon.tsx`), OG 이미지(`opengraph-image.tsx`), Vercel Analytics

---

## 기술 스택 및 배포 아키텍처

- **Frontend:** Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS v4, Leaflet / react-leaflet
- **Server / API:** Next.js Route Handlers, `pngjs` (WMS 픽셀 분석), `zlib` (경량 `.json.gz` 해제)
- **배포:** Vercel Hobby (`icn1` 서울 리전 고정, `vercel.json`)
- **대용량 데이터 전략:**
  - 소용량 CSV 3개(`전국어린이보호구역표준데이터.csv`, `202501_202512_주민등록인구및세대현황_월간.csv`, `경찰청_범죄 발생 지역별 통계_20251231.csv`)는 저장소 `data/`에 포함
  - 대용량 원본 3개(CCTV·비상벨·보안등)는 `scripts/build-release-assets.mjs`로 경량 `.json.gz`(총 약 18.3MB) 변환 후 GitHub Releases에서 single-flight + `/tmp` 캐시로 로드

---

## 핵심 트러블슈팅 & UX 개선 기록

- **공공 API 속도 및 부하 대응:**
  - `vercel.json`에 서울 리전(`icn1`) 고정
  - 정상 `200` 응답에만 CDN 캐시 헤더(`public, s-maxage=3600, stale-while-revalidate=86400`) 적용
  - 비교 탭 4대 범죄 유형 8개 요청에 동시성 제한(`CONCURRENCY = 2`) 큐, 12초 타임아웃, 600ms 대기 후 자동 1회 재시도 적용
  - 인메모리 LRU 캐시에 최대 엔트리 상한을 두어 장시간 실행 시 메모리 누수 방지
- **모바일 웹앱 UX 최적화:**
  - 고정 높이(`h-[calc(100dvh-56px)]`) 기반 **3단계 스냅 바텀시트(`collapsed` / `half` / `full`)** 및 손잡이 영역 Pointer 드래그
  - `transform`이 걸린 바텀시트 내부에 `fixed` 모달이 갇히는 문제를 `createPortal(..., document.body)` + 터치/포인터 이벤트 버블링 차단으로 해결
  - `env(safe-area-inset-bottom)` 반영 및 44px 터치 타깃 보강
  - PC 첫 진입 시 IP 기반 고오차(`accuracy > 3000m`) 자동 위치 응답을 차단해 엉뚱한 지역 이동 방지
  - 상단 로고 클릭 시 `resetTick` 카운터를 통해 지도 위치·줌을 즉시 초기화하고 1.5초 토스트 표시
- **다국어 및 외국어 검색:**
  - SSR 하이드레이션 오류 없이 초기값 `ko` 후 `useEffect`에서 `localStorage`/`navigator.language` 반영
  - 비한글 검색어(`Myeongdong` 등)에서 카카오가 부정확한 결과를 반환하는 문제를 Nominatim 우선 조회로 해결

---

## 로컬 실행 방법

### 1. 의존성 설치
```bash
npm install
```

### 2. 환경변수 설정 (`.env.local`)
`.env.example`을 복사해 `.env.local`을 만들고 아래 키를 입력하세요. (실제 키 값은 커밋하지 않습니다.)

```env
SAFEMAP_API_KEY=          # 행정안전부 생활안전지도 OpenAPI
KAKAO_REST_API_KEY=       # 카카오 로컬 검색 / 역지오코딩 REST API
VWORLD_API_KEY=           # 국토교통부 브이월드 배경지도 WMTS
DATA_GO_KR_API_KEY=       # 공공데이터포털 (보안등 · 어린이 사고다발 API)

# 선택
SAFE182_ESNTL_ID=         # 경찰청 SAFE182 아동안전지킴이집
SAFE182_AUTH_KEY=
REMOTE_DATA_BASE_URL=     # GitHub Releases 경량 데이터 기본 URL (Vercel 배포용)
DATA_DIR=                 # 로컬 data/ 경로 오버라이드
```

### 3. 개발 서버 실행
```bash
npm run dev
```

---

## 데이터 출처 및 유의사항

- **출처:** 행정안전부 생활안전지도(공공누리 4유형), 공공데이터포털(CCTV·안전비상벨·보안등·어린이보호구역), 경찰청(범죄 발생 지역별 통계), 행정안전부(주민등록인구), 도로교통공단(보행어린이·스쿨존 사고다발지역)
- **유의사항:** 모든 분석 점수와 경로는 공공데이터 기반의 **참고용 지표**이며, 실제 통행 시 현장 조도와 보행 환경을 반드시 확인하시기 바랍니다.
