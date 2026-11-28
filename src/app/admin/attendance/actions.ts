"use server";

import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth";
import { adminDb } from "@/lib/supabase/admin";
import { notifyBoth } from "@/lib/notify";
import { siteOrigin } from "@/lib/url";
import { ATTENDANCE_STATUS_LABELS } from "@/lib/constants";
import { getFormFields } from "@/lib/form-settings";
import { asCustomValues, isVisible, parseSubmission } from "@/lib/form-config";
import { MIGRATION_REQUIRED_MESSAGE, isMissingColumnError, writeWithOptionalColumns } from "@/lib/db-compat";
import { NEW_RECORD_COLUMNS, confirmedBy, getRecorders, isAwaitingConfirmation } from "@/lib/student-input";
import type { AttendanceRecord, AttendanceStatus, Profile, Student } from "@/lib/types";

export interface ActionState {
  ok?: boolean;
  error?: string;
  /** 保護者への通知を実際に送信できたか (欠席・遅刻・早退へ変更したときのみ true になりうる) */
  parentNotified?: boolean;
  /** 通知対象の状態だが、保護者アカウント未連携 (または連絡先未登録) で送信できなかった */
  parentUnlinked?: boolean;
}

export interface BulkPresentState {
  ok?: boolean;
  error?: string;
  /** 今回「出席」として新規登録した人数 */
  count?: number;
}

export interface ConfirmState {
  ok?: boolean;
  error?: string;
  /** 確認済みにした件数 */
  count?: number;
}

/** 保護者へ自動通知する状態 (出席では通知しない) */
const ALERT_STATUSES: AttendanceStatus[] = ["absent", "late", "early_leave"];

function isDate(v: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(v);
}

function revalidateAttendance() {
  revalidatePath("/admin/attendance");
  revalidatePath("/admin/attendance/monthly");
  revalidatePath("/admin");
  revalidatePath("/student/attendance");
  revalidatePath("/student");
  revalidatePath("/parent/attendance");
  revalidatePath("/parent");
}

/**
 * 欠席・遅刻・早退を保護者へ通知する。通知の失敗で保存を失敗させないよう、呼び出し側は保存成功後に呼ぶ。
 * @returns 送信できたか / 保護者未連携で送れなかったか
 */
async function notifyParentOfAttendance(
  studentId: string,
  date: string,
  status: AttendanceStatus,
  note: string | null
): Promise<{ notified: boolean; unlinked: boolean }> {
  try {
    const db = adminDb();
    const { data: studentData } = await db
      .from("students")
      .select("id, name, parent_user_id")
      .eq("id", studentId)
      .maybeSingle();
    const student = (studentData as Pick<Student, "id" | "name" | "parent_user_id"> | null) ?? null;
    if (!student?.parent_user_id) return { notified: false, unlinked: true };

    const { data: parentData } = await db.from("profiles").select("*").eq("id", student.parent_user_id).maybeSingle();
    const parent = (parentData as Profile | null) ?? null;
    if (!parent) return { notified: false, unlinked: true };

    const label = ATTENDANCE_STATUS_LABELS[status];
    const portalUrl = `${await siteOrigin()}/parent/attendance`;
    const sent = await notifyBoth(
      parent.email,
      parent.line_id,
      `【東関東馬事学院】${student.name}さんの出欠記録 (${label})`,
      [
        `${student.name} さんの出欠を以下のとおり記録しました。`,
        "",
        `日付: ${date.replace(/-/g, "/")}`,
        `状態: ${label}`,
        `備考: ${note || "—"}`,
        "",
        "詳細は保護者ポータルでご確認ください。",
        "",
        "▼保護者ポータル (出欠)",
        portalUrl,
      ].join("\n"),
      "attendance_alert"
    );
    return { notified: sent > 0, unlinked: sent === 0 };
  } catch (e) {
    console.error("[attendance] 保護者通知に失敗しました:", e);
    return { notified: false, unlinked: false };
  }
}

/**
 * 職員による出欠の登録・修正 (出欠管理の各行)。
 * 生徒が入力した記録を修正した場合も、入力者 (recorded_by) は生徒のまま残し、確認済みにする。
 */
