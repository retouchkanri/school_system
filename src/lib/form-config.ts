/**
 * 入力フォームの項目設定 (管理画面「入力フォーム設定」で管理者が編集できる)。
 *
 * - 標準項目 (builtin): DB の列に保存される項目。名称・説明・必須/任意・表示/非表示・選択肢を変更できる。
 *   集計や画面の仕組みに欠かせない項目 (馬・日付・出欠など) は非表示・任意にできない。
 * - 追加項目 (custom): 管理者が自由に追加する項目。回答は各記録の custom_fields (jsonb) に
 *   { 項目ID: 値 } の形で保存される。項目を削除しても過去の回答データは消えない。
 *
 * このファイルはサーバー・ブラウザの両方から読み込む (DB アクセスは src/lib/form-settings.ts)。
 */
import { ATTENDANCE_STATUS_LABELS, HORSE_MOOD_OPTIONS, RIDEABILITY_LABELS } from "@/lib/constants";
import type { AttendanceStatus } from "@/lib/types";

export type FormKey = "riding_report" | "attendance";
export const FORM_KEYS: FormKey[] = ["riding_report", "attendance"];

/** 管理者が追加できる項目の種類 */
export type CustomFieldType =
  | "heading"
  | "text"
  | "textarea"
  | "number"
  | "date"
  | "select"
  | "radio"
  | "checkboxes"
  | "boolean";
/** 標準項目だけが使う特殊な入力欄 */
export type SpecialFieldType = "horse" | "rating5" | "attendance_status";
export type FieldType = CustomFieldType | SpecialFieldType;

export type FieldValue = string | number | boolean | string[];
export type CustomValues = Record<string, FieldValue>;

export const CUSTOM_FIELD_TYPES: CustomFieldType[] = [
  "text",
  "textarea",
  "number",
  "date",
  "select",
  "radio",
  "checkboxes",
  "boolean",
  "heading",
];

export const FIELD_TYPE_LABELS: Record<FieldType, string> = {
  heading: "見出し(説明文)",
  text: "1行テキスト",
  textarea: "複数行テキスト",
  number: "数値",
  date: "日付",
  select: "プルダウン(1つ選択)",
  radio: "ラジオボタン(1つ選択)",
  checkboxes: "チェックボックス(複数選択)",
  boolean: "チェック(はい/いいえ)",
  horse: "馬の選択",
  rating5: "5段階評価",
  attendance_status: "出欠の選択",
};

/** 選択肢を持つ種類 */
export const CHOICE_TYPES: FieldType[] = ["select", "radio", "checkboxes"];

export const LIMITS = {
  fields: 40,
  label: 60,
  help: 200,
  options: 30,
  option: 50,
  text: 2000,
} as const;

export interface FormField {
  /** 標準項目は DB の列名、追加項目は cf_ + 英数字 */
  id: string;
  builtin: boolean;
  type: FieldType;
  label: string;
  /** 入力例・説明 (テキスト系は入力欄の薄字、それ以外は入力欄の下に表示) */
  help: string;
  required: boolean;
  hidden: boolean;
  options: string[];
  /* ---- 以下は標準項目の仕様から毎回付与する (保存はしない) ---- */
  /** 必須/任意を変更できない */
  lockRequired?: boolean;
  /** 非表示にできない */
  lockVisible?: boolean;
  /** 選択肢を編集できる */
  optionsEditable?: boolean;
  /** 設定画面に表示するこの項目の用途 */
  usage?: string;
}

interface BuiltinFieldSpec {
  id: string;
  type: FieldType;
  label: string;
  help?: string;
  required?: boolean;
  lockRequired?: boolean;
  lockVisible?: boolean;
  options?: string[];
  optionsEditable?: boolean;
  usage?: string;
}

export interface FormSpec {
  key: FormKey;
  title: string;
  description: string;
  /** 在校生が入力するページ */
  studentPath: string;
  /** 管理者が確認するページ */
  adminPath: string;
  builtins: BuiltinFieldSpec[];
  /** 初期状態の並び順 (文字列は標準項目ID、オブジェクトは初期の追加項目) */
  defaultLayout: (string | FormField)[];
}

