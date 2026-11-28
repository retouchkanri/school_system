"use server";

import crypto from "crypto";
import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth";
import { adminDb } from "@/lib/supabase/admin";
import { notifyBoth } from "@/lib/notify";
import { uploadAvatarFile } from "@/lib/avatar";
import type { Profile, Student, UserRole } from "@/lib/types";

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

  // 在校生・保護者は生徒情報と連携しないと各メニューが使えないため、作成と同時に連携できるようにする
  const linkStudentId = String(formData.get("link_student_id") ?? "").trim();
  let linkNote = "";
  if (linkStudentId && (role === "student" || role === "parent")) {
    const linked = await linkAccountToStudent(created.user.id, role, linkStudentId);
    linkNote = linked.error ? `。※ 生徒情報との連携はできませんでした: ${linked.error}` : `。${linked.message}`;
  } else if (role === "student" || role === "parent") {
    linkNote = "。※ まだ生徒情報と連携していません(ユーザー詳細画面から連携してください)";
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
    message: `${ROLE_LABELS[role]}アカウントを追加しました${notify ? "(本人へ通知済み)" : ""}${linkNote}`,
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

type LinkTarget = Pick<Student, "id" | "name" | "student_number" | "user_id" | "parent_user_id">;

function revalidateLink(userId: string, studentId: string) {
  revalidatePath("/admin/users");
  revalidatePath(`/admin/users/${userId}`);
  revalidatePath("/admin/students");
  revalidatePath(`/admin/students/${studentId}`);
}

/**
 * アカウントを生徒情報に連携する (在校生 = 本人アカウント、保護者 = 保護者アカウント)。
 * 連携すると、在校生・保護者ポータルの各メニューでその生徒の情報が表示される。
 */
async function linkAccountToStudent(
  userId: string,
  role: UserRole,
  studentId: string
): Promise<{ error?: string; message?: string }> {
  if (role !== "student" && role !== "parent") {
    return { error: "在校生・保護者のアカウントのみ生徒情報と連携できます" };
  }
  const db = adminDb();
  const { data: studentData } = await db
    .from("students")
    .select("id, name, student_number, user_id, parent_user_id")
    .eq("id", studentId)
    .maybeSingle();
  const student = (studentData as LinkTarget | null) ?? null;
  if (!student) return { error: "連携する生徒が見つかりません" };
  const label = `「${student.name}(${student.student_number})」`;

  if (role === "student") {
    if (student.user_id === userId) return { message: `${label}と連携済みです` };
    if (student.user_id) {
      return { error: `${label}には既に別の本人アカウントが連携されています。変更する場合は生徒詳細画面から行ってください` };
    }
    const { data: other } = await db.from("students").select("name").eq("user_id", userId).limit(1);
    if (other && other.length > 0) {
      return { error: `このアカウントは既に「${(other[0] as { name: string }).name}」と連携しています。先に連携を解除してください` };
    }
    const { data: updated, error } = await db
      .from("students")
      .update({ user_id: userId })
      .eq("id", studentId)
      .is("user_id", null)
      .select("id");
    if (error || !updated || updated.length === 0) return { error: "連携に失敗しました" };
    revalidateLink(userId, studentId);
    return { message: `${label}と連携しました` };
  }

  if (student.parent_user_id === userId) return { message: `${label}と連携済みです` };
  const replaced = !!student.parent_user_id;
  const { error } = await db.from("students").update({ parent_user_id: userId }).eq("id", studentId);
  if (error) return { error: "連携に失敗しました" };
  revalidateLink(userId, studentId);
  return {
    message: `${label}の保護者として連携しました${replaced ? "(以前の保護者アカウントとの連携は外れました)" : ""}`,
  };
}

async function roleOf(userId: string): Promise<UserRole | null> {
  const { data } = await adminDb().from("profiles").select("role").eq("id", userId).maybeSingle();
  return ((data as { role: UserRole } | null) ?? null)?.role ?? null;
}

/** ユーザー詳細画面から、在校生・保護者アカウントを生徒情報に連携する */
export async function linkStudentAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireRole("admin");
  const userId = String(formData.get("user_id") ?? "");
  const studentId = String(formData.get("student_id") ?? "");
  if (!userId || !studentId) return { error: "連携する生徒を選択してください" };

  const role = await roleOf(userId);
  if (!role) return { error: "対象のユーザーが見つかりません" };

  const res = await linkAccountToStudent(userId, role, studentId);
  if (res.error) return { error: res.error };
  return { ok: true, message: res.message };
}

/** 生徒情報との連携を解除する (生徒情報・記録は残る) */
export async function unlinkStudentAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireRole("admin");
  const userId = String(formData.get("user_id") ?? "");
  const studentId = String(formData.get("student_id") ?? "");
  if (!userId || !studentId) return { error: "不正な操作です" };

  const role = await roleOf(userId);
  if (role !== "student" && role !== "parent") return { error: "在校生・保護者のアカウントではありません" };
  const column = role === "student" ? "user_id" : "parent_user_id";

  const { error } = await adminDb()
    .from("students")
    .update({ [column]: null })
    .eq("id", studentId)
    .eq(column, userId);
  if (error) return { error: "連携の解除に失敗しました" };

  revalidateLink(userId, studentId);
  return { ok: true, message: "連携を解除しました" };
}
