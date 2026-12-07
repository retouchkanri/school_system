import type { Lead, Student, StudentState } from "@/lib/types";

/**
 * 生徒一覧・生徒CSVで共通の表示ロジック。
 * 連絡先は、生徒に紐付く資料請求データ (leads) → 旧CSV取り込み時に dorm_info へ残したメモ → ログインアカウント
 * の順に探す。画面とCSVで同じ値になるよう、ここに1か所でまとめている。
 */

export const STUDENT_STATE_LABELS: Record<StudentState, string> = {
  enrolled: "在籍",
  graduated: "卒業",
  withdrawn: "退学",
};

export type CourseKind = "高" | "専" | null;

export type StudentLeadContact = Pick<Lead, "email" | "postal_code" | "address" | "phone" | "desired_course">;

type StudentLike = Pick<Student, "class_name" | "student_number" | "enrollment_date" | "dorm_info" | "user_id" | "parent_user_id"> & {
  lead?: Partial<StudentLeadContact> | null;
};

/** 初回CSV取り込み (scripts/import-csv-data.mjs) で dorm_info に入れた連絡先メモを読み取る */
export function parseDormInfo(dormInfo: string | null | undefined) {
  const text = dormInfo ?? "";
  const email = text.match(/本人メール:([^\s/]+)/)?.[1]?.trim() ?? null;
  const postal = text.match(/〒([0-9ｰ\-－]+)/)?.[1]?.trim() ?? null;
  const parentPhone = text.match(/保護者連絡先:([^\s/]+)/)?.[1]?.trim() ?? null;
  const parentEmail = text.match(/保護者メール:([^\s/]+)/)?.[1]?.trim() ?? null;
  // 住所は「〒」や見出し付きの項目以外の最初の要素
  let address: string | null = null;
  const parts = text.split(" / ").map((p) => p.trim()).filter(Boolean);
  for (const part of parts) {
    if (
      part.startsWith("[") ||
      part.startsWith("本人メール:") ||
      part.startsWith("〒") ||
      part.startsWith("保護者連絡先:") ||
      part.startsWith("保護者メール:")
    ) {
      continue;
    }
    address = part;
    break;
  }
  // 連絡先メモ以外の文章 (寮の案内など) が入っている場合は住所とみなさない
  if (!text.startsWith("[")) address = null;
  return { email, postal, address, parentPhone, parentEmail };
}

/** 高等課程 / 専門課程 の判定 (クラス名 → 希望学科 → 学籍番号の頭文字) */
export function resolveCourseKind(student: StudentLike): CourseKind {
  const className = student.class_name ?? "";
  if (/高等/.test(className) || className.startsWith("高")) return "高";
  if (/専門/.test(className) || className.startsWith("専")) return "専";

  const desired = student.lead?.desired_course ?? "";
  if (/高等/.test(desired)) return "高";
  if (/専門/.test(desired)) return "専";

  const num = student.student_number ?? "";
  if (/^H/i.test(num)) return "高";
  if (/^S/i.test(num)) return "専";

  return null;
}

/** 入学年度・月 (入学日 → クラス名「2026年4月入学」の順に判定) */
export function resolveEnrollmentParts(student: Pick<Student, "enrollment_date" | "class_name">): {
  year: string;
  month: string;
} {
  if (student.enrollment_date) {
    const m = student.enrollment_date.match(/^(\d{4})-(\d{1,2})/);
    if (m) return { year: m[1], month: String(Number(m[2])) };
  }
  const fromClass = (student.class_name ?? "").match(/(\d{4})年(\d{1,2})月/);
  if (fromClass) return { year: fromClass[1], month: String(Number(fromClass[2])) };
  return { year: "—", month: "—" };
}

export interface StudentContact {
  email: string | null;
  postal: string | null;
  address: string | null;
  parentPhone: string | null;
  parentEmail: string | null;
}

/** 一覧・CSV に出す連絡先 */
export function studentContact(student: StudentLike, emailById: Map<string, string | null>): StudentContact {
  const dorm = parseDormInfo(student.dorm_info);
  const accountEmail = student.user_id ? (emailById.get(student.user_id) ?? null) : null;
  const parentAccountEmail = student.parent_user_id ? (emailById.get(student.parent_user_id) ?? null) : null;
  return {
    email: student.lead?.email || dorm.email || accountEmail || null,
    postal: student.lead?.postal_code || dorm.postal || null,
    address: student.lead?.address || dorm.address || null,
    parentPhone: student.lead?.phone || dorm.parentPhone || null,
    parentEmail: parentAccountEmail || dorm.parentEmail || null,
  };
}
