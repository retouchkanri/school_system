"use client";

import { Field, inputCls } from "@/components/ui";
import { ATTENDANCE_STATUS_LABELS, RIDEABILITY_LABELS } from "@/lib/constants";
import {
  ATTENDANCE_STATUS_ORDER,
  RATING_CHOICES,
  type FieldType,
  type FormField,
} from "@/lib/form-config";

export interface HorseChoice {
  id: string;
  name: string;
  is_retouch: boolean;
  /** 在厩中か (false の馬は「その他の馬」としてまとめて表示) */
  active?: boolean;
}

function HorseOptions({ horses }: { horses: HorseChoice[] }) {
  const label = (h: HorseChoice) => (h.is_retouch ? `${h.name} (リタッチ)` : h.name);
  const inactive = horses.filter((h) => h.active === false);
  if (inactive.length === 0) {
    return (
      <>
        {horses.map((h) => (
          <option key={h.id} value={h.id}>
            {label(h)}
          </option>
        ))}
      </>
    );
  }
  return (
    <>
      <optgroup label="在厩中の馬">
        {horses
          .filter((h) => h.active !== false)
          .map((h) => (
            <option key={h.id} value={h.id}>
              {label(h)}
            </option>
          ))}
      </optgroup>
      <optgroup label="その他の馬(退厩など)">
        {inactive.map((h) => (
          <option key={h.id} value={h.id}>
            {label(h)}
          </option>
        ))}
      </optgroup>
    </>
  );
}

/** 横幅いっぱいに表示する種類 */
const WIDE_TYPES: FieldType[] = ["heading", "textarea", "checkboxes", "boolean", "radio", "attendance_status"];

/** 入力欄に薄字で表示する種類 (それ以外は説明を入力欄の下に表示) */
const PLACEHOLDER_TYPES: FieldType[] = ["text", "textarea", "number"];

const STATUS_ACTIVE: Record<string, string> = {
  present: "peer-checked:border-emerald-600 peer-checked:bg-emerald-600 peer-checked:text-white",
  late: "peer-checked:border-amber-500 peer-checked:bg-amber-500 peer-checked:text-white",
  early_leave: "peer-checked:border-blue-600 peer-checked:bg-blue-600 peer-checked:text-white",
  absent: "peer-checked:border-red-600 peer-checked:bg-red-600 peer-checked:text-white",
};

function str(v: unknown): string {
  if (v === null || v === undefined) return "";
  return String(v);
}

/** 選択肢を変更した後でも、以前の回答を選んだまま表示する */
function choicesWithCurrent(options: string[], current: unknown): string[] {
  const extra = (Array.isArray(current) ? current : current ? [current] : [])
    .map(String)
    .filter((v) => v && !options.includes(v));
  return [...options, ...extra];
}

function Help({ text }: { text: string }) {
  if (!text) return null;
  return <p className="mt-1 text-xs text-gray-400">{text}</p>;
}

