"use client";

import { useActionState } from "react";
import { btnPrimary, btnSmall } from "@/components/ui";
import FormFields from "@/components/form-fields";
import type { FormField } from "@/lib/form-config";
import { submitAttendance, withdrawAttendance, type AttendanceInputState } from "./actions";

/** 在校生の出欠入力フォーム (項目は管理画面「入力フォーム設定」の内容に従う) */
export default function AttendanceInputForm({
  fields,
  values,
  dateMin,
  dateMax,
  editing,
}: {
  fields: FormField[];
  values: Record<string, unknown>;
  dateMin: string;
  dateMax: string;
  /** 入力済み (確認待ち) の内容を修正する場合 */
  editing: boolean;
}) {
  const [state, formAction, pending] = useActionState<AttendanceInputState, FormData>(submitAttendance, {});

  return (
    <form action={formAction} className="space-y-4">
      {state.ok && <p className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-700">✓ {state.message}</p>}
      {state.error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">{state.error}</p>}

      <FormFields fields={fields} values={values} dateMin={dateMin} dateMax={dateMax} />

      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" disabled={pending} className={btnPrimary}>
          {pending ? "送信中…" : editing ? "出欠を修正する" : "出欠を送信する"}
        </button>
        <p className="text-xs text-gray-400">
          今日を含む直近7日間の出欠を入力できます。学校が確認した後は変更できません。
        </p>
      </div>
    </form>
  );
}

/** 自分で入力した出欠 (確認待ち) の取り消しボタン */
export function WithdrawAttendanceButton({ id, label }: { id: string; label: string }) {
  const [state, formAction, pending] = useActionState<AttendanceInputState, FormData>(withdrawAttendance, {});
  return (
    <form
      action={formAction}
      onSubmit={(e) => {
        if (!window.confirm(`${label} の出欠の入力を取り消します。よろしいですか?`)) e.preventDefault();
      }}
      className="inline-flex items-center gap-2"
    >
      <input type="hidden" name="id" value={id} />
      <button type="submit" disabled={pending} className={btnSmall}>
        {pending ? "取消中…" : "取り消す"}
      </button>
      {state.error && <span className="text-xs text-red-600">{state.error}</span>}
    </form>
  );
}
