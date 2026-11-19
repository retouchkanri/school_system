"use server";

import crypto from "crypto";
import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth";
import { adminDb } from "@/lib/supabase/admin";
import { notifyBoth } from "@/lib/notify";
import { uploadAvatarFile } from "@/lib/avatar";
import type { Profile, UserRole } from "@/lib/types";

export interface ActionState {
  ok?: boolean;
  error?: string;
  message?: string;
  password?: string;
}

const ROLES: UserRole[] = ["admin", "applicant", "student", "parent", "supporter"];

function genTempPassword(): string {
  // 暗号学的に安全な乱数で12桁の仮パスワードを生成 (紛らわしい文字は除外)
  const chars = "abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = crypto.randomBytes(12);
  return `baji-${Array.from(bytes, (b) => chars[b % chars.length]).join("")}`;
}

async function countAdmins(): Promise<number> {
  const { count } = await adminDb().from("profiles").select("id", { count: "exact", head: true }).eq("role", "admin");
  return count ?? 0;
}

const ROLE_LABELS: Record<UserRole, string> = {
  admin: "管理者",
  applicant: "入学希望者",
  student: "在校生",
  parent: "保護者",
  supporter: "一口支援者",
};

const MIN_PASSWORD_LENGTH = 8;

/**
 * profiles(id) を参照している列 (supabase/schema.sql)。
 * 外部キーに ON DELETE 指定が無いため、ユーザー削除前に null へ戻して連携を外す。
 * 記録そのもの (生徒・出欠・報告など) は残り、「作成者/担当者/連携アカウント」が空欄になる。
 */
const PROFILE_REFERENCES: [table: string, column: string][] = [
  ["students", "user_id"],
  ["students", "parent_user_id"],
  ["leads", "user_id"],
  ["leads", "assigned_staff"],
  ["supporters", "user_id"],
  ["payments", "confirmed_by"],
  ["announcements", "created_by"],
  ["attendance_records", "recorded_by"],
  ["riding_reports", "reported_by"],
  ["bulk_messages", "sent_by"],
  ["grade_records", "recorded_by"],
  ["competency_assessments", "recorded_by"],
  ["career_records", "created_by"],
  ["reimbursements", "created_by"],
  ["absence_requests", "submitted_by"],
  ["absence_requests", "handled_by"],
  ["horse_movements", "created_by"],
  ["horse_vaccinations", "created_by"],
  ["horse_farrier_records", "created_by"],
  ["injury_records", "recorded_by"],
  ["insurance_claims", "submitted_by"],
  ["insurance_claims", "handled_by"],
  ["shared_photos", "created_by"],
];

/** ユーザーの新規追加 (全ロール対応。パスワード未入力なら仮パスワードを自動発行) */
export async function createUserAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireRole("admin");
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const fullName = String(formData.get("full_name") ?? "").trim();
  const phone = String(formData.get("phone") ?? "").trim();
  const lineId = String(formData.get("line_id") ?? "").trim();
  const role = String(formData.get("role") ?? "") as UserRole;
  const inputPassword = String(formData.get("password") ?? "");
  const notify = formData.get("notify") === "on";
  if (!email || !fullName) return { error: "メールアドレスと氏名は必須です" };
  if (!ROLES.includes(role)) return { error: "ロールを選択してください" };
  if (inputPassword && inputPassword.length < MIN_PASSWORD_LENGTH) {
    return { error: `パスワードは${MIN_PASSWORD_LENGTH}文字以上で入力してください` };
  }

  // 大文字小文字を区別せず重複チェック (ilike のワイルドカード % _ はエスケープ)
  const { data: existing } = await adminDb()
    .from("profiles")
    .select("id")
    .ilike("email", email.replace(/[\\%_]/g, "\\$&"))
    .limit(1);
  if (existing && existing.length > 0) return { error: "このメールアドレスは既に登録されています" };

  const password = inputPassword || genTempPassword();
  const db = adminDb();
  const { data: created, error: createError } = await db.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { full_name: fullName },
  });
  if (createError || !created.user) {
    return { error: "アカウント作成に失敗しました(既に同じメールのユーザーが存在する可能性があります)" };
  }

  const { error: profileError } = await db.from("profiles").insert({
    id: created.user.id,
    role,
    full_name: fullName,
    email,
    phone: phone || null,
    line_id: lineId || null,
  });
  if (profileError) {
    // auth 側の孤児ユーザーを残さない (残ると同メールで恒久的に再登録不能になる)
    await db.auth.admin.deleteUser(created.user.id);
    return { error: "プロフィールの作成に失敗しました" };
  }

  if (notify) {
    await notifyBoth(
      email,
      lineId || null,
      "【東関東馬事学院】アカウント発行のお知らせ",
      `${fullName}様\n\n${ROLE_LABELS[role]}アカウントを発行しました。以下の情報でログインしてください。\n\nログインID: ${email}\n${inputPassword ? "パスワード" : "仮パスワード"}: ${password}\n\nログイン後、パスワードは「アカウント設定」からいつでも変更いただけます。`,
      "account_issued"
    );
  }

  revalidatePath("/admin/users");
  revalidatePath("/admin/students");
  return {
    ok: true,
    message: `${ROLE_LABELS[role]}アカウントを追加しました${notify ? "(本人へ通知済み)" : ""}`,
    // 管理者が自分で入力したパスワードは画面に再表示しない
    password: inputPassword ? undefined : password,
  };
}