/** 騎乗報告「馬の様子」の初期選択肢 */
export const DEFAULT_MOOD_CHOICES = [...HORSE_MOOD_OPTIONS, "元気がなかった"];

export const RATING_CHOICES = [5, 4, 3, 2, 1];

export const ATTENDANCE_STATUS_ORDER: AttendanceStatus[] = ["present", "late", "early_leave", "absent"];

export const FORM_SPECS: Record<FormKey, FormSpec> = {
  riding_report: {
    key: "riding_report",
    title: "騎乗報告フォーム",
    description: "在校生が「騎乗報告」から提出するフォームです。職員が代理で登録・編集するときも同じ項目を使います。",
    studentPath: "/student/riding",
    adminPath: "/admin/riding-reports",
    builtins: [
      {
        id: "horse_id",
        type: "horse",
        label: "馬",
        required: true,
        lockRequired: true,
        lockVisible: true,
        usage: "馬ごとの集計・リタッチ馬の月次報告に使われるため、非表示にできません",
      },
      {
        id: "report_date",
        type: "date",
        label: "日付",
        required: true,
        lockRequired: true,
        lockVisible: true,
        usage: "報告の日付として一覧・集計に使われるため、非表示にできません",
      },
      { id: "lesson", type: "text", label: "時限・授業名", help: "例: 2限 馬場騎乗" },
      {
        id: "content",
        type: "textarea",
        label: "騎乗内容",
        help: "例: 常歩・速歩の練習。軽速歩の姿勢を意識して周回した。",
        required: true,
        usage: "リタッチ馬の月次AI要約にも使われます",
      },
      {
        id: "horse_condition",
        type: "textarea",
        label: "馬の状態",
        help: "例: 落ち着いていた。左後肢に少し気になる様子あり。",
      },
      {
        id: "fell_off",
        type: "boolean",
        label: "落馬しましたか(落馬した場合はチェック)",
        lockRequired: true,
        usage: "馬ごとの落馬回数の集計に使われます",
      },
      {
        id: "rideability",
        type: "rating5",
        label: "この馬の乗りやすさ",
        usage: "馬ごとの平均点の集計に使われます (5段階の選択肢は固定です)",
      },
      {
        id: "horse_mood",
        type: "select",
        label: "馬の様子",
        options: DEFAULT_MOOD_CHOICES,
        optionsEditable: true,
        usage: "馬ごとの集計に使われます",
      },
      {
        id: "incident",
        type: "textarea",
        label: "ヒヤリハット・特記事項",
        help: "例: 洗い場で急に動いた。物見をして横に飛んだ。",
      },
    ],
    defaultLayout: [
      "horse_id",
      "report_date",
      "lesson",
      "content",
      "horse_condition",
      {
        id: "cf_evalheading",
        builtin: false,
        type: "heading",
        label: "馬の評価",
        help: "馬ごとの集計に使われます",
        required: false,
        hidden: false,
        options: [],
      },
      "fell_off",
      "rideability",
      "horse_mood",
      "incident",
    ],
  },
  attendance: {
    key: "attendance",
    title: "出欠入力フォーム",
    description: "在校生が「出欠」から毎日入力するフォームです。管理画面の出欠管理で確認・修正できます。",
    studentPath: "/student/attendance",
    adminPath: "/admin/attendance",
    builtins: [
      {
        id: "date",
        type: "date",
        label: "日付",
        required: true,
        lockRequired: true,
        lockVisible: true,
        usage: "出欠の日付として使われるため、非表示にできません",
      },
      {
        id: "status",
        type: "attendance_status",
        label: "出欠",
        required: true,
        lockRequired: true,
        lockVisible: true,
        usage: "出席・遅刻・早退・欠席の集計と保護者通知に使われるため、非表示にできません (選択肢は固定です)",
      },
      { id: "note", type: "text", label: "備考", help: "例: 体調不良のため遅刻します" },
    ],
    defaultLayout: ["date", "status", "note"],
  },
};

export function isFormKey(v: unknown): v is FormKey {
  return typeof v === "string" && (FORM_KEYS as string[]).includes(v);
}

const CUSTOM_ID_RE = /^cf_[a-z0-9]{4,20}$/;

