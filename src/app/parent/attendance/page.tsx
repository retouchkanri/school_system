import { requireRole } from "@/lib/auth";
import { getStudentsForParent } from "@/lib/data";
import { adminDb } from "@/lib/supabase/admin";
import { fmtDate, toDateInput, daysAgo } from "@/lib/format";
import { ATTENDANCE_STATUS_LABELS } from "@/lib/constants";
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
import { getFormFields } from "@/lib/form-settings";
import { labelOf } from "@/lib/form-config";
import CustomValues from "@/components/custom-values";
import type { AttendanceRecord, AttendanceStatus } from "@/lib/types";

const ATTENDANCE_TONES: Record<AttendanceStatus, BadgeTone> = {
  present: "green",
  absent: "red",
  late: "amber",
  early_leave: "blue",
};

const WEEKDAYS = ["日", "月", "火", "水", "木", "金", "土"];

function fmtDateWithWeekday(d: string): string {
  const date = new Date(d);
  if (isNaN(date.getTime())) return fmtDate(d);
  return `${fmtDate(d)} (${WEEKDAYS[date.getDay()]})`;
}

export default async function ParentAttendancePage() {
  const profile = await requireRole("parent");
  const students = await getStudentsForParent(profile.id);

  if (students.length === 0) {
    return (
      <div>
        <PageHeader title="お子様の出欠" />
        <Section>
          <EmptyState message="お子様の生徒情報が登録されていません。学校までお問い合わせください。" />
        </Section>
      </div>
    );
  }

  const since = toDateInput(daysAgo(30));
  const now = new Date();
  const monthStart = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-01`;

  const { data } = await adminDb()
    .from("attendance_records")
    .select("*")
    .in(
      "student_id",
      students.map((s) => s.id)
    )
    .gte("date", since)
    .order("date", { ascending: false });

  const records = (data ?? []) as AttendanceRecord[];
  const fields = await getFormFields("attendance");
  /** 生徒本人が入力し、学校がまだ確認していない記録 */
  const awaiting = (r: AttendanceRecord) => {
    const s = students.find((st) => st.id === r.student_id);
    return !!s?.user_id && r.recorded_by === s.user_id && !r.confirmed_at;
  };

  return (
    <div>
      <PageHeader title="お子様の出欠" description="直近30日分の出欠記録を表示しています" />

      {students.map((student) => {
        const own = records.filter((r) => r.student_id === student.id);
        const counts: Record<AttendanceStatus, number> = { present: 0, absent: 0, late: 0, early_leave: 0 };
        for (const r of own) {
          if (r.date >= monthStart) counts[r.status] += 1;
        }
        return (
          <div key={student.id}>
            <SectionTitle>
              {student.name}({student.student_number})
            </SectionTitle>

            <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
              <Stat label="出席" value={counts.present} tone="success" sub="今月" />
              <Stat label="欠席" value={counts.absent} tone="danger" sub="今月" />
              <Stat label="遅刻" value={counts.late} tone="warning" sub="今月" />
              <Stat label="早退" value={counts.early_leave} sub="今月" />
            </div>

            <div className="mt-4">
              {own.length === 0 ? (
                <Section>
                  <EmptyState message="直近30日の出欠記録はありません" />
                </Section>
              ) : (
                <SimpleTable headers={["日付", "状態", labelOf(fields, "note", "備考")]}>
                  {own.map((r) => (
                    <tr key={r.id} className="hover:bg-gray-50">
                      <Td className="whitespace-nowrap text-gray-700">{fmtDateWithWeekday(r.date)}</Td>
                      <Td>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Badge tone={ATTENDANCE_TONES[r.status]}>{ATTENDANCE_STATUS_LABELS[r.status]}</Badge>
                          {awaiting(r) && <Badge tone="gray">本人入力・学校確認待ち</Badge>}
                        </div>
                      </Td>
                      <Td className="text-gray-600">
                        <p className="whitespace-pre-wrap">{r.note ?? "—"}</p>
                        <CustomValues fields={fields} values={r.custom_fields} className="mt-1" />
                      </Td>
                    </tr>
                  ))}
                </SimpleTable>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
