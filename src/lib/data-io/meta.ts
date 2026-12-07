import type { AccountMode, DatasetKey, PlanAction, PlanRow } from "./engine";

/* CSV 入出力画面 (クライアント) と server action の間でやり取りする型。サーバー専用の処理は含めない */

export type { AccountMode, DatasetKey, PlanAction, PlanRow };

export interface DatasetMeta {
  key: DatasetKey;
  label: string;
  description: string;
  listHref: string;
  importable: boolean;
  /** 期間で絞り込める場合、その基準の名前 (例: 日付) */
  period: string | null;
  accounts: boolean;
  importNotes: string[];
  columns: { header: string; importable: boolean; required: boolean; hint: string | null; aliases: string[] }[];
}

export interface PlanSummary {
  total: number;
  create: number;
  update: number;
  unchanged: number;
  error: number;
  warning: number;
}

export interface PreviewState {
  ok?: boolean;
  error?: string;
  dataset?: DatasetKey;
  fileName?: string;
  encoding?: string;
  /** 「この内容で取り込む」で同じ内容を送り直すための本文 (UTF-8 に変換済み) */
  csvText?: string;
  summary?: PlanSummary;
  /** 画面に表示する行 (多すぎる場合は先頭から一部) */
  rows?: PlanRow[];
  truncated?: boolean;
  /** 列についてのお知らせ (取り込み対象外の列など) */
  notices?: string[];
  /** プレビューを作った時刻 (同じ内容の再プレビューでも画面を更新するため) */
  at?: number;
}

export interface ApplyState {
  ok?: boolean;
  error?: string;
  dataset?: DatasetKey;
  created?: number;
  updated?: number;
  failed?: { line: number; label: string; message: string }[];
  skipped?: number;
  at?: number;
}