export function isCustomFieldId(id: string): boolean {
  return CUSTOM_ID_RE.test(id);
}

/** 追加項目の新しいID (ブラウザ・サーバーどちらでも動く) */
export function newCustomFieldId(): string {
  const chars = "abcdefghijklmnopqrstuvwxyz0123456789";
  let s = "";
  for (let i = 0; i < 10; i++) s += chars[Math.floor(Math.random() * chars.length)];
  return `cf_${s}`;
}

function builtinToField(spec: BuiltinFieldSpec): FormField {
  return {
    id: spec.id,
    builtin: true,
    type: spec.type,
    label: spec.label,
    help: spec.help ?? "",
    required: spec.required ?? false,
    hidden: false,
    options: spec.options ? [...spec.options] : [],
    lockRequired: spec.lockRequired ?? false,
    lockVisible: spec.lockVisible ?? false,
    optionsEditable: spec.optionsEditable ?? false,
    usage: spec.usage,
  };
}

/** 初期設定の項目一覧 */
export function defaultFields(key: FormKey): FormField[] {
  const spec = FORM_SPECS[key];
  const byId = new Map(spec.builtins.map((b) => [b.id, b]));
  return spec.defaultLayout.map((item) => {
    if (typeof item === "string") return builtinToField(byId.get(item)!);
    return { ...item, options: [...item.options] };
  });
}

function cleanText(v: unknown, max: number): string {
  return typeof v === "string" ? v.replace(/\s+$/g, "").trim().slice(0, max) : "";
}

function cleanOptions(v: unknown): string[] {
  if (!Array.isArray(v)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const o of v) {
    const s = cleanText(o, LIMITS.option);
    if (s && !seen.has(s)) {
      seen.add(s);
      out.push(s);
    }
    if (out.length >= LIMITS.options) break;
  }
  return out;
}

type ResolveResult = { fields: FormField[]; problems: string[] };

/**
 * 保存されている設定 (jsonb) を検証し、標準項目の仕様と合成した項目一覧にする。
 * 不正な値は初期値に戻し、欠けている標準項目は末尾に補う。problems には保存時に返すエラーを集める。
 */
function resolve(key: FormKey, saved: unknown): ResolveResult {
  const spec = FORM_SPECS[key];
  if (!Array.isArray(saved)) return { fields: defaultFields(key), problems: [] };

  const builtinById = new Map(spec.builtins.map((b) => [b.id, b]));
  const used = new Set<string>();
  const fields: FormField[] = [];
  const problems: string[] = [];

  for (const raw of saved) {
    if (!raw || typeof raw !== "object") continue;
    const r = raw as Record<string, unknown>;
    const id = typeof r.id === "string" ? r.id : "";
    if (!id || used.has(id)) continue;

    const b = builtinById.get(id);
    if (b) {
      const base = builtinToField(b);
      const label = cleanText(r.label, LIMITS.label) || base.label;
      const options = base.optionsEditable ? cleanOptions(r.options) : base.options;
      if (base.optionsEditable && options.length === 0) problems.push(`「${label}」の選択肢を1つ以上入力してください`);
      fields.push({
        ...base,
        label,
        help: cleanText(r.help, LIMITS.help),
        required: base.lockRequired ? base.required : r.required === true,
        hidden: base.lockVisible ? false : r.hidden === true,
        options: options.length > 0 ? options : base.options,
      });
      used.add(id);
      continue;
    }

    if (!isCustomFieldId(id)) continue;
    const type = r.type as CustomFieldType;
    if (!CUSTOM_FIELD_TYPES.includes(type)) continue;
    const label = cleanText(r.label, LIMITS.label);
    if (!label) {
      problems.push("項目名が空欄の追加項目があります");
      continue;
    }
    const options = CHOICE_TYPES.includes(type) ? cleanOptions(r.options) : [];
    if (CHOICE_TYPES.includes(type) && options.length === 0) {
      problems.push(`「${label}」の選択肢を1つ以上入力してください`);
    }
    fields.push({
      id,
      builtin: false,
      type,
      label,
      help: cleanText(r.help, LIMITS.help),
      required: type === "heading" ? false : r.required === true,
      hidden: r.hidden === true,
      options,
    });
    used.add(id);
  }

  // 保存後に標準項目が増えた場合などに備え、欠けている標準項目を末尾に補う
  for (const b of spec.builtins) if (!used.has(b.id)) fields.push(builtinToField(b));

  if (fields.filter((f) => !f.builtin).length > LIMITS.fields) {
    problems.push(`追加項目は${LIMITS.fields}個までです`);
  }
  return { fields, problems };
}