export async function saveAttendance(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const profile = await requireRole("admin");

  const student_id = String(formData.get("student_id") ?? "");
  const date = String(formData.get("date") ?? "");
  if (!student_id || !isDate(date)) return { error: "入力が不正です" };

  const db = adminDb();
  const { data: existingData } = await db
    .from("attendance_records")
    .select("*")
    .eq("student_id", student_id)
    .eq("date", date)
    .maybeSingle();
  const existing = (existingData as AttendanceRecord | null) ?? null;

  const fields = await getFormFields("attendance");
  // 職員はワンクリックで登録できるよう、追加項目の必須チェックは行わない
  const parsed = parseSubmission(fields, formData, {
    enforceRequired: false,
    existingBuiltin: existing as unknown as Record<string, unknown> | null,
    existingCustom: asCustomValues(existing?.custom_fields),
  });
  if (!parsed.ok) return { error: parsed.error };

  const status = parsed.builtin.status as AttendanceStatus;
  const note = isVisible(fields, "note") ? ((parsed.builtin.note as string | null) ?? null) : (existing?.note ?? null);

  const recorders = await getRecorders([existing?.recorded_by]);
  const wasAwaiting = !!existing && isAwaitingConfirmation(existing, existing.recorded_by, recorders);
  const previousStatus = existing?.status ?? null;

  const { error } = await writeWithOptionalColumns(
    {
      student_id,
      date,
      status,
      note,
      recorded_by: existing?.recorded_by ?? profile.id,
      custom_fields: parsed.custom,
      ...(existing?.confirmed_at ? {} : confirmedBy(profile.id)),
    },
    NEW_RECORD_COLUMNS,
    // SQL 未適用の環境では確認列が無いので、従来どおり職員を記録者にする (確認待ちとして残らないように)
    (p, fallback) =>
      db.from("attendance_records").upsert(fallback ? { ...p, recorded_by: profile.id } : p, { onConflict: "student_id,date" })
  );
  if (error) return { error: "保存に失敗しました" };

  revalidateAttendance();

  // 欠席・遅刻・早退に「変化した」とき、または生徒の入力を初めて確認したときに保護者へ通知
  // (備考のみの修正では送らない)
  const shouldNotify = ALERT_STATUSES.includes(status) && (previousStatus !== status || wasAwaiting);
  if (!shouldNotify) return { ok: true };

  const { notified, unlinked } = await notifyParentOfAttendance(student_id, date, status, note);
  return { ok: true, parentNotified: notified, parentUnlinked: unlinked };
}

/**
 * 生徒が入力した出欠を確認済みにする (ids は1件でも複数でもよい)。
 * 欠席・遅刻・早退の記録は、確認した時点で保護者へ通知する。
 */
export async function confirmAttendance(_prev: ConfirmState, formData: FormData): Promise<ConfirmState> {
  const profile = await requireRole("admin");
  const ids = formData
    .getAll("ids")
    .map((v) => String(v))
    .filter((v) => /^[0-9a-f-]{36}$/i.test(v));
  if (ids.length === 0) return { error: "確認する出欠がありません" };

  const { data, error } = await adminDb()
    .from("attendance_records")
    .update(confirmedBy(profile.id))
    .in("id", ids)
    .is("confirmed_at", null)
    .select("id, student_id, date, status, note");
  if (isMissingColumnError(error)) return { error: MIGRATION_REQUIRED_MESSAGE };
  if (error) return { error: "確認の登録に失敗しました" };

  const confirmed = (data ?? []) as Pick<AttendanceRecord, "id" | "student_id" | "date" | "status" | "note">[];
  for (const r of confirmed) {
    if (ALERT_STATUSES.includes(r.status)) await notifyParentOfAttendance(r.student_id, r.date, r.status, r.note);
  }

  revalidateAttendance();
  return { ok: true, count: confirmed.length };
}

/**
 * 指定日にまだ出欠レコードが無い在籍生徒だけを「出席」で一括登録する。
 * 既に登録済みの生徒 (生徒本人の入力を含む) は対象外 (上書きしない)。一括登録では保護者通知は行わない。
 */
export async function markAllPresent(_prev: BulkPresentState, formData: FormData): Promise<BulkPresentState> {
  const profile = await requireRole("admin");

  const date = String(formData.get("date") ?? "");
  if (!isDate(date)) return { error: "日付が不正です" };

  const db = adminDb();
  const [{ data: studentsData, error: studentsError }, { data: recordsData, error: recordsError }] = await Promise.all([
    db.from("students").select("id").eq("status", "enrolled"),
    db.from("attendance_records").select("student_id").eq("date", date),
  ]);
  if (studentsError || recordsError) return { error: "生徒情報の取得に失敗しました" };

  const recorded = new Set(((recordsData ?? []) as { student_id: string }[]).map((r) => r.student_id));
  const targets = ((studentsData ?? []) as { id: string }[]).filter((s) => !recorded.has(s.id));

  if (targets.length === 0) return { ok: true, count: 0 };

  const confirmation = confirmedBy(profile.id);
  const { error } = await writeWithOptionalColumns(
    targets.map((s) => ({
      student_id: s.id,
      date,
      status: "present" as AttendanceStatus,
      note: null,
      recorded_by: profile.id,
      ...confirmation,
    })),
    NEW_RECORD_COLUMNS,
    // ignoreDuplicates: 集計の直後に生徒が入力した記録を上書きしない
    (p) => db.from("attendance_records").upsert(p, { onConflict: "student_id,date", ignoreDuplicates: true })
  );
  if (error) return { error: "一括登録に失敗しました" };

  revalidateAttendance();
  return { ok: true, count: targets.length };
}
