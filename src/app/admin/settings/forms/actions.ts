"use server";

import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth";
import { adminDb } from "@/lib/supabase/admin";
import { FORM_SPECS, isFormKey, toStoredFields, validateFieldsForSave, type FormKey } from "@/lib/form-config";
import { MIGRATION_REQUIRED_MESSAGE, isMissingTableError } from "@/lib/db-compat";

export interface FormSettingsState {
  ok?: boolean;
  error?: string;
  message?: string;
}

function revalidateForm(key: FormKey) {
  const spec = FORM_SPECS[key];
  revalidatePath("/admin/settings/forms");
  revalidatePath(`/admin/settings/forms/${key}`);
  revalidatePath(spec.studentPath);
  revalidatePath(spec.adminPath);
  revalidatePath("/student");
  if (key === "attendance") revalidatePath("/parent/attendance");
}

/** 入力フォームの項目設定を保存する (保存した時点で在校生・職員の入力画面に反映される) */
export async function saveFormSettings(_prev: FormSettingsState, formData: FormData): Promise<FormSettingsState> {
  const profile = await requireRole("admin");
  const key = formData.get("form_key");
  if (!isFormKey(key)) return { error: "対象のフォームが不明です" };

  let raw: unknown;
  try {
    raw = JSON.parse(String(formData.get("fields") ?? ""));
  } catch {
    return { error: "設定内容を読み取れませんでした。ページを再読み込みしてやり直してください" };
  }

  const validated = validateFieldsForSave(key, raw);
  if (!validated.ok) return { error: validated.error };

  const { error } = await adminDb()
    .from("form_settings")
    .upsert(
      {
        form_key: key,
        fields: toStoredFields(validated.fields),
        updated_by: profile.id,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "form_key" }
    );
  if (isMissingTableError(error)) return { error: MIGRATION_REQUIRED_MESSAGE };
  if (error) return { error: "保存に失敗しました" };

  revalidateForm(key);
  return { ok: true, message: "保存しました。在校生の入力画面と管理画面に反映されています。" };
}

/** 初期設定に戻す (追加した項目の過去の回答データは残るが、画面には表示されなくなる) */
export async function resetFormSettings(_prev: FormSettingsState, formData: FormData): Promise<FormSettingsState> {
  await requireRole("admin");
  const key = formData.get("form_key");
  if (!isFormKey(key)) return { error: "対象のフォームが不明です" };

  const { error } = await adminDb().from("form_settings").delete().eq("form_key", key);
  if (isMissingTableError(error)) return { error: MIGRATION_REQUIRED_MESSAGE };
  if (error) return { error: "初期設定に戻せませんでした" };

  revalidateForm(key);
  return { ok: true, message: "初期設定に戻しました" };
}
