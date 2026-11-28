"use client";

import Link from "next/link";
import { useActionState, useEffect } from "react";
import { Field, inputCls, btnPrimary, btnSmall } from "@/components/ui";
import { showErrorToast, showSuccessToast } from "@/lib/toast";
import { linkStudentAction, unlinkStudentAction, type ActionState } from "../actions";

export interface LinkStudentOption {
  id: string;
  name: string;
  student_number: string;
  /** 在校生アカウントなら本人アカウント、保護者アカウントなら保護者アカウントが既に連携されているか */
  taken: boolean;
}

function UnlinkButton({ userId, studentId, studentName }: { userId: string; studentId: string; studentName: string }) {
  const [state, formAction, pending] = useActionState<ActionState, FormData>(unlinkStudentAction, {});
  useEffect(() => {
    if (state.error) showErrorToast(state.error);
    if (state.ok) showSuccessToast(state.message ?? "連携を解除しました");
  }, [state]);
  return (
    <form
      action={formAction}
      onSubmit={(e) => {
        if (!window.confirm(`「${studentName}」との連携を解除します。生徒情報や記録は削除されません。よろしいですか?`)) {
          e.preventDefault();
        }
      }}
    >
      <input type="hidden" name="user_id" value={userId} />
      <input type="hidden" name="student_id" value={studentId} />
      <button type="submit" disabled={pending} className={btnSmall}>
        {pending ? "解除中…" : "連携を解除"}
      </button>
    </form>
  );
}

/** 在校生・保護者アカウントと生徒情報の連携 (連携しないと各メニューで「生徒情報が登録されていません」と表示される) */
export default function StudentLinkCard({
  userId,
  role,
  linked,
  options,
}: {
  userId: string;
  role: "student" | "parent";
  linked: { id: string; name: string; student_number: string }[];
  options: LinkStudentOption[];
}) {
  const [state, formAction, pending] = useActionState<ActionState, FormData>(linkStudentAction, {});
  const canLinkMore = role === "parent" || linked.length === 0;
  const choices = options.filter((o) => !linked.some((l) => l.id === o.id));

  return (
    <div className="space-y-4">
      {linked.length === 0 ? (
        <p className="border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          まだ生徒情報と連携していません。連携するまで、このアカウントでログインしても
          「生徒情報が登録されていません」と表示され、各メニューを利用できません。
        </p>
      ) : (
        <ul className="divide-y divide-gray-100 border border-gray-200">
          {linked.map((s) => (
            <li key={s.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-sm">
              <Link href={`/admin/students/${s.id}`} className="font-semibold text-brand-700 hover:underline">
                {s.name}
                <span className="ml-2 font-mono text-xs text-gray-400">{s.student_number}</span>
              </Link>
              <UnlinkButton userId={userId} studentId={s.id} studentName={s.name} />
            </li>
          ))}
        </ul>
      )}

      {canLinkMore ? (
        <form action={formAction} className="space-y-3">
          <input type="hidden" name="user_id" value={userId} />
          <Field label={role === "student" ? "連携する生徒(本人)" : "連携する生徒(お子様)"} required>
            <select name="student_id" required defaultValue="" className={inputCls}>
              <option value="" disabled>
                選択してください
              </option>
              {choices.map((o) => (
                <option key={o.id} value={o.id} disabled={role === "student" && o.taken}>
                  {o.name}({o.student_number})
                  {o.taken ? (role === "student" ? " ※本人アカウント連携済み" : " ※保護者連携済み(置き換え)") : ""}
                </option>
              ))}
            </select>
          </Field>
          <div className="flex flex-wrap items-center gap-3">
            <button type="submit" disabled={pending} className={btnPrimary}>
              {pending ? "連携中…" : "生徒情報と連携する"}
            </button>
            {state.ok && <span className="text-sm text-emerald-700">✓ {state.message}</span>}
            {state.error && <span className="text-sm text-red-600">{state.error}</span>}
          </div>
          {role === "parent" && (
            <p className="text-xs text-gray-400">兄弟姉妹がいる場合は、複数の生徒と連携できます。</p>
          )}
        </form>
      ) : (
        <p className="text-xs text-gray-400">在校生の本人アカウントは1人の生徒にのみ連携できます。</p>
      )}
    </div>
  );
}
