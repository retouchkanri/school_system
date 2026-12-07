import type { SupabaseClient } from "@supabase/supabase-js";
import { cleanCell, type CsvValue } from "@/lib/csv";
import { isError, type Parsed } from "./cells";

/* =========================================================
 * CSV 入出力の共通部品 (データ種別ごとの定義は ./datasets/*)
 * ========================================================= */

export type DatasetKey =
  | "students"
  | "horses"
  | "leads"
  | "applications"
  | "bookings"
  | "riding_reports"
  | "attendance";

export interface ColumnDef {
  /** CSV の見出し (出力時の列名) */
  header: string;
  /** 取り込み時に同じ列として扱う別名 (他システムの書き出しや元のExcelの列名) */
  aliases?: string[];
  /** 取り込みで反映する列か (false = 出力専用。取り込み時は無視) */
  importable?: boolean;
  /** 新規登録時に必須 */
  required?: boolean;
  /** 入力方法の説明 (画面の「列の説明」に表示) */
  hint?: string;
}

export type AccountMode = "keep" | "link" | "create";

export interface ImportOptions {
  /** 空欄のセルで既存の値を消去する (false = 空欄は「変更しない」) */
  clearBlanks: boolean;
  /** 生徒: ログインアカウントの連携方法 */
  accountMode: AccountMode;
  /** 生徒: アカウントを新規作成するときの初期パスワード */
  initialPassword: string;
}

export interface ExportOptions {
  from?: string;
  to?: string;
}

export interface ExportTable {
  headers: string[];
  rows: CsvValue[][];
}

export type PlanAction = "create" | "update" | "unchanged" | "error";

export interface Change {
  field: string;
  before: string;
  after: string;
}

/** 取り込みプレビューの1行分 (画面に返すのでシリアライズ可能な値だけ) */
export interface PlanRow {
  /** CSV 上の行番号 (見出し行 = 1) */
  line: number;
  action: PlanAction;
  /** 対象の表示名 (例: H26-001 山田 太郎) */
  label: string;
  changes: Change[];
  errors: string[];
  warnings: string[];
}

export interface ApplyContext {
  db: SupabaseClient;
  adminId: string;
  options: ImportOptions;
  /** 同じファイル内で同じアカウントを二重に作らないためのキャッシュ (メール → ユーザーID) */
  accountCache: Map<string, Promise<string>>;
}

/** プレビュー + 実行処理 (run は「この内容で取り込む」時だけ呼ばれる) */
export interface PlannedRow extends PlanRow {
  run?: (ctx: ApplyContext) => Promise<void>;
}

export interface PlanContext {
  db: SupabaseClient;
  options: ImportOptions;
}

export interface Dataset {
  key: DatasetKey;
  label: string;
  description: string;
  /** ダウンロードするファイル名の先頭 (日本語可) と ASCII 名 */
  fileLabel: string;
  fileAscii: string;
  columns: ColumnDef[];
  /** 出力時に期間 (from〜to) で絞り込めるか */
  period?: { label: string };
  /** 一覧画面へのリンク */
  listHref: string;
  /** 照合ルールなど、取り込み画面に表示する説明 */
  importNotes?: string[];
  /** ログインアカウント連携のオプションを使うか (生徒) */
  accounts?: boolean;
  /** 取り込み後に再描画するパス */
  revalidate?: string[];
  exportTable(db: SupabaseClient, opts: ExportOptions): Promise<ExportTable>;
  plan?(records: ImportRecord[], ctx: PlanContext): Promise<PlannedRow[]>;
}

/* ---------- 見出しの照合 ---------- */

/** 見出しの表記ゆれを吸収 (全角/半角・空白・必須マーク・括弧の違い) */
export function normalizeHeader(h: string): string {
  return h
    .normalize("NFKC")
    .replace(/[\s　]/g, "")
    .replace(/[*※]/g, "")
    .replace(/\(必須\)|\(任意\)/g, "")
    .toLowerCase();
}

/** 取り込み1行分。列が無い場合 has() = false、値はトリム済み */
export class ImportRecord {
  constructor(
    readonly line: number,
    private readonly cells: Map<string, string>
  ) {}

  has(header: string): boolean {
    return this.cells.has(header);
  }

