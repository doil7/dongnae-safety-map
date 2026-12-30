import type { Lang } from "@/lib/i18n";

/**
 * 4개 국어 보조 문구 사전 (MetricBreakdown 툴팁, SafetyScorePanel 아이·학부모 지표,
 * NightRouteView 전체, NeighborhoodCompareView 문장 템플릿)
 */
export interface ExtraDict {
  metric: {
    crimeTipBasis: string;
    crimeTipBody: (r: string, label: string, pct: string, avg: number, pen: string) => string;
    crimeTipSource: string;
    floodTipTitle: string;
    floodTipBody: (pct: string, pen: string) => string;
    cctvTip: string;
    bellTip: string;
    lightTip: string;
    formulaBody: (base: number, bonus: string, pen: string) => string;
  };
  child: {
    title: string;
    bonusPenalty: (b: number, p: number) => string;
    pedestrian: (year: string | null) => string;
    schoolzone: (year: string | null) => string;
    shelters: string;
    schoolZonesRef: string;
    placesUnit: (n: number) => string;
    casesUnit: (n: number) => string;
    unlinked: string;
    unloaded: string;
    keyMissing: string;
    breakdownLine: (kid: string, gen: string, acc: number) => string;
  };
  route: {
    guideToggle: string;
    legendSafe: string;
    legendCaution: string;
    legendDanger: string;
    guideBody: string;
    guideNote: string;
    swapAria: string;
    myLocStart: string;
    pickOrigin: string;
    pickDest: string;
    pickHintOrigin: string;
    pickHintDest: string;
    wmsCrime: (on: boolean) => string;
    wmsWomen: (on: boolean) => string;
    wmsFacilities: (on: boolean) => string;
    detourWarn: string;
    loading: string;
    compareBanner: (min: number, diff: number, darkRed: number) => string;
    recommended: string;
    shortest: string;
    alternative: string;
    scoreBadge: (score: number, grade: string) => string;
    minUnit: (m: number) => string;
    darkSpots: (n: number) => string;
    coverageLine: (light: number, cctv: number, bell: number) => string;
    copyLink: string;
    copiedLink: string;
    emptyHint: string;
    footerNote: string;
  };
  compare: {
    analyzing: string;
    tieBanner: (score: number) => string;
    winBanner: (winner: string, loser: string, diff: number) => string;
    leadBadge: (diff: number) => string;
    radarTitle: string;
    radarDesc: string;
    topGapsTitle: string;
    topGapsDesc: string;
    topGapsEmpty: string;
    analyzingSlot: string;
    previewTitle: string;
    downloadPng: string;
  };
}

export const SHARE_LABEL: Record<Lang, string> = {
  ko: "공유",
  en: "Share",
  ja: "共有",
  zh: "分享",
};

export const IOS_COPY: Record<
  Lang,
  {
    longPressSaveHint: string;
    geoInApp: string;
    geoIosSafari: string;
    geoDefault: string;
  }
> = {
  ko: {
    longPressSaveHint:
      "저장이 안 될 때는 이미지를 길게 눌러 사진 앱에 저장해 주세요.",
    geoInApp:
      "인앱 브라우저에서는 위치 권한이 제한될 수 있어요. 우측 상단 ⋯ → 외부 브라우저(Safari/Chrome)로 열거나 동네를 검색해 주세요.",
    geoIosSafari:
      "아이폰 설정 → 개인정보 보호 및 보안 → 위치 서비스 → Safari에서 위치 권한을 허용해 주세요.",
    geoDefault: "브라우저 주소창 설정에서 위치 권한을 허용해 주세요.",
  },
  en: {
    longPressSaveHint:
      "If download does not start, long-press the image to save it to Photos.",
    geoInApp:
      "Location permission may be restricted in this in-app browser. Open in Safari/Chrome or search an area manually.",
    geoIosSafari:
      "Please allow location access in iPhone Settings → Privacy & Security → Location Services → Safari.",
    geoDefault: "Please allow location permission in your browser settings.",
  },
  ja: {
    longPressSaveHint:
      "保存できない場合は、画像を長押しして写真アプリに保存してください。",
    geoInApp:
      "アプリ内ブラウザでは位置情報が制限される場合があります。Safari/Chromeで開くか、地域を検索してください。",
    geoIosSafari:
      "iPhoneの設定 → プライバシーとセキュリティ → 位置情報サービス → Safari で許可してください。",
    geoDefault: "ブラウザのアドレスバー設定から位置情報を許可してください。",
  },
  zh: {
    longPressSaveHint: "若无法直接下载，请长按图片保存到相册。",
    geoInApp:
      "应用内浏览器可能限制定位权限。请在 Safari/Chrome 中打开，或手动搜索区域。",
    geoIosSafari:
      "请在 iPhone 设置 → 隐私与安全性 → 定位服务 → Safari 中允许定位权限。",
    geoDefault: "请在浏览器地址栏设置中允许定位权限。",
  },
};

