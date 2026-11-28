"use client";

import { useActionState, useState } from "react";
import type { AttendanceStatus } from "@/lib/types";
import { isVisible, labelOf, type FormField } from "@/lib/form-config";
import FormFields from "@/components/form-fields";
import { saveAttendance, type ActionState } from "./actions";

const BUTTONS: { value: AttendanceStatus; label: string; activeCls: string }[] = [
  { value: "present", label: "出席", activeCls: "border-emerald-600 bg-emerald-600 text-white" },
  { value: "absent", label: "欠席", activeCls: "border-red-600 bg-red-600 text-white" },
  { value: "late", label: "遅刻", activeCls: "border-amber-500 bg-amber-500 text-white" },
  { value: "early_leave", label: "早退", activeCls: "border-blue-600 bg-blue-600 text-white" },
];

/** 出欠管理の1行の入力欄 (出欠ボタン・備考・追加項目)。ボタンを押すとその状態で保存し、確認済みになる */
export default function AttendanceForm({
  studentId,
  date,
  current,
  note,
  fields,
  customValues,
}: {
  studentId: string;
  date: string;
  current: AttendanceStatus | null;
  note: string | null;
  fields: FormField[];
  customValues: Record<string, unknown> | null;
}) {
  const [state, formAction, pending] = useActionState<ActionState, FormData>(saveAttendance, {});
  const [open, setOpen] = useState(false);

  const showNote = isVisible(fields, "note");
  const hasCustom = fields.some((f) => !f.builtin && !f.hidden && f.type !== "heading");

  return (
    <form action={formAction} className="space-y-2">
      <input type="hidden" name="student_id" value={studentId} />
      <input type="hidden" name="date" value={date} />
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex overflow-hidden border border-gray-300">
          {BUTTONS.map((b, i) => (
            <button
              key={b.value}
              type="submit"
              name="status"
              value={b.value}
              disabled={pending}
              className={`px-3 py-1.5 text-xs font-semibold transition disabled:opacity-50 ${
                i > 0 ? "border-l border-gray-300" : ""
              } ${current === b.value ? b.activeCls : "bg-white text-gray-600 hover:bg-gray-50"}`}
            >
              {b.label}
            </button>
          ))}
        </div>
        {showNote && (
          <input
            name="note"
            defaultValue={note ?? ""}
            placeholder={`${labelOf(fields, "note", "備考")} (体調不良 等)`}
            className="w-40 rounded-lg border border-gray-300 bg-white px-2.5 py-1.5 text-xs text-gray-900 placeholder:text-gray-400 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-100"
          />
        )}
        {hasCustom && (
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            className="text-xs font-semibold text-brand-600 hover:underline"
          >
            {open ? "追加項目を閉じる" : "追加項目を編集"}
          </button>
        )}
        {pending && <span className="text-xs text-gray-400">保存中…</span>}
        {!pending && state.ok && <span className="text-xs font-semibold text-emerald-600">✓ 保存済</span>}
        {!pending && state.ok && state.parentNotified && (
          <span className="text-xs font-semibold text-brand-600">保護者へ通知しました</span>
        )}
        {!pending && state.ok && state.parentUnlinked && (
          <span className="text-xs font-semibold text-amber-600">保護者未連携のため通知は送信されていません</span>
        )}
        {!pending && state.error && <span className="text-xs font-semibold text-red-600">{state.error}</span>}
      </div>
      {/* 閉じている間も入力欄はフォームに含まれるため、出欠ボタンだけ押しても追加項目の値は消えない */}
      {hasCustom && (
        <div hidden={!open} className="max-w-2xl border border-gray-200 bg-gray-50 p-3">
          <FormFields
            fields={fields}
            values={customValues ?? {}}
            enforceRequired={false}
            only={(f) => !f.builtin}
          />
          <p className="mt-2 text-[11px] text-gray-400">入力後、上の出欠ボタンを押すと保存されます</p>
        </div>
      )}
    </form>
  );
}
