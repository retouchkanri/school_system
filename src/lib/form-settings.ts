import { cache } from "react";
import { adminDb } from "@/lib/supabase/admin";
import { isMissingTableError } from "@/lib/db-compat";
import { defaultFields, resolveFields, type FormField, type FormKey } from "@/lib/form-config";

export interface FormSettingsMeta {
  /** form_settings テーブルが作成済みか (SQL 適用済みか) */
  tableReady: boolean;
  /** 管理者が一度でも保存したか (false なら初期設定のまま) */
  customized: boolean;
  updatedAt: string | null;
  updatedByName: string | null;
}

/**
 * フォームの項目設定を取得する (1リクエスト内ではキャッシュ)。
 * 未設定・テーブル未作成・読み込み失敗のときは初期設定を返すので、入力画面は常に表示できる。
 */
export const getFormFields = cache(async (key: FormKey): Promise<FormField[]> => {
  const { data, error } = await adminDb().from("form_settings").select("fields").eq("form_key", key).maybeSingle();
  if (error || !data) return defaultFields(key);
  return resolveFields(key, (data as { fields: unknown }).fields);
});

export async function getFormSettingsMeta(key: FormKey): Promise<FormSettingsMeta> {
  const db = adminDb();
  const { data, error } = await db
    .from("form_settings")
    .select("updated_at, updated_by")
    .eq("form_key", key)
    .maybeSingle();
  if (error) {
    return { tableReady: !isMissingTableError(error), customized: false, updatedAt: null, updatedByName: null };
  }
  const row = data as { updated_at: string; updated_by: string | null } | null;
  if (!row) return { tableReady: true, customized: false, updatedAt: null, updatedByName: null };

  let updatedByName: string | null = null;
  if (row.updated_by) {
    const { data: p } = await db.from("profiles").select("full_name").eq("id", row.updated_by).maybeSingle();
    updatedByName = (p as { full_name: string } | null)?.full_name ?? null;
  }
  return { tableReady: true, customized: true, updatedAt: row.updated_at, updatedByName };
}
