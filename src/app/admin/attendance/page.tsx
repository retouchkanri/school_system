import { requireRole } from "@/lib/auth";
import Link from "next/link";
import { adminDb } from "@/lib/supabase/admin";
import { toDateInput, shiftDate, fmtDateTime } from "@/lib/format";
import { ATTENDANCE_STATUS_LABELS, ABSENCE_REQUEST_STATUS_LABELS } from "@/lib/constants";
import { getFormFields } from "@/lib/form-settings";
import { MIGRATION_REQUIRED_MESSAGE } from "@/lib/db-compat";
import { getRecorders, hasConfirmationColumns, isAwaitingConfirmation, isStudentEntered } from "@/lib/student-input";
import {
  PageHeader, StatCard, Table, Td, Badge, EmptyState, btnPrimary, btnSecondary, btnSmall, type BadgeTone,
} from "@/components/ui";
import CustomValues from "@/components/custom-values";
import ConfirmButton from "@/components/admin/confirm-button";
import type { Student, AttendanceRecord, AttendanceStatus, AbsenceRequest } from "@/lib/types";
import AttendanceForm from "./attendance-form";
import BulkPresentButton from "./bulk-present-button";
import { confirmAttendance } from "./actions";

const ATTENDANCE_TONES: Record<AttendanceStatus, BadgeTone> = {
  present: "green",
  absent: "red",
  late: "amber",
  early_leave: "blue",
};

const WEEKDAYS = ["日", "月", "火", "水", "木", "金", "土"];

function addDays(dateStr: string, n: number): string {
  return shiftDate(dateStr, n);
}

function weekdayOf(dateStr: string): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  return WEEKDAYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
}

