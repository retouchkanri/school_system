import type { SupabaseClient } from "@supabase/supabase-js";
import type { AdmissionResult, Application, ApplicationStatus, Lead, LeadStatus } from "@/lib/types";
import { ADMISSION_RESULT_LABELS, APPLICATION_DOCUMENTS, APPLICATION_STATUS_LABELS, statusIndex } from "@/lib/constants";
import { isApplicationDocumentFile } from "@/lib/documents";
import { fmtDateTime } from "@/lib/format";
import { parseDate, parseEmail, parseEnum } from "../cells";
import {
  dbErrorMessage,
  diffFields,
  fetchAll,
  finalizeRow,
  sameValue,
  type ColumnDef,
  type Dataset,
  type FieldSpec,
  type ImportRecord,
  type PlanContext,
  type PlannedRow,
} from "../engine";

const H = {
  id: "出願ID",
  leadId: "資料請求者ID",
  name: "氏名",
  kana: "フリガナ",
  email: "メールアドレス",
  phone: "電話番号",
  course: "希望学科",
  status: "出願状況",
  interview: "面接日",
  submitted: "提出日時",
  aptitude: "適性検査",
  result: "合否",
  created: "登録日時",
} as const;

const DOC_HEADERS = APPLICATION_DOCUMENTS.map((d) => d.label);
const STATUS_CHOICES = Object.values(APPLICATION_STATUS_LABELS).join(" / ");

const COLUMNS: ColumnDef[] = [
  { header: H.id, importable: true, hint: "システムの管理番号。更新時の照合に使います" },
  { header: H.leadId, aliases: ["リードID"], importable: true, hint: "資料請求者CSVの ID。出願IDが空欄のとき照合に使います" },
  { header: H.name, hint: "出力のみ (氏名・連絡先の変更は資料請求者CSVで行います)" },
  { header: H.kana, hint: "出力のみ" },
  {
    header: H.email,
    aliases: ["メール"],
    importable: true,
    hint: "照合用。ID が空欄のとき、このメールアドレスの資料請求者の出願として扱います",
  },
  { header: H.phone, hint: "出力のみ" },
  { header: H.course, hint: "出力のみ" },
  { header: H.status, aliases: ["ステータス"], importable: true, hint: `${STATUS_CHOICES} (新規で空欄なら「提出済」)` },
  { header: H.interview, importable: true, hint: "日付 (面接日程確定のときは必須)" },
  { header: H.submitted, hint: "出力のみ" },
  ...DOC_HEADERS.map((h) => ({ header: h, hint: "出力のみ (提出済 / 未提出)" })),
  { header: H.aptitude, hint: "出力のみ (受検日)" },
  { header: H.result, hint: "出力のみ" },
  { header: H.created, hint: "出力のみ" },
];

type LeadLite = Pick<Lead, "id" | "name" | "kana" | "email" | "phone" | "desired_course" | "status">;

const FIELDS: FieldSpec<Application>[] = [
  {
    header: H.status,
    column: "status",
    parse: parseEnum<ApplicationStatus>(APPLICATION_STATUS_LABELS, { 提出済み: "submitted", 面接日確定: "interview_scheduled" }),
    current: (a) => a.status,
    show: (v) => APPLICATION_STATUS_LABELS[v as ApplicationStatus] ?? String(v ?? ""),
    required: true,
  },
  { header: H.interview, column: "interview_date", parse: parseDate, current: (a) => a.interview_date },
];

async function loadAll(db: SupabaseClient) {
  const [apps, leads] = await Promise.all([
    fetchAll<Application>((from, to) =>
      db.from("applications").select("*").order("created_at", { ascending: false }).order("id").range(from, to)
    ),
    fetchAll<LeadLite>((from, to) =>
      db.from("leads").select("id, name, kana, email, phone, desired_course, status").order("id").range(from, to)
    ),
  ]);
  return { apps, leads };
}

async function exportTable(db: SupabaseClient) {
  const [{ apps, leads }, aptitude, decisions] = await Promise.all([
    loadAll(db),
    fetchAll<{ lead_id: string; completed_at: string }>((from, to) =>
      db.from("aptitude_tests").select("lead_id, completed_at").order("id").range(from, to)
    ),
    fetchAll<{ lead_id: string; result: AdmissionResult }>((from, to) =>
      db.from("admission_decisions").select("lead_id, result").order("id").range(from, to)
    ),
  ]);
  const leadById = new Map(leads.map((l) => [l.id, l]));
  const aptitudeByLead = new Map(aptitude.map((a) => [a.lead_id, a.completed_at]));
  const resultByLead = new Map(decisions.map((d) => [d.lead_id, d.result]));

  return {
    headers: COLUMNS.map((c) => c.header),
    rows: apps.map((a) => {
      const lead = leadById.get(a.lead_id);
      const docs = APPLICATION_DOCUMENTS.map((doc) => {
        const done = doc.kind === "text" ? !!a.essay?.trim() : isApplicationDocumentFile(a.documents?.[doc.key]);
        return done ? "提出済" : "未提出";
      });
      const result = resultByLead.get(a.lead_id);
      return [
        a.id,
        a.lead_id,
        lead?.name,
        lead?.kana,
        lead?.email,
        lead?.phone,
        lead?.desired_course,
        APPLICATION_STATUS_LABELS[a.status] ?? a.status,
        a.interview_date,
        a.submitted_at ? fmtDateTime(a.submitted_at) : "",
        ...docs,
        aptitudeByLead.has(a.lead_id) ? fmtDateTime(aptitudeByLead.get(a.lead_id)!) : "",
        result ? ADMISSION_RESULT_LABELS[result] : "",
        fmtDateTime(a.created_at),
      ];
    }),
  };
}

