"use client";

import { useActionState } from "react";
import { submitRidingReport, type RidingActionState } from "./actions";
import { btnPrimary } from "@/components/ui";
import FormFields, { type HorseChoice } from "@/components/form-fields";
import type { FormField } from "@/lib/form-config";

/** 騎乗報告の提出フォーム (項目は管理画面「入力フォーム設定」の内容に従う) */
export default function RidingForm({
  fields,
  horses,
  defaultHorseId,
  defaultDate,
}: {
  fields: FormField[];
  horses: HorseChoice[];
  defaultHorseId: string | null;
  defaultDate: string;
}) {
  const [state, formAction, pending] = useActionState<RidingActionState, FormData>(submitRidingReport, {});

  return (
    <form action={formAction} className="space-y-4">
      {state.ok && (
        <p className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-700">
          ✓ 騎乗報告を送信しました。学校が内容を確認します。
        </p>
      )}
      {state.error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">{state.error}</p>}

      <FormFields
        fields={fields}
        horses={horses}
        values={{ horse_id: defaultHorseId ?? "", report_date: defaultDate }}
        dateMax={defaultDate}
      />

      <button type="submit" disabled={pending} className={btnPrimary}>
        {pending ? "送信中…" : "報告を送信する"}
      </button>
    </form>
  );
}
