"use client";

import { useActionState, useEffect, useState } from "react";
import { Badge, Td, btnPrimary, btnSmall } from "@/components/ui";
import { fmtDate } from "@/lib/format";
import { RIDEABILITY_LABELS } from "@/lib/constants";
import type { FormField } from "@/lib/form-config";
import { ridingColumnFlags, ridingFormValues, ridingTableHeaders } from "@/lib/riding-input";
import FormFields, { type HorseChoice } from "@/components/form-fields";
import RidingReportDetails from "@/components/riding-report-details";
import { updateRidingReport, deleteRidingReport, type RidingActionState } from "./actions";

/** テーブル行に収まる赤系の小ボタン (btnSmall と同じ寸法・危険操作用) */
const btnSmallDanger =
  "inline-flex items-center justify-center gap-1 border border-red-600 bg-white px-2.5 py-1 text-xs font-semibold text-red-600 transition duration-300 ease-out hover:bg-red-600 hover:text-white disabled:opacity-50";

export interface ReportRowData {
  id: string;
  report_date: string;
  horse_id: string;
  horse_name: string | null;
  lesson: string | null;
  content: string;
  horse_condition: string | null;
  fell_off: boolean;
  rideability: number | null;
  horse_mood: string | null;
  incident: string | null;
  custom_fields: Record<string, unknown> | null;
  /** 学校 (職員) が確認済みか。確認済みの報告は編集・削除できない */
  confirmed: boolean;
}

/** 騎乗報告の履歴1行 (編集はインライン展開・削除は confirm 付き) */
export default function ReportRow({
  report,
  horses,
  fields,
}: {
  report: ReportRowData;
  horses: HorseChoice[];
  fields: FormField[];
}) {
  const [editing, setEditing] = useState(false);
  const [updateState, updateAction, updating] = useActionState<RidingActionState, FormData>(updateRidingReport, {});
  const [deleteState, deleteAction, deleting] = useActionState<RidingActionState, FormData>(deleteRidingReport, {});

  // 更新に成功したら編集欄を閉じる
  useEffect(() => {
    if (updateState.ok) setEditing(false);
  }, [updateState.ok]);

  const { lesson: showLesson, fellOff: showFellOff, rideability: showRideability } = ridingColumnFlags(fields);
  const colCount = ridingTableHeaders(fields, false).length;

  return (
    <>
      <tr className={report.fell_off ? "bg-red-50 hover:bg-red-100" : "hover:bg-gray-50"}>
        <Td className="whitespace-nowrap text-gray-700">{fmtDate(report.report_date)}</Td>
        <Td className="whitespace-nowrap font-medium text-gray-800">{report.horse_name ?? "—"}</Td>
        {showLesson && <Td className="whitespace-nowrap text-gray-600">{report.lesson ?? "—"}</Td>}
        {showFellOff && (
          <Td className="whitespace-nowrap">
            {report.fell_off ? <Badge tone="red">落馬</Badge> : <span className="text-gray-400">—</span>}
          </Td>
        )}
        {showRideability && (
          <Td className="whitespace-nowrap text-gray-700">
            {report.rideability != null ? (
              <>
                {report.rideability}
                <span className="ml-1 text-xs text-gray-500">{RIDEABILITY_LABELS[report.rideability] ?? ""}</span>
              </>
            ) : (
              <span className="text-gray-400">—</span>
            )}
          </Td>
        )}
        <Td className="min-w-[16rem] max-w-[28rem]">
          <RidingReportDetails fields={fields} report={report} />
        </Td>
        <Td className="whitespace-nowrap">
          {report.confirmed ? <Badge tone="green">確認済み</Badge> : <Badge tone="amber">確認待ち</Badge>}
        </Td>
        <Td className="whitespace-nowrap">
          {report.confirmed ? (
            <span className="text-xs text-gray-400">変更不可</span>
          ) : (
            <div className="flex items-center gap-2">
              <button type="button" className={btnSmall} onClick={() => setEditing((v) => !v)}>
                {editing ? "閉じる" : "編集"}
              </button>
              <form
                action={deleteAction}
                onSubmit={(e) => {
                  if (
                    !window.confirm(
                      `${fmtDate(report.report_date)} の騎乗報告(${report.horse_name ?? "馬"})を削除します。この操作は取り消せません。よろしいですか?`
                    )
                  ) {
                    e.preventDefault();
                  }
                }}
              >
                <input type="hidden" name="id" value={report.id} />
                <button type="submit" disabled={deleting} className={btnSmallDanger}>
                  {deleting ? "削除中…" : "削除"}
                </button>
              </form>
            </div>
          )}
        </Td>
      </tr>

      {deleteState.error && (
        <tr>
          <td colSpan={colCount} className="border-t border-gray-100 bg-red-50 px-4 py-2 text-sm text-red-600">
            {deleteState.error}
          </td>
        </tr>
      )}

      {editing && !report.confirmed && (
        <tr>
          <td colSpan={colCount} className="border-t border-gray-200 bg-gray-50 px-4 py-4">
            <form action={updateAction} className="space-y-4">
              <input type="hidden" name="id" value={report.id} />

              {updateState.error && (
                <p className="border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-600">{updateState.error}</p>
              )}

              <FormFields fields={fields} horses={horses} values={ridingFormValues(report)} />

              <p className="text-xs text-gray-500">
                ※ 学校が確認した後は変更できなくなります。
                編集・削除した内容はリタッチ馬の月次AI要約には自動反映されないため、必要な場合は担当職員へお知らせください。
              </p>

              <div className="flex items-center gap-3">
                <button type="submit" disabled={updating} className={btnPrimary}>
                  {updating ? "保存中…" : "変更を保存する"}
                </button>
                <button type="button" className={btnSmall} onClick={() => setEditing(false)}>
                  キャンセル
                </button>
              </div>
            </form>
          </td>
        </tr>
      )}
    </>
  );
}
