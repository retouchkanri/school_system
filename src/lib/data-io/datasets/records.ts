import type { SupabaseClient } from "@supabase/supabase-js";
import type {
  AttendanceRecord,
  AttendanceStatus,
  BookingStatus,
  OpenCampusBooking,
  OpenCampusEvent,
  PaymentMethod,
  PaymentStatus,
  RidingReport,
  UserRole,
} from "@/lib/types";
import {
  ATTENDANCE_STATUS_LABELS,
  BOOKING_STATUS_LABELS,
  PAYMENT_METHOD_LABELS,
  PAYMENT_STATUS_LABELS,
  RIDEABILITY_LABELS,
} from "@/lib/constants";
import { fmtDateTime } from "@/lib/format";
import { getFormFields } from "@/lib/form-settings";
import { asCustomValues, formatFieldValue, labelOf, type FormField } from "@/lib/form-config";
import { fetchAll, validPeriod, type Dataset, type ExportOptions } from "../engine";

/* 出力専用のデータ (見学予約・騎乗報告・出欠)。取り込みは各画面から行う */

type StudentLite = { id: string; student_number: string; name: string; class_name: string | null };
type ProfileLite = { id: string; full_name: string; role: UserRole };

async function loadStudents(db: SupabaseClient) {
  const rows = await fetchAll<StudentLite>((from, to) =>
    db.from("students").select("id, student_number, name, class_name").order("id").range(from, to)
  );
  return new Map(rows.map((s) => [s.id, s]));
}

async function loadProfiles(db: SupabaseClient, ids: (string | null | undefined)[]) {
  const unique = [...new Set(ids.filter((v): v is string => !!v))];
  const map = new Map<string, ProfileLite>();
  for (let i = 0; i < unique.length; i += 200) {
    const { data } = await db.from("profiles").select("id, full_name, role").in("id", unique.slice(i, i + 200));
    for (const p of (data ?? []) as ProfileLite[]) map.set(p.id, p);
  }
  return map;
}

/** 追加項目 (入力フォーム設定で追加した項目) の列 */
function customColumns(fields: FormField[]): FormField[] {
  return fields.filter((f) => !f.builtin && f.type !== "heading");
}

function confirmState(
  r: { confirmed_at?: string | null },
  recordedBy: string | null,
  profiles: Map<string, ProfileLite>
): { source: string; state: string } {
  const role = recordedBy ? profiles.get(recordedBy)?.role : undefined;
  const byStudent = role === "student";
  const source = !recordedBy ? "" : byStudent ? "生徒入力" : role === "parent" ? "保護者入力" : "職員入力";
  if (r.confirmed_at === undefined) return { source, state: "" };
  if (r.confirmed_at) return { source, state: "確認済" };
  return { source, state: byStudent ? "未確認" : "" };
}

/* ---------- 見学・オープンキャンパス予約 ---------- */

const BOOKING_HEADERS = [
  "開催日",
  "開始時刻",
  "イベント名",
  "参加費",
  "氏名",
  "フリガナ",
  "学年",
  "在籍学校",
  "メールアドレス",
  "電話番号",
  "予約状況",
  "支払方法",
  "入金状況",
  "予約日時",
];

type BookingRow = OpenCampusBooking & {
  leads: { name: string; kana: string | null; email: string | null; phone: string | null; school_name: string | null; grade: string | null } | null;
  open_campus_events: Pick<OpenCampusEvent, "title" | "event_date" | "start_time" | "fee"> | null;
};

