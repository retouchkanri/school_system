"use client";

import Link from "next/link";
import { startTransition, useActionState, useMemo, useState } from "react";
import { AlertTriangle, CheckCircle2, FileUp, RotateCcw } from "lucide-react";
import { Badge, btnPrimary, btnSecondary, inputCls, type BadgeTone } from "@/components/ui";
import type { AccountMode, ApplyState, DatasetKey, DatasetMeta, PlanAction, PlanRow, PreviewState } from "@/lib/data-io/meta";
import { applyImportAction, previewImportAction } from "./actions";

const ACTION_LABELS: Record<PlanAction, string> = {
  create: "新規",
  update: "更新",
  unchanged: "変更なし",
  error: "エラー",
};

const ACTION_TONES: Record<PlanAction, BadgeTone> = {
  create: "blue",
  update: "green",
  unchanged: "gray",
  error: "red",
};

type Filter = "all" | PlanAction | "warning";

const FILTERS: { key: Filter; label: string }[] = [
  { key: "all", label: "すべて" },
  { key: "create", label: "新規" },
  { key: "update", label: "更新" },
  { key: "error", label: "エラー" },
  { key: "warning", label: "注意あり" },
  { key: "unchanged", label: "変更なし" },
];

const ACCOUNT_MODES: { key: AccountMode; label: string; description: string }[] = [
  {
    key: "link",
    label: "登録済みのアカウントと連携する (おすすめ)",
    description: "メールアドレスが一致する在校生・保護者アカウントがあれば、生徒情報と連携します。アカウントは新しく作りません。",
  },
  {
    key: "create",
    label: "未登録ならアカウントを作成して連携する",
    description: "アカウントがないメールアドレスには、下の初期パスワードでログインアカウントを作成します (お知らせメールは送信しません)。",
  },
  {
    key: "keep",
    label: "ログインアカウントは変更しない",
    description: "生徒の基本情報・連絡先だけを取り込みます。",
  },
];

