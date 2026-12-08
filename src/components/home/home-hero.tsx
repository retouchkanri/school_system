"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowRight, ChevronLeft, ChevronRight, LogIn } from "lucide-react";

export type Slide = {
  src: string;
  alt: string;
  /** スライドナビに出す短いラベル */
  label: string;
  /** 見出し。改行したい箇所は \n で指定 (1文字ずつフェードインする) */
  catch: string;
  /** 見出し下の説明文 */
  desc: string;
};

/** 自動送りの間隔 (ms)。globals.css の .animate-progress (6s) と合わせること */
const SLIDE_MS = 6000;

/** 見出しを1文字ずつフェードインさせる (キネティックタイポグラフィ) */
function CatchHeadline({ text }: { text: string }) {
  let charIndex = 0;
  return (
    <>
      {text.split("\n").map((line, li) => (
        <span key={li} className="block">
          {[...line].map((ch, ci) => {
            const delay = charIndex * 40;
            charIndex += 1;
            return (
              <span key={ci} className="animate-char-in inline-block" style={{ animationDelay: `${delay}ms` }}>
                {ch === " " ? " " : ch}
              </span>
            );
          })}
        </span>
      ))}
    </>
  );
}

/**
 * トップページのフルスクリーンヒーロー。
 * 写真を Ken Burns (ゆっくりズーム) しながらクロスフェードし、
 * 下部の進捗バー付きナビで自動送りの残り時間を表示する。
 */
