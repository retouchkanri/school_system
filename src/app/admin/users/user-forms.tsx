"use client";

import { useActionState, useEffect, useState } from "react";
import { Field, inputCls, btnPrimary, btnDanger } from "@/components/ui";
import { showErrorToast, showSuccessToast } from "@/lib/toast";
import { createUserAction, deleteUserAction, type ActionState } from "./actions";
import type { UserRole } from "@/lib/types";

const ROLE_OPTIONS: { value: UserRole; label: string; hint: string }[] = [
  { value: "student", label: "在校生", hint: "ログイン後 /student。作成後に「生徒管理」で生徒情報と連携してください" },
  { value: "parent", label: "保護者", hint: "ログイン後 /parent。作成後に「生徒管理」で保護者として連携してください" },
  { value: "applicant", label: "入学希望者", hint: "ログイン後 /mypage" },
  { value: "supporter", label: "一口支援者", hint: "ログイン後 /supporter" },
  { value: "admin", label: "管理者・職員", hint: "ログイン後 /admin。すべての管理機能を利用できます" },
];

function Feedback({ state }: { state: ActionState }) {
  if (state.error) return <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">{state.error}</p>;
  if (state.ok) {
    return (
      <div className="space-y-2">
        <p className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-700">{state.message ?? "保存しました"}</p>
        {state.password && (
          <div className="border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
            仮パスワード: <span className="font-mono text-base font-bold">{state.password}</span>
            <p className="mt-1 text-xs text-amber-600">この画面を閉じると再表示できません。必要に応じて控えてください。</p>
          </div>
        )}
      </div>
    );
  }
  return null;
}

export function CreateUserForm() {
  const [state, formAction, pending] = useActionState<ActionState, FormData>(createUserAction, {});
  const [role, setRole] = useState<UserRole>("student");

  useEffect(() => {
    if (state.ok) setRole("student");
  }, [state]);

  return (
    <form action={formAction} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Field label="ロール" required>
          <select
            name="role"
            required
            value={role}
            onChange={(e) => setRole(e.target.value as UserRole)}
            className={inputCls}
          >
            {ROLE_OPTIONS.map((r) => (
              <option key={r.value} value={r.value}>
                {r.label}
              </option>
            ))}
          </select>
          <p className="mt-1 text-xs text-gray-400">{ROLE_OPTIONS.find((r) => r.value === role)?.hint}</p>
        </Field>
        <Field label="メールアドレス(ログインID)" required>
          <input name="email" type="email" required className={inputCls} placeholder="taro@example.com" />
        </Field>
        <Field label="氏名" required>
          <input name="full_name" required className={inputCls} placeholder="山田 太郎" />
        </Field>
        <Field label="パスワード">
          <input
            name="password"
            type="text"
            minLength={8}
            autoComplete="new-password"
            className={inputCls}
            placeholder="空欄なら仮パスワードを自動発行"
          />
          <p className="mt-1 text-xs text-gray-400">8文字以上。生年月日(例: 20100401)なども設定できます</p>
        </Field>
        <Field label="電話番号">
          <input name="phone" className={inputCls} placeholder="090-0000-0000" />
        </Field>
        <Field label="LINE ID">
          <input name="line_id" className={inputCls} />
        </Field>
      </div>
      <label className="flex cursor-pointer items-center gap-2 text-sm text-gray-700">
        <input type="checkbox" name="notify" defaultChecked className="accent-brand-600" />
        ログイン情報を本人へメール・LINEで通知する
      </label>
      <div className="flex items-center gap-3">
        <button type="submit" disabled={pending} className={btnPrimary}>
          {pending ? "追加中…" : "ユーザーを追加"}
        </button>
      </div>
      <Feedback state={state} />
    </form>
  );
}

export function DeleteUserForm({ userId, userName }: { userId: string; userName: string }) {
  const [state, formAction, pending] = useActionState<ActionState, FormData>(deleteUserAction, {});

  useEffect(() => {
    if (state.error) showErrorToast(state.error);
    if (state.ok) showSuccessToast(state.message ?? "ユーザーを削除しました");
  }, [state]);

  return (
    <form
      action={formAction}
      onSubmit={(e) => {
        if (
          !window.confirm(
            `「${userName}」のログインアカウントを削除します。この操作は取り消せません。\n\n` +
              `※ 生徒情報や出欠などの記録は削除されず、このアカウントとの連携だけが外れます。\nよろしいですか?`
          )
        ) {
          e.preventDefault();
        }
      }}
    >
      <input type="hidden" name="id" value={userId} />
      <button type="submit" disabled={pending} className={btnDanger}>
        {pending ? "削除中…" : "削除"}
      </button>
    </form>
  );
}