/** 既存ユーザーの氏名・電話・LINE ID・ロールの編集 */
export async function updateUserAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const me = await requireRole("admin");
  const id = String(formData.get("id") ?? "");
  const fullName = String(formData.get("full_name") ?? "").trim();
  const phone = String(formData.get("phone") ?? "").trim();
  const lineId = String(formData.get("line_id") ?? "").trim();
  const role = String(formData.get("role") ?? "") as UserRole;
  if (!id || !fullName) return { error: "氏名は必須です" };
  if (!ROLES.includes(role)) return { error: "ロールが不正です" };

  if (id === me.id && role !== "admin") {
    return { error: "自分自身の権限は変更できません" };
  }

  const { data: targetData } = await adminDb().from("profiles").select("*").eq("id", id).maybeSingle();
  const target = targetData as Profile | null;
  if (!target) return { error: "対象のユーザーが見つかりません" };

  if (target.role === "admin" && role !== "admin") {
    const adminCount = await countAdmins();
    if (adminCount <= 1) return { error: "最後の管理者の権限は変更できません" };
  }

  const updates: Record<string, string | null> = {
    full_name: fullName,
    phone: phone || null,
    line_id: lineId || null,
    role,
  };

  const avatarFile = formData.get("avatar");
  if (avatarFile instanceof File && avatarFile.size > 0) {
    const uploaded = await uploadAvatarFile(id, avatarFile);
    if (typeof uploaded === "object") return { error: uploaded.error };
    updates.avatar_url = uploaded;
  }

  const { error } = await adminDb().from("profiles").update(updates).eq("id", id);
  if (error) return { error: "保存に失敗しました" };

  revalidatePath("/admin/users");
  revalidatePath(`/admin/users/${id}`);
  revalidatePath("/admin", "layout");
  return { ok: true, message: "保存しました" };
}

/** パスワード再発行 (新しい仮パスワードを発行し本人へ通知) */
export async function resetPasswordAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireRole("admin");
  const id = String(formData.get("id") ?? "");
  if (!id) return { error: "ユーザーIDが不正です" };

  const { data: targetData } = await adminDb().from("profiles").select("*").eq("id", id).maybeSingle();
  const target = targetData as Profile | null;
  if (!target || !target.email) return { error: "対象のユーザーが見つかりません" };

  const password = genTempPassword();
  const { error } = await adminDb().auth.admin.updateUserById(id, { password });
  if (error) return { error: "パスワードの再発行に失敗しました" };

  await notifyBoth(
    target.email,
    target.line_id,
    "【東関東馬事学院】パスワード再発行のお知らせ",
    `${target.full_name}様\n\n新しい仮パスワードを発行しました。\n\nログインID: ${target.email}\n仮パスワード: ${password}\n\nログイン後、パスワードは「アカウント設定」からいつでも変更いただけます。`,
    "password_reset"
  );

  revalidatePath("/admin/users");
  revalidatePath(`/admin/users/${id}`);
  return { ok: true, message: "新しい仮パスワードを発行しました", password };
}

/** ユーザーアカウントの削除 */
export async function deleteUserAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const me = await requireRole("admin");
  const id = String(formData.get("id") ?? "");
  if (!id) return { error: "ユーザーIDが不正です" };
  if (id === me.id) return { error: "自分自身は削除できません" };

  const { data: targetData } = await adminDb().from("profiles").select("role").eq("id", id).maybeSingle();
  const target = targetData as { role: UserRole } | null;
  if (!target) return { error: "対象のユーザーが見つかりません" };

  if (target.role === "admin") {
    const adminCount = await countAdmins();
    if (adminCount <= 1) return { error: "最後の管理者は削除できません" };
  }

  // 生徒・リード・各種記録からの参照を外してから削除する (外さないと外部キー制約で削除できない)
  const db = adminDb();
  for (const [table, column] of PROFILE_REFERENCES) {
    const { error } = await db.from(table).update({ [column]: null }).eq(column, id);
    // 未適用のテーブル (古いDB) は無視する
    if (error && !/does not exist|schema cache/i.test(error.message)) {
      return { error: `削除に失敗しました(${table} の連携解除に失敗: ${error.message})` };
    }
  }

  const { error } = await db.auth.admin.deleteUser(id);
  if (error) return { error: `削除に失敗しました: ${error.message}` };

  revalidatePath("/admin/users");
  revalidatePath("/admin/students");
  return { ok: true, message: "ユーザーを削除しました" };
}
