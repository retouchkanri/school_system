"use client";

import { useActionState, useEffect, useMemo, useState } from "react";
import { Badge, Field, inputCls, btnPrimary, btnSecondary, btnSmall } from "@/components/ui";
import FormFields from "@/components/form-fields";
import {
  CHOICE_TYPES,
  CUSTOM_FIELD_TYPES,
  FIELD_TYPE_LABELS,
  LIMITS,
  defaultFields,
  newCustomFieldId,
  type CustomFieldType,
  type FieldType,
  type FormField,
  type FormKey,
} from "@/lib/form-config";
import { saveFormSettings, resetFormSettings, type FormSettingsState } from "../actions";

const btnSmallDanger =
  "inline-flex items-center justify-center gap-1 border border-red-600 bg-white px-2.5 py-1 text-xs font-semibold text-red-600 transition duration-300 ease-out hover:bg-red-600 hover:text-white disabled:opacity-50";

/** 入力欄に薄字で表示する種類 (form-fields.tsx と同じ) */
const PLACEHOLDER_TYPES: FieldType[] = ["text", "textarea", "number"];

/** 追加できる種類の説明 */
const TYPE_HINTS: Record<CustomFieldType, string> = {
  text: "名前や短い答えなど、1行の文章",
  textarea: "感想や詳しい説明など、長い文章",
  number: "体温・回数・時間など、数字だけ",
  date: "日付を選ぶ",
  select: "決まった選択肢から1つ選ぶ (プルダウン)",
  radio: "決まった選択肢から1つ選ぶ (選択肢が全部見える)",
  checkboxes: "決まった選択肢から当てはまるものを全部選ぶ",
  boolean: "はい/いいえ を1つのチェックで答える",
  heading: "入力欄の区切りに見出しと説明文を表示する (回答はなし)",
};

type Draft = FormField & { optionsText: string };

function toDraft(f: FormField): Draft {
  return { ...f, optionsText: f.options.join("\n") };
}

function toField(d: Draft): FormField {
  const { optionsText, ...rest } = d;
  return {
    ...rest,
    options: optionsText
      .split("\n")
      .map((s) => s.trim())
      .filter(Boolean),
  };
}

/** 選択肢を編集できる項目か */
function hasEditableOptions(d: FormField): boolean {
  return CHOICE_TYPES.includes(d.type) && (!d.builtin || !!d.optionsEditable);
}

/** 保存前のチェック (サーバー側でも同じ検証をする) */
function validate(fields: FormField[]): string | null {
  for (const f of fields) {
    if (!f.label.trim()) return "項目名が空欄の項目があります";
    if (hasEditableOptions(f) && f.options.length === 0) return `「${f.label}」の選択肢を1つ以上入力してください`;
    if (f.options.length > LIMITS.options) return `「${f.label}」の選択肢は${LIMITS.options}個までです`;
  }
  if (fields.filter((f) => !f.builtin).length > LIMITS.fields) return `追加項目は${LIMITS.fields}個までです`;
  return null;
}

const PREVIEW_HORSES = [{ id: "00000000-0000-0000-0000-000000000000", name: "(在厩中の馬から選択)", is_retouch: false }];

