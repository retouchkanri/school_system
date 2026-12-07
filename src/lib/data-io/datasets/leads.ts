import type { SupabaseClient } from "@supabase/supabase-js";
import type { Lead, LeadStatus } from "@/lib/types";
import { AI_JUDGEMENT_LABELS, LEAD_STATUS_LABELS } from "@/lib/constants";
import { fmtDateTime } from "@/lib/format";
import {
  parseBool,
  parseDate,
  parseEmail,
  parseEnum,
  parseKana,
  parseList,
  parseName,
  parsePhone,
  parsePostal,
  parseText,
} from "../cells";
import {
  dbErrorMessage,
  diffFields,
  fetchAll,
  finalizeRow,
  type ColumnDef,
  type Dataset,
  type FieldSpec,
  type ImportRecord,
  type PlanContext,
  type PlannedRow,
} from "../engine";

const H = {
  id: "ID",
  name: "氏名",
  kana: "フリガナ",
  grade: "学年",
  birth: "生年月日",
  gender: "性別",
  school: "在籍学校",
  guardian: "保護者氏名",
  relationship: "続柄",
  postal: "郵便番号",
  address: "住所",
  phone: "電話番号",
  email: "メールアドレス",
  line: "LINE ID",
  course: "希望学科",
  jobs: "興味のある仕事",
  experience: "乗馬経験",
  experienceDetail: "乗馬経験の詳細",
  referral: "知ったきっかけ",
  remarks: "備考",
  status: "ステータス",
  materialSent: "資料送付日",
  notes: "スタッフメモ",
  studentNumber: "学籍番号",
  staff: "担当スタッフ",
  aiJudgement: "AI判定",
  aiType: "AIタイプ",
  aiProbability: "入学確率(%)",
  created: "登録日時",
  updated: "更新日時",
} as const;

const STATUS_CHOICES = Object.values(LEAD_STATUS_LABELS).join(" / ");

const COLUMNS: ColumnDef[] = [
  { header: H.id, importable: true, hint: "システムの管理番号。更新時の照合に使います (新規登録の行は空欄)" },
  { header: H.name, aliases: ["名前", "お名前", "氏　名"], importable: true, required: true },
  { header: H.kana, aliases: ["ふりがな", "カナ", "フリガナ(カナ)"], importable: true },
  { header: H.grade, importable: true },
  { header: H.birth, importable: true, hint: "日付 (例: 2010/04/01)" },
  { header: H.gender, importable: true },
  { header: H.school, aliases: ["学校名", "在籍学校名", "在学校"], importable: true },
  { header: H.guardian, importable: true },
  { header: H.relationship, importable: true, hint: "本人 / 保護者 / 学校の先生 など" },
  { header: H.postal, importable: true, hint: "123-4567 (ハイフンなしも可)" },
  { header: H.address, aliases: ["自宅住所"], importable: true },
  { header: H.phone, aliases: ["電話", "TEL", "連絡先"], importable: true },
  { header: H.email, aliases: ["メール", "Email", "E-mail", "Eメール"], importable: true },
  { header: H.line, aliases: ["LINE", "LINEID"], importable: true },
  { header: H.course, importable: true },
  { header: H.jobs, importable: true, hint: "複数ある場合は「、」区切り" },
  { header: H.experience, importable: true, hint: "あり / なし" },
  { header: H.experienceDetail, importable: true },
  { header: H.referral, aliases: ["何を見て知ったか", "きっかけ"], importable: true },
  { header: H.remarks, aliases: ["備考欄"], importable: true, hint: "本人の記入欄" },
  { header: H.status, aliases: ["進捗", "状況"], importable: true, hint: `${STATUS_CHOICES} (新規で空欄なら「資料請求」)` },
  { header: H.materialSent, importable: true, hint: "日付" },
  { header: H.notes, aliases: ["メモ"], importable: true, hint: "職員用メモ" },
  { header: H.studentNumber, hint: "出力のみ (入学済みの場合)" },
  { header: H.staff, hint: "出力のみ" },
  { header: H.aiJudgement, hint: "出力のみ" },
  { header: H.aiType, hint: "出力のみ" },
  { header: H.aiProbability, hint: "出力のみ" },
  { header: H.created, hint: "出力のみ" },
  { header: H.updated, hint: "出力のみ" },
];