export default function HomeHero({ slides }: { slides: Slide[] }) {
  const [index, setIndex] = useState(0);
  const [loaded, setLoaded] = useState(false);
  /** ホバー中・キーボードフォーカス中は自動送りを止める (読んでいる途中で切り替わらないように) */
  const [paused, setPaused] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);

  useEffect(() => {
    setLoaded(true);
    setReducedMotion(!!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches);
  }, []);

  useEffect(() => {
    if (paused || reducedMotion) return;
    // index を依存に入れているため、手動で切り替えたときも待ち時間がリセットされる
    const id = setTimeout(() => setIndex((i) => (i + 1) % slides.length), SLIDE_MS);
    return () => clearTimeout(id);
  }, [index, paused, reducedMotion, slides.length]);

  const current = slides[index];
  const catchCharCount = current.catch.replace(/\n/g, "").length;
  const descDelay = catchCharCount * 40 + 350;
  const prev = () => setIndex((i) => (i - 1 + slides.length) % slides.length);
  const next = () => setIndex((i) => (i + 1) % slides.length);
  const pad = (n: number) => String(n).padStart(2, "0");

  return (
    <section
      className="relative isolate h-[94vh] min-h-[640px] w-full overflow-hidden bg-brand-900"
      aria-roledescription="カルーセル"
      aria-label="学院紹介スライド"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocusCapture={() => setPaused(true)}
      onBlurCapture={() => setPaused(false)}
    >
      {slides.map((slide, i) => (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          key={slide.src}
          src={slide.src}
          alt={i === index ? slide.alt : ""}
          aria-hidden={i === index ? undefined : true}
          // 1枚目はファーストビューなので先読み、2枚目以降は遅延読み込みにする
          loading={i === 0 ? "eager" : "lazy"}
          fetchPriority={i === 0 ? "high" : "auto"}
          decoding="async"
          className={`absolute inset-0 -z-10 h-full w-full object-cover transition-opacity duration-[1600ms] ease-in-out ${
            i === index ? "animate-kenburns opacity-100" : "opacity-0"
          }`}
        />
      ))}

      {/* 文字を読みやすくするオーバーレイ (左から濃く・下に向かって濃く) */}
      <div className="absolute inset-0 -z-10 bg-gradient-to-r from-brand-900/90 via-brand-900/55 to-brand-900/10" />
      <div className="absolute inset-0 -z-10 bg-gradient-to-t from-black/70 via-transparent to-black/30" />
      {/* 装飾の光 */}
      <div className="animate-blob pointer-events-none absolute -left-32 top-1/4 -z-10 h-[28rem] w-[28rem] rounded-full bg-brand-500/25 blur-3xl" />
      <div className="animate-blob pointer-events-none absolute -bottom-24 right-[-6rem] -z-10 h-[24rem] w-[24rem] rounded-full bg-accent-500/20 blur-3xl [animation-delay:-7s]" />

      <div className="mx-auto flex h-full max-w-7xl flex-col justify-center px-[6vw] pb-36 pt-10 text-white sm:pb-40 xl:px-8">
        <p
          className={`inline-flex w-fit items-center gap-2.5 rounded-full border border-white/20 bg-white/10 px-4 py-1.5 text-[10px] font-bold tracking-[0.35em] text-white/90 backdrop-blur-md transition-all duration-1000 sm:text-xs ${
            loaded ? "translate-y-0 opacity-100" : "translate-y-6 opacity-0"
          }`}
        >
          <span className="relative flex h-2 w-2">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-accent-500 opacity-75" />
            <span className="relative inline-flex h-2 w-2 rounded-full bg-accent-500" />
          </span>
          HIGASHIKANTO BAJIGAKU PLATFORM
        </p>

        <h1
          key={`catch-${index}`}
          className="mt-7 max-w-4xl text-[2.1rem] font-bold leading-[1.35] tracking-tight drop-shadow-[0_4px_24px_rgba(0,0,0,0.35)] sm:text-6xl sm:leading-[1.25] lg:text-7xl"
        >
          <CatchHeadline text={current.catch} />
        </h1>

        <p
          key={`desc-${index}`}
          className="animate-char-in mt-7 max-w-xl text-sm leading-loose text-white/80 sm:text-base"
          style={{ animationDelay: `${descDelay}ms` }}
        >
          {current.desc}
        </p>

        <div
          className={`mt-10 flex flex-wrap items-center gap-3 transition-all delay-500 duration-1000 sm:gap-4 ${
            loaded ? "translate-y-0 opacity-100" : "translate-y-6 opacity-0"
          }`}
        >
          <Link
            href="/request"
            className="group shine relative inline-flex min-h-[56px] items-center justify-center gap-2 overflow-hidden rounded-full bg-gradient-to-r from-accent-500 to-accent-600 px-8 text-base font-bold text-white shadow-xl shadow-accent-600/30 transition duration-300 hover:-translate-y-0.5 hover:shadow-2xl active:translate-y-0 active:scale-[0.98]"
          >
            無料で資料請求する
            <ArrowRight className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-1" aria-hidden="true" />
          </Link>
          <Link
            href="/login"
            className="inline-flex min-h-[56px] items-center justify-center gap-2 rounded-full border border-white/30 bg-white/10 px-8 text-base font-semibold text-white backdrop-blur-md transition duration-300 hover:-translate-y-0.5 hover:bg-white hover:text-brand-800 active:translate-y-0 active:scale-[0.98]"
          >
            <LogIn className="h-4 w-4" aria-hidden="true" />
            マイページログイン
          </Link>
        </div>
      </div>

      {/* スライドナビ: 番号 + 進捗バー + ラベル */}
      <div className="absolute inset-x-0 bottom-0 z-10 bg-gradient-to-t from-black/60 to-transparent pb-6 pt-16 sm:pb-8">
        <div className="mx-auto flex max-w-7xl items-end gap-4 px-[6vw] xl:px-8">
          <p className="hidden shrink-0 font-serif text-white tabular-nums sm:block" aria-live="polite">
            <span className="text-3xl font-bold">{pad(index + 1)}</span>
            <span className="ml-1 text-sm text-white/50">/ {pad(slides.length)}</span>
          </p>

          <div className="scrollbar-none flex min-w-0 flex-1 gap-3 overflow-x-auto sm:gap-4">
            {slides.map((slide, i) => {
              const active = i === index;
              return (
                <button
                  key={slide.src}
                  type="button"
                  onClick={() => setIndex(i)}
                  aria-label={`${slide.label}を表示`}
                  aria-current={active}
                  className={`group min-w-[3.5rem] flex-1 pt-3 text-left transition-opacity duration-300 sm:min-w-[7rem] ${
                    active ? "opacity-100" : "opacity-55 hover:opacity-90"
                  }`}
                >
                  <span className="relative block h-[3px] w-full overflow-hidden rounded-full bg-white/25">
                    {active && (
                      <span
                        key={`bar-${index}`}
                        className={`absolute inset-0 rounded-full bg-gradient-to-r from-white to-accent-500 ${
                          reducedMotion ? "" : `animate-progress ${paused ? "is-paused" : ""}`
                        }`}
                      />
                    )}
                  </span>
                  <span className="mt-2.5 hidden truncate text-[11px] font-semibold text-white sm:block">{slide.label}</span>
                </button>
              );
            })}
          </div>

          <div className="flex shrink-0 gap-2">
            <button
              type="button"
              onClick={prev}
              aria-label="前のスライドへ"
              className="flex h-10 w-10 items-center justify-center rounded-full border border-white/30 bg-white/10 text-white backdrop-blur-md transition hover:bg-white hover:text-brand-800 active:scale-95"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={next}
              aria-label="次のスライドへ"
              className="flex h-10 w-10 items-center justify-center rounded-full border border-white/30 bg-white/10 text-white backdrop-blur-md transition hover:bg-white hover:text-brand-800 active:scale-95"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>

      {/* スクロールを促すマーク (デスクトップのみ) */}
      <div className="pointer-events-none absolute right-8 top-1/2 hidden -translate-y-1/2 flex-col items-center gap-3 text-white/70 xl:flex" aria-hidden="true">
        <span className="text-[10px] font-bold tracking-[0.4em] [writing-mode:vertical-rl]">SCROLL</span>
        <span className="relative h-16 w-px overflow-hidden bg-white/25">
          <span className="animate-scroll-cue absolute inset-x-0 top-0 h-1/2 bg-white" />
        </span>
      </div>
    </section>
  );
}