const KNOWN_PLACE_MAP: Record<string, Record<Lang, string>> = {
  강남역: { ko: "강남역", en: "Gangnam Stn", ja: "江南駅", zh: "江南站" },
  홍대입구역: { ko: "홍대입구역", en: "Hongdae Stn", ja: "弘大入口駅", zh: "弘大入口站" },
  신림역: { ko: "신림역", en: "Sillim Stn", ja: "新林駅", zh: "新林站" },
  건대입구역: { ko: "건대입구역", en: "Konkuk Stn", ja: "建大入口駅", zh: "建大入口站" },
  부천대학교: { ko: "부천대학교", en: "Bucheon Univ.", ja: "富川大学", zh: "富川大学" },
  주안역: { ko: "주안역", en: "Juan Stn", ja: "朱安駅", zh: "朱安站" },
  주안3동: { ko: "주안3동", en: "Juan 3-dong", ja: "朱安3洞", zh: "朱安3洞" },
  역삼역: { ko: "역삼역", en: "Yeoksam Stn", ja: "駅三駅", zh: "驿三站" },
  "부천역(북부)": { ko: "부천역(북부)", en: "Bucheon Stn (N)", ja: "富川駅(北口)", zh: "富川站(北)" },
  "지도 선택 위치": { ko: "지도 선택 위치", en: "Selected Location", ja: "選択地点", zh: "所选位置" },
};

const MY_LOC_PREFIX: Record<Lang, string> = {
  ko: "내 위치",
  en: "My Location",
  ja: "現在地",
  zh: "我的位置",
};

export function localizePlaceName(raw: string | undefined, lang: Lang): string {
  if (!raw) return KNOWN_PLACE_MAP["지도 선택 위치"][lang];
  const trimmed = raw.trim();
  if (trimmed === "내 위치") return MY_LOC_PREFIX[lang];
  if (trimmed.startsWith("내 위치 · ")) {
    const rest = trimmed.slice("내 위치 · ".length).trim();
    return `${MY_LOC_PREFIX[lang]} · ${KNOWN_PLACE_MAP[rest]?.[lang] ?? rest}`;
  }
  return KNOWN_PLACE_MAP[trimmed]?.[lang] ?? trimmed;
}

