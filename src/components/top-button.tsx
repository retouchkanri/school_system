"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { ChevronUp } from "lucide-react";

const THRESHOLD = 96;

/**
 * ヘッダーより下へスクロールすると右下に現れる先頭へ戻るボタン。
 * 公開ページはページ全体 (window) がスクロールするが、管理画面・各ポータルは
 * ヘッダーを固定して本文 (<main>) だけがスクロールする作りのため、両方を見張る。
 */
export default function TopButton() {
  const [visible, setVisible] = useState(false);
  const scroller = useRef<Window | HTMLElement | null>(null);
  const pathname = usePathname();

  useEffect(() => {
    // scroll イベントは伝播しないため、document の capture で全要素のスクロールを受け取る
    const onScroll = (e: Event) => {
      const t = e.target;
      if (t === document || t === document.documentElement || t === document.body) {
        scroller.current = window;
        setVisible(window.scrollY > THRESHOLD);
      } else if (t instanceof HTMLElement && t.tagName === "MAIN") {
        scroller.current = t;
        setVisible(t.scrollTop > THRESHOLD);
      }
    };
    document.addEventListener("scroll", onScroll, { capture: true, passive: true });
    return () => document.removeEventListener("scroll", onScroll, { capture: true });
  }, []);

  // ページを移動したら、移動先のスクロール位置で表示を判定し直す
  useEffect(() => {
    const main = document.querySelector(".app-shell main");
    if (main instanceof HTMLElement) {
      scroller.current = main;
      setVisible(main.scrollTop > THRESHOLD);
    } else {
      scroller.current = window;
      setVisible(window.scrollY > THRESHOLD);
    }
  }, [pathname]);

  if (!visible) return null;

  return (
    <button
      onClick={() => (scroller.current ?? window).scrollTo({ top: 0, behavior: "smooth" })}
      className="fixed bottom-6 right-4 z-40 flex h-12 w-12 items-center justify-center rounded-full bg-brand-600 text-white shadow-lg transition hover:bg-brand-700"
      aria-label="ページの先頭へ戻る"
    >
      <ChevronUp size={22} strokeWidth={3} />
    </button>
  );
}
