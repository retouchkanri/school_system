"use server";

import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth";
import { adminDb } from "@/lib/supabase/admin";
import { decodeCsvBytes, parseCsv } from "@/lib/csv";
import { getDataset } from "@/lib/data-io";
import {
  buildRecords,
  runWithConcurrency,
  type AccountMode,
  type Dataset,
  type ImportOptions,
  type PlannedRow,
} from "@/lib/data-io/engine";
import type { ApplyState, PlanSummary, PreviewState } from "@/lib/data-io/meta";

/** 一度に取り込める行数・ファイルサイズの上限 (Vercel の実行時間内に収めるため) */
const MAX_ROWS = 3000;
const MAX_BYTES = 5 * 1024 * 1024;
/** プレビューで画面に返す行数の上限 */
const PREVIEW_ROWS = 1000;
const MIN_PASSWORD_LENGTH = 8;

function readOptions(formData: FormData): ImportOptions | { error: string } {
  const mode = String(formData.get("account_mode") ?? "keep");
  const accountMode: AccountMode = mode === "link" || mode === "create" ? mode : "keep";
  const initialPassword = String(formData.get("initial_password") ?? "");
  if (accountMode === "create" && initialPassword.length < MIN_PASSWORD_LENGTH) {
    return { error: `アカウントを作成する場合は、初期パスワードを${MIN_PASSWORD_LENGTH}文字以上で入力してください` };
  }
  return { clearBlanks: formData.get("clear_blanks") === "on", accountMode, initialPassword };
}

async function makePlan(
  dataset: Dataset,
  text: string,
  options: ImportOptions
): Promise<{ rows: PlannedRow[]; notices: string[] } | { error: string }> {
  if (!dataset.plan) return { error: `${dataset.label}のCSVは取り込みに対応していません (ダウンロードのみ)` };
  const parsed = buildRecords(parseCsv(text), dataset.columns);
  if (parsed.recognized.length === 0) {
    return {
      error: `取り込める列が見つかりません。1行目が見出し行 (例: ${dataset.columns
        .filter((c) => c.importable)
        .slice(0, 4)
        .map((c) => c.header)
        .join("、")} …) になっているか、選んだデータの種類が正しいか確認してください`,
    };
  }
  if (parsed.records.length === 0) return { error: "データの行がありません (見出し行だけのファイルです)" };
  if (parsed.records.length > MAX_ROWS) {
    return { error: `一度に取り込めるのは${MAX_ROWS}行までです (${parsed.records.length}行あります)。ファイルを分けてください` };
  }

  const notices: string[] = [];
  if (parsed.ignored.length > 0) {
    notices.push(`次の列は取り込み対象外のため無視します: ${parsed.ignored.join("、")}`);
  }
  if (parsed.duplicates.length > 0) {
    notices.push(`同じ項目の列が複数あるため、最初の列だけを使います: ${parsed.duplicates.join("、")}`);
  }
  if (!options.clearBlanks) notices.push("空欄のセルは「変更しない」として扱います (既存の値は消えません)");

  const rows = await dataset.plan(parsed.records, { db: adminDb(), options });
  return { rows, notices };
}

function summarize(rows: PlannedRow[]): PlanSummary {
  return {
    total: rows.length,
    create: rows.filter((r) => r.action === "create").length,
    update: rows.filter((r) => r.action === "update").length,
    unchanged: rows.filter((r) => r.action === "unchanged").length,
    error: rows.filter((r) => r.action === "error").length,
    warning: rows.filter((r) => r.warnings.length > 0).length,
  };
}

/** 取り込み内容の確認 (DB はまだ変更しない) */
export async function previewImportAction(_prev: PreviewState, formData: FormData): Promise<PreviewState> {
  await requireRole("admin");
  const dataset = getDataset(String(formData.get("dataset") ?? ""));
  if (!dataset) return { error: "データの種類を選んでください" };

  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) return { error: "CSVファイルを選んでください" };
  if (file.size > MAX_BYTES) return { error: "ファイルが大きすぎます (5MBまで)" };
  if (/\.(xlsx|xls|xlsm|numbers)$/i.test(file.name)) {
    return { error: "Excelファイル (.xlsx) はそのまま取り込めません。Excelの「名前を付けて保存」で「CSV UTF-8」または「CSV (コンマ区切り)」を選んで保存してください" };
  }

  const options = readOptions(formData);
  if ("error" in options) return { error: options.error };

  const { text, encoding } = decodeCsvBytes(new Uint8Array(await file.arrayBuffer()));
  try {
    const result = await makePlan(dataset, text, options);
    if ("error" in result) return { error: result.error };
    const rows = result.rows.map(({ run: _run, ...row }) => row);
    return {
      ok: true,
      dataset: dataset.key,
      fileName: file.name,
      encoding,
      csvText: text,
      summary: summarize(result.rows),
      rows: rows.slice(0, PREVIEW_ROWS),
      truncated: rows.length > PREVIEW_ROWS,
      notices: result.notices,
      at: Date.now(),
    };
  } catch (e) {
    console.error("[csv import preview]", e);
    return { error: "CSVの確認中にエラーが発生しました。時間をおいて再度お試しください" };
  }
}

/** 取り込みの実行 (確認画面と同じ内容を受け取り、もう一度検証してから反映する) */
export async function applyImportAction(_prev: ApplyState, formData: FormData): Promise<ApplyState> {
  const admin = await requireRole("admin");
  const dataset = getDataset(String(formData.get("dataset") ?? ""));
  if (!dataset) return { error: "データの種類が不明です" };
  const text = String(formData.get("csv_text") ?? "");
  if (!text) return { error: "取り込む内容がありません。もう一度ファイルを選んでください" };
  if (text.length > MAX_BYTES) return { error: "ファイルが大きすぎます (5MBまで)" };

  const options = readOptions(formData);
  if ("error" in options) return { error: options.error };

  let planned: PlannedRow[];
  try {
    const result = await makePlan(dataset, text, options);
    if ("error" in result) return { error: result.error };
    planned = result.rows;
  } catch (e) {
    console.error("[csv import apply/plan]", e);
    return { error: "CSVの確認中にエラーが発生しました。時間をおいて再度お試しください" };
  }

  const targets = planned.filter((r) => (r.action === "create" || r.action === "update") && r.run);
  const failed: { line: number; label: string; message: string }[] = [];
  let created = 0;
  let updated = 0;
  const ctx = { db: adminDb(), adminId: admin.id, options, accountCache: new Map<string, Promise<string>>() };

  await runWithConcurrency(targets, 4, async (row) => {
    try {
      await row.run!(ctx);
      if (row.action === "create") created++;
      else updated++;
    } catch (e) {
      failed.push({ line: row.line, label: row.label, message: e instanceof Error ? e.message : "保存に失敗しました" });
    }
  });

  for (const path of dataset.revalidate ?? []) revalidatePath(path);
  revalidatePath("/admin/data");

  failed.sort((a, b) => a.line - b.line);
  return {
    ok: true,
    dataset: dataset.key,
    created,
    updated,
    failed,
    skipped: planned.filter((r) => r.action === "error").length,
    at: Date.now(),
  };
}
