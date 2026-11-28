"use client";

import { useActionState } from "react";
import { btnSmall } from "@/components/ui";

export interface ConfirmActionState {
  ok?: boolean;
  error?: string;
  count?: number;
}

/**
 * 生徒が入力した記録を「確認済み」にするボタン。
 * ids を1件渡せば行ごとの確認、複数渡せばまとめて確認になる。
 */
export default function ConfirmButton({
  action,
  ids,
  label = "確認する",
  confirmText,
  extra,
  className = btnSmall,
}: {
  action: (prev: ConfirmActionState, formData: FormData) => Promise<ConfirmActionState>;
  ids: string[];
  label?: string;
  /** 押したときに表示する確認ダイアログの文言 (省略時はダイアログなし) */
  confirmText?: string;
  /** 追加で送る hidden 値 */
  extra?: Record<string, string>;
  className?: string;
}) {
  const [state, formAction, pending] = useActionState<ConfirmActionState, FormData>(action, {});
  if (ids.length === 0) return null;

  return (
    <form
      action={formAction}
      onSubmit={(e) => {
        if (confirmText && !window.confirm(confirmText)) e.preventDefault();
      }}
      className="inline-flex flex-wrap items-center gap-2"
    >
      {ids.map((id) => (
        <input key={id} type="hidden" name="ids" value={id} />
      ))}
      {extra && Object.entries(extra).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      <button type="submit" disabled={pending} className={className}>
        {pending ? "処理中…" : label}
      </button>
      {!pending && state.error && <span className="text-xs font-semibold text-red-600">{state.error}</span>}
      {!pending && state.ok && ids.length > 1 && (
        <span className="text-xs font-semibold text-emerald-600">✓ {state.count ?? 0}件を確認しました</span>
      )}
    </form>
  );
}
