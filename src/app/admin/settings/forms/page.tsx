import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { fmtDateTime } from "@/lib/format";
import { FORM_KEYS, FORM_SPECS } from "@/lib/form-config";
import { getFormFields, getFormSettingsMeta } from "@/lib/form-settings";
import { MIGRATION_REQUIRED_MESSAGE } from "@/lib/db-compat";
import { Badge, PageHeader, btnPrimary, btnSmall } from "@/components/ui";

export default async function FormSettingsPage() {
  await requireRole("admin");

  const forms = await Promise.all(
    FORM_KEYS.map(async (key) => {
      const [fields, meta] = await Promise.all([getFormFields(key), getFormSettingsMeta(key)]);
      return { key, spec: FORM_SPECS[key], fields, meta };
    })
  );
  const tableReady = forms.every((f) => f.meta.tableReady);

  return (
    <div>
      <PageHeader
        title="入力フォーム設定"
        description="在校生が入力するフォームの項目を、管理者が追加・削除・変更できます"
      />

      {!tableReady && (
        <p className="mb-4 border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">{MIGRATION_REQUIRED_MESSAGE}</p>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        {forms.map(({ key, spec, fields, meta }) => {
          const inputs = fields.filter((f) => f.type !== "heading");
          const visible = inputs.filter((f) => !f.hidden);
          const custom = inputs.filter((f) => !f.builtin);
          const required = visible.filter((f) => f.required);
          return (
            <section key={key} className="flex flex-col border border-gray-200 bg-white p-5 shadow-sm">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base font-bold text-gray-900">{spec.title}</h2>
                {meta.customized ? <Badge tone="brand">変更あり</Badge> : <Badge tone="gray">初期設定</Badge>}
              </div>
              <p className="mt-1 text-sm text-gray-600">{spec.description}</p>
              <dl className="mt-3 grid grid-cols-3 gap-2 text-center">
                <div className="bg-gray-50 px-2 py-2">
                  <dt className="text-[11px] text-gray-500">表示中の項目</dt>
                  <dd className="text-lg font-bold text-gray-900">{visible.length}</dd>
                </div>
                <div className="bg-gray-50 px-2 py-2">
                  <dt className="text-[11px] text-gray-500">うち追加項目</dt>
                  <dd className="text-lg font-bold text-gray-900">{custom.filter((f) => !f.hidden).length}</dd>
                </div>
                <div className="bg-gray-50 px-2 py-2">
                  <dt className="text-[11px] text-gray-500">必須</dt>
                  <dd className="text-lg font-bold text-gray-900">{required.length}</dd>
                </div>
              </dl>
              <p className="mt-3 text-xs text-gray-500">
                項目: {visible.map((f) => f.label).join(" / ")}
              </p>
              <p className="mt-1 text-xs text-gray-400">
                {meta.customized
                  ? `最終更新: ${fmtDateTime(meta.updatedAt)}${meta.updatedByName ? `(${meta.updatedByName})` : ""}`
                  : "まだ変更されていません"}
              </p>
              <div className="mt-4 flex flex-wrap items-center gap-2 pt-1">
                <Link href={`/admin/settings/forms/${key}`} className={btnPrimary}>
                  項目を編集する
                </Link>
                <Link href={spec.adminPath} className={btnSmall}>
                  入力された内容を確認する →
                </Link>
              </div>
            </section>
          );
        })}
      </div>

      <div className="mt-6 border border-gray-200 bg-gray-50 p-4 text-xs leading-relaxed text-gray-600">
        <p className="font-bold text-gray-700">設定のしくみ</p>
        <ul className="mt-1 list-disc space-y-0.5 pl-5">
          <li>「標準項目」は集計や月次報告に使われる項目です。名前・説明・必須/任意・表示/非表示を変更できます(馬・日付・出欠など一部は非表示にできません)。</li>
          <li>「追加項目」は自由に追加・削除できます。回答は記録ごとに保存され、管理画面の一覧に表示されます。</li>
          <li>項目を削除・非表示にしても、これまでに入力されたデータは消えません。</li>
          <li>新しい画面や機能そのものの追加(フォームの新設など)は、開発側での対応となります。</li>
        </ul>
      </div>
    </div>
  );
}
