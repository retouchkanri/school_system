import { Fragment } from "react";

// [表示テキスト](https://...) 形式、または裸の https://... / http://... をリンクにする
const LINK_RE = /\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)|(https?:\/\/[^\s<>"'「」（）、。]+)/g;

// URL 末尾に付きがちな句読点・括弧はリンクに含めない
function trimTrailing(url: string): [string, string] {
  const m = url.match(/[.,!?;:)\]]+$/);
  if (!m) return [url, ""];
  return [url.slice(0, -m[0].length), m[0]];
}

const linkCls = "break-all text-brand-600 underline underline-offset-2 hover:text-accent-500";

export function LinkifiedText({ text }: { text: string }) {
  const parts: React.ReactNode[] = [];
  let last = 0;
  let key = 0;

  for (const m of text.matchAll(LINK_RE)) {
    const start = m.index ?? 0;
    if (start > last) parts.push(<Fragment key={key++}>{text.slice(last, start)}</Fragment>);

    if (m[1] && m[2]) {
      parts.push(
        <a key={key++} href={m[2]} target="_blank" rel="noopener noreferrer" className={linkCls}>
          {m[1]}
        </a>,
      );
    } else if (m[3]) {
      const [url, rest] = trimTrailing(m[3]);
      parts.push(
        <a key={key++} href={url} target="_blank" rel="noopener noreferrer" className={linkCls}>
          {url}
        </a>,
      );
      if (rest) parts.push(<Fragment key={key++}>{rest}</Fragment>);
    }
    last = start + m[0].length;
  }
  if (last < text.length) parts.push(<Fragment key={key++}>{text.slice(last)}</Fragment>);

  return <>{parts}</>;
}
