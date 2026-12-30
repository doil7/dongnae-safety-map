"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import {
  DICT,
  LANG_STORAGE_KEY,
  detectBrowserLang,
  type I18nDict,
  type Lang,
} from "@/lib/i18n";

interface LanguageContextValue {
  lang: Lang;
  setLang: (lang: Lang) => void;
  t: I18nDict;
}

const LanguageContext = createContext<LanguageContextValue>({
  lang: "ko",
  setLang: () => {},
  t: DICT.ko,
});

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  // SSR 하이드레이션 일치 보장을 위해 초기 렌더는 항상 ko로 시작
  const [lang, setLangState] = useState<Lang>("ko");

  useEffect(() => {
    let initial: Lang = "ko";
    try {
      const saved = window.localStorage.getItem(LANG_STORAGE_KEY);
      if (saved === "ko" || saved === "en" || saved === "ja" || saved === "zh") {
        initial = saved;
      } else {
        initial = detectBrowserLang();
      }
    } catch {
      initial = detectBrowserLang();
    }
    setLangState(initial);
    document.documentElement.lang = initial === "zh" ? "zh-CN" : initial;
  }, []);

  const setLang = useCallback((next: Lang) => {
    setLangState(next);
    try {
      window.localStorage.setItem(LANG_STORAGE_KEY, next);
    } catch {
      // 무시
    }
    if (typeof document !== "undefined") {
      document.documentElement.lang = next === "zh" ? "zh-CN" : next;
    }
  }, []);

  const value = useMemo<LanguageContextValue>(
    () => ({ lang, setLang, t: DICT[lang] }),
    [lang, setLang]
  );

  return (
    <LanguageContext.Provider value={value}>
      {children}
    </LanguageContext.Provider>
  );
}

export function useI18n(): LanguageContextValue {
  return useContext(LanguageContext);
}
