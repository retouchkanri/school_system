"use client";

import { useActionState } from "react";
import { Field, inputCls, btnPrimary } from "@/components/ui";
import FormFields, { type HorseChoice } from "@/components/form-fields";
import type { FormField } from "@/lib/form-config";
import { createRidingReport, type ActionState } from "./actions";

export interface StudentOption {
  id: string;
  name: string;
  student_number: string;
}

export type HorseOption = HorseChoice;

/** 職員が生徒の代わりに騎乗報告を登録するフォーム (項目は「入力フォーム設定」に従う) */
export default function ReportForm({
  fields,
  students,
  horses,
  defaultDate,
}: {
  fields: FormField[];
  students: StudentOption[];
  horses: HorseOption[];
  defaultDate: string;
}) {
  const [state, formAction, pending] = useActionState<ActionState, FormData>(createRidingReport, {});

  return (
    <form action={formAction} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="生徒" required>
          <select name="student_id" required defaultValue="" className={inputCls}>
            <option value="" disabled>
              選択してください
            </option>
            {students.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name} ({s.student_number})
              </option>
            ))}
          </select>
        </Field>
      </div>

      <FormFields fields={fields} horses={horses} values={{ report_date: defaultDate }} />

      {state.error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">{state.error}</p>}
      {state.ok && <p className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-700">✓ 騎乗報告を登録しました</p>}

      <div className="flex justify-end">
        <button type="submit" disabled={pending} className={btnPrimary}>
          {pending ? "送信中…" : "報告を登録する"}
        </button>
      </div>
    </form>
  );
}