const FIELDS: FieldSpec<Lead>[] = [
  { header: H.name, column: "name", parse: parseName, current: (l) => l.name, required: true },
  { header: H.kana, column: "kana", parse: parseKana, current: (l) => l.kana },
  { header: H.grade, column: "grade", parse: parseText, current: (l) => l.grade },
  { header: H.birth, column: "birth_date", parse: parseDate, current: (l) => l.birth_date },
  { header: H.gender, column: "gender", parse: parseText, current: (l) => l.gender },
  { header: H.school, column: "school_name", parse: parseText, current: (l) => l.school_name },
  { header: H.guardian, column: "guardian_name", parse: parseName, current: (l) => l.guardian_name },
  { header: H.relationship, column: "relationship", parse: parseText, current: (l) => l.relationship },
  { header: H.postal, column: "postal_code", parse: parsePostal, current: (l) => l.postal_code },
  { header: H.address, column: "address", parse: parseText, current: (l) => l.address },
  { header: H.phone, column: "phone", parse: parsePhone, current: (l) => l.phone },
  { header: H.email, column: "email", parse: parseEmail, current: (l) => l.email },
  { header: H.line, column: "line_id", parse: parseText, current: (l) => l.line_id },
  { header: H.course, column: "desired_course", parse: parseText, current: (l) => l.desired_course },
  { header: H.jobs, column: "interested_jobs", parse: parseList, current: (l) => l.interested_jobs },
  {
    header: H.experience,
    column: "horse_experience",
    parse: parseBool(["あり", "有"], ["なし", "無"]),
    current: (l) => l.horse_experience,
    show: (v) => (v ? "あり" : "なし"),
    blank: false,
  },
  {
    header: H.experienceDetail,
    column: "horse_experience_detail",
    parse: parseText,
    current: (l) => l.horse_experience_detail,
  },
  { header: H.referral, column: "referral_source", parse: parseText, current: (l) => l.referral_source },
  { header: H.remarks, column: "remarks", parse: parseText, current: (l) => l.remarks },
  {
    header: H.status,
    column: "status",
    parse: parseEnum<LeadStatus>(LEAD_STATUS_LABELS, { 在校生: "enrolled", 入学: "enrolled", 入学済: "enrolled" }),
    current: (l) => l.status,
    show: (v) => LEAD_STATUS_LABELS[v as LeadStatus] ?? String(v ?? ""),
    required: true,
  },
  { header: H.materialSent, column: "material_sent_date", parse: parseDate, current: (l) => l.material_sent_date },
  { header: H.notes, column: "notes", parse: parseText, current: (l) => l.notes },
];

async function loadLeads(db: SupabaseClient): Promise<Lead[]> {
  return fetchAll<Lead>((from, to) =>
    db.from("leads").select("*").order("created_at", { ascending: false }).order("id").range(from, to)
  );
}

async function exportTable(db: SupabaseClient) {
  const [leads, staff, students] = await Promise.all([
    loadLeads(db),
    fetchAll<{ id: string; full_name: string }>((from, to) =>
      db.from("profiles").select("id, full_name").eq("role", "admin").order("id").range(from, to)
    ),
    fetchAll<{ lead_id: string; student_number: string }>((from, to) =>
      db.from("students").select("lead_id, student_number").not("lead_id", "is", null).order("id").range(from, to)
    ),
  ]);
  const staffName = new Map(staff.map((s) => [s.id, s.full_name]));
  const numberByLead = new Map(students.map((s) => [s.lead_id, s.student_number]));

  return {
    headers: COLUMNS.map((c) => c.header),
    rows: leads.map((l) => [
      l.id,
      l.name,
      l.kana,
      l.grade,
      l.birth_date,
      l.gender,
      l.school_name,
      l.guardian_name,
      l.relationship,
      l.postal_code,
      l.address,
      l.phone,
      l.email,
      l.line_id,
      l.desired_course,
      (l.interested_jobs ?? []).join("、"),
      l.horse_experience ? "あり" : "なし",
      l.horse_experience_detail,
      l.referral_source,
      l.remarks,
      LEAD_STATUS_LABELS[l.status] ?? l.status,
      l.material_sent_date,
      l.notes,
      numberByLead.get(l.id) ?? "",
      l.assigned_staff ? (staffName.get(l.assigned_staff) ?? "") : "",
      l.ai_judgement ? AI_JUDGEMENT_LABELS[l.ai_judgement] : "",
      l.ai_type,
      l.ai_enrollment_probability,
      fmtDateTime(l.created_at),
      fmtDateTime(l.updated_at),
    ]),
  };
}

