import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { getStudentForUser } from "@/lib/data";
import { adminDb } from "@/lib/supabase/admin";
import { fmtDate, toDateInput, shiftDate } from "@/lib/format";
import { ATTENDANCE_STATUS_LABELS } from "@/lib/constants";
import { getFormFields } from "@/lib/form-settings";
import { labelOf } from "@/lib/form-config";
import {
  Section,
  PageHeader,
  Stat,
  EmptyState,
  Badge,
  SimpleTable,
  Td,
  SectionTitle,
  type BadgeTone,
} from "@/components/ui";
import CustomValues from "@/components/custom-values";
import type { AttendanceRecord, AttendanceStatus } from "@/lib/types";
import AttendanceInputForm, { WithdrawAttendanceButton } from "./attendance-input-form";

const ATTENDANCE_TONES: Record<AttendanceStatus, BadgeTone> = {
  present: "green",
  absent: "red",
  late: "amber",
  early_leave: "blue",
};

const WEEKDAYS = ["日", "月", "火", "水", "木", "金", "土"];

function fmtDateWithWeekday(d: string): string {
  const [y, m, day] = d.split("-").map(Number);
  if (!y || !m || !day) return fmtDate(d);
  const w = new Date(Date.UTC(y, m - 1, day)).getUTCDay();
  return `${fmtDate(d)} (${WEEKDAYS[w]})`;
}

export default async function StudentAttendancePage() {
  const profile = await requireRole("student");
  const student = await getStudentForUser(profile.id);

  if (!student) {
    return (
      <div>
        <PageHeader title="出欠" />
        <Section>
          <EmptyState message="生徒情報が登録されていません。学校までお問い合わせください。" />
        </Section>
      </div>
    );
  }

  const today = toDateInput();
  const since = shiftDate(today, -30);
  const inputFrom = shiftDate(today, -6);
  const monthStart = `${today.slice(0, 7)}-01`;

  const [fields, { data }] = await Promise.all([
    getFormFields("attendance"),
    adminDb()
      .from("attendance_records")
      .select("*")
      .eq("student_id", student.id)
      .gte("date", since)
      .order("date", { ascending: false }),
  ]);

  const records = (data ?? []) as AttendanceRecord[];

  const counts: Record<AttendanceStatus, number> = { present: 0, absent: 0, late: 0, early_leave: 0 };
  for (const r of records) {
    if (r.date >= monthStart) counts[r.status] += 1;
  }

  /** 本人が入力し、学校がまだ確認していない (=本人が修正・取消できる) */
  const editable = (r: AttendanceRecord) => r.recorded_by === profile.id && !r.confirmed_at;
  const todayRecord = records.find((r) => r.date === today) ?? null;
  const todayEditable = todayRecord ? editable(todayRecord) : true;

  const formValues: Record<string, unknown> =
    todayRecord && todayEditable
      ? { ...(todayRecord.custom_fields ?? {}), date: today, status: todayRecord.status, note: todayRecord.note }
      : { date: todayRecord ? "" : today };

  const noteLabel = labelOf(fields, "note", "備考");
  const enrolled = student.status === "enrolled";

  return (
    <div>
      <PageHeader title="出欠" description="毎日の出欠を自分で入力してください。入力した内容は学校が確認します" />

      {enrolled && (
        <Section title="出欠を入力する">
          <div className="mb-4 flex flex-wrap items-center gap-2 text-sm">
            <span className="font-semibold text-gray-700">今日 {fmtDateWithWeekday(today)} の出欠:</span>
            {todayRecord ? (
              <>
                <Badge tone={ATTENDANCE_TONES[todayRecord.status]}>{ATTENDANCE_STATUS_LABELS[todayRecord.status]}</Badge>
                {todayEditable ? (
                  <Badge tone="amber">学校の確認待ち</Badge>
                ) : (
                  <Badge tone="gray">学校で確認済み</Badge>
                )}
              </>
            ) : (
              <Badge tone="red">未入力</Badge>
            )}
          </div>
          {todayRecord && !todayEditable && (
            <p className="mb-4 bg-gray-50 px-3 py-2 text-xs text-gray-600">
              今日の出欠は学校で確認済みです。過去の日付(直近7日間)の入力が必要な場合は、日付を選んで送信してください。
            </p>
          )}
          <AttendanceInputForm
            fields={fields}
            values={formValues}
            dateMin={inputFrom}
            dateMax={today}
            editing={!!todayRecord && todayEditable}
          />
          <p className="mt-3 text-xs text-gray-400">
            ※ 前もって分かっている欠席・遅刻・早退は
            <Link href="/student/absence" className="mx-1 font-semibold text-brand-600 hover:underline">
              欠席連絡
            </Link>
            から届け出てください。
          </p>
        </Section>
      )}

      <SectionTitle>今月のサマリ</SectionTitle>
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat label="出席" value={counts.present} tone="success" />
        <Stat label="欠席" value={counts.absent} tone="danger" />
        <Stat label="遅刻" value={counts.late} tone="warning" />
        <Stat label="早退" value={counts.early_leave} />
      </div>

      <SectionTitle>出欠記録(直近30日)</SectionTitle>
      {records.length === 0 ? (
        <Section>
          <EmptyState message="直近30日の出欠記録はありません" />
        </Section>
      ) : (
        <SimpleTable headers={["日付", "状態", noteLabel, "入力", "学校の確認", ""]}>
          {records.map((r) => (
            <tr key={r.id} className="hover:bg-gray-50">
              <Td className="whitespace-nowrap text-gray-700">{fmtDateWithWeekday(r.date)}</Td>
              <Td>
                <Badge tone={ATTENDANCE_TONES[r.status]}>{ATTENDANCE_STATUS_LABELS[r.status]}</Badge>
              </Td>
              <Td className="max-w-[20rem] text-gray-600">
                <p className="whitespace-pre-wrap">{r.note ?? "—"}</p>
                <CustomValues fields={fields} values={r.custom_fields} className="mt-1" />
              </Td>
              <Td className="whitespace-nowrap text-xs text-gray-500">{r.recorded_by === profile.id ? "自分" : "学校"}</Td>
              <Td className="whitespace-nowrap">
                {r.recorded_by === profile.id && !r.confirmed_at ? (
                  <Badge tone="amber">確認待ち</Badge>
                ) : (
                  <Badge tone="gray">確認済み</Badge>
                )}
              </Td>
              <Td className="whitespace-nowrap">
                {editable(r) && <WithdrawAttendanceButton id={r.id} label={fmtDate(r.date)} />}
              </Td>
            </tr>
          ))}
        </SimpleTable>
      )}
    </div>
  );
}