export const EXTRA_DICT: Record<Lang, ExtraDict> = {
  ko: {
    metric: {
      crimeTipBasis: "산출 근거:",
      crimeTipBody: (r, l, pct, avg, pen) =>
        `반경 ${r} 내 범죄주의구간(${l}) 면적 ${pct}, 평균 ${avg}등급 기준으로 ${pen} 감점했습니다.`,
      crimeTipSource:
        "경찰청 최근 1년 도로 단위 밀도 분석 (1~10등급, 높을수록 주의 · 개별 사건 주소 아님)",
      floodTipTitle: "침수흔적:",
      floodTipBody: (pct, pen) =>
        `과거 침수 이력 구역의 반경 내 면적 비율(${pct}) 및 등급 기준 ${pen} 감점 (최대 -20점)`,
      cctvTip: "전국 격자 밀도 P99(242개/km²) 기준 최대 +14점",
      bellTip: "전국 격자 밀도 P99(141개/km²) 기준 최대 +8점",
      lightTip:
        "도로 폭 12m 미만 골목길 기준(대로변 가로등 미포함 · 원본 좌표 미제공 구간 제외)",
      formulaBody: (base, bonus, pen) =>
        `기준점 ${base}점 + 방범 밀도 가점 +${bonus}점 + 위험 감점 ${pen}점 (0~100점 보정 · 전국 P99 밀도 기준)`,
    },
    child: {
      title: "어린이 안전 지표",
      bonusPenalty: (b, p) => `가점 +${b} · 감점 ${p}`,
      pedestrian: (y) => (y ? `보행어린이 다발 (${y}년)` : "보행어린이 다발"),
      schoolzone: (y) => (y ? `스쿨존 사고다발 (${y}년)` : "스쿨존 사고다발"),
      shelters: "아동안전지킴이집",
      schoolZonesRef: "어린이보호구역 (참고)",
      placesUnit: (n) => `${n}곳`,
      casesUnit: (n) => `${n}건`,
      unlinked: "미연동",
      unloaded: "미적재",
      keyMissing: "SAFE182 키 미설정",
      breakdownLine: (kid, gen, acc) =>
        `어린이범죄 ${kid}점 · 일반범죄 보조(38%) ${gen}점${acc < 0 ? ` · 사고다발 ${acc.toFixed(1)}점` : ""}`,
    },
    route: {
      guideToggle: "일반 길찾기와의 차이 · 선 색상 범례",
      legendSafe: "안전·밝음",
      legendCaution: "주의·보통",
      legendDanger: "야간 사각지대",
      guideBody:
        "일반 길찾기는 최단 거리·시간만 안내하지만, 야간 안전 경로는 도보 후보를 약 45m 구간으로 나누어 밤길 범죄주의·여성밤길 위험도, 골목길 보안등(조도), CCTV·안전비상벨 커버리지를 합산해 어둡고 위험한 사각지대를 덜 지나는 길을 우선 추천합니다.",
      guideNote: "※ 보안등은 도로 폭 12m 미만 골목길 기준(대로변 가로등 미포함)",
      swapAria: "출발·도착 바꾸기",
      myLocStart: "내 위치 출발",
      pickOrigin: "지도에서 출발",
      pickDest: "지도에서 도착",
      pickHintOrigin: "지도를 클릭해 출발지를 지정하세요",
      pickHintDest: "지도를 클릭해 도착지를 지정하세요",
      wmsCrime: (on) => `범죄주의 ${on ? "ON" : "OFF"}`,
      wmsWomen: (on) => `여성밤길 ${on ? "ON" : "OFF"}`,
      wmsFacilities: (on) => `주변 시설 ${on ? "ON" : "OFF"}`,
      detourWarn:
        "철도·역사 단절 등으로 실제보다 돌아갈 수 있습니다 — 출구를 지도에서 직접 찍어 보세요.",
      loading: "보행 후보 경로와 방범 커버리지를 분석 중입니다...",
      compareBanner: (m, d, red) =>
        `최단 경로보다 +${m}분 더 걸리지만 안전 점수 +${d}점${red > 0 ? ` · 사각지대 ${red}구간 감소` : ""}`,
      recommended: "추천 안전 경로",
      shortest: "최단 경로",
      alternative: "대안 경로",
      scoreBadge: (s, g) => `안전 ${s}점 (${g})`,
      minUnit: (m) => `${m}분`,
      darkSpots: (n) => `사각지대 ${n}구간`,
      coverageLine: (l, c, b) => `보안등 ${l}% · CCTV ${c}% · 비상벨 ${b}%`,
      copyLink: "경로 링크 복사",
      copiedLink: "경로 링크 복사됨",
      emptyHint:
        "상단 프리셋을 누르거나 출발지·도착지를 입력해 야간 안전 경로를 비교해 보세요.",
      footerNote:
        "공공 방범·범죄주의 데이터 기반 참고용 경로이며 실제 통행 시 현장 조도와 보행 환경을 확인하세요.",
    },
    compare: {
      analyzing: "두 동네의 안전 데이터를 병렬 분석 중입니다...",
      tieBanner: (s) => `두 동네의 안전 점수가 ${s}점으로 동일합니다.`,
      winBanner: (w, l, d) => `${w} → ${l} 대비 총점 +${d}점 높습니다.`,
      leadBadge: (d) => `총점 +${d}점 우세`,
      radarTitle: "5축 안전 밸런스 비교",
      radarDesc:
        "범죄·침수 안전도와 CCTV·비상벨 밀도, 커버리지를 0~100 스케일로 정규화했습니다.",
      topGapsTitle: "핵심 격차 TOP 3",
      topGapsDesc: "두 동네 사이에서 상대적으로 차이가 가장 크게 벌어지는 지표입니다.",
      topGapsEmpty: "주요 지표가 전반적으로 비슷합니다.",
      analyzingSlot: "분석 중",
      previewTitle: "동네 비교 카드 미리보기",
      downloadPng: "PNG 다운로드",
    },
  },
  en: {
    metric: {
      crimeTipBasis: "Basis:",
      crimeTipBody: (r, l, pct, avg, pen) =>
        `Based on ${pct} crime (${l}) area and avg grade ${avg} within ${r}, penalized ${pen}.`,
      crimeTipSource:
        "KNPA past-year road-level density (grades 1–10; higher = caution; not exact incident addresses)",
      floodTipTitle: "Flood Zone:",
      floodTipBody: (pct, pen) =>
        `Based on historical flood area ratio (${pct}) and grade, penalized ${pen} (max -20)`,
      cctvTip: "Up to +14 pts based on national P99 density (242/km²)",
      bellTip: "Up to +8 pts based on national P99 density (141/km²)",
      lightTip:
        "Alley streetlights on roads <12m wide (main-road lamps and unmapped areas excluded)",
      formulaBody: (base, bonus, pen) =>
        `Base ${base} + Safety bonus +${bonus} + Risk penalty ${pen} (clamped 0–100 · national P99 density)`,
    },
    child: {
      title: "Kids & Family Safety",
      bonusPenalty: (b, p) => `Bonus +${b} · Penalty ${p}`,
      pedestrian: (y) => (y ? `Child Pedestrian Hotspots (${y})` : "Child Pedestrian Hotspots"),
      schoolzone: (y) => (y ? `School-zone Hotspots (${y})` : "School-zone Hotspots"),
      shelters: "Child Safety Shelters",
      schoolZonesRef: "School Zones (Ref)",
      placesUnit: (n) => `${n}`,
      casesUnit: (n) => `${n}`,
      unlinked: "Not linked",
      unloaded: "No data",
      keyMissing: "SAFE182 key not set",
      breakdownLine: (kid, gen, acc) =>
        `Kid crime ${kid} · General(38%) ${gen}${acc < 0 ? ` · Hotspots ${acc.toFixed(1)}` : ""}`,
    },
    route: {
      guideToggle: "Difference vs. standard route · Color legend",
      legendSafe: "Safe & lit",
      legendCaution: "Moderate",
      legendDanger: "Dark spot",
      guideBody:
        "Unlike standard shortest-path routing, Night Safe Route splits walking candidates into ~45m segments and scores crime risk, alley lighting, CCTV, and emergency bells to avoid dark blind spots.",
      guideNote: "※ Streetlights cover residential alleys <12m wide only.",
      swapAria: "Swap origin and destination",
      myLocStart: "From my location",
      pickOrigin: "Pick start",
      pickDest: "Pick end",
      pickHintOrigin: "Tap the map to set the origin",
      pickHintDest: "Tap the map to set the destination",
      wmsCrime: (on) => `Crime ${on ? "ON" : "OFF"}`,
      wmsWomen: (on) => `Night Risk ${on ? "ON" : "OFF"}`,
      wmsFacilities: (on) => `Assets ${on ? "ON" : "OFF"}`,
      detourWarn:
        "Detour may look long near rail/station barriers — tap the exact exit on the map.",
      loading: "Analyzing walking route candidates and coverage...",
      compareBanner: (m, d, red) =>
        `+${m} min longer than shortest, but +${d} pts safer${red > 0 ? ` · ${red} fewer dark spots` : ""}`,
      recommended: "Recommended Safe",
      shortest: "Shortest",
      alternative: "Alternative",
      scoreBadge: (s, g) => `Score ${s} (${g})`,
      minUnit: (m) => `${m} min`,
      darkSpots: (n) => `${n} dark spots`,
      coverageLine: (l, c, b) => `Lights ${l}% · CCTV ${c}% · Bell ${b}%`,
      copyLink: "Copy route link",
      copiedLink: "Route link copied",
      emptyHint:
        "Pick a preset above or enter origin and destination to compare night routes.",
      footerNote:
        "Reference route based on public open data. Always check real-world lighting and street conditions.",
    },
    compare: {
      analyzing: "Analyzing both neighborhoods in parallel...",
      tieBanner: (s) => `Both neighborhoods tie with a safety score of ${s}.`,
      winBanner: (w, l, d) => `${w} scores +${d} pts higher than ${l}.`,
      leadBadge: (d) => `+${d} pts lead`,
      radarTitle: "5-Axis Safety Balance",
      radarDesc:
        "Crime/flood safety, CCTV/bell density, and coverage normalized to 0–100.",
      topGapsTitle: "Top 3 Gaps",
      topGapsDesc: "Metrics with the largest relative difference between A and B.",
      topGapsEmpty: "Major metrics are broadly similar.",
      analyzingSlot: "Loading",
      previewTitle: "Comparison Card Preview",
      downloadPng: "Download PNG",
    },
  },
  ja: {
    metric: {
      crimeTipBasis: "算出根拠:",
      crimeTipBody: (r, l, pct, avg, pen) =>
        `半径${r}内の犯罪注意(${l})面積${pct}・平均${avg}等級に基づき ${pen} 減点しました。`,
      crimeTipSource:
        "警察庁直近1年の道路別密度分析（1〜10等級・高いほど注意・個別住所ではありません）",
      floodTipTitle: "浸水履歴:",
      floodTipBody: (pct, pen) =>
        `過去の浸水履歴面積比率(${pct})と等級に基づき ${pen} 減点（最大-20点）`,
      cctvTip: "全国P99密度(242台/km²)基準で最大+14点",
      bellTip: "全国P99密度(141個/km²)基準で最大+8点",
      lightTip:
        "幅員12m未満の路地保安灯基準（大通りの街灯・座標未提供区間は除外）",
      formulaBody: (base, bonus, pen) =>
        `基準点 ${base}点 + 防犯加点 +${bonus}点 + リスク減点 ${pen}点（0〜100点補正）`,
    },
    child: {
      title: "子ども安全指標",
      bonusPenalty: (b, p) => `加点 +${b}・減点 ${p}`,
      pedestrian: (y) => (y ? `歩行児童多発 (${y}年)` : "歩行児童多発"),
      schoolzone: (y) => (y ? `スクールゾーン事故 (${y}年)` : "スクールゾーン事故"),
      shelters: "子ども安全保護の家",
      schoolZonesRef: "通学保護区域（参考）",
      placesUnit: (n) => `${n}か所`,
      casesUnit: (n) => `${n}件`,
      unlinked: "未連携",
      unloaded: "未読込",
      keyMissing: "SAFE182キー未設定",
      breakdownLine: (kid, gen, acc) =>
        `子ども犯罪 ${kid}点・一般(38%) ${gen}点${acc < 0 ? `・事故多発 ${acc.toFixed(1)}点` : ""}`,
    },
    route: {
      guideToggle: "通常ルートとの違い・線の凡例",
      legendSafe: "安全・明るい",
      legendCaution: "注意・普通",
      legendDanger: "夜間死角",
      guideBody:
        "通常の最短ルート案内とは異なり、徒歩候補を約45mごとに区切り、犯罪注意・夜間リスク・路地保安灯・CCTV・非常ベルのカバー率を合算して死角の少ない道を優先します。",
      guideNote: "※ 保安灯は幅員12m未満の路地基準（大通りの街灯は含まず）",
      swapAria: "出発地と目的地を入れ替え",
      myLocStart: "現在地から出発",
      pickOrigin: "地図で出発地",
      pickDest: "地図で目的地",
      pickHintOrigin: "地図をタップして出発地を指定",
      pickHintDest: "地図をタップして目的地を指定",
      wmsCrime: (on) => `犯罪注意 ${on ? "ON" : "OFF"}`,
      wmsWomen: (on) => `夜間リスク ${on ? "ON" : "OFF"}`,
      wmsFacilities: (on) => `周辺設備 ${on ? "ON" : "OFF"}`,
      detourWarn:
        "線路や駅構内で遠回り表示になる場合があります。出口を地図上で直接指定してください。",
      loading: "徒歩ルート候補と防犯カバー率を分析中...",
      compareBanner: (m, d, red) =>
        `最短より +${m}分長くなりますが安全度 +${d}点${red > 0 ? `・死角 ${red}区間減少` : ""}`,
      recommended: "おすすめ安全",
      shortest: "最短ルート",
      alternative: "代替ルート",
      scoreBadge: (s, g) => `安全 ${s}点 (${g})`,
      minUnit: (m) => `${m}分`,
      darkSpots: (n) => `死角 ${n}区間`,
      coverageLine: (l, c, b) => `保安灯 ${l}%・CCTV ${c}%・ベル ${b}%`,
      copyLink: "ルートリンクコピー",
      copiedLink: "コピー済み",
      emptyHint:
        "プリセットまたは出発地・目的地を入力して夜間ルートを比較してください。",
      footerNote:
        "公共データに基づく参考ルートです。実際の通行時は現地の明るさ等をご確認ください。",
    },
    compare: {
      analyzing: "2つの地域データを並列分析中...",
      tieBanner: (s) => `両地域の安全スコアは ${s}点 で同点です。`,
      winBanner: (w, l, d) => `${w} は ${l} より +${d}点 高い結果です。`,
      leadBadge: (d) => `+${d}点 優勢`,
      radarTitle: "5軸安全バランス比較",
      radarDesc: "犯罪・浸水安全度、CCTV・ベル密度、カバー率を0〜100で正規化。",
      topGapsTitle: "主要ギャップ TOP 3",
      topGapsDesc: "2地域間で差が大きい主要指標です。",
      topGapsEmpty: "主要指標は全体的に近い水準です。",
      analyzingSlot: "分析中",
      previewTitle: "比較カードプレビュー",
      downloadPng: "PNG保存",
    },
  },
  zh: {
    metric: {
      crimeTipBasis: "计算依据:",
      crimeTipBody: (r, l, pct, avg, pen) =>
        `基于半径${r}内犯罪关注(${l})面积${pct}、平均${avg}级，扣分 ${pen}。`,
      crimeTipSource:
        "警察厅近1年道路密度分析（1–10级，越高越需注意，非具体案件地址）",
      floodTipTitle: "内涝记录:",
      floodTipBody: (pct, pen) =>
        `基于历史内涝面积比例(${pct})及等级，扣分 ${pen}（最高-20分）`,
      cctvTip: "按全国P99密度(242/km²)最高+14分",
      bellTip: "按全国P99密度(141/km²)最高+8分",
      lightTip: "宽12m以下小巷路灯基准（不含主干道照明及无坐标区域）",
      formulaBody: (base, bonus, pen) =>
        `基准 ${base}分 + 安防加分 +${bonus}分 + 风险扣分 ${pen}分（0–100修正）`,
    },
    child: {
      title: "儿童安全指标",
      bonusPenalty: (b, p) => `加分 +${b} · 扣分 ${p}`,
      pedestrian: (y) => (y ? `儿童步行事故多发 (${y})` : "儿童步行事故多发"),
      schoolzone: (y) => (y ? `学区事故多发 (${y})` : "学区事故多发"),
      shelters: "儿童安全守护点",
      schoolZonesRef: "儿童保护区（参考）",
      placesUnit: (n) => `${n}处`,
      casesUnit: (n) => `${n}起`,
      unlinked: "未接入",
      unloaded: "无数据",
      keyMissing: "未配置SAFE182密钥",
      breakdownLine: (kid, gen, acc) =>
        `儿童犯罪 ${kid}分 · 常规(38%) ${gen}分${acc < 0 ? ` · 多发点 ${acc.toFixed(1)}分` : ""}`,
    },
    route: {
      guideToggle: "与常规路线的区别 · 颜色图例",
      legendSafe: "安全・明亮",
      legendCaution: "注意・一般",
      legendDanger: "夜间盲区",
      guideBody:
        "与最短路线不同，夜间安全路线按约45m分段评估犯罪关注、夜间风险、小巷路灯、监控及报警器覆盖率，优先避开昏暗盲区。",
      guideNote: "※ 路灯仅统计宽12m以下小巷（不含主干道照明）",
      swapAria: "交换起点和终点",
      myLocStart: "从我的位置出发",
      pickOrigin: "地图选起点",
      pickDest: "地图选终点",
      pickHintOrigin: "点击地图选择起点",
      pickHintDest: "点击地图选择终点",
      wmsCrime: (on) => `犯罪关注 ${on ? "ON" : "OFF"}`,
      wmsWomen: (on) => `夜间风险 ${on ? "ON" : "OFF"}`,
      wmsFacilities: (on) => `周边设施 ${on ? "ON" : "OFF"}`,
      detourWarn: "因铁路或车站阻隔可能显示绕行，请在地图上直接点击出口。",
      loading: "正在分析步行候选路线与安防覆盖...",
      compareBanner: (m, d, red) =>
        `比最短路线多 ${m}分钟，但安全分 +${d}分${red > 0 ? ` · 减少 ${red}处盲区` : ""}`,
      recommended: "推荐安全",
      shortest: "最短路线",
      alternative: "备选路线",
      scoreBadge: (s, g) => `安全 ${s}分 (${g})`,
      minUnit: (m) => `${m}分钟`,
      darkSpots: (n) => `盲区 ${n}段`,
      coverageLine: (l, c, b) => `路灯 ${l}% · 监控 ${c}% · 报警 ${b}%`,
      copyLink: "复制路线链接",
      copiedLink: "已复制链接",
      emptyHint: "点击预设或输入起终点以对比夜间安全路线。",
      footerNote: "基于公共数据的参考路线，实际通行请注意现场照明与环境。",
    },
    compare: {
      analyzing: "正在并行分析两个区域的安全数据...",
      tieBanner: (s) => `两个区域安全评分均为 ${s}分。`,
      winBanner: (w, l, d) => `${w} 比 ${l} 总分高出 +${d}分。`,
      leadBadge: (d) => `领先 +${d}分`,
      radarTitle: "5维安全均衡对比",
      radarDesc: "犯罪/内涝安全度、监控/报警密度与覆盖率归一化至 0–100。",
      topGapsTitle: "核心差距 TOP 3",
      topGapsDesc: "两地相对差异最大的指标。",
      topGapsEmpty: "主要指标整体接近。",
      analyzingSlot: "分析中",
      previewTitle: "对比卡片预览",
      downloadPng: "下载PNG",
    },
  },
};
