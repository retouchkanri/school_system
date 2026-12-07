/**
 * CSV の入出力ユーティリティ (Excel 互換)。
 *
 * 出力: UTF-8 (BOM 付き)・CRLF 改行。Excel でダブルクリックして開いても文字化けしない。
 * 入力: 文字コードを自動判別する。
 *   - UTF-8 (BOM あり/なし) … 本システムの出力、Excel の「CSV UTF-8」、Googleスプレッドシート
 *   - Shift_JIS            … Excel の「CSV (コンマ区切り)」、他システムからの書き出し
 *   - UTF-16               … Excel の「Unicode テキスト」(タブ区切り)
 */

export const CSV_BOM = "﻿";

export type CsvValue = string | number | boolean | null | undefined;

/** Excel が数式として解釈する先頭文字。外部から入力された値 (資料請求フォーム等) の数式実行を防ぐ */
const FORMULA_START = /^[=+\-@\t\r]/;
const PLAIN_NUMBER = /^-?\d+(\.\d+)?$/;

/** CSV の1セルをエスケープする (カンマ・引用符・改行を含む場合はダブルクォートで囲む) */
export function csvCell(value: CsvValue): string {
  if (value === null || value === undefined) return "";
  let s = typeof value === "boolean" ? (value ? "TRUE" : "FALSE") : String(value);
  // CSV インジェクション対策: =,+,-,@ で始まる文字列は先頭に ' を付けて文字列として扱わせる (取り込み時に自動で外す)
  if (typeof value === "string" && FORMULA_START.test(s) && !PLAIN_NUMBER.test(s)) s = `'${s}`;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** 見出し行 + データ行から CSV 文字列 (BOM 付き・CRLF) を作る */
export function toCsv(headers: string[], rows: CsvValue[][]): string {
  const lines = [headers.map(csvCell).join(",")];
  for (const row of rows) lines.push(row.map(csvCell).join(","));
  return CSV_BOM + lines.join("\r\n") + "\r\n";
}

/**
 * CSV ダウンロード用のレスポンス。
 * 日本語ファイル名は filename* (RFC 5987) で渡し、古いブラウザ向けに ASCII 名も付ける。
 */
export function csvResponse(csv: string, filename: string, asciiFilename: string): Response {
  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${asciiFilename}"; filename*=UTF-8''${encodeURIComponent(filename)}`,
      "Cache-Control": "no-store",
    },
  });
}

/** 1行目 (引用符の外) にタブがカンマより多ければタブ区切りとみなす */
function detectDelimiter(text: string): "," | "\t" {
  let commas = 0;
  let tabs = 0;
  let inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '"') inQuotes = !inQuotes;
    else if (!inQuotes && (c === "\n" || c === "\r")) break;
    else if (!inQuotes && c === ",") commas++;
    else if (!inQuotes && c === "\t") tabs++;
  }
  return tabs > commas ? "\t" : ",";
}

/**
 * CSV 文字列を行×セルの2次元配列にする。
 * ダブルクォート内のカンマ・改行、"" によるエスケープ、CRLF / LF / CR の改行に対応。
 */
export function parseCsv(input: string): string[][] {
  const text = input.charCodeAt(0) === 0xfeff ? input.slice(1) : input;
  const delim = detectDelimiter(text);
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;
  let quoted = false;

  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inQuotes) {
      if (c === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += c;
      }
      continue;
    }
    if (c === '"' && field === "" && !quoted) {
      inQuotes = true;
      quoted = true;
    } else if (c === delim) {
      row.push(field);
      field = "";
      quoted = false;
    } else if (c === "\r" || c === "\n") {
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
      quoted = false;
      if (c === "\r" && text[i + 1] === "\n") i++;
    } else {
      field += c;
    }
  }
  if (field !== "" || quoted || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows;
}

export type CsvEncoding = "UTF-8" | "Shift_JIS" | "UTF-16";

/** アップロードされたファイルのバイト列を文字列にする (文字コード自動判別) */
export function decodeCsvBytes(bytes: Uint8Array): { text: string; encoding: CsvEncoding } {
  if (bytes.length >= 3 && bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) {
    return { text: new TextDecoder("utf-8").decode(bytes.subarray(3)), encoding: "UTF-8" };
  }
  if (bytes.length >= 2 && bytes[0] === 0xff && bytes[1] === 0xfe) {
    return { text: new TextDecoder("utf-16le").decode(bytes.subarray(2)), encoding: "UTF-16" };
  }
  if (bytes.length >= 2 && bytes[0] === 0xfe && bytes[1] === 0xff) {
    return { text: new TextDecoder("utf-16be").decode(bytes.subarray(2)), encoding: "UTF-16" };
  }
  try {
    return { text: new TextDecoder("utf-8", { fatal: true }).decode(bytes), encoding: "UTF-8" };
  } catch {
    return { text: new TextDecoder("shift_jis").decode(bytes), encoding: "Shift_JIS" };
  }
}

/** 半角カタカナ (ｶﾞ 等) を全角にする。英数字や記号はそのまま */
export function zenkakuKana(s: string): string {
  return s.replace(/[｡-ﾟ]+/g, (m) => m.normalize("NFKC"));
}

/** 取り込んだセルの前処理: 前後の空白除去・CSVインジェクション対策の ' を外す・改行の統一 */
export function cleanCell(raw: string | undefined): string {
  if (raw === undefined) return "";
  let s = raw.replace(/\r\n?/g, "\n").replace(/[​-‍﻿]/g, "").trim();
  if (/^'[=+\-@\t\r]/.test(s)) s = s.slice(1);
  return s;
}
