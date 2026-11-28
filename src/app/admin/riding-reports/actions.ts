"use server";

import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth";
import { adminDb } from "@/lib/supabase/admin";
import { getFormFields } from "@/lib/form-settings";
import { asCustomValues, parseSubmission } from "@/lib/form-config";
import { ridingColumns } from "@/lib/riding-input";
import { MIGRATION_REQUIRED_MESSAGE, isMissingColumnError, writeWithOptionalColumns } from "@/lib/db-compat";
import { NEW_RECORD_COLUMNS, confirmedBy } from "@/lib/student-input";

export interface ActionState {
  ok?: boolean;
  error?: string;
  /** 確認済みにした件数 */
  count?: number;
}

/** 馬の評価集計ページも作り直す */
function revalidateRelated(horseId?: string | null) {
  revalidatePath("/admin/riding-reports");
  revalidatePath("/student/riding");
  revalidatePath("/admin/horses");
  revalidatePath("/admin");
  if (horseId) revalidatePath(`/admin/horses/${horseId}`);
}

async function studentAndHorseExist(studentId: string, horseId: string): Promise<string | null> {
  const db = adminDb();
  const [{ data: s }, { data: h }] = await Promise.all([
    db.from("students").select("id").eq("id", studentId).maybeSingle(),
    db.from("horses").select("id").eq("id", horseId).maybeSingle(),
  ]);
  if (!s) return "選択された生徒が見つかりません";
  if (!h) return "選択された馬が見つかりません";
  return null;
}

/** 職員が代理で登録する (職員の登録は確認済みとして扱う) */
export async function createRidingReport(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const profile = await requireRole("admin");

  const student_id = String(formData.get("student_id") ?? "");
  if (!student_id) return { error: "生徒を選択してください" };

  const fields = await getFormFields("riding_report");
  const parsed = parseSubmission(fields, formData, { enforceRequired: true });
  if (!parsed.ok) return { error: parsed.error };
  const cols = ridingColumns(parsed.builtin, "insert");
  const horse_id = String(cols.horse_id ?? "");
  if (!horse_id || !cols.report_date) return { error: "馬と日付を入力してください" };

  const missing = await studentAndHorseExist(student_id, horse_id);
  if (missing) return { error: missing };

  const db = adminDb();
  const { error } = await writeWithOptionalColumns(
    { ...cols, student_id, reported_by: profile.id, custom_fields: parsed.custom, ...confirmedBy(profile.id) },
    NEW_RECORD_COLUMNS,
    (p) => db.from("riding_reports").insert(p)
  );
  if (error) return { error: "登録に失敗しました" };

  revalidateRelated(horse_id);
  return { ok: true };
}

/** 騎乗報告を修正する (職員は全ての報告を編集できる。職員が修正した報告は確認済みになる) */
export async function updateRidingReport(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const profile = await requireRole("admin");

  const id = String(formData.get("id") ?? "");
  const student_id = String(formData.get("student_id") ?? "");
  if (!id) return { error: "対象の報告が不明です" };
  if (!student_id) return { error: "生徒を選択してください" };

  const db = adminDb();
  const { data: existingData } = await db.from("riding_reports").select("*").eq("id", id).maybeSingle();
  const existing = (existingData as (Record<string, unknown> & { id: string; horse_id: string; confirmed_at?: string | null }) | null) ?? null;
  if (!existing) return { error: "対象の騎乗報告が見つかりません" };

  const fields = await getFormFields("riding_report");
  const parsed = parseSubmission(fields, formData, {
    enforceRequired: true,
    existingBuiltin: existing,
    existingCustom: asCustomValues(existing.custom_fields),
  });
  if (!parsed.ok) return { error: parsed.error };
  const cols = ridingColumns(parsed.builtin, "update");
  const horse_id = String(cols.horse_id ?? existing.horse_id);

  const missing = await studentAndHorseExist(student_id, horse_id);
  if (missing) return { error: missing };

  const { error } = await writeWithOptionalColumns(
    {
      ...cols,
      student_id,
      custom_fields: parsed.custom,
      // 確認済みの報告を直した場合は最初の確認日時を残す
      ...(existing.confirmed_at ? {} : confirmedBy(profile.id)),
    },
    NEW_RECORD_COLUMNS,
    (p) => db.from("riding_reports").update(p).eq("id", id)
  );
  if (error) return { error: "更新に失敗しました" };

  revalidateRelated(horse_id);
  // 馬を付け替えた場合は元の馬の集計も作り直す
  if (existing.horse_id && existing.horse_id !== horse_id) revalidatePath(`/admin/horses/${existing.horse_id}`);
  return { ok: true };
}

/** 騎乗報告を削除する (職員は全ての報告を削除できる) */
export async function deleteRidingReport(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireRole("admin");

  const id = String(formData.get("id") ?? "");
  if (!id) return { error: "対象の報告が不明です" };

  const db = adminDb();
  const { data: existingData } = await db.from("riding_reports").select("id, horse_id").eq("id", id).maybeSingle();
  const existing = (existingData as { id: string; horse_id: string } | null) ?? null;

  const { error } = await db.from("riding_reports").delete().eq("id", id);
  if (error) return { error: "削除に失敗しました" };

  revalidateRelated(existing?.horse_id);
  return { ok: true };
}

/** 生徒が提出した騎乗報告を確認済みにする (ids は1件でも複数でもよい) */
export async function confirmRidingReports(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const profile = await requireRole("admin");
  const ids = formData
    .getAll("ids")
    .map((v) => String(v))
    .filter((v) => /^[0-9a-f-]{36}$/i.test(v));
  if (ids.length === 0) return { error: "確認する報告がありません" };

  const { data, error } = await adminDb()
    .from("riding_reports")
    .update(confirmedBy(profile.id))
    .in("id", ids)
    .is("confirmed_at", null)
    .select("id");
  if (isMissingColumnError(error)) return { error: MIGRATION_REQUIRED_MESSAGE };
  if (error) return { error: "確認の登録に失敗しました" };

  revalidateRelated();
  return { ok: true, count: (data ?? []).length };
}
