import { zenkakuKana } from "@/lib/csv";

/**
 * CSV のセル値 → DB の値 への変換 (取り込み用)。
 * Excel で編集・保存したときに起こりやすい表記ゆれ (2026/4/1 形式の日付、先頭0の消えた電話番号、
 * 全角数字、半角カナ など) を吸収し、解釈できない値はエラーメッセージを返す。
 */

export type Parsed<T> = { value: T } | { error: string };

export function ok<T>(value: T): Parsed<T> {
  return { value };
}

export function fail(error: string): Parsed<never> {
  return { error };
}

export function isError<T>(p: Parsed<T>): p is { error: string } {
  return "error" in p;
}

/** 全角英数字・記号を半角に (NFKC) */
function nfkc(s: string): string {
  return s.normalize("NFKC").trim();
}

/** 自由入力の文字列 (半角カナだけ全角にそろえる) */
export function parseText(raw: string): Parsed<string> {
  return ok(zenkakuKana(raw));
}

/** 氏名・馬名など: 半角カナ → 全角、連続する空白 (全角含む) を半角スペース1つに */
export function parseName(raw: string): Parsed<string> {
  return ok(zenkakuKana(raw).replace(/[\s　]+/g, " ").trim());
}

/** フリガナ: 半角カナ → 全角 */
export function parseKana(raw: string): Parsed<string> {
  return ok(zenkakuKana(raw).replace(/[\s　]+/g, " ").trim());
}

const EXCEL_EXPONENT = /^\d+(\.\d+)?e\+?\d+$/i;
const EXPONENT_MESSAGE = "が Excel で指数表記 (例: 3.92E+14) に変換されています。元の番号を入力し直してください";

/** 番号・コード類 (学籍番号・マイクロチップ番号など)。Excel の指数表記化を検出して誤登録を防ぐ */
export function parseCode(raw: string): Parsed<string> {
  const s = nfkc(raw);
  if (EXCEL_EXPONENT.test(s)) return fail(EXPONENT_MESSAGE);
  return ok(s);
}

/** 日付 → YYYY-MM-DD。2026/4/1・2026-04-01・2026年4月1日・20260401・「2026/04/01 0:00」に対応 */
export function parseDate(raw: string): Parsed<string> {
  const s = nfkc(raw);
  let m = s.match(/^(\d{4})\s*[\/\-.年]\s*(\d{1,2})\s*[\/\-.月]\s*(\d{1,2})\s*日?(?:[\sT].*)?$/);
  if (!m) m = s.match(/^(\d{4})(\d{2})(\d{2})$/);
  if (!m) return fail("は 2026/04/01 の形式で入力してください");
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  const dt = new Date(Date.UTC(y, mo - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d || y < 1900 || y > 2200) {
    return fail(`の日付「${raw}」は存在しない日付です`);
  }
  return ok(`${m[1]}-${String(mo).padStart(2, "0")}-${String(d).padStart(2, "0")}`);
}

/** 整数 (「5歳」「1,000」のような表記も可) */
export function parseInteger(min: number, max: number) {
  return (raw: string): Parsed<number> => {
    const s = nfkc(raw).replace(/[,，]/g, "").replace(/(歳|才|円|%|％)$/, "");
    if (!/^-?\d+$/.test(s)) return fail("は数字で入力してください");
    const n = Number(s);
    if (n < min || n > max) return fail(`は ${min}〜${max} の範囲で入力してください`);
    return ok(n);
  };
}

const TRUE_WORDS = ["○", "〇", "◯", "●", "◎", "✓", "✔", "はい", "あり", "有", "有り", "yes", "y", "true", "t", "1", "済", "対象"];
const FALSE_WORDS = ["×", "✕", "✖", "いいえ", "なし", "無", "無し", "no", "n", "false", "f", "0", "-", "ー", "対象外"];

/** はい/いいえ (○/×・あり/なし・TRUE/FALSE・1/0 など)。extraTrue / extraFalse で項目固有の語を追加 */
export function parseBool(extraTrue: string[] = [], extraFalse: string[] = []) {
  const t = new Set([...TRUE_WORDS, ...extraTrue].map((w) => w.toLowerCase()));
  const f = new Set([...FALSE_WORDS, ...extraFalse].map((w) => w.toLowerCase()));
  const hint = [extraTrue[0] ?? "○", extraFalse[0] ?? "×"].join(" / ");
  return (raw: string): Parsed<boolean> => {
    const s = nfkc(raw).toLowerCase();
    if (t.has(s)) return ok(true);
    if (f.has(s)) return ok(false);
    return fail(`は「${hint}」のどちらかで入力してください`);
  };
}

/** 選択肢 (表示名でも内部コードでも可)。aliases で別表記を追加できる */
export function parseEnum<K extends string>(labels: Record<K, string>, aliases: Record<string, K> = {}) {
  const map = new Map<string, K>();
  for (const [key, label] of Object.entries(labels) as [K, string][]) {
    map.set(key.toLowerCase(), key);
    map.set(nfkc(label).toLowerCase(), key);
  }
  for (const [alias, key] of Object.entries(aliases)) map.set(nfkc(alias).toLowerCase(), key);
  const choices = Object.values(labels as Record<string, string>).join(" / ");
  return (raw: string): Parsed<K> => {
    const key = map.get(nfkc(raw).toLowerCase());
    return key ? ok(key) : fail(`は「${choices}」のいずれかで入力してください`);
  };
}

/** メールアドレス (全角は半角に、小文字にそろえる) */
export function parseEmail(raw: string): Parsed<string> {
  const s = nfkc(raw).replace(/\s+/g, "").toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s)) return fail(`の「${raw}」はメールアドレスの形式ではありません`);
  return ok(s);
}

/**
 * 電話番号。Excel で開くと先頭の 0 が消える (09012345678 → 9012345678) ため、
 * 数字だけで 9〜10桁かつ 0 以外で始まる場合は 0 を補う。
 */
export function parsePhone(raw: string): Parsed<string> {
  let s = nfkc(raw).replace(/[ー－‐−]/g, "-");
  if (EXCEL_EXPONENT.test(s)) return fail(EXPONENT_MESSAGE);
  if (/^\d{9,10}$/.test(s) && !s.startsWith("0")) s = `0${s}`;
  if (!/^[0-9+()\-\s]+$/.test(s)) return fail(`の「${raw}」は電話番号の形式ではありません`);
  return ok(s);
}

/** 郵便番号 → 123-4567。先頭の 0 が消えた6桁 (060-0001 → 600001) も補正する */
export function parsePostal(raw: string): Parsed<string> {
  const digits = nfkc(raw).replace(/^〒/, "").replace(/[ー－‐−\-\s]/g, "");
  if (!/^\d{6,7}$/.test(digits)) return fail(`の「${raw}」は郵便番号 (例: 123-4567) の形式ではありません`);
  const seven = digits.padStart(7, "0");
  return ok(`${seven.slice(0, 3)}-${seven.slice(3)}`);
}

/** 複数の値 (「、」「,」「/」「;」・改行区切り) */
export function parseList(raw: string): Parsed<string[]> {
  return ok(
    zenkakuKana(raw)
      .split(/[、,，\/／;；\n]/)
      .map((s) => s.trim())
      .filter(Boolean)
  );
}