  /** 列が無ければ undefined、あれば前後空白を除いた文字列 ("" = 空欄) */
  raw(header: string): string | undefined {
    return this.cells.get(header);
  }

  /** 列があって空欄でない */
  filled(header: string): boolean {
    return !!this.cells.get(header);
  }
}

export interface ParsedFile {
  records: ImportRecord[];
  /** 認識できた列 (定義側の見出し) */
  recognized: string[];
  /** 取り込み対象外の列 (CSV 側の見出し。出力専用の列は含めない) */
  ignored: string[];
  /** 同じ列が2回以上あった見出し (最初の列を使用) */
  duplicates: string[];
}

export function buildRecords(rows: string[][], columns: ColumnDef[]): ParsedFile {
  const headerIndex = rows.findIndex((r) => r.some((c) => cleanCell(c) !== ""));
  if (headerIndex < 0) return { records: [], recognized: [], ignored: [], duplicates: [] };

  const lookup = new Map<string, ColumnDef>();
  const exportOnly = new Set<string>();
  for (const col of columns) {
    if (!col.importable) {
      exportOnly.add(normalizeHeader(col.header));
      continue;
    }
    for (const name of [col.header, ...(col.aliases ?? [])]) {
      const key = normalizeHeader(name);
      if (!lookup.has(key)) lookup.set(key, col);
    }
  }

  const header = rows[headerIndex];
  const indexByColumn = new Map<string, number>();
  const ignored: string[] = [];
  const duplicates: string[] = [];
  header.forEach((h, i) => {
    const label = cleanCell(h);
    if (!label) return;
    const col = lookup.get(normalizeHeader(label));
    if (!col) {
      // ダウンロードしたCSVの「出力のみ」の列は、黙って無視する
      if (!exportOnly.has(normalizeHeader(label))) ignored.push(label);
      return;
    }
    if (indexByColumn.has(col.header)) {
      duplicates.push(label);
      return;
    }
    indexByColumn.set(col.header, i);
  });

  const records: ImportRecord[] = [];
  for (let r = headerIndex + 1; r < rows.length; r++) {
    const row = rows[r];
    if (!row.some((c) => cleanCell(c) !== "")) continue;
    const cells = new Map<string, string>();
    for (const [h, i] of indexByColumn) cells.set(h, cleanCell(row[i]));
    records.push(new ImportRecord(r + 1, cells));
  }

  return { records, recognized: [...indexByColumn.keys()], ignored, duplicates };
}

/* ---------- 値の比較・差分 ---------- */

function normalizeForCompare(v: unknown): string | null {
  if (v === null || v === undefined || v === "") return null;
  if (Array.isArray(v)) return v.length === 0 ? null : JSON.stringify(v.map(String));
  if (typeof v === "string") {
    const s = v.trim();
    if (/^\d{4}-\d{2}-\d{2}(T|$)/.test(s)) return s.slice(0, 10);
    return s === "" ? null : s;
  }
  return String(v);
}

export function sameValue(a: unknown, b: unknown): boolean {
  return normalizeForCompare(a) === normalizeForCompare(b);
}

/**
 * 既存の値を同じ変換にかけると新しい値と一致するか
 * (例: 既存が「1234567」で CSV が「123-4567」→ 表記の違いだけなので変更なしとみなす)
 */
export function sameAfterParse(before: unknown, value: unknown, parse: (raw: string) => Parsed<unknown>): boolean {
  if (sameValue(before, value)) return true;
  if (typeof before !== "string" || before.trim() === "") return false;
  const p = parse(before.trim());
  return !isError(p) && sameValue(p.value, value);
}

/** 差分表示用の文字列 */
export function showValue(v: unknown): string {
  if (v === null || v === undefined || v === "" || (Array.isArray(v) && v.length === 0)) return "(空欄)";
  if (Array.isArray(v)) return v.join("、");
  if (typeof v === "boolean") return v ? "はい" : "いいえ";
  const s = String(v);
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s.replace(/-/g, "/");
  return s.length > 60 ? `${s.slice(0, 60)}…` : s;
}