function normalizedPhone(p: string | null | undefined): string {
  return String(p ?? "").replace(/\D/g, "");
}

async function plan(records: ImportRecord[], ctx: PlanContext): Promise<PlannedRow[]> {
  const leads = await loadLeads(ctx.db);
  const byId = new Map(leads.map((l) => [l.id, l]));
  const byEmail = new Map<string, Lead[]>();
  for (const l of leads) {
    if (!l.email) continue;
    const key = l.email.toLowerCase();
    byEmail.set(key, [...(byEmail.get(key) ?? []), l]);
  }

  const claimed = new Map<string, number>();
  const newKeys = new Map<string, number>();
  const out: PlannedRow[] = [];

  for (const rec of records) {
    const errors: string[] = [];
    const warnings: string[] = [];
    const name = rec.filled(H.name) ? (parseName(rec.raw(H.name)!) as { value: string }).value : "";
    const emailParsed = rec.filled(H.email) ? parseEmail(rec.raw(H.email)!) : null;
    const email = emailParsed && "value" in emailParsed ? emailParsed.value : "";
    const phoneParsed = rec.filled(H.phone) ? parsePhone(rec.raw(H.phone)!) : null;
    const phone = phoneParsed && "value" in phoneParsed ? normalizedPhone(phoneParsed.value) : "";

    // 照合: ID → メールアドレス → 氏名+電話番号
    let existing: Lead | null = null;
    const id = rec.raw(H.id) ?? "";
    if (id) {
      existing = byId.get(id) ?? null;
      if (!existing) errors.push(`ID「${id}」のデータが見つかりません (新規登録の行は ID を空欄にしてください)`);
    } else if (email && byEmail.has(email)) {
      const same = byEmail.get(email)!;
      if (same.length === 1) existing = same[0];
      else errors.push(`メールアドレス「${email}」のデータが${same.length}件あります。ID 列で対象を指定してください`);
    } else if (name && phone) {
      const same = leads.filter((l) => l.name === name && normalizedPhone(l.phone) === phone);
      if (same.length === 1) existing = same[0];
      else if (same.length > 1) errors.push(`同じ氏名・電話番号のデータが${same.length}件あります。ID 列で対象を指定してください`);
    }

    if (existing) {
      const prev = claimed.get(existing.id);
      if (prev) errors.push(`${prev}行目と同じ人を指しています`);
      else claimed.set(existing.id, rec.line);
    } else if (errors.length === 0 && (email || name)) {
      const key = email || `${name}|${phone}`;
      const prev = newKeys.get(key);
      if (prev) errors.push(`${prev}行目と同じ人の新規登録です`);
      else newKeys.set(key, rec.line);
    }

    const isNew = !existing && errors.length === 0;
    const diff = diffFields(rec, FIELDS, existing, ctx.options.clearBlanks);
    errors.push(...diff.errors);
    if (isNew && !name) errors.push("新規登録には「氏名」が必要です");
    if (existing && diff.patch.email && existing.user_id) {
      warnings.push("マイページのログインID (メールアドレス) は変わりません。連絡先のメールアドレスのみ更新されます");
    }

    const patch = diff.patch;
    const target = existing;
    out.push(
      finalizeRow(
        {
          line: rec.line,
          label: existing ? existing.name : name || "(氏名なし)",
          changes: diff.changes,
          errors,
          warnings,
          run: async ({ db }) => {
            if (target) {
              const { error } = await db
                .from("leads")
                .update({ ...patch, updated_at: new Date().toISOString() })
                .eq("id", target.id);
              if (error) throw new Error(dbErrorMessage(error));
            } else {
              const { error } = await db.from("leads").insert({ status: "material_requested", ...patch });
              if (error) throw new Error(dbErrorMessage(error));
            }
          },
        },
        isNew
      )
    );
  }
  return out;
}

export const leadsDataset: Dataset = {
  key: "leads",
  label: "資料請求者",
  description: "資料請求者・見込み客 (連絡先・ステータス・AI判定など)",
  fileLabel: "資料請求者一覧",
  fileAscii: "leads",
  columns: COLUMNS,
  listHref: "/admin/leads",
  importNotes: [
    "照合の順番: ID → メールアドレス → 氏名+電話番号。どれにも一致しない行は新規登録になります。",
    "取り込みでは、資料送付・フォローなどのメールやLINEは送信されません。",
  ],
  revalidate: ["/admin/leads", "/admin/follow-ups", "/admin"],
  exportTable,
  plan,
};
