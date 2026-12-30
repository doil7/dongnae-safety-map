import { formatRadiusLabel } from "@/lib/safety/scoring";
import type {
  BlindSpotAnalysis,
  CrimeSubtypeKey,
  RiskLevel,
  SafetyGrade,
  SafetyScoreResponse,
} from "@/types/safety";

export type Lang = "ko" | "en" | "ja" | "zh";

export const LANG_STORAGE_KEY = "safety_lang";

export const SUPPORTED_LANGS: Array<{
  code: Lang;
  shortLabel: string;
  label: string;
}> = [
  { code: "ko", shortLabel: "KO", label: "한국어" },
  { code: "en", shortLabel: "EN", label: "English" },
  { code: "ja", shortLabel: "JA", label: "日本語" },
  { code: "zh", shortLabel: "ZH", label: "中文" },
];

export interface I18nDict {
  appName: string;
  tabs: {
    scoreDesktop: string;
    scoreMobile: string;
    compareDesktop: string;
    compareMobile: string;
    routeDesktop: string;
    routeMobile: string;
  };
  modes: {
    default: string;
    child: string;
  };
  search: {
    placeholder: string;
    button: string;
    noResults: string;
    myLocation: string;
    locating: string;
    recentHint: string;
    kakaoBadge: string;
  };
  baseMaps: {
    base: string;
    gray: string;
    midnight: string;
    satellite: string;
    osm: string;
    mobilePrefix: string;
    clickMapHint: (radius: string) => string;
  };
  regionStats: {
    title: string;
    loading: string;
    empty: string;
    per10kLabel: string;
    vsMedian: (ratio: number) => string;
    totalPop: (total: string, pop: string) => string;
    totalOnly: string;
    unitCase: string;
    unitPer10k: string;
    sexOffenderLink: string;
    sourceNote: string;
    categories: Record<string, string>;
  };
  presets: Record<string, string>;
  grades: Record<SafetyGrade, string>;
  riskLevels: Record<RiskLevel, string>;
  crimeTypes: Record<CrimeSubtypeKey, string>;
  panel: {
    radiusAnalysis: (radius: string, childMode: boolean) => string;
    defaultLocationName: string;
    save: string;
    saved: string;
    favoriteLimit: string;
    radiusLabel: string;
    detail: string;
    full: string;
    collapse: string;
    loadErrorTitle: string;
    retry: string;
    analyzing: (radius: string) => string;
    highAccuracyWarning: (meters: number) => string;
    hazardSection: (radius: string) => string;
    facilitySection: (radius: string) => string;
    crimeHazardTitle: (label: string) => string;
    floodHazardTitle: string;
    cctv: string;
    bell: string;
    streetLight: string;
    unloaded: string;
    formulaToggle: string;
    coverage: (ratio: number) => string;
    blindSpotOkDesc: string;
    blindSpotLabel: (level: BlindSpotAnalysis["level"]) => string;
    points: (n: string) => string;
    bonus: (n: string) => string;
    avgGrade: (g: number) => string;
  };
  share: {
    copySummary: string;
    copyLink: string;
    saveCard: string;
    copied: string;
    previewTitle: string;
    downloadPng: string;
    copyImage: string;
    watermark: string;
    footer: string;
  };
  legend: {
    button: string;
    title: string;
    colorLayers: string;
    facilityMarkers: string;
    safePlacesTitle: string;
    police: string;
    convenience: string;
    auxTitle: string;
    capHint: string;
  };
  intro: {
    title: string;
    safeMapTitle: string;
    safeMapDesc: string;
    compareTitle: string;
    compareDesc: string;
    routeTitle: string;
    routeDesc: string;
    note: string;
    hideDay: string;
    hideWeek: string;
    close: string;
  };
  compare: {
    radiusLabel: string;
    crimeTypeLabel: string;
    copyLink: string;
    copiedLink: string;
    saveCard: string;
    favorites: string;
    quickCompare2: string;
    fourCrimeTitle: string;
    fourCrimeDesc: string;
    fourCrimeLoad: string;
    fourCrimeClose: string;
    retryShort: string;
    currentMapLoc: string;
    myLocation: string;
    searchPlaceholder: string;
    searchBtn: string;
    noResults: string;
    emptyHint: (radius: string) => string;
    kakaoBadge: string;
  };
  route: {
    title: string;
    originPlaceholder: string;
    destPlaceholder: string;
    originBadge: string;
    destBadge: string;
    myLocationStart: string;
    pickOrigin: string;
    pickDest: string;
    search: string;
    close: string;
  };
}

