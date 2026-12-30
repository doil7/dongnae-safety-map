# DESIGN.md — 동네 안전 지도 디자인 시스템

> 기준: **Apple Human Interface Guidelines (HIG)** + **Google Material Design 3 (M3)**  
> 스택: **Next.js 15 App Router · Tailwind CSS v4**  
> 톤: **화이트 실서비스 유틸리티 + 코발트 블루(`#2563EB`) 단일 포인트**

---

## 1. 원칙
1. **90% 무채색 원칙**: 배경·패널·구분선은 화이트와 슬레이트 계열로 절제하고, 브랜드 컬러(`#2563EB`)는 핵심 액션·활성 상태에만 제한적으로 사용한다.
2. **안전 영역 및 터치 타깃 (Apple HIG)**:
   - 모바일 하단 고정 UI(바텀시트, 모달, 플로팅 컨트롤)는 `env(safe-area-inset-bottom)` 여백을 반영한다.
   - 주요 인터랙티브 버튼·칩은 **최소 36px~44px 터치 높이**를 확보해 오터치를 줄인다.
3. **명확한 레이어와 Elevation (Material Design 3)**:
   - 기본 콘텐츠 패널은 그림자 대신 `1px` 헤어라인(`border-slate-200/80`)으로 구분한다.
   - 지도 위에 뜨는 플로팅 컨트롤에만 얕은 그림자(`shadow-[0_2px_8px_rgba(15,23,42,0.08)]`)를 적용한다.
4. **숫자 가독성**: 모든 점수·거리·시간·개수·비율(%)에는 `tabular-nums`를 사용한다.

---

## 2. 컬러 토큰

| 토큰 역할 | 값 / Tailwind | 용도 |
| --- | --- | --- |
| Primary | `#2563EB` (`bg-[#2563EB]`, `text-[#2563EB]`) | 활성 탭 밑줄, 반경 칩, 핵심 CTA(`카드 저장`, `닫기`), 로고 심볼 |
| Primary Hover | `#1D4ED8` (`hover:bg-blue-700`) | Primary 버튼 호버 |
| Child Mode Accent | `#0F766E` (`bg-[#0F766E]`) | `아이·학부모` 모드 활성 토글 |
| Surface | `#FFFFFF` (`bg-white`) | 헤더, 사이드바, 모달, 카드 |
| Surface Subtle | `#F9FAFB` (`bg-[#F9FAFB]`) | 보조 면, 비활성 칩, 요약 블록 |
| Border Hairline | `rgba(226,232,240,0.85)` (`border-slate-200/80`) | 섹션·카드 구분선 |
| Text Primary | `#111827` (`text-[#111827]`) | 제목, 본문 핵심 수치 |
| Text Secondary | `#4B5563` (`text-[#4B5563]`) | 설명, 보조 라벨 |
| Text Muted | `#6B7280` (`text-[#6B7280]`) | 메타 정보, 주석, 출처 |

### 안전 등급 4단계 (의미색 제한 사용)
| 등급 | 텍스트 / 채움 | 틴트 배경 | 배지 |
| --- | --- | --- | --- |
| 안전 (80+) | `#059669` | `bg-emerald-50/50` | `bg-emerald-100/80 text-emerald-700` |
| 양호 (65~79) | `#059669` | `bg-slate-50` | `bg-slate-200/80 text-slate-700` |
| 주의 (45~64) | `#D97706` | `bg-amber-50/60` | `bg-amber-100/80 text-amber-800` |
| 위험 (~44) | `#DC2626` | `bg-rose-50/60` | `bg-rose-100/80 text-rose-700` |

---

## 3. 간격 · 둥글기 · 타이포그래피

- **간격 단위**: 4px / 8px 배수 (`gap-1`, `gap-2`, `gap-3`, `gap-4`, `p-4`, `px-5 py-4`).
- **둥글기(Radius)**:
  - 카드 / 섹션: `rounded-xl` (12px) ~ `rounded-2xl` (16px)
  - 버튼: `rounded-lg` (8px) ~ `rounded-xl` (12px)
  - 칩 / 배지 / 플로팅 토글: `rounded-full`
  - 모달: `rounded-2xl` (16px)
- **글자 위계**:
  - 총점 대형 수치: `32px~36px` Bold `tabular-nums`
  - 패널 지역명 / 모달 제목: `18px` Bold
  - 섹션 제목: `12px~14px` Bold
  - 본문 / 요약: `12px~13px` Regular/Medium (`break-keep`)
  - 메타 / 뱃지 / 주석: `10px~11px` Medium

---

## 4. z-index 계층

| 계층 | z-index | 대상 |
| --- | --- | --- |
| 지도 기본 | `z-0` | Leaflet `MapContainer`, 타일 |
| 지도 오버레이 | `z-[320]~z-[350]` | WMS 위험도 레이어 전용 Pane |
| 플로팅 UI | `z-[400]` | 검색바, 모드 토글, 배경지도 바, `범례 · 레이어` 버튼 |
| 바텀시트 | `z-[500]` | 모바일 3단계 드래그 바텀시트 |
| 팝오버 / 드롭다운 | `z-[600]` | 범례 팝오버, 헤더 언어 선택 드롭다운 |
| 전체화면 시트 | `z-[1200]` | 모바일 길찾기 전체화면 검색 오버레이 |
| 최상위 모달 | `z-[2000]` | 첫 진입 안내 팝업, 공유 카드 미리보기 |

---

## 5. 반응형 브레이크포인트

- **모바일 (`< 1024px`, `lg` 미만)**: 360px~430px 기준 1열 + 하단 고정 3단계 바텀시트(`collapsed` / `half` / `full`). 헤더 탭·언어 버튼은 `whitespace-nowrap`으로 한 줄 유지.
- **데스크톱 (`>= 1024px`, `lg` 이상)**: `lg:grid-cols-[1fr_390px] xl:grid-cols-[1fr_410px]` 2단 분할.