function FieldInput({
  field: f,
  value,
  required,
  horses,
  dateMin,
  dateMax,
}: {
  field: FormField;
  value: unknown;
  required: boolean;
  horses: HorseChoice[];
  dateMin?: string;
  dateMax?: string;
}) {
  const placeholder = PLACEHOLDER_TYPES.includes(f.type) ? f.help || undefined : undefined;
  const help = PLACEHOLDER_TYPES.includes(f.type) ? "" : f.help;

  switch (f.type) {
    case "heading":
      return (
        <div className="border-t border-gray-200 pt-3">
          <p className="text-sm font-bold text-gray-700">{f.label}</p>
          <Help text={f.help} />
        </div>
      );

    case "text":
      return (
        <Field label={f.label} required={f.required}>
          <input name={f.id} required={required} defaultValue={str(value)} placeholder={placeholder} className={inputCls} />
        </Field>
      );

    case "textarea":
      return (
        <Field label={f.label} required={f.required}>
          <textarea
            name={f.id}
            required={required}
            rows={f.id === "content" ? 4 : 3}
            defaultValue={str(value)}
            placeholder={placeholder}
            className={inputCls}
          />
        </Field>
      );

    case "number":
      return (
        <Field label={f.label} required={f.required}>
          <input
            name={f.id}
            type="number"
            step="any"
            inputMode="decimal"
            required={required}
            defaultValue={str(value)}
            placeholder={placeholder}
            className={inputCls}
          />
        </Field>
      );

    case "date":
      return (
        <Field label={f.label} required={f.required}>
          <input
            name={f.id}
            type="date"
            required={required}
            defaultValue={str(value)}
            min={f.builtin ? dateMin : undefined}
            max={f.builtin ? dateMax : undefined}
            className={inputCls}
          />
          <Help text={help} />
        </Field>
      );

    case "select":
      return (
        <Field label={f.label} required={f.required}>
          <select name={f.id} required={required} defaultValue={str(value)} className={inputCls}>
            <option value="">{f.required ? "選択してください" : "未回答"}</option>
            {choicesWithCurrent(f.options, value).map((o) => (
              <option key={o} value={o}>
                {o}
              </option>
            ))}
          </select>
          <Help text={help} />
        </Field>
      );

    case "radio":
      return (
        <fieldset>
          <legend className="mb-1 block text-xs font-semibold text-gray-600">
            {f.label}
            {f.required && <span className="ml-1 text-red-500">*</span>}
          </legend>
          <div className="flex flex-wrap gap-x-5 gap-y-2">
            {choicesWithCurrent(f.options, value).map((o, i) => (
              <label key={o} className="flex cursor-pointer items-center gap-1.5 text-sm text-gray-800">
                <input
                  type="radio"
                  name={f.id}
                  value={o}
                  required={required && i === 0}
                  defaultChecked={str(value) === o}
                  className="accent-brand-600"
                />
                {o}
              </label>
            ))}
          </div>
          <Help text={help} />
        </fieldset>
      );

    case "checkboxes": {
      const current = Array.isArray(value) ? value.map(String) : [];
      return (
        <fieldset>
          <legend className="mb-1 block text-xs font-semibold text-gray-600">
            {f.label}
            {f.required && <span className="ml-1 text-red-500">*</span>}
          </legend>
          <div className="flex flex-wrap gap-x-5 gap-y-2">
            {choicesWithCurrent(f.options, value).map((o) => (
              <label key={o} className="flex cursor-pointer items-center gap-1.5 text-sm text-gray-800">
                <input
                  type="checkbox"
                  name={f.id}
                  value={o}
                  defaultChecked={current.includes(o)}
                  className="accent-brand-600"
                />
                {o}
              </label>
            ))}
          </div>
          <Help text={help || (f.required ? "1つ以上選択してください" : "")} />
        </fieldset>
      );
    }

    case "boolean":
      return (
        <div>
          <label className="flex w-fit cursor-pointer items-center gap-2 text-sm font-semibold text-gray-800">
            <input
              type="checkbox"
              name={f.id}
              required={required}
              defaultChecked={value === true}
              className={f.id === "fell_off" ? "accent-red-600" : "accent-brand-600"}
            />
            {f.label}
            {f.required && <span className="text-red-500">*</span>}
          </label>
          <Help text={help} />
        </div>
      );

    case "horse":
      return (
        <Field label={f.label} required={f.required}>
          <select name={f.id} required={required} defaultValue={str(value)} className={inputCls}>
            <option value="" disabled={required}>
              選択してください
            </option>
            <HorseOptions horses={horses} />
          </select>
          <Help text={help} />
        </Field>
      );

    case "rating5":
      return (
        <Field label={f.label} required={f.required}>
          <select name={f.id} required={required} defaultValue={str(value)} className={inputCls}>
            <option value="">{f.required ? "選択してください" : "未回答"}</option>
            {RATING_CHOICES.map((n) => (
              <option key={n} value={n}>
                {n} : {RIDEABILITY_LABELS[n]}
              </option>
            ))}
          </select>
          <Help text={help} />
        </Field>
      );

    case "attendance_status":
      return (
        <fieldset>
          <legend className="mb-1 block text-xs font-semibold text-gray-600">
            {f.label}
            {f.required && <span className="ml-1 text-red-500">*</span>}
          </legend>
          <div className="flex flex-wrap gap-2">
            {ATTENDANCE_STATUS_ORDER.map((s, i) => (
              <label key={s} className="cursor-pointer">
                <input
                  type="radio"
                  name={f.id}
                  value={s}
                  required={required && i === 0}
                  defaultChecked={str(value) === s}
                  className="peer sr-only"
                />
                <span
                  className={`inline-flex min-w-[4.5rem] items-center justify-center border border-gray-300 bg-white px-4 py-2 text-sm font-semibold text-gray-700 transition peer-focus-visible:ring-2 peer-focus-visible:ring-brand-300 ${STATUS_ACTIVE[s]}`}
                >
                  {ATTENDANCE_STATUS_LABELS[s]}
                </span>
              </label>
            ))}
          </div>
          <Help text={help} />
        </fieldset>
      );
  }
}

/**
 * 項目設定 (src/lib/form-config.ts) に従って入力欄を並べる。
 * 非表示の項目は出さない。入力欄の name は項目ID (標準項目は列名、追加項目は cf_xxx)。
 */
export default function FormFields({
  fields,
  values = {},
  horses = [],
  enforceRequired = true,
  dateMin,
  dateMax,
  only,
  exclude,
}: {
  fields: FormField[];
  /** 初期値 (項目ID → 値)。標準項目と追加項目をまとめて渡す */
  values?: Record<string, unknown>;
  horses?: HorseChoice[];
  /** false なら HTML の必須チェックをしない (非表示にできない標準項目は常にチェック) */
  enforceRequired?: boolean;
  /** 標準の日付項目に設定する選択可能範囲 */
  dateMin?: string;
  dateMax?: string;
  /** 指定した項目だけ表示する */
  only?: (f: FormField) => boolean;
  /** 指定した項目IDは表示しない */
  exclude?: string[];
}) {
  const visible = fields.filter((f) => !f.hidden && !exclude?.includes(f.id) && (!only || only(f)));
  if (visible.length === 0) return null;

  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {visible.map((f) => (
        <div key={f.id} className={WIDE_TYPES.includes(f.type) ? "sm:col-span-2" : ""}>
          <FieldInput
            field={f}
            value={values[f.id]}
            required={f.required && (enforceRequired || !!f.lockRequired)}
            horses={horses}
            dateMin={dateMin}
            dateMax={dateMax}
          />
        </div>
      ))}
    </div>
  );
}
