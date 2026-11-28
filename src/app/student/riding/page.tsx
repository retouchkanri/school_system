import { requireRole } from "@/lib/auth";
import { getStudentForUser } from "@/lib/data";
import { adminDb } from "@/lib/supabase/admin";
import { toDateInput } from "@/lib/format";
import { getFormFields } from "@/lib/form-settings";
import { ridingTableHeaders } from "@/lib/riding-input";
import { Section, PageHeader, EmptyState, SimpleTable, SectionTitle } from "@/components/ui";
import type { HorseChoice } from "@/components/form-fields";
import type { Horse, RidingReport } from "@/lib/types";
import RidingForm from "./riding-form";
import ReportRow from "./report-row";

type RidingReportWithHorse = RidingReport & { horses: { name: string } | null };

export default async function StudentRidingPage() {
  const profile = await requireRole("student");
  const student = await getStudentForUser(profile.id);

  if (!student) {
    return (
      <div>
        <PageHeader title="騎乗報告" />
        <Section>
          <EmptyState message="生徒情報が登録されていません。学校までお問い合わせください。" />
        </Section>
      </div>
    );
  }

  const db = adminDb();
  const [fields, horsesRes, reportsRes] = await Promise.all([
    getFormFields("riding_report"),
    db.from("horses").select("*").order("name", { ascending: true }),
    db
      .from("riding_reports")
      .select("*, horses(name)")
      .eq("student_id", student.id)
      .order("report_date", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(20),
  ]);

  const horses = (horsesRes.data ?? []) as Horse[];
  const reports = (reportsRes.data ?? []) as unknown as RidingReportWithHorse[];

  // 在厩中の馬を先に、それ以外の馬は「その他の馬」としてまとめて表示する
  const horseOptions: HorseChoice[] = horses.map((h) => ({
    id: h.id,
    name: h.name,
    is_retouch: h.is_retouch,
    active: h.active !== false,
  }));

  return (
    <div>
      <PageHeader title="騎乗報告" description="授業での騎乗内容と馬の状態を報告してください。提出した報告は学校が確認します" />

      <Section title="騎乗報告を提出する">
        <RidingForm
          fields={fields}
          horses={horseOptions}
          defaultHorseId={student.assigned_horse_id}
          defaultDate={toDateInput()}
        />
      </Section>

      <SectionTitle>自分の報告履歴(最新20件)</SectionTitle>
      {reports.length === 0 ? (
        <Section>
          <EmptyState message="騎乗報告はまだありません" />
        </Section>
      ) : (
        <>
          <SimpleTable headers={ridingTableHeaders(fields, false)}>
            {reports.map((r) => (
              <ReportRow
                key={r.id}
                fields={fields}
                horses={horseOptions}
                report={{
                  id: r.id,
                  report_date: r.report_date,
                  horse_id: r.horse_id,
                  horse_name: r.horses?.name ?? null,
                  lesson: r.lesson,
                  content: r.content,
                  horse_condition: r.horse_condition,
                  fell_off: r.fell_off ?? false,
                  rideability: r.rideability,
                  horse_mood: r.horse_mood,
                  incident: r.incident,
                  custom_fields: r.custom_fields ?? null,
                  confirmed: !!r.confirmed_at,
                }}
              />
            ))}
          </SimpleTable>
          <p className="mt-3 text-xs text-gray-400">
            ※ 「確認待ち」の報告は編集・削除できます。学校が確認した報告(確認済み)は変更できません。
            修正が必要な場合は担当の職員へお知らせください。
          </p>
        </>
      )}
    </div>
  );
}