/** 画面表示用: 保存済み設定を安全に読み込む (壊れた値は無視する) */
export function resolveFields(key: FormKey, saved: unknown): FormField[] {
  return resolve(key, saved).fields.filter(
    (f) => f.builtin || !CHOICE_TYPES.includes(f.type) || f.options.length > 0
  );
}

/** 保存用: 管理者が編集した内容を検証する */
export function validateFieldsForSave(
  key: FormKey,
  raw: unknown
): { ok: true; fields: FormField[] } | { ok: false; error: string } {
  if (!Array.isArray(raw)) return { ok: false, error: "設定内容を読み取れませんでした" };
  const { fields, problems } = resolve(key, raw);
  if (problems.length > 0) return { ok: false, error: problems[0] };
  return { ok: true, fields };
}

/** DB に保存する形 (標準項目の仕様から毎回付与する情報は保存しない) */
export function toStoredFields(fields: FormField[]): Record<string, unknown>[] {
  return fields.map((f) => ({
    id: f.id,
    builtin: f.builtin,
    type: f.type,
    label: f.label,
    help: f.help,
    required: f.required,
    hidden: f.hidden,
    options: f.options,
  }));
}

export function fieldById(fields: FormField[], id: string): FormField | undefined {
  return fields.find((f) => f.id === id);
}

/** 入力欄を表示する項目か (非表示の項目は入力欄を出さず、既存の値も変更しない) */
export function isVisible(fields: FormField[], id: string): boolean {
  const f = fieldById(fields, id);
  return !!f && !f.hidden;
}

/* ============ 送信値の読み取り ============ */

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export type BuiltinValues = Record<string, FieldValue | null>;

export type ParseResult =
  | { ok: true; builtin: BuiltinValues; custom: CustomValues }
  | { ok: false; error: string };

function isEmpty(v: FieldValue | null): boolean {
  return v === null || v === "" || v === false || (Array.isArray(v) && v.length === 0);
}

function requiredMessage(f: FormField): string {
  if (f.type === "boolean") return `「${f.label}」にチェックを入れてください`;
  const choose = ["select", "radio", "checkboxes", "horse", "rating5", "attendance_status"].includes(f.type);
  return `「${f.label}」を${choose ? "選択" : "入力"}してください`;
}

function readOne(
  f: FormField,
  formData: FormData,
  existing: unknown
): { value: FieldValue | null } | { error: string } {
  const raw = formData.get(f.id);
  const str = typeof raw === "string" ? raw.trim() : "";
  // 選択肢を変更した後も、以前の回答はそのまま保存し直せるようにする
  const allowed = (v: string) => f.options.includes(v) || v === existing || (Array.isArray(existing) && existing.includes(v));

  switch (f.type) {
    case "heading":
      return { value: null };
    case "text":
    case "textarea":
      return { value: str ? str.slice(0, LIMITS.text) : null };
    case "number": {
      if (!str) return { value: null };
      const n = Number(str.replace(/,/g, ""));
      if (!Number.isFinite(n)) return { error: `「${f.label}」には数値を入力してください` };
      return { value: n };
    }
    case "date":
      if (!str) return { value: null };
      if (!DATE_RE.test(str)) return { error: `「${f.label}」の日付が正しくありません` };
      return { value: str };
    case "select":
    case "radio":
      if (!str) return { value: null };
      if (!allowed(str)) return { error: `「${f.label}」の選択肢が正しくありません` };
      return { value: str };
    case "checkboxes": {
      const picked = formData
        .getAll(f.id)
        .map((v) => (typeof v === "string" ? v.trim() : ""))
        .filter((v) => v && allowed(v));
      return { value: picked.length > 0 ? [...new Set(picked)] : null };
    }
    case "boolean":
      return { value: raw === "on" || raw === "true" };
    case "horse":
      if (!str) return { value: null };
      if (!UUID_RE.test(str)) return { error: `「${f.label}」の選択が正しくありません` };
      return { value: str };
    case "rating5": {
      if (!str) return { value: null };
      const n = Number(str);
      if (!Number.isInteger(n) || n < 1 || n > 5) return { error: `「${f.label}」の選択が正しくありません` };
      return { value: n };
    }
    case "attendance_status":
      if (!str) return { value: null };
      if (!(ATTENDANCE_STATUS_ORDER as string[]).includes(str)) return { error: `「${f.label}」の選択が正しくありません` };
      return { value: str };
  }
}