export const bookingsDataset: Dataset = {
  key: "bookings",
  label: "見学・オープンキャンパス予約者",
  description: "イベントごとの予約者・参加状況・入金状況",
  fileLabel: "見学予約者一覧",
  fileAscii: "open-campus-bookings",
  listHref: "/admin/events",
  period: { label: "開催日" },
  columns: BOOKING_HEADERS.map((header) => ({ header })),
  async exportTable(db: SupabaseClient, opts: ExportOptions) {
    const { from, to } = validPeriod(opts);
    const rows = await fetchAll<BookingRow>((f, t) =>
      db
        .from("open_campus_bookings")
        .select(
          "*, leads(name, kana, email, phone, school_name, grade), open_campus_events(title, event_date, start_time, fee)"
        )
        .order("created_at")
        .order("id")
        .range(f, t)
    );
    const filtered = rows
      .filter((b) => {
        const d = b.open_campus_events?.event_date ?? "";
        return (!from || d >= from) && (!to || d <= to);
      })
      .sort((a, b) => (a.open_campus_events?.event_date ?? "").localeCompare(b.open_campus_events?.event_date ?? ""));
    return {
      headers: BOOKING_HEADERS,
      rows: filtered.map((b) => [
        b.open_campus_events?.event_date,
        b.open_campus_events?.start_time,
        b.open_campus_events?.title,
        b.open_campus_events?.fee,
        b.leads?.name,
        b.leads?.kana,
        b.leads?.grade,
        b.leads?.school_name,
        b.leads?.email,
        b.leads?.phone,
        BOOKING_STATUS_LABELS[b.status as BookingStatus] ?? b.status,
        b.payment_method ? (PAYMENT_METHOD_LABELS[b.payment_method as PaymentMethod] ?? b.payment_method) : "",
        PAYMENT_STATUS_LABELS[b.payment_status as PaymentStatus] ?? b.payment_status,
        fmtDateTime(b.created_at),
      ]),
    };
  },
};

/* ---------- 騎乗報告 ---------- */

export const ridingReportsDataset: Dataset = {
  key: "riding_reports",
  label: "騎乗報告",
  description: "生徒が入力した騎乗報告 (追加項目・確認状況を含む)",
  fileLabel: "騎乗報告",
  fileAscii: "riding-reports",
  listHref: "/admin/riding-reports",
  period: { label: "日付" },
  columns: [
    "日付",
    "学籍番号",
    "生徒名",
    "クラス",
    "馬",
    "時限・授業名",
    "騎乗内容",
    "馬の状態",
    "落馬",
    "乗りやすさ",
    "馬の様子",
    "ヒヤリハット・特記事項",
    "(追加項目)",
    "入力者",
    "入力区分",
    "確認状況",
    "確認日時",
    "登録日時",
  ].map((header) => ({ header, hint: header === "(追加項目)" ? "入力フォーム設定で追加した項目が列として並びます" : undefined })),
  async exportTable(db: SupabaseClient, opts: ExportOptions) {
    const { from, to } = validPeriod(opts);
    const [fields, students, horses, reports] = await Promise.all([
      getFormFields("riding_report"),
      loadStudents(db),
      fetchAll<{ id: string; name: string }>((f, t) => db.from("horses").select("id, name").order("id").range(f, t)),
      fetchAll<RidingReport>((f, t) => {
        let q = db.from("riding_reports").select("*");
        if (from) q = q.gte("report_date", from);
        if (to) q = q.lte("report_date", to);
        return q.order("report_date").order("created_at").order("id").range(f, t);
      }),
    ]);
    const horseName = new Map(horses.map((h) => [h.id, h.name]));
    const profiles = await loadProfiles(db, reports.flatMap((r) => [r.reported_by, r.confirmed_by]));
    const custom = customColumns(fields);
    const L = (id: string, fallback: string) => labelOf(fields, id, fallback);

    const headers = [
      L("report_date", "日付"),
      "学籍番号",
      "生徒名",
      "クラス",
      L("horse_id", "馬"),
      L("lesson", "時限・授業名"),
      L("content", "騎乗内容"),
      L("horse_condition", "馬の状態"),
      "落馬",
      L("rideability", "乗りやすさ"),
      L("horse_mood", "馬の様子"),
      L("incident", "ヒヤリハット・特記事項"),
      ...custom.map((f) => f.label),
      "入力者",
      "入力区分",
      "確認状況",
      "確認日時",
      "登録日時",
    ];
    const rows = reports.map((r) => {
      const s = students.get(r.student_id);
      const values = asCustomValues(r.custom_fields);
      const { source, state } = confirmState(r, r.reported_by, profiles);
      return [
        r.report_date,
        s?.student_number,
        s?.name,
        s?.class_name,
        horseName.get(r.horse_id) ?? "",
        r.lesson,
        r.content,
        r.horse_condition,
        r.fell_off ? "あり" : "なし",
        r.rideability ? `${r.rideability} ${RIDEABILITY_LABELS[r.rideability] ?? ""}`.trim() : "",
        r.horse_mood,
        r.incident,
        ...custom.map((f) => formatFieldValue(f, values[f.id])),
        r.reported_by ? (profiles.get(r.reported_by)?.full_name ?? "") : "",
        source,
        state,
        r.confirmed_at ? fmtDateTime(r.confirmed_at) : "",
        fmtDateTime(r.created_at),
      ];
    });
    return { headers, rows };
  },
};