function ColumnGuide({ meta }: { meta: DatasetMeta }) {
  const cols = meta.columns.filter((c) => c.importable);
  return (
    <details className="rounded-lg border border-gray-200 bg-gray-50/60 px-4 py-3 text-xs">
      <summary className="cursor-pointer font-semibold text-gray-700">
        {meta.label}CSVの列の説明 ({cols.length}列)
      </summary>
      <p className="mt-2 text-gray-500">
        1行目は見出し行にしてください。列の順番は自由で、必要な列だけでもかまいません (ない列の項目は変更されません)。
        「出力のみ」の列はダウンロード用で、取り込み時は無視します。
      </p>
      <div className="mt-2 overflow-x-auto">
        <table className="w-full min-w-max text-left">
          <tbody className="divide-y divide-gray-200">
            {cols.map((c) => (
              <tr key={c.header}>
                <td className="whitespace-nowrap py-1.5 pr-4 font-semibold text-gray-800">
                  {c.header}
                  {c.required && <span className="ml-1 text-red-500">*</span>}
                </td>
                <td className="py-1.5 pr-4 text-gray-600">{c.hint ?? ""}</td>
                <td className="py-1.5 text-gray-400">{c.aliases.length > 0 ? `別名: ${c.aliases.join(" / ")}` : ""}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-2 text-gray-400">* は新規登録のときに必要な項目です。</p>
    </details>
  );
}

function PreviewTable({ rows }: { rows: PlanRow[] }) {
  if (rows.length === 0) return <p className="py-6 text-center text-sm text-gray-400">該当する行はありません</p>;
  return (
    <div className="max-h-[32rem] overflow-auto rounded-lg border border-gray-200">
      <table className="w-full min-w-max text-left text-xs">
        <tbody className="divide-y divide-gray-100">
          <tr className="sticky top-0 z-10 bg-gray-50 text-[11px] font-semibold text-gray-500">
            <td className="px-3 py-2">行</td>
            <td className="px-3 py-2">処理</td>
            <td className="px-3 py-2">対象</td>
            <td className="px-3 py-2">変更内容</td>
            <td className="px-3 py-2">メッセージ</td>
          </tr>
          {rows.map((r) => (
            <tr key={r.line} className={r.action === "error" ? "bg-red-50/50" : undefined}>
              <td className="whitespace-nowrap px-3 py-2 align-top tabular-nums text-gray-500">{r.line}</td>
              <td className="whitespace-nowrap px-3 py-2 align-top">
                <Badge tone={ACTION_TONES[r.action]}>{ACTION_LABELS[r.action]}</Badge>
              </td>
              <td className="max-w-[14rem] px-3 py-2 align-top font-medium text-gray-900">{r.label}</td>
              <td className="px-3 py-2 align-top text-gray-700">
                {r.changes.length === 0 ? (
                  <span className="text-gray-400">—</span>
                ) : (
                  <ul className="space-y-0.5">
                    {r.changes.map((c, i) => (
                      <li key={i} className="max-w-[28rem]">
                        <span className="font-semibold text-gray-600">{c.field}</span>:{" "}
                        {r.action === "create" ? (
                          <span>{c.after}</span>
                        ) : (
                          <>
                            <span className="text-gray-400 line-through decoration-gray-300">{c.before}</span>
                            <span className="mx-1 text-gray-400">→</span>
                            <span className="font-medium text-gray-900">{c.after}</span>
                          </>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </td>
              <td className="max-w-[26rem] px-3 py-2 align-top">
                <ul className="space-y-0.5">
                  {r.errors.map((m, i) => (
                    <li key={`e${i}`} className="text-red-600">
                      {m}
                    </li>
                  ))}
                  {r.warnings.map((m, i) => (
                    <li key={`w${i}`} className="text-amber-700">
                      {m}
                    </li>
                  ))}
                </ul>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function ImportPanel({ datasets, initialDataset }: { datasets: DatasetMeta[]; initialDataset: DatasetKey }) {
  const [dataset, setDataset] = useState<DatasetKey>(initialDataset);
  const [clearBlanks, setClearBlanks] = useState(false);
  const [accountMode, setAccountMode] = useState<AccountMode>("link");
  const [password, setPassword] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [dismissedAt, setDismissedAt] = useState(0);

  const [preview, previewAction, previewing] = useActionState<PreviewState, FormData>(previewImportAction, {});
  const [result, applyAction, applying] = useActionState<ApplyState, FormData>(applyImportAction, {});

  const meta = datasets.find((d) => d.key === dataset) ?? datasets[0];
  const showResult = !!result.ok && (result.at ?? 0) > (preview.at ?? 0) && (result.at ?? 0) > dismissedAt;
  const showPreview =
    !showResult && !!preview.ok && preview.dataset === dataset && (preview.at ?? 0) > dismissedAt;

  const visibleRows = useMemo(() => {
    const rows = preview.rows ?? [];
    if (filter === "all") return rows;
    if (filter === "warning") return rows.filter((r) => r.warnings.length > 0);
    return rows.filter((r) => r.action === filter);
  }, [preview.rows, filter]);

  function optionFields(fd: FormData) {
    fd.set("dataset", dataset);
    if (clearBlanks) fd.set("clear_blanks", "on");
    if (meta.accounts) {
      fd.set("account_mode", accountMode);
      fd.set("initial_password", password);
    } else {
      fd.set("account_mode", "keep");
    }
  }

  function onPreview(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    optionFields(fd);
    setFilter("all");
    startTransition(() => previewAction(fd));
  }

  function onApply() {
    if (!preview.csvText || !preview.summary) return;
    const n = preview.summary.create + preview.summary.update;
    if (!window.confirm(`${meta.label}のデータを${n}件 登録・更新します。よろしいですか?`)) return;
    const fd = new FormData();
    optionFields(fd);
    fd.set("csv_text", preview.csvText);
    startTransition(() => applyAction(fd));
  }

  function reset() {
    setDismissedAt(Date.now());
  }

  const applicable = (preview.summary?.create ?? 0) + (preview.summary?.update ?? 0);

  return (
    <div className="space-y-5">
      {/* 1. データの種類 */}
      <div>
        <p className="mb-2 text-xs font-semibold text-gray-600">1. 取り込むデータの種類</p>
        <div className="flex flex-wrap gap-2">
          {datasets.map((d) => (
            <button
              key={d.key}
              type="button"
              onClick={() => setDataset(d.key)}
              aria-pressed={dataset === d.key}
              className={`rounded-lg border px-4 py-2 text-sm font-semibold transition ${
                dataset === d.key
                  ? "border-brand-600 bg-brand-600 text-white"
                  : "border-gray-300 bg-white text-gray-700 hover:border-brand-400 hover:bg-brand-50"
              }`}
            >
              {d.label}
            </button>
          ))}
        </div>
      </div>

      {meta.importNotes.length > 0 && (
        <ul className="list-disc space-y-1 rounded-lg bg-blue-50/60 py-3 pl-8 pr-4 text-xs leading-relaxed text-blue-900">
          {meta.importNotes.map((n) => (
            <li key={n}>{n}</li>
          ))}
        </ul>
      )}

      <ColumnGuide meta={meta} />

      {showResult ? (
        <div className="space-y-3">
          <div className="flex items-start gap-3 rounded-lg border border-emerald-200 bg-emerald-50 p-4">
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" aria-hidden />
            <div className="text-sm text-emerald-900">
              <p className="font-bold">取り込みが完了しました</p>
              <p className="mt-1">
                新規登録 {result.created ?? 0}件 / 更新 {result.updated ?? 0}件
                {(result.failed?.length ?? 0) > 0 && <span className="text-red-700"> / 失敗 {result.failed!.length}件</span>}
                {(result.skipped ?? 0) > 0 && <span className="text-gray-600"> / エラーのため対象外 {result.skipped}件</span>}
              </p>
            </div>
          </div>
          {(result.failed?.length ?? 0) > 0 && (
            <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-xs text-red-800">
              <p className="mb-2 font-bold">保存できなかった行</p>
              <ul className="space-y-1">
                {result.failed!.map((f) => (
                  <li key={f.line}>
                    {f.line}行目 {f.label}: {f.message}
                  </li>
                ))}
              </ul>
            </div>
          )}
          <div className="flex flex-wrap gap-3">
            <Link href={meta.listHref} className={btnSecondary}>
              {meta.label}の一覧を見る
            </Link>
            <button type="button" onClick={reset} className={btnSecondary}>
              <RotateCcw className="h-4 w-4" aria-hidden />
              続けて別のファイルを取り込む
            </button>
          </div>
        </div>
      ) : showPreview ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-gray-500">
            <span>
              ファイル: <span className="font-semibold text-gray-800">{preview.fileName}</span>
            </span>
            <span>文字コード: {preview.encoding}</span>
            <span>データ行: {preview.summary?.total ?? 0}行</span>
          </div>

          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {(
              [
                ["create", "新規登録", "text-blue-700"],
                ["update", "更新", "text-emerald-700"],
                ["unchanged", "変更なし", "text-gray-500"],
                ["error", "エラー", "text-red-600"],
              ] as const
            ).map(([key, label, color]) => (
              <div key={key} className="rounded-lg border border-gray-200 bg-white px-4 py-3">
                <p className="text-[11px] font-semibold text-gray-500">{label}</p>
                <p className={`text-xl font-bold tabular-nums ${color}`}>
                  {preview.summary?.[key] ?? 0}
                  <span className="ml-0.5 text-xs font-semibold">件</span>
                </p>
              </div>
            ))}
          </div>

          {(preview.notices?.length ?? 0) > 0 && (
            <ul className="space-y-1 text-xs text-gray-600">
              {preview.notices!.map((n) => (
                <li key={n}>・{n}</li>
              ))}
            </ul>
          )}

          {(preview.summary?.error ?? 0) > 0 && (
            <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-800">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
              <p>
                エラーの{preview.summary!.error}行は取り込まれません。修正してから取り込み直すか、エラーの行を除いて取り込んでください。
              </p>
            </div>
          )}

          <div className="flex flex-wrap gap-1.5">
            {FILTERS.map((f) => {
              const count =
                f.key === "all"
                  ? (preview.summary?.total ?? 0)
                  : f.key === "warning"
                    ? (preview.summary?.warning ?? 0)
                    : (preview.summary?.[f.key] ?? 0);
              return (
                <button
                  key={f.key}
                  type="button"
                  onClick={() => setFilter(f.key)}
                  className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                    filter === f.key ? "bg-gray-800 text-white" : "bg-gray-100 text-gray-600 hover:bg-gray-200"
                  }`}
                >
                  {f.label} {count}
                </button>
              );
            })}
          </div>

          <PreviewTable rows={visibleRows} />
          {preview.truncated && (
            <p className="text-xs text-gray-500">画面には先頭の1,000行だけを表示しています (取り込みは全行が対象です)。</p>
          )}

          {result.error && <p className="text-sm font-semibold text-red-600">{result.error}</p>}

          <div className="flex flex-wrap items-center gap-3 border-t border-gray-100 pt-4">
            <button type="button" onClick={onApply} disabled={applying || applicable === 0} className={btnPrimary}>
              {applying ? "取り込み中…" : `この内容で取り込む (新規 ${preview.summary?.create ?? 0}件・更新 ${preview.summary?.update ?? 0}件)`}
            </button>
            <button type="button" onClick={reset} disabled={applying} className={btnSecondary}>
              <RotateCcw className="h-4 w-4" aria-hidden />
              ファイルを選び直す
            </button>
            {applicable === 0 && <span className="text-xs text-gray-500">登録・更新する行がありません</span>}
          </div>
        </div>
      ) : (
        <form onSubmit={onPreview} className="space-y-5">
          <div>
            <p className="mb-2 text-xs font-semibold text-gray-600">2. CSVファイル</p>
            <input
              type="file"
              name="file"
              accept=".csv,.txt,.tsv,text/csv"
              required
              className="block w-full max-w-lg text-sm text-gray-700 file:mr-3 file:border file:border-gray-800 file:bg-white file:px-4 file:py-2 file:text-sm file:font-semibold file:text-gray-800 hover:file:bg-gray-800 hover:file:text-white"
            />
            <p className="mt-1.5 text-xs text-gray-500">
              Excel で作成した場合は「名前を付けて保存」で「CSV UTF-8 (コンマ区切り)」または「CSV (コンマ区切り)」を選んで保存してください。
              文字コード (UTF-8 / Shift_JIS) は自動で判別します。
            </p>
          </div>

          <div>
            <p className="mb-2 text-xs font-semibold text-gray-600">3. 取り込み設定</p>
            <label className="flex w-fit cursor-pointer items-start gap-2 text-sm text-gray-700">
              <input
                type="checkbox"
                checked={clearBlanks}
                onChange={(e) => setClearBlanks(e.target.checked)}
                className="mt-0.5 h-4 w-4"
              />
              <span>
                空欄のセルで既存の値を消去する
                <span className="block text-xs text-gray-500">
                  チェックなし (おすすめ): 空欄のセルは「変更しない」として扱います。 チェックあり: 空欄のセルの項目を空にします。
                </span>
              </span>
            </label>

            {meta.accounts && (
              <fieldset className="mt-4 space-y-2 rounded-lg border border-gray-200 p-4">
                <legend className="px-1 text-xs font-semibold text-gray-600">ログインアカウント (在校生・保護者)</legend>
                {ACCOUNT_MODES.map((m) => (
                  <label key={m.key} className="flex cursor-pointer items-start gap-2 text-sm text-gray-700">
                    <input
                      type="radio"
                      name="account_mode_ui"
                      checked={accountMode === m.key}
                      onChange={() => setAccountMode(m.key)}
                      className="mt-0.5 h-4 w-4"
                    />
                    <span>
                      {m.label}
                      <span className="block text-xs text-gray-500">{m.description}</span>
                    </span>
                  </label>
                ))}
                {accountMode === "create" && (
                  <div className="ml-6 max-w-xs">
                    <label className="mb-1 block text-xs font-semibold text-gray-600">
                      初期パスワード (8文字以上)<span className="ml-1 text-red-500">*</span>
                    </label>
                    <input
                      type="text"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      minLength={8}
                      autoComplete="off"
                      className={inputCls}
                    />
                    <p className="mt-1 text-xs text-gray-500">
                      作成したアカウントはこのパスワードでログインできます。生徒・保護者へお伝えのうえ、ログイン後に変更するよう案内してください。
                    </p>
                  </div>
                )}
              </fieldset>
            )}
          </div>

          {preview.error && <p className="text-sm font-semibold text-red-600">{preview.error}</p>}

          <button type="submit" disabled={previewing} className={btnPrimary}>
            <FileUp className="h-4 w-4" aria-hidden />
            {previewing ? "確認中…" : "内容を確認する (まだ登録されません)"}
          </button>
        </form>
      )}
    </div>
  );
}