export const DICT: Record<Lang, I18nDict> = {
  ko: {
    appName: "동네 안전 지도",
    tabs: {
      scoreDesktop: "안전 지도",
      scoreMobile: "지도",
      compareDesktop: "동네 비교",
      compareMobile: "비교",
      routeDesktop: "야간 안전 경로",
      routeMobile: "경로",
    },
    modes: { default: "기본·밤길", child: "아이·학부모" },
    search: {
      placeholder: "동네, 지하철역, 주소 검색 (예: 강남역, 홍대입구, 신림동)",
      button: "검색",
      noResults: "검색 결과가 없습니다. 다른 역 이름이나 지도로 직접 클릭해 보세요.",
      myLocation: "내 위치",
      locating: "위치 찾는 중",
      recentHint: "검색한 지역이 최근 7개까지 표시됩니다",
      kakaoBadge: "카카오",
    },
    baseMaps: {
      base: "일반",
      gray: "회색",
      midnight: "야간",
      satellite: "위성",
      osm: "OSM",
      mobilePrefix: "지도",
      clickMapHint: (r) => `지도를 클릭해 반경 ${r} 분석`,
    },
    regionStats: {
      title: "관할 시·군·구 연간 범죄 통계",
      loading: "통계 불러오는 중...",
      empty: "해당 지역의 시·군·구 통계 항목을 찾지 못했습니다.",
      per10kLabel: "인구 1만 명당",
      vsMedian: (ratio) => `전국 중앙값의 ${ratio}배`,
      totalPop: (total, pop) => `총 ${total}건 · 인구 ${pop}명`,
      totalOnly: "전체 발생 건수",
      unitCase: "건",
      unitPer10k: "건/만명",
      sexOffenderLink: "성범죄자 알림e 공식 조회",
      sourceNote:
        "출처: 경찰청(2025)·행안부(2025.12) · 생활안전지도(공공누리 4유형) · 도로교통공단 · 주간 유동인구가 많은 도심은 거주인구 대비 높게 나타날 수 있습니다.",
      categories: {
        강력범죄: "강력범죄",
        절도범죄: "절도범죄",
        폭력범죄: "폭력범죄",
        지능범죄: "지능범죄",
        교통범죄: "교통범죄",
      },
    },
    presets: {
      강남역: "강남역",
      홍대입구역: "홍대입구역",
      신림역: "신림역",
      건대입구역: "건대입구역",
      부천대학교: "부천대학교",
    },
    grades: { 안전: "안전", 양호: "양호", 주의: "주의", 위험: "위험" },
    riskLevels: {
      없음: "없음",
      낮음: "낮음",
      보통: "보통",
      높음: "높음",
      "매우 높음": "매우 높음",
    },
    crimeTypes: {
      all: "전체",
      violence: "폭력",
      theft: "절도",
      sexual: "성폭력",
      robbery: "강도",
    },
    panel: {
      radiusAnalysis: (r, child) =>
        child ? `아이·학부모 안전 분석 · 반경 ${r}` : `반경 ${r} 안전 분석`,
      defaultLocationName: "지도 선택 위치",
      save: "저장",
      saved: "저장됨",
      favoriteLimit: "관심 동네는 최대 5개까지 저장할 수 있습니다.",
      radiusLabel: "분석 반경",
      detail: "상세",
      full: "전체",
      collapse: "접기",
      loadErrorTitle: "안전 분석을 불러오지 못했습니다",
      retry: "다시 시도",
      analyzing: (r) => `반경 ${r} 분석 중...`,
      highAccuracyWarning: (m) =>
        `현재 위치 오차가 약 ${m}m로 큽니다 (실내/Wi-Fi 환경). 지도에서 직접 찍어 보정하세요.`,
      hazardSection: (r) => `위험 요소 · 반경 ${r}`,
      facilitySection: (r) => `방범 시설 · 반경 ${r}`,
      crimeHazardTitle: (l) => `범죄주의 (${l})`,
      floodHazardTitle: "침수흔적",
      cctv: "CCTV",
      bell: "비상벨",
      streetLight: "보안등",
      unloaded: "데이터 미적재",
      formulaToggle: "점수 산출 방식 보기",
      coverage: (ratio) => `커버리지 ${ratio}%`,
      blindSpotOkDesc: "위험 면적 대비 방범 시설 밀도가 균형 있게 유지되고 있습니다.",
      blindSpotLabel: (lv) =>
        lv === "critical"
          ? "사각지대 경고 (높음)"
          : lv === "caution"
            ? "사각지대 경고 (주의)"
            : "방범 커버리지 양호",
      points: (n) => `${n}점`,
      bonus: (n) => `+${n}점`,
      avgGrade: (g) => `평균 ${g}등급`,
    },
    share: {
      copySummary: "요약 복사",
      copyLink: "링크 복사",
      saveCard: "카드 저장",
      copied: "복사됨",
      previewTitle: "공유용 리포트 카드 미리보기",
      downloadPng: "PNG 다운로드",
      copyImage: "이미지 복사",
      watermark: "동네 안전 지도 · dongnae-safety-map.vercel.app",
      footer: "공공데이터 기반 참고 지표 · 행정안전부 생활안전지도 · 공공데이터포털",
    },
    legend: {
      button: "범례 · 레이어",
      title: "지도 레이어 · 범례",
      colorLayers: "색상 레이어",
      facilityMarkers: "방범 시설 마커",
      safePlacesTitle: "안심 거점 (참고 · 점수 미반영)",
      police: "지구대·파출소",
      convenience: "편의점",
      auxTitle: "보조 레이어 · 치안사고통계",
      capHint: "대량 구역(1~2km)은 지도 성능을 위해 종류별 최대 250개까지 표시",
    },
    intro: {
      title: "동네 안전 지도, 이렇게 활용해 보세요",
      safeMapTitle: "안전 지도",
      safeMapDesc: "동네 검색이나 '내 위치'로 반경 500m 안전 점수·CCTV·보안등 확인",
      compareTitle: "동네 비교",
      compareDesc: "이사 예정지나 자주 가는 두 동네의 안전 인프라·4대 범죄 유형 비교",
      routeTitle: "야간 경로",
      routeDesc: "밤길 이동 시 가로등과 CCTV가 많은 구간 위주로 경로 확인",
      note: "모든 분석 결과는 공공데이터 기반 참고용 정보입니다.",
      hideDay: "오늘 하루 안 보기",
      hideWeek: "1주일 안 보기",
      close: "닫기",
    },
    compare: {
      radiusLabel: "분석 반경",
      crimeTypeLabel: "범죄 유형",
      copyLink: "비교 링크 복사",
      copiedLink: "비교 링크 복사됨",
      saveCard: "비교 카드 PNG 저장",
      favorites: "관심 동네",
      quickCompare2: "저장된 2곳 바로 비교",
      fourCrimeTitle: "4대 범죄 유형 (폭력 · 절도 · 성폭력 · 강도) 한눈에 비교",
      fourCrimeDesc: "도착한 항목부터 즉시 표시되며, 지연·실패한 항목만 따로 재시도할 수 있습니다.",
      fourCrimeLoad: "4대 범죄 유형 비교 불러오기",
      fourCrimeClose: "접기",
      retryShort: "실패 · 재시도",
      currentMapLoc: "현재 지도 위치",
      myLocation: "내 위치",
      searchPlaceholder: "예: 강남역, 신림동, 구월동",
      searchBtn: "검색",
      noResults: "검색 결과가 없습니다.",
      emptyHint: (r) =>
        `비교할 동네 A와 동네 B를 모두 선택하면 반경 ${r} 기준 대시보드가 표시됩니다.`,
      kakaoBadge: "카카오",
    },
    route: {
      title: "야간 안전 경로",
      originPlaceholder: "출발지 검색",
      destPlaceholder: "도착지 검색",
      originBadge: "출발",
      destBadge: "도착",
      myLocationStart: "내 위치 출발",
      pickOrigin: "지도에서 출발",
      pickDest: "지도에서 도착",
      search: "검색",
      close: "닫기",
    },
  },
  en: {
    appName: "Safety Map",
    tabs: {
      scoreDesktop: "Safety Map",
      scoreMobile: "Map",
      compareDesktop: "Compare",
      compareMobile: "Compare",
      routeDesktop: "Night Route",
      routeMobile: "Route",
    },
    modes: { default: "Standard", child: "Kids & Family" },
    search: {
      placeholder: "Search area, station, address (e.g. Gangnam)",
      button: "Search",
      noResults: "No results found. Try another keyword or tap the map.",
      myLocation: "My Location",
      locating: "Locating...",
      recentHint: "Up to 7 recent searches appear here",
      kakaoBadge: "Kakao",
    },
    baseMaps: {
      base: "Standard",
      gray: "Gray",
      midnight: "Dark",
      satellite: "Satellite",
      osm: "OSM",
      mobilePrefix: "Map",
      clickMapHint: (r) => `Tap map to analyze ${r} radius`,
    },
    regionStats: {
      title: "District Annual Crime Stats",
      loading: "Loading stats...",
      empty: "No district statistics found for this area.",
      per10kLabel: "Per 10k residents",
      vsMedian: (ratio) => `${ratio}× national median`,
      totalPop: (total, pop) => `Total ${total} · Pop ${pop}`,
      totalOnly: "Total incidents",
      unitCase: "cases",
      unitPer10k: "/10k",
      sexOffenderLink: "Official Sex Offender Registry",
      sourceNote:
        "Source: KNPA (2025) · MOIS (2025.12) · SafeMap · KoROAD. Daytime commercial hubs may appear higher per resident.",
      categories: {
        강력범죄: "Violent",
        절도범죄: "Theft",
        폭력범죄: "Assault",
        지능범죄: "Fraud/White-collar",
        교통범죄: "Traffic",
      },
    },
    presets: {
      강남역: "Gangnam Stn",
      홍대입구역: "Hongdae Stn",
      신림역: "Sillim Stn",
      건대입구역: "Konkuk Stn",
      부천대학교: "Bucheon Univ.",
    },
    grades: { 안전: "Safe", 양호: "Good", 주의: "Caution", 위험: "High Risk" },
    riskLevels: {
      없음: "None",
      낮음: "Low",
      보통: "Moderate",
      높음: "High",
      "매우 높음": "Very High",
    },
    crimeTypes: {
      all: "All",
      violence: "Violence",
      theft: "Theft",
      sexual: "Sexual",
      robbery: "Robbery",
    },
    panel: {
      radiusAnalysis: (r, child) =>
        child ? `Kids & Family · ${r} radius` : `${r} radius analysis`,
      defaultLocationName: "Selected Location",
      save: "Save",
      saved: "Saved",
      favoriteLimit: "You can save up to 5 favorite places.",
      radiusLabel: "Radius",
      detail: "Details",
      full: "Full",
      collapse: "Hide",
      loadErrorTitle: "Failed to load safety report",
      retry: "Retry",
      analyzing: (r) => `Analyzing ${r} radius...`,
      highAccuracyWarning: (m) =>
        `Location accuracy is low (±${m}m). Tap the map to adjust.`,
      hazardSection: (r) => `Risk Factors · ${r}`,
      facilitySection: (r) => `Safety Assets · ${r}`,
      crimeHazardTitle: (l) => `Crime (${l})`,
      floodHazardTitle: "Flood Zone",
      cctv: "CCTV",
      bell: "Alarm Bell",
      streetLight: "Lights",
      unloaded: "No data",
      formulaToggle: "How score is calculated",
      coverage: (ratio) => `Coverage ${ratio}%`,
      blindSpotOkDesc: "Safety assets are well balanced against local risk area.",
      blindSpotLabel: (lv) =>
        lv === "critical"
          ? "Blind-spot Alert (High)"
          : lv === "caution"
            ? "Blind-spot Alert (Caution)"
            : "Coverage Good",
      points: (n) => `${n} pts`,
      bonus: (n) => `+${n} pts`,
      avgGrade: (g) => `Avg. Grade ${g}`,
    },
    share: {
      copySummary: "Summary",
      copyLink: "Copy Link",
      saveCard: "Save Card",
      copied: "Copied",
      previewTitle: "Shareable Report Card",
      downloadPng: "Download PNG",
      copyImage: "Copy Image",
      watermark: "Safety Map · dongnae-safety-map.vercel.app",
      footer: "Public-data reference · MOIS SafeMap · data.go.kr",
    },
    legend: {
      button: "Layers",
      title: "Map Layers & Legend",
      colorLayers: "Heat Layers",
      facilityMarkers: "Facility Pins",
      safePlacesTitle: "Safe Spots (Ref · Not scored)",
      police: "Police",
      convenience: "Conv. Store",
      auxTitle: "Aux · Crime Stats",
      capHint: "Up to 250 pins per category in large areas (1–2km)",
    },
    intro: {
      title: "How to use Neighborhood Safety Map",
      safeMapTitle: "Safety Map",
      safeMapDesc: "Check 500m safety score, CCTV, and streetlights via search or GPS",
      compareTitle: "Compare",
      compareDesc: "Compare safety assets and 4 crime types across two neighborhoods",
      routeTitle: "Night Route",
      routeDesc: "Find walking routes prioritizing lit streets and CCTV coverage",
      note: "All results are reference metrics based on public open data.",
      hideDay: "Hide today",
      hideWeek: "Hide 7 days",
      close: "Close",
    },
    compare: {
      radiusLabel: "Radius",
      crimeTypeLabel: "Crime Type",
      copyLink: "Copy Link",
      copiedLink: "Link Copied",
      saveCard: "Save PNG Card",
      favorites: "Favorites",
      quickCompare2: "Compare Saved 2",
      fourCrimeTitle: "Compare 4 Crime Types (Violence · Theft · Sexual · Robbery)",
      fourCrimeDesc: "Results appear as they arrive; failed items can be retried individually.",
      fourCrimeLoad: "Load 4 Crime Types",
      fourCrimeClose: "Collapse",
      retryShort: "Failed · Retry",
      currentMapLoc: "Current Map",
      myLocation: "My Location",
      searchPlaceholder: "e.g. Gangnam, Myeongdong",
      searchBtn: "Search",
      noResults: "No results found.",
      emptyHint: (r) =>
        `Select both Area A and Area B to view the ${r} radius comparison.`,
      kakaoBadge: "Kakao",
    },
    route: {
      title: "Night Safe Route",
      originPlaceholder: "Search origin",
      destPlaceholder: "Search destination",
      originBadge: "Start",
      destBadge: "End",
      myLocationStart: "From My Location",
      pickOrigin: "Pick Start",
      pickDest: "Pick End",
      search: "Search",
      close: "Close",
    },
  },
  ja: {
    appName: "地域安全マップ",
    tabs: {
      scoreDesktop: "安全地図",
      scoreMobile: "地図",
      compareDesktop: "地域比較",
      compareMobile: "比較",
      routeDesktop: "夜間ルート",
      routeMobile: "経路",
    },
    modes: { default: "基本・夜道", child: "子ども・保護者" },
    search: {
      placeholder: "地域・駅名・住所を検索（例：江南駅）",
      button: "検索",
      noResults: "検索結果がありません。地図を直接タップしてください。",
      myLocation: "現在地",
      locating: "取得中...",
      recentHint: "最近の検索が最大7件表示されます",
      kakaoBadge: "Kakao",
    },
    baseMaps: {
      base: "標準",
      gray: "グレー",
      midnight: "夜間",
      satellite: "衛星",
      osm: "OSM",
      mobilePrefix: "地図",
      clickMapHint: (r) => `地図をクリックして半径${r}を分析`,
    },
    regionStats: {
      title: "管轄自治体の年間犯罪統計",
      loading: "統計を読み込み中...",
      empty: "該当地域の統計が見つかりませんでした。",
      per10kLabel: "人口1万人あたり",
      vsMedian: (ratio) => `全国中央値の${ratio}倍`,
      totalPop: (total, pop) => `合計 ${total}件・人口 ${pop}人`,
      totalOnly: "総発生件数",
      unitCase: "件",
      unitPer10k: "件/万人",
      sexOffenderLink: "性犯罪者通知e（公式）",
      sourceNote:
        "出典: 警察庁(2025)・行安部(2025.12)・生活安全地図・道路交通公団。昼間人口の多い都心部は高めに出る場合があります。",
      categories: {
        강력범죄: "凶悪犯罪",
        절도범죄: "窃盗犯罪",
        폭력범죄: "暴力犯罪",
        지능범죄: "知能犯罪",
        교통범죄: "交通犯罪",
      },
    },
    presets: {
      강남역: "江南駅",
      홍대입구역: "弘大入口駅",
      신림역: "新林駅",
      건대입구역: "建大入口駅",
      부천대학교: "富川大学",
    },
    grades: { 안전: "安全", 양호: "良好", 주의: "注意", 위험: "危険" },
    riskLevels: {
      없음: "なし",
      낮음: "低い",
      보통: "普通",
      높음: "高い",
      "매우 높음": "非常に高い",
    },
    crimeTypes: {
      all: "全体",
      violence: "暴力",
      theft: "窃盗",
      sexual: "性犯罪",
      robbery: "強盗",
    },
    panel: {
      radiusAnalysis: (r, child) =>
        child ? `子ども安全分析・半径${r}` : `半径${r} 安全分析`,
      defaultLocationName: "選択地点",
      save: "保存",
      saved: "保存済",
      favoriteLimit: "お気に入りは最大5件まで保存できます。",
      radiusLabel: "分析半径",
      detail: "詳細",
      full: "全画面",
      collapse: "閉じる",
      loadErrorTitle: "分析データの取得に失敗しました",
      retry: "再試行",
      analyzing: (r) => `半径${r}を分析中...`,
      highAccuracyWarning: (m) =>
        `現在地の誤差が大きいです（約${m}m）。地図をタップして調整してください。`,
      hazardSection: (r) => `リスク要因・半径${r}`,
      facilitySection: (r) => `防犯設備・半径${r}`,
      crimeHazardTitle: (l) => `犯罪注意 (${l})`,
      floodHazardTitle: "浸水履歴",
      cctv: "CCTV",
      bell: "非常ベル",
      streetLight: "保安灯",
      unloaded: "データなし",
      formulaToggle: "スコア算出方法",
      coverage: (ratio) => `カバー率 ${ratio}%`,
      blindSpotOkDesc: "リスク面積に対し防犯設備がバランスよく配置されています。",
      blindSpotLabel: (lv) =>
        lv === "critical"
          ? "死角警告 (高)"
          : lv === "caution"
            ? "死角警告 (注意)"
            : "カバー率良好",
      points: (n) => `${n}点`,
      bonus: (n) => `+${n}点`,
      avgGrade: (g) => `平均 ${g}等級`,
    },
    share: {
      copySummary: "要約コピー",
      copyLink: "リンクコピー",
      saveCard: "カード保存",
      copied: "コピー済",
      previewTitle: "共有レポートカード",
      downloadPng: "PNG保存",
      copyImage: "画像コピー",
      watermark: "地域安全マップ · dongnae-safety-map.vercel.app",
      footer: "公共データに基づく参考情報 · 生活安全地図 · data.go.kr",
    },
    legend: {
      button: "凡例・レイヤー",
      title: "地図レイヤー・凡例",
      colorLayers: "カラーレイヤー",
      facilityMarkers: "防犯設備ピン",
      safePlacesTitle: "安心拠点（参考・非反映）",
      police: "交番・警察署",
      convenience: "コンビニ",
      auxTitle: "補助・治安統計",
      capHint: "広域(1〜2km)は種類ごとに最大250件表示",
    },
    intro: {
      title: "地域安全マップの使い方",
      safeMapTitle: "安全地図",
      safeMapDesc: "検索や現在地で半径500mの安全スコア・CCTV・保安灯を確認",
      compareTitle: "地域比較",
      compareDesc: "2つの地域の防犯設備や4大犯罪タイプを比較",
      routeTitle: "夜間ルート",
      routeDesc: "街灯やCCTVが多い区間を優先した徒歩ルートを確認",
      note: "すべての分析結果は公共データに基づく参考情報です。",
      hideDay: "今日は表示しない",
      hideWeek: "1週間表示しない",
      close: "閉じる",
    },
    compare: {
      radiusLabel: "分析半径",
      crimeTypeLabel: "犯罪タイプ",
      copyLink: "比較リンク",
      copiedLink: "コピー済",
      saveCard: "PNGカード保存",
      favorites: "お気に入り",
      quickCompare2: "保存2件を比較",
      fourCrimeTitle: "4大犯罪タイプ（暴力・窃盗・性犯罪・強盗）比較",
      fourCrimeDesc: "取得できた項目から順に表示し、失敗項目のみ再試行できます。",
      fourCrimeLoad: "4大犯罪を比較する",
      fourCrimeClose: "閉じる",
      retryShort: "失敗・再試行",
      currentMapLoc: "現在の地図位置",
      myLocation: "現在地",
      searchPlaceholder: "例：江南駅、明洞",
      searchBtn: "検索",
      noResults: "検索結果がありません。",
      emptyHint: (r) =>
        `比較する地域Aと地域Bを選択すると、半径${r}の比較ダッシュボードが表示されます。`,
      kakaoBadge: "Kakao",
    },
    route: {
      title: "夜間安全ルート",
      originPlaceholder: "出発地を検索",
      destPlaceholder: "目的地を検索",
      originBadge: "出発",
      destBadge: "到着",
      myLocationStart: "現在地から出発",
      pickOrigin: "地図で出発地",
      pickDest: "地図で目的地",
      search: "検索",
      close: "閉じる",
    },
  },
  zh: {
    appName: "社区安全地图",
    tabs: {
      scoreDesktop: "安全地图",
      scoreMobile: "地图",
      compareDesktop: "区域对比",
      compareMobile: "对比",
      routeDesktop: "夜间路线",
      routeMobile: "路线",
    },
    modes: { default: "常规・夜路", child: "儿童・家长" },
    search: {
      placeholder: "搜索社区、地铁站、地址（例：江南站）",
      button: "搜索",
      noResults: "未找到结果，请更换关键词或直接点击地图。",
      myLocation: "我的位置",
      locating: "定位中...",
      recentHint: "最多显示最近7条搜索记录",
      kakaoBadge: "Kakao",
    },
    baseMaps: {
      base: "标准",
      gray: "灰阶",
      midnight: "夜间",
      satellite: "卫星",
      osm: "OSM",
      mobilePrefix: "地图",
      clickMapHint: (r) => `点击地图分析半径${r}`,
    },
    regionStats: {
      title: "辖区年度犯罪统计",
      loading: "正在加载统计...",
      empty: "未找到该地区的统计数据。",
      per10kLabel: "每1万居民",
      vsMedian: (ratio) => `全国中位数的${ratio}倍`,
      totalPop: (total, pop) => `共 ${total}起 · 人口 ${pop}`,
      totalOnly: "总发案数",
      unitCase: "起",
      unitPer10k: "起/万人",
      sexOffenderLink: "性犯罪者官方查询",
      sourceNote:
        "来源：警察厅(2025)・行政安全部(2025.12)・生活安全地图・道路交通公团。昼间人流密集的商业区可能相对偏高。",
      categories: {
        강력범죄: "恶性犯罪",
        절도범죄: "盗窃犯罪",
        폭력범죄: "暴力犯罪",
        지능범죄: "智能犯罪",
        교통범죄: "交通犯罪",
      },
    },
    presets: {
      강남역: "江南站",
      홍대입구역: "弘大入口站",
      신림역: "新林站",
      건대입구역: "建大入口站",
      부천대학교: "富川大学",
    },
    grades: { 안전: "安全", 양호: "良好", 주의: "注意", 위험: "危险" },
    riskLevels: {
      없음: "无",
      낮음: "低",
      보통: "中等",
      높음: "高",
      "매우 높음": "极高",
    },
    crimeTypes: {
      all: "全部",
      violence: "暴力",
      theft: "盗窃",
      sexual: "性犯罪",
      robbery: "抢劫",
    },
    panel: {
      radiusAnalysis: (r, child) =>
        child ? `儿童安全分析・半径${r}` : `半径${r} 安全分析`,
      defaultLocationName: "所选位置",
      save: "收藏",
      saved: "已收藏",
      favoriteLimit: "最多可收藏5个地点。",
      radiusLabel: "分析半径",
      detail: "详情",
      full: "展开",
      collapse: "收起",
      loadErrorTitle: "无法加载安全分析",
      retry: "重试",
      analyzing: (r) => `正在分析半径${r}...`,
      highAccuracyWarning: (m) =>
        `定位误差较大（约${m}m），请直接点击地图调整位置。`,
      hazardSection: (r) => `风险因素・半径${r}`,
      facilitySection: (r) => `安防设施・半径${r}`,
      crimeHazardTitle: (l) => `犯罪关注 (${l})`,
      floodHazardTitle: "内涝记录",
      cctv: "监控",
      bell: "报警器",
      streetLight: "路灯",
      unloaded: "暂无数据",
      formulaToggle: "查看评分方式",
      coverage: (ratio) => `覆盖率 ${ratio}%`,
      blindSpotOkDesc: "风险区域与安防设施密度保持均衡。",
      blindSpotLabel: (lv) =>
        lv === "critical"
          ? "盲区警告 (高)"
          : lv === "caution"
            ? "盲区警告 (注意)"
            : "安防覆盖良好",
      points: (n) => `${n}分`,
      bonus: (n) => `+${n}分`,
      avgGrade: (g) => `平均 ${g}级`,
    },
    share: {
      copySummary: "复制摘要",
      copyLink: "复制链接",
      saveCard: "保存卡片",
      copied: "已复制",
      previewTitle: "分享报告卡片预览",
      downloadPng: "下载PNG",
      copyImage: "复制图片",
      watermark: "社区安全地图 · dongnae-safety-map.vercel.app",
      footer: "基于公共数据的参考指标 · 生活安全地图 · data.go.kr",
    },
    legend: {
      button: "图例・图层",
      title: "地图图层・图例",
      colorLayers: "热力图层",
      facilityMarkers: "安防标记",
      safePlacesTitle: "安心点位（参考・不计分）",
      police: "派出所・警署",
      convenience: "便利店",
      auxTitle: "辅助・治安统计",
      capHint: "大范围(1–2km)每类最多显示250个点位",
    },
    intro: {
      title: "社区安全地图使用指南",
      safeMapTitle: "安全地图",
      safeMapDesc: "通过搜索或定位查看半径500m安全评分、监控及路灯分布",
      compareTitle: "区域对比",
      compareDesc: "对比两个区域的安防设施与4大犯罪类型",
      routeTitle: "夜间路线",
      routeDesc: "优先推荐路灯与监控密集的夜间步行路线",
      note: "所有分析结果均为基于公共数据的参考信息。",
      hideDay: "今日不再提示",
      hideWeek: "7天内不再提示",
      close: "关闭",
    },
    compare: {
      radiusLabel: "分析半径",
      crimeTypeLabel: "犯罪类型",
      copyLink: "复制对比链接",
      copiedLink: "已复制",
      saveCard: "保存PNG卡片",
      favorites: "收藏地点",
      quickCompare2: "对比已收藏2地",
      fourCrimeTitle: "4大犯罪类型（暴力・盗窃・性犯罪・抢劫）对比",
      fourCrimeDesc: "按响应到达顺序实时显示，失败项可单独重试。",
      fourCrimeLoad: "加载4大犯罪对比",
      fourCrimeClose: "收起",
      retryShort: "失败・重试",
      currentMapLoc: "当前地图位置",
      myLocation: "我的位置",
      searchPlaceholder: "例：江南站、明洞",
      searchBtn: "搜索",
      noResults: "未找到结果。",
      emptyHint: (r) =>
        `请选择区域A和区域B以查看半径${r}的对比看板。`,
      kakaoBadge: "Kakao",
    },
    route: {
      title: "夜间安全路线",
      originPlaceholder: "搜索起点",
      destPlaceholder: "搜索终点",
      originBadge: "起点",
      destBadge: "终点",
      myLocationStart: "从我的位置出发",
      pickOrigin: "地图选起点",
      pickDest: "地图选终点",
      search: "搜索",
      close: "关闭",
    },
  },
};

