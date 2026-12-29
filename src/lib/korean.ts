/**
 * 한글 조사 자동 판별 유틸
 * - 유니코드 한글 음절(0xAC00 ~ 0xD7A3)의 종성: (charCode - 0xAC00) % 28
 * - 0이면 받침 없음, 1~27이면 받침 있음
 */
function hasBatchim(word: string): boolean {
  const trimmed = word.trim();
  if (!trimmed) return false;
  const lastChar = trimmed[trimmed.length - 1];
  const code = lastChar.charCodeAt(0);

  if (code >= 0xac00 && code <= 0xd7a3) {
    return (code - 0xac00) % 28 !== 0;
  }

  // 숫자 끝자리 발음 기준 간단 처리 (영, 일, 삼, 육, 칠, 팔 = 받침 있음)
  if (lastChar >= "0" && lastChar <= "9") {
    return ["0", "1", "3", "6", "7", "8"].includes(lastChar);
  }

  return false;
}

/** 주격 조사: 이 / 가 (예: 주안3동 → 주안3동이, 구월동 → 구월동이, 강남 → 강남이, 판교 → 판교가) */
export function josaIGa(word: string): string {
  return `${word}${hasBatchim(word) ? "이" : "가"}`;
}

/** 보조사: 은 / 는 */
export function josaEunNeun(word: string): string {
  return `${word}${hasBatchim(word) ? "은" : "는"}`;
}

/** 목적격 조사: 을 / 를 */
export function josaEulReul(word: string): string {
  return `${word}${hasBatchim(word) ? "을" : "를"}`;
}

/** '내 위치 · ' 접두사를 분리해 순수 지명과 내 위치 여부를 반환 */
export function splitMyLocationPrefix(rawName: string): {
  isMyLocation: boolean;
  displayName: string;
} {
  const match = rawName.match(/^내 위치\s*·\s*(.+)$/);
  if (match) {
    return { isMyLocation: true, displayName: match[1].trim() };
  }
  if (rawName.trim() === "내 위치") {
    return { isMyLocation: true, displayName: "내 위치" };
  }
  return { isMyLocation: false, displayName: rawName.trim() };
}