/** 出願状況に合わせて資料請求者の進捗を進める (後戻りはさせない) */
async function advanceLead(db: SupabaseClient, lead: LeadLite, status: ApplicationStatus) {
  const next: LeadStatus | null =
    status === "interview_scheduled" ? "interview" : status === "draft" ? null : "applied";
  if (!next || statusIndex(next) <= statusIndex(lead.status)) return;
  await db.from("leads").update({ status: next, updated_at: new Date().toISOString() }).eq("id", lead.id);
}

async function plan(records: ImportRecord[], ctx: PlanContext): Promise<PlannedRow[]> {
  const { apps, leads } = await loadAll(ctx.db);
  const appById = new Map(apps.map((a) => [a.id, a]));
  const appByLead = new Map(apps.map((a) => [a.lead_id, a]));
  const leadById = new Map(leads.map((l) => [l.id, l]));
  const leadsByEmail = new Map<string, LeadLite[]>();
  for (const l of leads) {
    if (!l.email) continue;
    const key = l.email.toLowerCase();
    leadsByEmail.set(key, [...(leadsByEmail.get(key) ?? []), l]);
  }

  const claimed = new Map<string, number>(); // lead id → 行番号
  const out: PlannedRow[] = [];

  for (const rec of records) {
    const errors: string[] = [];
    let existing: Application | null = null;
    let lead: LeadLite | null = null;

    // 照合: 出願ID → 資料請求者ID → メールアドレス
    const id = rec.raw(H.id) ?? "";
    const leadId = rec.raw(H.leadId) ?? "";
    if (id) {
      existing = appById.get(id) ?? null;
      if (!existing) errors.push(`出願ID「${id}」の出願が見つかりません`);
    } else if (leadId) {
      lead = leadById.get(leadId) ?? null;
      if (!lead) errors.push(`資料請求者ID「${leadId}」のデータが見つかりません`);
    } else if (rec.filled(H.email)) {
      const parsed = parseEmail(rec.raw(H.email)!);
      if ("error" in parsed) errors.push(`「${H.email}」${parsed.error}`);
      else {
        const same = leadsByEmail.get(parsed.value) ?? [];
        if (same.length === 1) lead = same[0];
        else if (same.length > 1) errors.push(`メールアドレス「${parsed.value}」の資料請求者が${same.length}件あります。資料請求者ID 列で指定してください`);
        else errors.push(`メールアドレス「${parsed.value}」の資料請求者が見つかりません (先に資料請求者CSVで登録してください)`);
      }
    } else {
      errors.push("出願ID・資料請求者ID・メールアドレスのいずれかが必要です");
    }

    if (!existing && lead) existing = appByLead.get(lead.id) ?? null;
    if (existing && !lead) lead = leadById.get(existing.lead_id) ?? null;

    if (lead) {
      const prev = claimed.get(lead.id);
      if (prev) errors.push(`${prev}行目と同じ出願を指しています`);
      else claimed.set(lead.id, rec.line);
    }

    const isNew = !existing && !!lead && errors.length === 0;
    const diff = diffFields(rec, FIELDS, existing, ctx.options.clearBlanks);
    errors.push(...diff.errors);

    const status = (diff.patch.status as ApplicationStatus | undefined) ?? existing?.status ?? "submitted";
    const interview = "interview_date" in diff.patch ? (diff.patch.interview_date as string | null) : existing?.interview_date;
    if (status === "interview_scheduled" && !interview) errors.push("「面接日程確定」にする場合は面接日を入力してください");

    const patch = diff.patch;
    const target = existing;
    const targetLead = lead;
    const changes = [...diff.changes];
    if (isNew && !("status" in patch)) changes.unshift({ field: H.status, before: "", after: APPLICATION_STATUS_LABELS.submitted });

    out.push(
      finalizeRow(
        {
          line: rec.line,
          label: lead ? lead.name : "(対象不明)",
          changes,
          errors,
          warnings: [],
          run: async ({ db }) => {
            if (target) {
              const { error } = await db.from("applications").update(patch).eq("id", target.id);
              if (error) throw new Error(dbErrorMessage(error));
            } else if (targetLead) {
              const { error } = await db.from("applications").insert({
                lead_id: targetLead.id,
                status,
                submitted_at: status === "draft" ? null : new Date().toISOString(),
                ...patch,
              });
              if (error) throw new Error(dbErrorMessage(error));
            }
            if (targetLead && !sameValue(status, target?.status ?? null)) await advanceLead(db, targetLead, status);
          },
        },
        isNew
      )
    );
  }
  return out;
}

export const applicationsDataset: Dataset = {
  key: "applications",
  label: "出願者",
  description: "出願状況・面接日・提出書類・適性検査・合否",
  fileLabel: "出願者一覧",
  fileAscii: "applications",
  columns: COLUMNS,
  listHref: "/admin/applications",
  importNotes: [
    "取り込みで変更できるのは「出願状況」と「面接日」です。氏名・連絡先は資料請求者CSVで変更してください。",
    "照合の順番: 出願ID → 資料請求者ID → メールアドレス。出願がまだない資料請求者の行は、出願を新規作成します (紙の願書で受け付けた場合など)。",
    "取り込みでは、面接日程のお知らせ等のメールやLINEは送信されません。",
  ],
  revalidate: ["/admin/applications", "/admin/decisions", "/admin/leads"],
  exportTable,
  plan,
};