export function detectBrowserLang(): Lang {
  if (typeof navigator === "undefined") return "ko";
  const raw = (navigator.language || "").toLowerCase();
  if (raw.startsWith("en")) return "en";
  if (raw.startsWith("ja")) return "ja";
  if (raw.startsWith("zh")) return "zh";
  return "ko";
}

/**
 * 수치 기반 동적 요약 문장 생성 (서버 한국어 문자열 대신 현재 언어 템플릿으로 조합)
 */
export function buildLocalizedSummary(
  report: SafetyScoreResponse,
  crimeType: CrimeSubtypeKey,
  lang: Lang
): string {
  const t = DICT[lang];
  const r = formatRadiusLabel(report.radiusMeters);
  const crimeLabel = t.crimeTypes[crimeType] ?? t.crimeTypes.all;
  const gradeLabel = t.grades[report.grade];
  const pct = report.wmsRisk?.crime.areaPercent ?? 0;
  const floodPct = report.wmsRisk?.flood.areaPercent ?? 0;
  const riskLv = report.wmsRisk
    ? t.riskLevels[report.wmsRisk.crime.level]
    : t.riskLevels["없음"];

  if (lang === "ko") return report.summary;

  if (lang === "en") {
    return `${r} crime (${crimeLabel}) area ${pct.toFixed(1)}% (${riskLv})${floodPct > 0 ? ` · flood ${floodPct.toFixed(1)}%` : ""}. CCTV ${report.counts.cctv}, Alarm ${report.counts.emergencyBell}, Lights ${report.counts.streetLight} — ${gradeLabel} (${report.score}).`;
  }
  if (lang === "ja") {
    return `半径${r}の犯罪注意(${crimeLabel}) ${pct.toFixed(1)}%(${riskLv})${floodPct > 0 ? `・浸水 ${floodPct.toFixed(1)}%` : ""}。CCTV ${report.counts.cctv}台・ベル ${report.counts.emergencyBell}個・保安灯 ${report.counts.streetLight}基 — ${gradeLabel}(${report.score}点)。`;
  }
  return `半径${r}内犯罪关注(${crimeLabel}) ${pct.toFixed(1)}%(${riskLv})${floodPct > 0 ? `・内涝 ${floodPct.toFixed(1)}%` : ""}。监控 ${report.counts.cctv}・报警器 ${report.counts.emergencyBell}・路灯 ${report.counts.streetLight} — ${gradeLabel}(${report.score}分)。`;
}

