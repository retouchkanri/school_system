import Link from "next/link";
import { notFound } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { fmtDateTime } from "@/lib/format";
import { FORM_SPECS, isFormKey } from "@/lib/form-config";
import { getFormFields, getFormSettingsMeta } from "@/lib/form-settings";
import { MIGRATION_REQUIRED_MESSAGE } from "@/lib/db-compat";
import { BackLink, PageHeader, btnSmall } from "@/components/ui";
import FormSettingsEditor from "./editor";

export default async function FormSettingsEditPage({ params }: { params: Promise<{ key: string }> }) {
  await requireRole("admin");
  const { key } = await params;
  if (!isFormKey(key)) notFound();

  const spec = FORM_SPECS[key];
  const [fields, meta] = await Promise.all([getFormFields(key), getFormSettingsMeta(key)]);

  return (
    <div>
      <BackLink href="/admin/settings/forms" label="入力フォーム設定" />
      <PageHeader
        title={spec.title}
        description={spec.description}
        action={
          <Link href={spec.adminPath} className={btnSmall}>
            入力された内容を確認する →
          </Link>
        }
      />

      {!meta.tableReady && (
        <p className="mb-4 border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">{MIGRATION_REQUIRED_MESSAGE}</p>
      )}

      <div className="mb-4 space-y-1 text-xs text-gray-500">
        <p>
          {meta.customized
            ? `最終更新: ${fmtDateTime(meta.updatedAt)}${meta.updatedByName ? `(${meta.updatedByName})` : ""}`
            : "現在は初期設定のままです。"}
        </p>
        <p>
          項目名・説明の変更、必須/任意、表示/非表示、並び順、選択肢の編集、項目の追加・削除ができます。
          「保存する」を押すと、すぐに在校生の入力画面と管理画面に反映されます。
        </p>
      </div>

      <FormSettingsEditor formKey={key} initialFields={fields} tableReady={meta.tableReady} />
    </div>
  );
}