/* ---------- 出欠 ---------- */

export const attendanceDataset: Dataset = {
  key: "attendance",
  label: "出欠記録",
  description: "日ごとの出欠 (生徒入力・職員入力、追加項目・確認状況を含む)",
  fileLabel: "出欠記録",
  fileAscii: "attendance",
  listHref: "/admin/attendance",
  period: { label: "日付" },
  columns: [
    "日付",
    "学籍番号",
    "生徒名",
    "クラス",
    "出欠",
    "備考",
    "(追加項目)",
    "入力者",
    "入力区分",
    "確認状況",
    "確認日時",
    "登録日時",
  ].map((header) => ({ header, hint: header === "(追加項目)" ? "入力フォーム設定で追加した項目が列として並びます" : undefined })),
  async exportTable(db: SupabaseClient, opts: ExportOptions) {
    const { from, to } = validPeriod(opts);
    const [fields, students, records] = await Promise.all([
      getFormFields("attendance"),
      loadStudents(db),
      fetchAll<AttendanceRecord>((f, t) => {
        let q = db.from("attendance_records").select("*");
        if (from) q = q.gte("date", from);
        if (to) q = q.lte("date", to);
        return q.order("date").order("student_id").order("id").range(f, t);
      }),
    ]);
    const profiles = await loadProfiles(db, records.flatMap((r) => [r.recorded_by, r.confirmed_by]));
    const custom = customColumns(fields);
    const L = (id: string, fallback: string) => labelOf(fields, id, fallback);
    const headers = [
      L("date", "日付"),
      "学籍番号",
      "生徒名",
      "クラス",
      L("status", "出欠"),
      L("note", "備考"),
      ...custom.map((f) => f.label),
      "入力者",
      "入力区分",
      "確認状況",
      "確認日時",
      "登録日時",
    ];
    const sorted = [...records].sort(
      (a, b) =>
        a.date.localeCompare(b.date) ||
        (students.get(a.student_id)?.student_number ?? "").localeCompare(students.get(b.student_id)?.student_number ?? "")
    );
    const rows = sorted.map((r) => {
      const s = students.get(r.student_id);
      const values = asCustomValues(r.custom_fields);
      const { source, state } = confirmState(r, r.recorded_by, profiles);
      return [
        r.date,
        s?.student_number,
        s?.name,
        s?.class_name,
        ATTENDANCE_STATUS_LABELS[r.status as AttendanceStatus] ?? r.status,
        r.note,
        ...custom.map((f) => formatFieldValue(f, values[f.id])),
        r.recorded_by ? (profiles.get(r.recorded_by)?.full_name ?? "") : "",
        source,
        state,
        r.confirmed_at ? fmtDateTime(r.confirmed_at) : "",
        fmtDateTime(r.created_at),
      ];
    });
    return { headers, rows };
  },
};
