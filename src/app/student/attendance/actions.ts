"use server";

import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth";
import { getStudentForUser } from "@/lib/data";
import { adminDb } from "@/lib/supabase/admin";
import { shiftDate, toDateInput } from "@/lib/format";
import { getFormFields } from "@/lib/form-settings";
import { asCustomValues, isVisible, parseSubmission } from "@/lib/form-config";
import { writeWithOptionalColumns } from "@/lib/db-compat";
import { NEW_RECORD_COLUMNS } from "@/lib/student-input";
import type { AttendanceRecord, AttendanceStatus } from "@/lib/types";

export interface AttendanceInputState {
  ok?: boolean;
  error?: string;
  message?: string;
}

/** 生徒が自分で入力できる期間 (今日を含む直近の日数) */
const SELF_INPUT_DAYS = 7;

const LOCKED_MESSAGE =
  "この日の出欠は学校で登録・確認済みのため変更できません。変更が必要な場合は学校へ連絡してください。";

function revalidateAttendance() {
  revalidatePath("/student/attendance");
  revalidatePath("/student");
  revalidatePath("/parent/attendance");
  revalidatePath("/parent");
  revalidatePath("/admin/attendance");
  revalidatePath("/admin/attendance/monthly");
  revalidatePath("/admin");
}

/** 在校生が自分の出欠を入力・修正する (学校が登録・確認済みの日は変更できない) */
export async function submitAttendance(
  _prev: AttendanceInputState,
  formData: FormData
): Promise<AttendanceInputState> {
  const profile = await requireRole("student");
  const student = await getStudentForUser(profile.id);
  if (!student) return { error: "生徒情報が登録されていません" };
  if (student.status !== "enrolled") return { error: "在籍中の生徒のみ出欠を入力できます" };

  const date = String(formData.get("date") ?? "").trim();
  const today = toDateInput();
  const earliest = shiftDate(today, -(SELF_INPUT_DAYS - 1));
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return { error: "日付を入力してください" };
  if (date > today) return { error: "未来の日付は入力できません。事前の欠席・遅刻・早退は「欠席連絡」から届け出てください" };
  if (date < earliest) return { error: `入力できるのは直近${SELF_INPUT_DAYS}日間です。それより前の日付は学校へ連絡してください` };

  const db = adminDb();
  const { data: existingData } = await db
    .from("attendance_records")
    .select("*")
    .eq("student_id", student.id)
    .eq("date", date)
    .maybeSingle();
  const existing = (existingData as AttendanceRecord | null) ?? null;
  if (existing && (existing.recorded_by !== profile.id || existing.confirmed_at)) return { error: LOCKED_MESSAGE };

  const fields = await getFormFields("attendance");
  const parsed = parseSubmission(fields, formData, {
    enforceRequired: true,
    existingBuiltin: existing as unknown as Record<string, unknown> | null,
    existingCustom: asCustomValues(existing?.custom_fields),
  });
  if (!parsed.ok) return { error: parsed.error };

  const status = parsed.builtin.status as AttendanceStatus;
  const note = isVisible(fields, "note") ? ((parsed.builtin.note as string | null) ?? null) : (existing?.note ?? null);

  if (existing) {
    // 確認と同時に修正されても、学校が確認した内容は上書きしない
    let updated = 0;
    const { error } = await writeWithOptionalColumns(
      { status, note, custom_fields: parsed.custom },
      NEW_RECORD_COLUMNS,
      async (p, fallback) => {
        let q = db.from("attendance_records").update(p).eq("id", existing.id).eq("recorded_by", profile.id);
        if (!fallback) q = q.is("confirmed_at", null);
        const res = await q.select("id");
        updated = (res.data ?? []).length;
        return res;
      }
    );
    if (error) return { error: "保存に失敗しました" };
    if (updated === 0) return { error: LOCKED_MESSAGE };
  } else {
    const { error } = await writeWithOptionalColumns(
      { student_id: student.id, date, status, note, recorded_by: profile.id, custom_fields: parsed.custom },
      NEW_RECORD_COLUMNS,
      (p) => db.from("attendance_records").insert(p)
    );
    if (error?.code === "23505") return { error: "この日の出欠は既に登録されています。画面を更新してください" };
    if (error) return { error: "保存に失敗しました" };
  }

  revalidateAttendance();
  return {
    ok: true,
    message: `${date.replace(/-/g, "/")} の出欠を${existing ? "修正" : "入力"}しました。学校が確認します。`,
  };
}

/** 自分で入力した出欠 (学校の確認前) を取り消す */
export async function withdrawAttendance(
  _prev: AttendanceInputState,
  formData: FormData
): Promise<AttendanceInputState> {
  const profile = await requireRole("student");
  const student = await getStudentForUser(profile.id);
  if (!student) return { error: "生徒情報が登録されていません" };

  const id = String(formData.get("id") ?? "");
  if (!id) return { error: "不正な操作です" };

  const db = adminDb();
  const { data: existingData } = await db.from("attendance_records").select("*").eq("id", id).maybeSingle();
  const existing = (existingData as AttendanceRecord | null) ?? null;
  if (!existing || existing.student_id !== student.id) return { error: "対象の出欠が見つかりません" };
  if (existing.recorded_by !== profile.id || existing.confirmed_at) return { error: LOCKED_MESSAGE };

  let q = db.from("attendance_records").delete().eq("id", id).eq("student_id", student.id).eq("recorded_by", profile.id);
  if (existing.confirmed_at !== undefined) q = q.is("confirmed_at", null);
  const { error } = await q;
  if (error) return { error: "取り消しに失敗しました" };

  revalidateAttendance();
  return { ok: true, message: "出欠の入力を取り消しました" };
}