/** CSV の1列 ↔ DB の1カラム の対応 */
export interface FieldSpec<T> {
  header: string;
  column: string;
  parse: (raw: string) => Parsed<unknown>;
  current: (row: T) => unknown;
  show?: (v: unknown) => string;
  /** 空欄で消去できない (氏名など)。clearBlanks でも空欄は無視する */
  required?: boolean;
  /** 空欄で消去したときに入れる値 (既定 null) */
  blank?: unknown;
}

export interface FieldDiff {
  patch: Record<string, unknown>;
  changes: Change[];
  errors: string[];
}

/**
 * CSV の1行と既存データを比べて、更新する値 (patch) と差分を作る。
 * existing = null は新規登録 (空欄の列は既定値のまま)。
 */
export function diffFields<T>(rec: ImportRecord, specs: FieldSpec<T>[], existing: T | null, clearBlanks: boolean): FieldDiff {
  const patch: Record<string, unknown> = {};
  const changes: Change[] = [];
  const errors: string[] = [];
  for (const spec of specs) {
    const raw = rec.raw(spec.header);
    if (raw === undefined) continue;
    let value: unknown;
    if (raw === "") {
      if (!existing || !clearBlanks || spec.required) continue;
      value = spec.blank ?? null;
    } else {
      const parsed = spec.parse(raw);
      if (isError(parsed)) {
        errors.push(`「${spec.header}」${parsed.error}`);
        continue;
      }
      value = parsed.value;
    }
    const before = existing ? spec.current(existing) : null;
    if (sameAfterParse(before, value, spec.parse)) continue;
    patch[spec.column] = value;
    const show = spec.show ?? showValue;
    changes.push({ field: spec.header, before: existing ? show(before) : "", after: show(value) });
  }
  return { patch, changes, errors };
}

/** 新規行で必須列が空なら、その列名を返す */
export function missingRequired(rec: ImportRecord, headers: string[]): string[] {
  return headers.filter((h) => !rec.filled(h));
}

/* ---------- DB ---------- */

type QueryResult = PromiseLike<{ data: unknown[] | null; error: { message: string } | null }>;

/** Supabase の1回の取得上限 (1000行) を超えても全件取れるようにページ送りで取得する */
export async function fetchAll<T>(make: (from: number, to: number) => QueryResult, pageSize = 1000): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0; ; from += pageSize) {
    const { data, error } = await make(from, from + pageSize - 1);
    if (error) throw new Error(error.message);
    const rows = (data ?? []) as T[];
    out.push(...rows);
    if (rows.length < pageSize) break;
  }
  return out;
}

/** DB エラーを画面向けの文言に */
export function dbErrorMessage(error: { code?: string; message?: string } | null | undefined): string {
  if (!error) return "保存に失敗しました";
  switch (error.code) {
    case "23505":
      return "同じ値が既に登録されています (学籍番号・メールアドレスなどの重複)";
    case "23503":
      return "関連するデータが見つかりません";
    case "22P02":
    case "22007":
    case "22008":
      return "値の形式が正しくありません";
    default:
      return `保存に失敗しました (${error.message ?? "不明なエラー"})`;
  }
}

/** 同時実行数を制限して順に処理する (DB への負荷と Vercel の実行時間の両方を抑える) */
export async function runWithConcurrency<T>(items: T[], limit: number, fn: (item: T) => Promise<void>): Promise<void> {
  let next = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) {
      const item = items[next++];
      await fn(item);
    }
  });
  await Promise.all(workers);
}

/** 行の組み立て: エラーがあれば error、変更がなければ unchanged */
export function finalizeRow(row: Omit<PlannedRow, "action"> & { action?: PlanAction }, isNew: boolean): PlannedRow {
  if (row.errors.length > 0) return { ...row, action: "error", run: undefined };
  if (!isNew && row.changes.length === 0) return { ...row, action: "unchanged", run: undefined };
  return { ...row, action: row.action ?? (isNew ? "create" : "update") };
}

/** 日付の期間フィルタ (YYYY-MM-DD) が正しいか */
export function validPeriod(opts: ExportOptions): { from?: string; to?: string } {
  const re = /^\d{4}-\d{2}-\d{2}$/;
  return {
    from: opts.from && re.test(opts.from) ? opts.from : undefined,
    to: opts.to && re.test(opts.to) ? opts.to : undefined,
  };
}