export default function FormSettingsEditor({
  formKey,
  initialFields,
  tableReady,
}: {
  formKey: FormKey;
  initialFields: FormField[];
  tableReady: boolean;
}) {
  const [drafts, setDrafts] = useState<Draft[]>(() => initialFields.map(toDraft));
  const [dirty, setDirty] = useState(false);
  const [clientError, setClientError] = useState<string | null>(null);
  const [newType, setNewType] = useState<CustomFieldType>("text");
  const [newLabel, setNewLabel] = useState("");
  const [lastAddedId, setLastAddedId] = useState<string | null>(null);

  const [saveState, saveAction, saving] = useActionState<FormSettingsState, FormData>(saveFormSettings, {});
  const [resetState, resetAction, resetting] = useActionState<FormSettingsState, FormData>(resetFormSettings, {});

  useEffect(() => {
    if (saveState.ok) setDirty(false);
  }, [saveState]);

  useEffect(() => {
    if (resetState.ok) {
      setDrafts(defaultFields(formKey).map(toDraft));
      setDirty(false);
    }
  }, [resetState, formKey]);

  // 保存せずにページを離れようとしたら確認する
  useEffect(() => {
    if (!dirty) return;
    const handler = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [dirty]);

  // 追加した項目までスクロールする
  useEffect(() => {
    if (!lastAddedId) return;
    document.getElementById(`field-${lastAddedId}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [lastAddedId]);

  const fields = useMemo(() => drafts.map(toField), [drafts]);
  const payload = useMemo(
    () =>
      JSON.stringify(
        fields.map((f) => ({
          id: f.id,
          builtin: f.builtin,
          type: f.type,
          label: f.label,
          help: f.help,
          required: f.required,
          hidden: f.hidden,
          options: f.options,
        }))
      ),
    [fields]
  );

  const update = (id: string, patch: Partial<Draft>) => {
    setDrafts((ds) => ds.map((d) => (d.id === id ? { ...d, ...patch } : d)));
    setDirty(true);
    setClientError(null);
  };

  const move = (index: number, dir: -1 | 1) => {
    setDrafts((ds) => {
      const to = index + dir;
      if (to < 0 || to >= ds.length) return ds;
      const next = [...ds];
      [next[index], next[to]] = [next[to], next[index]];
      return next;
    });
    setDirty(true);
  };

  const remove = (d: Draft) => {
    const message =
      d.type === "heading"
        ? `見出し「${d.label}」を削除します。よろしいですか?\n(「保存する」を押すまで反映されません)`
        : `「${d.label}」を削除します。\n\nこれまでにこの項目へ入力された回答は、画面に表示されなくなります(データ自体は消えません)。` +
          `一時的に使わないだけなら、削除せずに「入力画面に表示する」のチェックを外してください。\n\n削除しますか?(「保存する」を押すまで反映されません)`;
    if (!window.confirm(message)) return;
    setDrafts((ds) => ds.filter((x) => x.id !== d.id));
    setDirty(true);
  };

  const add = () => {
    const label = newLabel.trim();
    if (!label) {
      setClientError("追加する項目の名前を入力してください");
      return;
    }
    if (drafts.filter((d) => !d.builtin).length >= LIMITS.fields) {
      setClientError(`追加項目は${LIMITS.fields}個までです`);
      return;
    }
    const id = newCustomFieldId();
    setDrafts((ds) => [
      ...ds,
      {
        id,
        builtin: false,
        type: newType,
        label: label.slice(0, LIMITS.label),
        help: "",
        required: false,
        hidden: false,
        options: [],
        optionsText: "",
      },
    ]);
    setNewLabel("");
    setLastAddedId(id);
    setDirty(true);
    setClientError(null);
  };

  const customCount = drafts.filter((d) => !d.builtin).length;

  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
      <div className="min-w-0">
        <ol className="space-y-3">
          {drafts.map((d, i) => {
            const choice = hasEditableOptions(d);
            const fixedChoices = CHOICE_TYPES.includes(d.type) && !choice;
            return (
              <li
                key={d.id}
                id={`field-${d.id}`}
                className={`border bg-white p-4 shadow-sm ${d.hidden ? "border-dashed border-gray-300 opacity-75" : "border-gray-200"} ${
                  lastAddedId === d.id ? "ring-2 ring-brand-200" : ""
                }`}
              >
                <div className="flex flex-wrap items-center gap-2">
                  <span className="w-5 text-xs font-bold text-gray-400">{i + 1}</span>
                  <Badge tone={d.builtin ? "blue" : "purple"}>{d.builtin ? "標準項目" : "追加項目"}</Badge>
                  <Badge tone="gray">{FIELD_TYPE_LABELS[d.type]}</Badge>
                  {d.hidden && <Badge tone="amber">非表示</Badge>}
                  {d.required && d.type !== "heading" && <Badge tone="red">必須</Badge>}
                  <div className="ml-auto flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => move(i, -1)}
                      disabled={i === 0}
                      className={btnSmall}
                      aria-label={`${d.label}を上へ移動`}
                    >
                      ↑
                    </button>
                    <button
                      type="button"
                      onClick={() => move(i, 1)}
                      disabled={i === drafts.length - 1}
                      className={btnSmall}
                      aria-label={`${d.label}を下へ移動`}
                    >
                      ↓
                    </button>
                    {!d.builtin && (
                      <button type="button" onClick={() => remove(d)} className={btnSmallDanger}>
                        削除
                      </button>
                    )}
                  </div>
                </div>

                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                  <Field label={d.type === "heading" ? "見出し" : "項目名"} required>
                    <input
                      value={d.label}
                      maxLength={LIMITS.label}
                      onChange={(e) => update(d.id, { label: e.target.value })}
                      className={inputCls}
                    />
                  </Field>
                  <Field
                    label={
                      d.type === "heading"
                        ? "説明文"
                        : PLACEHOLDER_TYPES.includes(d.type)
                          ? "入力例(入力欄に薄字で表示)"
                          : "説明(入力欄の下に表示)"
                    }
                  >
                    <input
                      value={d.help}
                      maxLength={LIMITS.help}
                      placeholder="空欄でもかまいません"
                      onChange={(e) => update(d.id, { help: e.target.value })}
                      className={inputCls}
                    />
                  </Field>
                  {choice && (
                    <Field label="選択肢(1行に1つ)" required className="sm:col-span-2">
                      <textarea
                        rows={Math.min(8, Math.max(3, d.optionsText.split("\n").length + 1))}
                        value={d.optionsText}
                        placeholder={"例:\n良い\nふつう\n悪い"}
                        onChange={(e) => update(d.id, { optionsText: e.target.value })}
                        className={inputCls}
                      />
                      <p className="mt-1 text-xs text-gray-400">
                        選択肢を変更・削除しても、これまでの回答はそのまま残ります
                      </p>
                    </Field>
                  )}
                  {fixedChoices && (
                    <p className="text-xs text-gray-500 sm:col-span-2">選択肢: {d.options.join(" / ")}(固定)</p>
                  )}
                </div>

                <div className="mt-3 flex flex-wrap items-center gap-x-6 gap-y-2 text-sm text-gray-700">
                  {d.type !== "heading" && (
                    <label
                      className={`flex items-center gap-2 ${d.lockRequired ? "cursor-not-allowed text-gray-400" : "cursor-pointer"}`}
                    >
                      <input
                        type="checkbox"
                        checked={d.required}
                        disabled={d.lockRequired}
                        onChange={(e) => update(d.id, { required: e.target.checked })}
                        className="accent-brand-600"
                      />
                      {d.type === "boolean" ? "チェックを必須にする" : "必須にする"}
                    </label>
                  )}
                  <label
                    className={`flex items-center gap-2 ${d.lockVisible ? "cursor-not-allowed text-gray-400" : "cursor-pointer"}`}
                  >
                    <input
                      type="checkbox"
                      checked={!d.hidden}
                      disabled={d.lockVisible}
                      onChange={(e) => update(d.id, { hidden: !e.target.checked })}
                      className="accent-brand-600"
                    />
                    入力画面に表示する
                  </label>
                </div>
                {d.usage && <p className="mt-2 text-xs text-gray-400">※ {d.usage}</p>}
              </li>
            );
          })}
        </ol>

        <div className="mt-4 border border-brand-200 bg-brand-50/40 p-4">
          <p className="text-sm font-bold text-gray-800">項目を追加する</p>
          <div className="mt-3 grid gap-3 sm:grid-cols-[minmax(0,14rem)_minmax(0,1fr)_auto] sm:items-end">
            <Field label="種類">
              <select
                value={newType}
                onChange={(e) => setNewType(e.target.value as CustomFieldType)}
                className={inputCls}
              >
                {CUSTOM_FIELD_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {FIELD_TYPE_LABELS[t]}
                  </option>
                ))}
              </select>
            </Field>
            <Field label={newType === "heading" ? "見出し" : "項目名"}>
              <input
                value={newLabel}
                maxLength={LIMITS.label}
                placeholder={newType === "heading" ? "例: 体調について" : "例: 体温、使用した馬具、今日の目標 など"}
                onChange={(e) => setNewLabel(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    add();
                  }
                }}
                className={inputCls}
              />
            </Field>
            <button type="button" onClick={add} className={btnSecondary}>
              ＋ 追加
            </button>
          </div>
          <p className="mt-2 text-xs text-gray-500">{TYPE_HINTS[newType]}</p>
          <p className="mt-1 text-xs text-gray-400">
            追加項目 {customCount} / {LIMITS.fields}。追加した項目は一番下に入ります(↑↓で並べ替えできます)。
            種類はあとから変更できないため、変える場合は新しく追加してください。
          </p>
        </div>

        {/* -bottom-6: 本文のスクロール枠 (main) の下余白 pb-6 ぶん下げ、画面の下端にぴったり付ける
            (bottom-0 だと余白の 24px だけ浮き、その隙間から下の項目が透けて見える) */}
        <div className="sticky -bottom-6 z-10 mt-4 flex flex-wrap items-center gap-3 border-t border-gray-200 bg-white/95 py-3 backdrop-blur">
          <form
            action={saveAction}
            onSubmit={(e) => {
              const err = validate(fields);
              if (err) {
                e.preventDefault();
                setClientError(err);
              }
            }}
          >
            <input type="hidden" name="form_key" value={formKey} />
            <input type="hidden" name="fields" value={payload} />
            <button type="submit" disabled={saving || !tableReady} className={btnPrimary}>
              {saving ? "保存中…" : "保存する"}
            </button>
          </form>
          {dirty ? (
            <span className="text-xs font-semibold text-amber-600">● 保存されていない変更があります</span>
          ) : (
            saveState.ok && <span className="text-xs font-semibold text-emerald-600">✓ {saveState.message}</span>
          )}
          {clientError && <span className="text-xs font-semibold text-red-600">{clientError}</span>}
          {!clientError && saveState.error && <span className="text-xs font-semibold text-red-600">{saveState.error}</span>}
          {resetState.error && <span className="text-xs font-semibold text-red-600">{resetState.error}</span>}
          {!dirty && resetState.ok && !saveState.ok && (
            <span className="text-xs font-semibold text-emerald-600">✓ {resetState.message}</span>
          )}

          <form
            action={resetAction}
            onSubmit={(e) => {
              if (
                !window.confirm(
                  "このフォームを初期設定に戻します。追加した項目はすべて画面から消えます(これまでの回答データ自体は残ります)。よろしいですか?"
                )
              ) {
                e.preventDefault();
              }
            }}
            className="ml-auto"
          >
            <input type="hidden" name="form_key" value={formKey} />
            <button type="submit" disabled={resetting || !tableReady} className={btnSmall}>
              {resetting ? "処理中…" : "初期設定に戻す"}
            </button>
          </form>
        </div>
      </div>

      <aside className="min-w-0 xl:sticky xl:top-0 xl:self-start">
        <div className="border border-gray-200 bg-white shadow-sm">
          <div className="border-b border-gray-100 px-5 py-3">
            <p className="text-sm font-bold text-gray-800">プレビュー(在校生の入力画面)</p>
            <p className="mt-0.5 text-xs text-gray-400">編集中の内容がそのまま表示されます。保存するまで生徒の画面は変わりません</p>
          </div>
          <div className="max-h-[75vh] overflow-y-auto px-5 py-4">
            <FormFields fields={fields} horses={PREVIEW_HORSES} enforceRequired={false} />
          </div>
        </div>
      </aside>
    </div>
  );
}