export function buildLocalizedBlindSpotReasons(
  report: SafetyScoreResponse,
  crimeType: CrimeSubtypeKey,
  lang: Lang
): string[] {
  if (lang === "ko") return report.blindSpot.reasons;
  const t = DICT[lang];
  const out: string[] = [];
  const pct = report.wmsRisk?.crime.areaPercent ?? 0;
  const floodPct = report.wmsRisk?.flood.areaPercent ?? 0;
  const cl = t.crimeTypes[crimeType] ?? t.crimeTypes.all;

  if (
    report.wmsRisk &&
    (report.wmsRisk.crime.level === "높음" ||
      report.wmsRisk.crime.level === "매우 높음" ||
      report.wmsRisk.crime.level === "보통") &&
    report.blindSpot.coverageRatio < 85
  ) {
    if (lang === "en") {
      out.push(`Crime (${cl}) area ${pct.toFixed(1)}% needs extra attention relative to facility density.`);
    } else if (lang === "ja") {
      out.push(`犯罪注意(${cl})面積 ${pct.toFixed(1)}% に対し防犯設備がやや不足しています。`);
    } else {
      out.push(`犯罪关注(${cl})面积 ${pct.toFixed(1)}%，相对安防设施密度偏低。`);
    }
  }
  if (floodPct > 0 && report.wmsRisk && report.wmsRisk.flood.level !== "없음" && report.wmsRisk.flood.level !== "낮음") {
    if (lang === "en") out.push(`Past flood area ratio is ${floodPct.toFixed(1)}%.`);
    else if (lang === "ja") out.push(`過去の浸水履歴比率は ${floodPct.toFixed(1)}% です。`);
    else out.push(`历史内涝面积比例为 ${floodPct.toFixed(1)}%。`);
  }
  return out;
}
