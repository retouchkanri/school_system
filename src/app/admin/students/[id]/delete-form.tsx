"use client";

import { useActionState } from "react";
import { Field, inputCls, btnDanger } from "@/components/ui";
import { deleteStudent, type ActionState } from "./actions";

export default function DeleteStudentForm({
  studentId,
  studentName,
  studentNumber,
}: {
  studentId: string;
  studentName: string;
  studentNumber: string;
}) {
  const [state, formAction, pending] = useActionState<ActionState, FormData>(deleteStudent, {});

  return (
    <form
      action={formAction}
      onSubmit={(e) => {
        if (!window.confirm(`「${studentName}」の生徒情報と関連する記録をすべて削除します。この操作は取り消せません。よろしいですか?`)) {
          e.preventDefault();
        }
      }}
      className="space-y-3"
    >
      <input type="hidden" name="id" value={studentId} />
      <p className="text-sm text-gray-600">
        生徒情報と、出欠・食事・騎乗報告・研修・外泊届・成績・進路・諸経費・学費などの関連記録をすべて削除します。
      </p>
      <p className="text-xs text-gray-400">
        ※ 卒業・退学の場合は削除せず、「情報の編集」で在籍状況を変更すると記録を残せます。
        本人・保護者のログインアカウントは残ります(削除は「ユーザー管理」から)。
      </p>
      <Field label={`確認のため学籍番号「${studentNumber}」を入力`} required>
        <input name="confirm_number" required autoComplete="off" className={inputCls} placeholder={studentNumber} />
      </Field>
      {state.error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">{state.error}</p>}
      <div className="flex justify-end">
        <button type="submit" disabled={pending} className={btnDanger}>
          {pending ? "削除中…" : "この生徒を削除する"}
        </button>
      </div>
    </form>
  );
}
