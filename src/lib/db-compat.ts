/**
 * データベースの追加列・追加テーブル (supabase/2026-11-28_student-input-and-form-settings.sql) が
 * まだ適用されていない環境でも、既存機能を止めないための小さなヘルパー。
 */

interface DbError {
  code?: string;
  message?: string;
}

/** 列が存在しないエラーか (PostgREST のスキーマキャッシュに列が無い / Postgres の undefined_column) */
export function isMissingColumnError(error: DbError | null | undefined): boolean {
  if (!error) return false;
  return (
    error.code === "PGRST204" ||
    error.code === "42703" ||
    /Could not find the .* column|column .* does not exist/i.test(error.message ?? "")
  );
}

/** テーブルが存在しないエラーか */
export function isMissingTableError(error: DbError | null | undefined): boolean {
  if (!error) return false;
  return (
    error.code === "PGRST205" ||
    error.code === "42P01" ||
    /Could not find the table|relation .* does not exist/i.test(error.message ?? "")
  );
}

/** SQL 未適用時に画面へ出すメッセージ */
export const MIGRATION_REQUIRED_MESSAGE =
  "この機能を使うにはデータベースの更新が必要です。supabase/2026-11-28_student-input-and-form-settings.sql を Supabase の SQL Editor で実行してください。";

type Row = Record<string, unknown>;

function omit<T extends Row>(row: T, keys: readonly string[]): Row {
  const out: Row = {};
  for (const [k, v] of Object.entries(row)) if (!keys.includes(k)) out[k] = v;
  return out;
}

/**
 * 追加列 (optionalKeys) を含めて書き込み、列がまだ無い場合はその列を外して1回だけ再試行する。
 * run には insert / update / upsert を行う関数を渡す。再試行時は fallback=true で呼ばれるので、
 * 追加列を使った絞り込み (.is("confirmed_at", null) など) はそのとき外すこと。
 */
export async function writeWithOptionalColumns<P extends Row | Row[]>(
  payload: P,
  optionalKeys: readonly string[],
  run: (payload: P, fallback: boolean) => PromiseLike<{ error: DbError | null }>
): Promise<{ error: DbError | null; usedFallback: boolean }> {
  const first = await run(payload, false);
  if (!isMissingColumnError(first.error)) return { error: first.error, usedFallback: false };
  const stripped = (Array.isArray(payload) ? payload.map((r) => omit(r, optionalKeys)) : omit(payload as Row, optionalKeys)) as P;
  const second = await run(stripped, true);
  return { error: second.error, usedFallback: true };
}
