import { adminDb } from "@/lib/supabase/admin";
import { isMissingColumnError } from "@/lib/db-compat";
import type { UserRole } from "@/lib/types";

/**
 * 在校生が自分で入力した記録 (出欠・騎乗報告) を、職員が確認・管理するための共通処理。
 * - 生徒本人の入力かどうかは、記録者 (recorded_by / reported_by) のロールで判定する
 * - 職員が確認すると confirmed_at / confirmed_by が入る。職員が入力・修正した記録は確認済みになる
 */

export type RecorderInfo = { role: UserRole; name: string };

/** 記録者IDごとのロールと氏名 */
export async function getRecorders(ids: (string | null | undefined)[]): Promise<Map<string, RecorderInfo>> {
  const unique = [...new Set(ids.filter((v): v is string => !!v))];
  const map = new Map<string, RecorderInfo>();
  if (unique.length === 0) return map;
  const { data } = await adminDb().from("profiles").select("id, role, full_name").in("id", unique);
  for (const p of (data ?? []) as { id: string; role: UserRole; full_name: string }[]) {
    map.set(p.id, { role: p.role, name: p.full_name });
  }
  return map;
}

/** 生徒本人が入力した記録か */
export function isStudentEntered(recordedBy: string | null | undefined, recorders: Map<string, RecorderInfo>): boolean {
  return !!recordedBy && recorders.get(recordedBy)?.role === "student";
}

/** 生徒本人が入力し、まだ職員が確認していない記録か */
export function isAwaitingConfirmation(
  record: { confirmed_at?: string | null },
  recordedBy: string | null | undefined,
  recorders: Map<string, RecorderInfo>
): boolean {
  return isStudentEntered(recordedBy, recorders) && !record.confirmed_at;
}

/** 確認用の列 (confirmed_at) が作成済みか (SQL 適用済みか) */
export async function hasConfirmationColumns(table: "riding_reports" | "attendance_records"): Promise<boolean> {
  const { error } = await adminDb().from(table).select("confirmed_at").limit(1);
  return !isMissingColumnError(error);
}

/** 職員が入力・確認したことを表す値 */
export function confirmedBy(adminId: string) {
  return { confirmed_at: new Date().toISOString(), confirmed_by: adminId };
}

export const CONFIRM_COLUMNS = ["confirmed_at", "confirmed_by"] as const;
export const NEW_RECORD_COLUMNS = ["custom_fields", "confirmed_at", "confirmed_by"] as const;
