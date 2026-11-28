import { isVisible, type BuiltinValues, type FormField } from "@/lib/form-config";

/** 一覧に専用の列を出す標準項目 (入力フォーム設定で非表示にした項目の列は出さない) */
export function ridingColumnFlags(fields: FormField[]) {
  return {
    lesson: isVisible(fields, "lesson"),
    fellOff: isVisible(fields, "fell_off"),
    rideability: isVisible(fields, "rideability"),
  };
}

/** 騎乗報告一覧の見出し。admin=true なら生徒の列を加える */
export function ridingTableHeaders(fields: FormField[], admin: boolean): string[] {
  const c = ridingColumnFlags(fields);
  return [
    "日付",
    ...(admin ? ["生徒"] : []),
    "馬",
    ...(c.lesson ? ["時限・授業名"] : []),
    ...(c.fellOff ? ["落馬"] : []),
    ...(c.rideability ? ["乗りやすさ"] : []),
    "報告内容",
    admin ? "確認" : "学校の確認",
    "操作",
  ];
}

/**
 * 騎乗報告フォームの標準項目の値 (parseSubmission の builtin) を riding_reports の列に変換する。
 * - insert: 非表示にした項目は既定値 (空欄・落馬なし) で保存する。騎乗内容は NOT NULL なので空文字
 * - update: 表示中の項目だけ更新し、非表示にした項目の既存の値は変更しない
 */
export function ridingColumns(builtin: BuiltinValues, mode: "insert" | "update"): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  const has = (k: string) => Object.prototype.hasOwnProperty.call(builtin, k);
  const text = (k: string) => {
    const v = builtin[k];
    return typeof v === "string" && v ? v : null;
  };

  if (has("horse_id")) out.horse_id = builtin.horse_id;
  if (has("report_date")) out.report_date = builtin.report_date;

  for (const k of ["lesson", "horse_condition", "horse_mood", "incident"]) {
    if (has(k)) out[k] = text(k);
    else if (mode === "insert") out[k] = null;
  }

  if (has("content")) out.content = text("content") ?? "";
  else if (mode === "insert") out.content = "";

  if (has("fell_off")) out.fell_off = builtin.fell_off === true;
  else if (mode === "insert") out.fell_off = false;

  if (has("rideability")) out.rideability = typeof builtin.rideability === "number" ? builtin.rideability : null;
  else if (mode === "insert") out.rideability = null;

  return out;
}

/** 騎乗報告の列の値を、フォームの初期値 (項目ID → 値) にする */
export function ridingFormValues(r: {
  horse_id: string;
  report_date: string;
  lesson: string | null;
  content: string;
  horse_condition: string | null;
  fell_off: boolean;
  rideability: number | null;
  horse_mood: string | null;
  incident: string | null;
  custom_fields?: Record<string, unknown> | null;
}): Record<string, unknown> {
  return {
    ...(r.custom_fields ?? {}),
    horse_id: r.horse_id,
    report_date: r.report_date,
    lesson: r.lesson,
    content: r.content,
    horse_condition: r.horse_condition,
    fell_off: r.fell_off,
    rideability: r.rideability,
    horse_mood: r.horse_mood,
    incident: r.incident,
  };
}
