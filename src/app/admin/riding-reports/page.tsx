import { requireRole } from "@/lib/auth";
import Link from "next/link";
import { adminDb } from "@/lib/supabase/admin";
import { toDateInput } from "@/lib/format";
import { getFormFields } from "@/lib/form-settings";
import { ridingTableHeaders } from "@/lib/riding-input";
import { MIGRATION_REQUIRED_MESSAGE } from "@/lib/db-compat";
import { getRecorders, hasConfirmationColumns, isAwaitingConfirmation, isStudentEntered } from "@/lib/student-input";
import { PageHeader, Table, EmptyState, btnPrimary, btnSecondary, btnSmall } from "@/components/ui";
import ConfirmButton from "@/components/admin/confirm-button";
import CsvButtons from "@/components/admin/csv-buttons";
import type { Student, Horse, RidingReport } from "@/lib/types";
import ReportForm, { type StudentOption, type HorseOption } from "./report-form";
import ReportRow from "./report-row";
import { confirmRidingReports } from "./actions";

type ReportRecord = RidingReport & {
  student: Pick<Student, "id" | "name"> | null;
  horse: Pick<Horse, "id" | "name" | "is_retouch"> | null;
};

export default async function RidingReportsPage({
  searchParams,
}: {
  searchParams: Promise<{ horse?: string; view?: string }>;
}) {
  await requireRole("admin");
  const sp = await searchParams;
  const horseFilter = sp.horse ?? "";
  const view = sp.view === "pending" ? "pending" : "all";

  const db = adminDb();
  const ready = await hasConfirmationColumns("riding_reports");

  let query = db
    .from("riding_reports")
    .select("*, student:students(id, name), horse:horses(id, name, is_retouch)")
    .order("report_date", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(view === "pending" ? 200 : 30);
  if (horseFilter) query = query.eq("horse_id", horseFilter);
  if (view === "pending" && ready) query = query.is("confirmed_at", null);

  const [fields, { data: reportsData }, { data: studentsData }, { data: horsesData }, { data: unconfirmedData }] =
    await Promise.all([
      getFormFields("riding_report"),
      query,
      db.from("students").select("*").eq("status", "enrolled").order("student_number", { ascending: true }),
      db.from("horses").select("*").order("name", { ascending: true }),
      // 確認待ちの件数 (生徒が提出し、まだ確認していない報告)
      ready
        ? db.from("riding_reports").select("id, reported_by").is("confirmed_at", null)
        : Promise.resolve({ data: [] as { id: string; reported_by: string | null }[] }),
    ]);

  const allReports = (reportsData ?? []) as ReportRecord[];
  const unconfirmed = (unconfirmedData ?? []) as { id: string; reported_by: string | null }[];
  const students = (studentsData ?? []) as Student[];
  const horses = (horsesData ?? []) as Horse[];

  const recorders = await getRecorders([
    ...allReports.flatMap((r) => [r.reported_by, r.confirmed_by]),
    ...unconfirmed.map((r) => r.reported_by),
  ]);
  const pendingCount = unconfirmed.filter((r) => isStudentEntered(r.reported_by, recorders)).length;

  const reports =
    view === "pending" ? allReports.filter((r) => isAwaitingConfirmation(r, r.reported_by, recorders)) : allReports;
  const pendingIdsOnPage = reports.filter((r) => isAwaitingConfirmation(r, r.reported_by, recorders)).map((r) => r.id);

  const studentOptions: StudentOption[] = students.map((s) => ({
    id: s.id,
    name: s.name,
    student_number: s.student_number,
  }));
  const horseOptions: HorseOption[] = horses.map((h) => ({
    id: h.id,
    name: h.name,
    is_retouch: h.is_retouch,
    active: h.active !== false,
  }));

  const tabHref = (v: "all" | "pending") =>
    `/admin/riding-reports?view=${v}${horseFilter ? `&horse=${encodeURIComponent(horseFilter)}` : ""}`;

  return (
    <div>
      <PageHeader
        title="騎乗報告 (授業日報)"
        description="在校生が「騎乗報告」から提出した内容を確認・管理します。職員による代理登録・修正もできます"
        action={
          <div className="flex flex-wrap gap-2">
            <CsvButtons dataset="riding_reports" importable={false} />
            <Link href="/admin/settings/forms/riding_report" className={btnSmall}>
              入力項目を設定する →
            </Link>
          </div>
        }
      />

      {!ready && (
        <p className="mb-4 border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">{MIGRATION_REQUIRED_MESSAGE}</p>
      )}

      {pendingCount > 0 && view !== "pending" && (
        <p className="mb-4 border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          生徒が提出した確認待ちの報告が <span className="font-bold">{pendingCount}件</span> あります。
          <Link href={tabHref("pending")} className="ml-2 font-semibold text-amber-900 underline">
            確認待ちを表示する →
          </Link>
        </p>
      )}

      <details className="mb-6 border border-gray-200 bg-white shadow-sm">
        <summary className="cursor-pointer select-none px-5 py-3 text-sm font-bold text-gray-800">
          ＋ 職員が代理で報告を登録する
        </summary>
        <div className="border-t border-gray-100 px-5 py-4">
          <ReportForm fields={fields} students={studentOptions} horses={horseOptions} defaultDate={toDateInput()} />
        </div>
      </details>

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <Link
            href={tabHref("all")}
            className={`px-3 py-1.5 text-xs font-semibold transition ${view === "all" ? "bg-brand-600 text-white" : "bg-gray-100 text-gray-600 hover:bg-gray-200"}`}
          >
            すべて (新しい順30件)
          </Link>
          <Link
            href={tabHref("pending")}
            className={`px-3 py-1.5 text-xs font-semibold transition ${view === "pending" ? "bg-brand-600 text-white" : "bg-gray-100 text-gray-600 hover:bg-gray-200"}`}
          >
            確認待ち ({pendingCount})
          </Link>
        </div>
        <form method="get" className="flex max-w-full flex-wrap items-center gap-2">
          <input type="hidden" name="view" value={view} />
          <select
            name="horse"
            defaultValue={horseFilter}
            className="min-w-0 max-w-full rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-sm text-gray-900 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-100"
          >
            <option value="">全ての馬</option>
            {horses.map((h) => (
              <option key={h.id} value={h.id}>
                {h.name}
                {h.is_retouch ? " (リタッチ)" : ""}
              </option>
            ))}
          </select>
          <button type="submit" className={btnSecondary}>
            絞り込み
          </button>
        </form>
      </div>

      {ready && pendingIdsOnPage.length > 1 && (
        <div className="mb-3">
          <ConfirmButton
            action={confirmRidingReports}
            ids={pendingIdsOnPage}
            label={`表示中の確認待ち ${pendingIdsOnPage.length}件をまとめて確認済みにする`}
            confirmText={`表示中の確認待ち ${pendingIdsOnPage.length}件を確認済みにします。よろしいですか?`}
            className={btnPrimary}
          />
        </div>
      )}

      {reports.length === 0 ? (
        <EmptyState message={view === "pending" ? "確認待ちの騎乗報告はありません" : "騎乗報告はまだありません"} />
      ) : (
        <>
          <Table headers={ridingTableHeaders(fields, true)}>
            {reports.map((r) => {
              const byStudent = isStudentEntered(r.reported_by, recorders);
              return (
                <ReportRow
                  key={r.id}
                  fields={fields}
                  students={studentOptions}
                  horses={horseOptions}
                  report={{
                    id: r.id,
                    report_date: r.report_date,
                    student_id: r.student_id,
                    student_name: r.student?.name ?? null,
                    horse_id: r.horse_id,
                    horse_name: r.horse?.name ?? null,
                    horse_is_retouch: r.horse?.is_retouch ?? false,
                    lesson: r.lesson,
                    content: r.content,
                    horse_condition: r.horse_condition,
                    fell_off: r.fell_off ?? false,
                    rideability: r.rideability,
                    horse_mood: r.horse_mood,
                    incident: r.incident,
                    custom_fields: r.custom_fields ?? null,
                    by_student: byStudent,
                    reporter_name: !byStudent && r.reported_by ? (recorders.get(r.reported_by)?.name ?? null) : null,
                    confirmed_at: r.confirmed_at ?? null,
                    confirmer_name: r.confirmed_by ? (recorders.get(r.confirmed_by)?.name ?? null) : null,
                  }}
                />
              );
            })}
          </Table>
          <p className="mt-3 text-xs text-gray-400">
            ※ 生徒は「確認待ち」の間だけ自分の報告を編集・削除できます。確認済みにすると生徒側では変更できなくなります。
            報告を編集・削除しても月次AI要約は自動で作り直されません。反映するには
            <Link href="/admin/retouch" className="mx-1 font-semibold text-brand-600 hover:underline">
              リタッチ馬 月次報告
            </Link>
            ページで要約を再生成してください。
          </p>
        </>
      )}
    </div>
  );
}