export default async function AttendancePage({
  searchParams,
}: {
  searchParams: Promise<{ date?: string }>;
}) {
  await requireRole("admin");
  const sp = await searchParams;
  const date = sp.date && /^\d{4}-\d{2}-\d{2}$/.test(sp.date) ? sp.date : toDateInput();
  const weekday = weekdayOf(date);

  const db = adminDb();
  const [fields, ready, { data: studentsData }, { data: recordsData }, { data: absencesData }, { data: unconfirmedData }] =
    await Promise.all([
    getFormFields("attendance"),
    hasConfirmationColumns("attendance_records"),
    db.from("students").select("*").eq("status", "enrolled").order("student_number", { ascending: true }),
    db.from("attendance_records").select("*").eq("date", date),
    // 事前連絡 (欠席・遅刻・早退の届出)。テーブル未作成の環境ではエラーになるが data=null で安全に無視される
    db.from("absence_requests").select("*").eq("date", date),
    // 他の日も含めた確認待ちの件数 (生徒が入力し、まだ確認していない出欠)
    db.from("attendance_records").select("id, date, recorded_by, confirmed_at").is("confirmed_at", null),
  ]);

  const students = (studentsData ?? []) as Student[];
  const records = (recordsData ?? []) as AttendanceRecord[];
  const absences = (absencesData ?? []) as AbsenceRequest[];
  const recordMap = new Map<string, AttendanceRecord>(records.map((r) => [r.student_id, r]));
  // 同一生徒・同一日に複数件ある場合は却下されていないものを優先
  const absenceMap = new Map<string, AbsenceRequest>();
  for (const a of absences) {
    const prev = absenceMap.get(a.student_id);
    if (!prev || (prev.status === "rejected" && a.status !== "rejected")) absenceMap.set(a.student_id, a);
  }

  const unconfirmed = ready
    ? ((unconfirmedData ?? []) as Pick<AttendanceRecord, "id" | "date" | "recorded_by" | "confirmed_at">[])
    : [];
  const recorders = await getRecorders([
    ...records.flatMap((r) => [r.recorded_by, r.confirmed_by]),
    ...unconfirmed.map((r) => r.recorded_by),
  ]);
  const pendingToday = records.filter((r) => isAwaitingConfirmation(r, r.recorded_by, recorders));
  const pendingOtherDays = unconfirmed.filter((r) => r.date !== date && isStudentEntered(r.recorded_by, recorders));
  const otherDates = [...new Set(pendingOtherDays.map((r) => r.date))].sort().reverse();
  const selfEnteredToday = records.filter((r) => isStudentEntered(r.recorded_by, recorders)).length;

  const count = (s: AttendanceStatus) => records.filter((r) => r.status === s).length;
  const unrecorded = students.filter((s) => !recordMap.has(s.id)).length;

  return (
    <div>
      <PageHeader
        title="出欠管理"
        description="在校生が「出欠」から入力した内容を確認します。未入力の生徒は職員が登録・修正できます"
        action={
          <div className="flex flex-wrap items-center gap-2">
            <Link href={`/admin/attendance?date=${addDays(date, -1)}`} className={btnSmall}>
              ← 前日
            </Link>
            <form method="get" className="flex items-center gap-2">
              <input
                type="date"
                name="date"
                defaultValue={date}
                className="rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-sm text-gray-900 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-100"
              />
              <button type="submit" className={btnSecondary}>
                表示
              </button>
            </form>
            <Link href={`/admin/attendance?date=${addDays(date, 1)}`} className={btnSmall}>
              翌日 →
            </Link>
            <Link href={`/admin/attendance/monthly?month=${date.slice(0, 7)}`} className={btnSmall}>
              月間出欠表 →
            </Link>
            <Link href="/admin/settings/forms/attendance" className={btnSmall}>
              入力項目を設定する →
            </Link>
          </div>
        }
      />

      <div className="mb-4 flex flex-wrap items-center gap-3">
        <p className="text-sm font-semibold text-gray-700">
         {date.replace(/-/g, "/")} ({weekday}) の出欠
          {unrecorded > 0 && <span className="ml-2 text-xs font-medium text-gray-400">未登録 {unrecorded}名</span>}
        </p>
        <BulkPresentButton date={date} unrecorded={unrecorded} />
        {ready && pendingToday.length > 0 && (
          <ConfirmButton
            action={confirmAttendance}
            ids={pendingToday.map((r) => r.id)}
            label={`生徒の入力 ${pendingToday.length}件をまとめて確認済みにする`}
            confirmText={`この日の生徒の入力 ${pendingToday.length}件を確認済みにします。欠席・遅刻・早退の記録は保護者へ通知されます。よろしいですか?`}
            className={btnPrimary}
          />
        )}
      </div>

      {!ready && (
        <p className="mb-4 border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">{MIGRATION_REQUIRED_MESSAGE}</p>
      )}

      {otherDates.length > 0 && (
        <p className="mb-4 border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          他の日にも確認待ちの入力があります:
          {otherDates.slice(0, 10).map((d) => (
            <Link key={d} href={`/admin/attendance?date=${d}`} className="ml-2 font-semibold text-amber-900 underline">
              {d.replace(/-/g, "/")} ({pendingOtherDays.filter((r) => r.date === d).length}件)
            </Link>
          ))}
        </p>
      )}

      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-5">
        <StatCard label="出席" value={count("present")} tone="success" sub={`全${students.length}名中`} />
        <StatCard label="欠席" value={count("absent")} tone="danger" />
        <StatCard label="遅刻" value={count("late")} tone="warning" />
        <StatCard label="早退" value={count("early_leave")} />
        <StatCard
          label="確認待ち"
          value={pendingToday.length}
          tone={pendingToday.length > 0 ? "warning" : "default"}
          sub={`生徒の入力 ${selfEnteredToday}件 / 未入力 ${unrecorded}名`}
        />
      </div>

      {students.length === 0 ? (
        <EmptyState message="在籍中の生徒がいません" />
      ) : (
        <Table headers={["氏名", "クラス", "状態・入力者", "出欠登録・備考(ボタンを押すと保存・確認済み)"]}>
          {students.map((s) => {
            const rec = recordMap.get(s.id) ?? null;
            const absence = absenceMap.get(s.id) ?? null;
            const byStudent = !!rec && isStudentEntered(rec.recorded_by, recorders);
            const awaiting = !!rec && isAwaitingConfirmation(rec, rec.recorded_by, recorders);
            const confirmer = rec?.confirmed_by ? recorders.get(rec.confirmed_by)?.name : null;
            return (
              <tr key={s.id} className={awaiting ? "bg-amber-50/40 hover:bg-amber-50" : "hover:bg-gray-50"}>
                <Td>
                  <Link href={`/admin/students/${s.id}`} className="font-semibold text-brand-700 hover:underline">
                    {s.name}
                  </Link>
                  <span className="ml-2 font-mono text-[11px] text-gray-400">{s.student_number}</span>
                </Td>
                <Td className="text-gray-600">{s.class_name ?? "—"}</Td>
                <Td>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {rec ? (
                      <Badge tone={ATTENDANCE_TONES[rec.status]}>{ATTENDANCE_STATUS_LABELS[rec.status]}</Badge>
                    ) : (
                      <Badge tone="gray">未登録</Badge>
                    )}
                    {absence && (
                      <Link
                        href="/admin/absences"
                        title={`事前連絡: ${ATTENDANCE_STATUS_LABELS[absence.kind]} / ${ABSENCE_REQUEST_STATUS_LABELS[absence.status]} / 理由: ${absence.reason}`}
                        className="hover:underline"
                      >
                        <Badge tone="amber">連絡あり ({ATTENDANCE_STATUS_LABELS[absence.kind]})</Badge>
                      </Link>
                    )}
                  </div>
                  {rec && (
                    <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-gray-500">
                      {byStudent ? (
                        <>
                          <span>生徒が入力</span>
                          {awaiting ? (
                            <>
                              <Badge tone="amber">確認待ち</Badge>
                              {ready && <ConfirmButton action={confirmAttendance} ids={[rec.id]} label="確認済みにする" />}
                            </>
                          ) : (
                            <span title={rec.confirmed_at ? fmtDateTime(rec.confirmed_at) : undefined}>
                              ・確認済み{confirmer ? `(${confirmer})` : ""}
                            </span>
                          )}
                        </>
                      ) : (
                        <span>職員が登録</span>
                      )}
                    </div>
                  )}
                  {rec && <CustomValues fields={fields} values={rec.custom_fields} className="mt-1" />}
                </Td>
                <Td>
                  <AttendanceForm
                    studentId={s.id}
                    date={date}
                    current={rec?.status ?? null}
                    note={rec?.note ?? null}
                    fields={fields}
                    customValues={rec?.custom_fields ?? null}
                  />
                </Td>
              </tr>
            );
          })}
        </Table>
      )}
    </div>
  );
}
