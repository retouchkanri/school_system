/** ページを移動するたびに本文をふわっと表示する (template はナビゲーションごとに再マウントされる) */
export default function Template({ children }: { children: React.ReactNode }) {
  return <div className="animate-page-in">{children}</div>;
}