/**
 * フォームの送信値を項目設定に従って読み取る。
 * - 非表示の項目は読み取らない (builtin に含めない / custom は既存の値を残す)
 * - enforceRequired=false のときは、非表示にできない標準項目 (馬・日付・出欠) 以外の必須チェックを省く
 *   (職員が出欠ボタンをワンクリックで登録する場合など)
 */
export function parseSubmission(
  fields: FormField[],
  formData: FormData,
  opts: {
    enforceRequired: boolean;
    existingBuiltin?: Record<string, unknown> | null;
    existingCustom?: CustomValues | null;
    /** 読み取らない項目 (別の入力欄で受け取る場合など) */
    skip?: string[];
  }
): ParseResult {
  const builtin: BuiltinValues = {};
  const custom: CustomValues = { ...(opts.existingCustom ?? {}) };

  for (const f of fields) {
    if (f.hidden || f.type === "heading" || opts.skip?.includes(f.id)) continue;
    const existing = f.builtin ? opts.existingBuiltin?.[f.id] : opts.existingCustom?.[f.id];
    const res = readOne(f, formData, existing);
    if ("error" in res) return { ok: false, error: res.error };

    const mustCheck = f.required && (opts.enforceRequired || f.lockRequired);
    if (mustCheck && isEmpty(res.value)) return { ok: false, error: requiredMessage(f) };

    if (f.builtin) {
      builtin[f.id] = res.value;
    } else if (isEmpty(res.value) && f.type !== "boolean") {
      delete custom[f.id];
    } else {
      custom[f.id] = res.value as FieldValue;
    }
  }
  return { ok: true, builtin, custom };
}

/** DB の custom_fields 列の値を安全に読む */
export function asCustomValues(v: unknown): CustomValues {
  if (!v || typeof v !== "object" || Array.isArray(v)) return {};
  return v as CustomValues;
}

/* ============ 表示 ============ */

export function formatFieldValue(f: FormField, v: unknown): string {
  if (v === null || v === undefined || v === "") return "";
  switch (f.type) {
    case "boolean":
      return v === true ? "はい" : "いいえ";
    case "checkboxes":
      return Array.isArray(v) ? v.join("、") : String(v);
    case "rating5":
      return typeof v === "number" ? `${v} ${RIDEABILITY_LABELS[v] ?? ""}`.trim() : String(v);
    case "attendance_status":
      return ATTENDANCE_STATUS_LABELS[v as AttendanceStatus] ?? String(v);
    case "number":
      return typeof v === "number" ? v.toLocaleString("ja-JP") : String(v);
    default:
      return Array.isArray(v) ? v.join("、") : String(v);
  }
}

/** 追加項目のうち、値が入っているものを「項目名: 値」の一覧にする (非表示にした項目の過去の値も含める) */
export function customValueEntries(fields: FormField[], values: unknown): { id: string; label: string; value: string }[] {
  const vals = asCustomValues(values);
  const out: { id: string; label: string; value: string }[] = [];
  for (const f of fields) {
    if (f.builtin || f.type === "heading") continue;
    if (!(f.id in vals)) continue;
    const text = formatFieldValue(f, vals[f.id]);
    if (text) out.push({ id: f.id, label: f.label, value: text });
  }
  return out;
}

/** 表示用ラベル (設定で名称を変えた標準項目の見出しなどに使う) */
export function labelOf(fields: FormField[], id: string, fallback: string): string {
  return fieldById(fields, id)?.label || fallback;
}
