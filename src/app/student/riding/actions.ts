"use server";

import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth";
import { getStudentForUser } from "@/lib/data";
import { adminDb } from "@/lib/supabase/admin";
import { getFormFields } from "@/lib/form-settings";
import { asCustomValues, parseSubmission } from "@/lib/form-config";
import { ridingColumns } from "@/lib/riding-input";
import { writeWithOptionalColumns } from "@/lib/db-compat";
import { NEW_RECORD_COLUMNS } from "@/lib/student-input";

export interface RidingActionState {
  ok?: boolean;
  error?: string;
}

/**
 * 同一生徒 × 同一日 × 同一馬 の報告がすでにあるかを調べる。
 * excludeId を渡すとその報告自身は重複判定から除外する (編集時)。
 */
async function hasDuplicateReport(
  studentId: string,
  reportDate: string,
  horseId: string,
  excludeId?: string
): Promise<boolean> {
  let query = adminDb()
    .from("riding_reports")
    .select("id")
    .eq("student_id", studentId)
    .eq("report_date", reportDate)
    .eq("horse_id", horseId);
  if (excludeId) query = query.neq("id", excludeId);
  const { data } = await query.limit(1);
  return (data ?? []).length > 0;
}

const DUPLICATE_MESSAGE = "その日のその馬の報告は既に提出されています。編集してください。";
const CONFIRMED_MESSAGE = "学校が確認済みの報告は変更できません。修正が必要な場合は担当の職員へお知らせください。";

async function horseExists(horseId: string): Promise<boolean> {
  const { data } = await adminDb().from("horses").select("id").eq("id", horseId).maybeSingle();
  return !!data;
}

function revalidateRiding(horseId?: string | null) {
  revalidatePath("/student/riding");
  revalidatePath("/admin/riding-reports");
  revalidatePath("/admin/horses");
  revalidatePath("/admin");
  if (horseId) revalidatePath(`/admin/horses/${horseId}`);
}

export async function submitRidingReport(_prev: RidingActionState, formData: FormData): Promise<RidingActionState> {
  const profile = await requireRole("student");
  const student = await getStudentForUser(profile.id);
  if (!student) return { error: "生徒情報が登録されていません" };

  const fields = await getFormFields("riding_report");
  const parsed = parseSubmission(fields, formData, { enforceRequired: true });
  if (!parsed.ok) return { error: parsed.error };

  const cols = ridingColumns(parsed.builtin, "insert");
  const horseId = String(cols.horse_id ?? "");
  const reportDate = String(cols.report_date ?? "");
  if (!horseId || !reportDate) return { error: "馬と日付は必須です" };
  if (!(await horseExists(horseId))) return { error: "選択された馬が見つかりません" };
  if (await hasDuplicateReport(student.id, reportDate, horseId)) return { error: DUPLICATE_MESSAGE };

  const db = adminDb();
  const { error } = await writeWithOptionalColumns(
    { ...cols, student_id: student.id, reported_by: profile.id, custom_fields: parsed.custom },
    NEW_RECORD_COLUMNS,
    (p) => db.from("riding_reports").insert(p)
  );
  if (error) return { error: "騎乗報告の送信に失敗しました" };

  revalidateRiding(horseId);
  return { ok: true };
}

/** 自分の報告を読み込み、編集・削除してよいか確かめる */
async function loadOwnReport(id: string, studentId: string) {
  const { data } = await adminDb().from("riding_reports").select("*").eq("id", id).maybeSingle();
  const report = (data as (Record<string, unknown> & { id: string; student_id: string; horse_id: string }) | null) ?? null;
  if (!report) return { error: "対象の騎乗報告が見つかりません" } as const;
  if (report.student_id !== studentId) return { error: "この騎乗報告を変更する権限がありません" } as const;
  if (report.confirmed_at) return { error: CONFIRMED_MESSAGE } as const;
  return { report } as const;
}

/** 自分が提出した騎乗報告を修正する (他人の報告・学校が確認済みの報告は編集できない) */
export async function updateRidingReport(_prev: RidingActionState, formData: FormData): Promise<RidingActionState> {
  const profile = await requireRole("student");
  const student = await getStudentForUser(profile.id);
  if (!student) return { error: "生徒情報が登録されていません" };

  const id = String(formData.get("id") ?? "");
  if (!id) return { error: "不正な操作です" };

  const loaded = await loadOwnReport(id, student.id);
  if ("error" in loaded) return { error: loaded.error };
  const existing = loaded.report;

  const fields = await getFormFields("riding_report");
  const parsed = parseSubmission(fields, formData, {
    enforceRequired: true,
    existingBuiltin: existing,
    existingCustom: asCustomValues(existing.custom_fields),
  });
  if (!parsed.ok) return { error: parsed.error };

  const cols = ridingColumns(parsed.builtin, "update");
  const horseId = String(cols.horse_id ?? existing.horse_id);
  const reportDate = String(cols.report_date ?? existing.report_date);
  if (!(await horseExists(horseId))) return { error: "選択された馬が見つかりません" };
  if (await hasDuplicateReport(student.id, reportDate, horseId, id)) return { error: DUPLICATE_MESSAGE };

  const db = adminDb();
  const { error } = await writeWithOptionalColumns({ ...cols, custom_fields: parsed.custom }, NEW_RECORD_COLUMNS, (p, fallback) => {
    const q = db.from("riding_reports").update(p).eq("id", id).eq("student_id", student.id);
    // 確認と同時に編集されても、確認済みの内容を上書きしない
    return fallback ? q : q.is("confirmed_at", null);
  });
  if (error) return { error: "騎乗報告の更新に失敗しました" };

  revalidateRiding(horseId);
  if (existing.horse_id !== horseId) revalidatePath(`/admin/horses/${existing.horse_id}`);
  return { ok: true };
}

/** 自分が提出した騎乗報告を削除する (他人の報告・学校が確認済みの報告は削除できない) */
export async function deleteRidingReport(_prev: RidingActionState, formData: FormData): Promise<RidingActionState> {
  const profile = await requireRole("student");
  const student = await getStudentForUser(profile.id);
  if (!student) return { error: "生徒情報が登録されていません" };

  const id = String(formData.get("id") ?? "");
  if (!id) return { error: "不正な操作です" };

  const loaded = await loadOwnReport(id, student.id);
  if ("error" in loaded) return { error: loaded.error };

  const { error } = await adminDb().from("riding_reports").delete().eq("id", id).eq("student_id", student.id);
  if (error) return { error: "騎乗報告の削除に失敗しました" };

  revalidateRiding(loaded.report.horse_id);
  return { ok: true };
}
