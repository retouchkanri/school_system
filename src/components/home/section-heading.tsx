import type { ReactNode } from "react";
import Reveal from "@/components/home/reveal";

type SectionHeadingProps = {
  /** 英字ラベル (例: OUR SCHOOLS) */
  eyebrow: string;
  title: ReactNode;
  /** 見出し下のリード文 */
  lead?: ReactNode;
  align?: "center" | "left";
  /** dark: 濃色背景のセクションで使う配色 */
  tone?: "light" | "dark";
  /** 出現アニメーションの向き (Reveal に渡す) */
  variant?: "up" | "left" | "right" | "zoom" | "fade";
  className?: string;
};

/**
 * トップページのセクション見出し。
 * 「英字ラベル → 見出し → リード文」の3点セットで、余白・文字サイズ・下線の出方を
 * 全セクションで揃えるために使う (各セクションで個別に組まないこと)。
 */
export default function SectionHeading({
  eyebrow,
  title,
  lead,
  align = "center",
  tone = "light",
  variant = "up",
  className = "",
}: SectionHeadingProps) {
  const centered = align === "center";
  const dark = tone === "dark";

  return (
    <Reveal variant={variant} className={`${centered ? "text-center" : ""} ${className}`}>
      <p
        className={`inline-flex items-center gap-2 rounded-full border px-3.5 py-1 text-[10px] font-bold tracking-[0.3em] sm:text-[11px] ${
          dark ? "border-white/15 bg-white/5 text-accent-500" : "border-brand-200 bg-white text-brand-700 shadow-sm"
        }`}
      >
        <span className={`h-1.5 w-1.5 rounded-full ${dark ? "bg-accent-500" : "bg-gradient-to-br from-brand-500 to-accent-500"}`} />
        {eyebrow}
      </p>
      <h2
        className={`mt-5 text-balance text-[1.7rem] font-bold leading-snug tracking-tight sm:text-4xl sm:leading-snug lg:text-[2.6rem] ${
          dark ? "text-white" : "text-gray-900"
        } ${centered ? "heading-underline" : ""}`}
      >
        {title}
      </h2>
      {lead && (
        <p
          className={`mt-6 text-pretty text-sm leading-loose sm:text-[0.95rem] ${dark ? "text-brand-100/80" : "text-gray-600"} ${
            centered ? "mx-auto max-w-2xl" : "max-w-xl"
          }`}
        >
          {lead}
        </p>
      )}
    </Reveal>
  );
}
