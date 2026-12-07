import type { SupabaseClient } from "@supabase/supabase-js";
import type { Lead, Student, StudentState, UserRole } from "@/lib/types";
import { fmtDateTime } from "@/lib/format";
import {
  STUDENT_STATE_LABELS,
  resolveCourseKind,
  resolveEnrollmentParts,
  studentContact,
  type StudentContact,
} from "@/lib/student-display";
import {
  fail,
  isError,
  ok,
  parseCode,
  parseDate,
  parseEmail,
  parseEnum,
  parseInteger,
  parseKana,
  parseName,
  parsePhone,
  parsePostal,
  parseText,
  type Parsed,
} from "../cells";
import {
  dbErrorMessage,
  diffFields,
  fetchAll,
  finalizeRow,
  sameAfterParse,
  sameValue,
  showValue,
  type ApplyContext,
  type Change,
  type ColumnDef,
  type Dataset,
  type FieldSpec,
  type ImportRecord,
  type PlanContext,
  type PlannedRow,
} from "../engine";

const H = {
  id: "ID",
  number: "学籍番号",
  name: "氏名",
  kana: "フリガナ",
  course: "区分",
  year: "入学年度",
  month: "月",
  enrollmentDate: "入学日",
  className: "クラス",
  status: "在籍状況",
  dormRoom: "寮部屋",
  horse: "担当馬",
  stall: "配属馬房",
  email: "メールアドレス",
  postal: "郵便番号",
  address: "自宅住所",
  parentPhone: "保護者連絡先",
  parentEmail: "保護者メールアドレス",
  account: "本人ログインアカウント",
  parentAccount: "保護者ログインアカウント",
  created: "登録日時",
} as const;

const COLUMNS: ColumnDef[] = [
  { header: H.id, importable: true, hint: "システムの管理番号。更新時の照合に使います (新規登録の行は空欄)" },
  {
    header: H.number,
    aliases: ["学籍No", "学籍NO", "学生番号"],
    importable: true,
    hint: "新規登録で空欄の場合は、区分と入学年度から自動で採番します (例: H26-001)",
  },
  { header: H.name, aliases: ["氏　名", "名前", "生徒名"], importable: true, required: true },
  { header: H.kana, aliases: ["ふりがな", "カナ"], importable: true },
  { header: H.course, aliases: ["課程"], importable: true, hint: "高 / 専。新規登録時の学籍番号・クラス名に使います" },
  { header: H.year, importable: true, hint: "西暦 (例: 2026)。入学日の年として使います" },
  { header: H.month, aliases: ["入学月"], importable: true, hint: "数字 (例: 4)" },
  { header: H.enrollmentDate, importable: true, hint: "日付 (例: 2026/04/01)" },
  { header: H.className, aliases: ["クラス名"], importable: true, hint: "新規で空欄なら「高等課程2026年4月入学」の形で自動設定" },
  { header: H.status, aliases: ["状態", "在籍"], importable: true, hint: "在籍 / 卒業 / 退学 (新規で空欄なら在籍)" },
  { header: H.dormRoom, aliases: ["寮", "部屋"], importable: true },
  { header: H.horse, importable: true, hint: "馬名 (馬一覧に登録済みの馬)" },
  { header: H.stall, importable: true },
  { header: H.email, aliases: ["本人メールアドレス", "本人メール", "メール"], importable: true, hint: "本人の連絡先メールアドレス" },
  { header: H.postal, importable: true, hint: "123-4567 (ハイフンなしも可)" },
  { header: H.address, aliases: ["住所"], importable: true },
  { header: H.parentPhone, aliases: ["保護者電話番号", "保護者電話"], importable: true, hint: "電話番号" },
  {
    header: H.parentEmail,
    aliases: ["保護者メール"],
    importable: true,
    hint: "保護者のログインアカウントとして連携します (取り込み設定で「アカウントを連携」を選択時)",
  },
  {
    header: H.account,
    aliases: ["本人アカウント"],
    importable: true,
    hint: "本人がログインに使うメールアドレス。列がない場合は「メールアドレス」列を使います",
  },
  {
    header: H.parentAccount,
    aliases: ["保護者アカウント"],
    importable: true,
    hint: "保護者がログインに使うメールアドレス。列がない場合は「保護者メールアドレス」列を使います",
  },
  { header: H.created, hint: "出力のみ" },
];

type LeadContactRow = Pick<Lead, "id" | "email" | "postal_code" | "address" | "phone" | "desired_course">;
type StudentRow = Student & { lead: LeadContactRow | null };
type Account = { id: string; email: string | null; role: UserRole; full_name: string };
type HorseLite = { id: string; name: string; active: boolean };

const ROLE_LABELS: Record<UserRole, string> = {
  admin: "管理者",
  applicant: "入学希望者",
  student: "在校生",
  parent: "保護者",
  supporter: "一口支援者",
};

const COURSE_LABELS = { H: "東関東馬事高等学院(高等課程)", S: "東関東馬事専門学院(専門課程)" } as const;

async function loadAll(db: SupabaseClient) {
  const [students, accounts, horses] = await Promise.all([
    fetchAll<StudentRow>((from, to) =>
      db
        .from("students")
        .select("*, lead:leads(id, email, postal_code, address, phone, desired_course)")
        .order("enrollment_date", { ascending: true, nullsFirst: false })
        .order("name")
        .order("id")
        .range(from, to)
    ),
    fetchAll<Account>((from, to) =>
      db.from("profiles").select("id, email, role, full_name").order("id").range(from, to)
    ),
    fetchAll<HorseLite>((from, to) => db.from("horses").select("id, name, active").order("id").range(from, to)),
  ]);
  return { students, accounts, horses };
}

async function exportTable(db: SupabaseClient) {
  const { students, accounts, horses } = await loadAll(db);
  const emailById = new Map(accounts.map((a) => [a.id, a.email]));
  const horseName = new Map(horses.map((h) => [h.id, h.name]));
  return {
    headers: COLUMNS.map((c) => c.header),
    rows: students.map((s) => {
      const contact = studentContact(s, emailById);
      const { year, month } = resolveEnrollmentParts(s);
      return [
        s.id,
        s.student_number,
        s.name,
        s.kana,
        resolveCourseKind(s) ?? "",
        year === "—" ? "" : year,
        month === "—" ? "" : month,
        s.enrollment_date,
        s.class_name,
        STUDENT_STATE_LABELS[s.status] ?? s.status,
        s.dorm_room,
        s.assigned_horse_id ? (horseName.get(s.assigned_horse_id) ?? "") : "",
        s.stall_number,
        contact.email,
        contact.postal,
        contact.address,
        contact.parentPhone,
        contact.parentEmail,
        s.user_id ? (emailById.get(s.user_id) ?? "") : "",
        s.parent_user_id ? (emailById.get(s.parent_user_id) ?? "") : "",
        fmtDateTime(s.created_at),
      ];
    }),
  };
}

/* ---------- 取り込み ---------- */

/** 区分 (高/専) → 学籍番号の頭文字 */
function courseChar(raw: string | undefined, className?: string | null): "H" | "S" | null {
  const s = (raw ?? "").normalize("NFKC").trim();
  if (/^(高|H)/i.test(s)) return "H";
  if (/^(専|S)/i.test(s)) return "S";
  const c = className ?? "";
  if (/高等/.test(c)) return "H";
  if (/専門/.test(c)) return "S";
  return null;
}

/** ログインアカウントの作成 (同じファイル内で同じメールは1回だけ作る) */
async function ensureAccount(ctx: ApplyContext, email: string, role: "student" | "parent", fullName: string): Promise<string> {
  const cacheKey = `${role}:${email}`;
  let pending = ctx.accountCache.get(cacheKey);
  if (!pending) {
    pending = (async () => {
      const { data, error } = await ctx.db.auth.admin.createUser({
        email,
        password: ctx.options.initialPassword,
        email_confirm: true,
        user_metadata: { full_name: fullName },
      });
      if (error || !data.user) {
        throw new Error(`ログインアカウント「${email}」を作成できませんでした (既に登録済みの可能性があります)`);
      }
      const { error: pErr } = await ctx.db.from("profiles").insert({ id: data.user.id, role, full_name: fullName, email });
      if (pErr) {
        await ctx.db.auth.admin.deleteUser(data.user.id);
        throw new Error(`ログインアカウント「${email}」のプロフィールを作成できませんでした`);
      }
      return data.user.id;
    })();
    ctx.accountCache.set(cacheKey, pending);
  }
  return pending;
}

type AccountPlan =
  | { kind: "none" }
  | { kind: "link"; userId: string; email: string }
  | { kind: "create"; email: string };

async function plan(records: ImportRecord[], ctx: PlanContext): Promise<PlannedRow[]> {
  const { students, accounts, horses } = await loadAll(ctx.db);
  const { clearBlanks, accountMode } = ctx.options;

  const emailById = new Map(accounts.map((a) => [a.id, a.email]));
  const accountByEmail = new Map<string, Account>();
  for (const a of accounts) if (a.email) accountByEmail.set(a.email.toLowerCase(), a);
  const studentByUser = new Map<string, StudentRow>();
  for (const s of students) if (s.user_id) studentByUser.set(s.user_id, s);

  const byId = new Map(students.map((s) => [s.id, s]));
  const byNumber = new Map(students.map((s) => [s.student_number, s]));
  const contactById = new Map<string, StudentContact>(students.map((s) => [s.id, studentContact(s, emailById)]));
  const byEmail = new Map<string, StudentRow[]>();
  for (const s of students) {
    const emails = new Set(
      [contactById.get(s.id)?.email, s.lead?.email, s.user_id ? emailById.get(s.user_id) : null]
        .filter((e): e is string => !!e)
        .map((e) => e.toLowerCase())
    );
    for (const e of emails) byEmail.set(e, [...(byEmail.get(e) ?? []), s]);
  }

  const horsesByName = new Map<string, HorseLite[]>();
  for (const h of horses) horsesByName.set(h.name.trim(), [...(horsesByName.get(h.name.trim()) ?? []), h]);
  const horseName = new Map(horses.map((h) => [h.id, h.name]));

  function parseHorse(raw: string): Parsed<string> {
    const name = (parseName(raw) as { value: string }).value;
    let list = horsesByName.get(name) ?? [];
    if (list.length > 1) list = list.filter((h) => h.active);
    if (list.length === 1) return ok(list[0].id);
    if (list.length === 0) return fail(`の「${name}」は馬一覧に登録されていません`);
    return fail(`の「${name}」は同じ名前の馬が複数います。馬一覧で名前を区別してください`);
  }

  // 学籍番号の自動採番 (H26-001 形式)。既存の番号と、このファイルで使う番号の続きから振る
  const counters = new Map<string, number>();
  const usedNumbers = new Set(students.map((s) => s.student_number));
  for (const s of students) {
    const m = s.student_number.match(/^([HS])(\d{2})-(\d+)$/i);
    if (m) {
      const key = `${m[1].toUpperCase()}${m[2]}`;
      counters.set(key, Math.max(counters.get(key) ?? 0, Number(m[3])));
    }
  }
  function nextNumber(c: "H" | "S", year: number): string {
    const key = `${c}${String(year).slice(-2)}`;
    let n = counters.get(key) ?? 0;
    let candidate: string;
    do {
      n++;
      candidate = `${key}-${String(n).padStart(3, "0")}`;
    } while (usedNumbers.has(candidate));
    counters.set(key, n);
    usedNumbers.add(candidate);
    return candidate;
  }

  const FIELDS: FieldSpec<StudentRow>[] = [
    { header: H.number, column: "student_number", parse: parseCode, current: (s) => s.student_number, required: true },
    { header: H.name, column: "name", parse: parseName, current: (s) => s.name, required: true },
    { header: H.kana, column: "kana", parse: parseKana, current: (s) => s.kana },
    { header: H.className, column: "class_name", parse: parseText, current: (s) => s.class_name },
    {
      header: H.status,
      column: "status",
      parse: parseEnum<StudentState>(STUDENT_STATE_LABELS, { 在学: "enrolled", 在学中: "enrolled", 退校: "withdrawn", 除籍: "withdrawn" }),
      current: (s) => s.status,
      show: (v) => STUDENT_STATE_LABELS[v as StudentState] ?? String(v ?? ""),
      required: true,
    },
    { header: H.dormRoom, column: "dorm_room", parse: parseText, current: (s) => s.dorm_room },
    {
      header: H.horse,
      column: "assigned_horse_id",
      parse: parseHorse,
      current: (s) => s.assigned_horse_id,
      show: (v) => (v ? (horseName.get(String(v)) ?? String(v)) : "(空欄)"),
    },
    { header: H.stall, column: "stall_number", parse: parseText, current: (s) => s.stall_number },
  ];

  // 連絡先 (生徒に紐付く資料請求データ leads に保存)
  const CONTACT_FIELDS: { header: string; column: "email" | "postal_code" | "address" | "phone"; key: keyof StudentContact; parse: (raw: string) => Parsed<string> }[] = [
    { header: H.email, column: "email", key: "email", parse: parseEmail },
    { header: H.postal, column: "postal_code", key: "postal", parse: parsePostal },
    { header: H.address, column: "address", key: "address", parse: parseText },
    { header: H.parentPhone, column: "phone", key: "parentPhone", parse: parsePhone },
  ];

  const claimed = new Map<string, number>();
  const newNumbers = new Map<string, number>(); // このファイルで新しく使う学籍番号 → 行番号
  const claimedAccounts = new Map<string, number>(); // 本人アカウント → 行番号
  const out: PlannedRow[] = [];

  for (const rec of records) {
    const errors: string[] = [];
    const warnings: string[] = [];
    const changes: Change[] = [];

    const name = rec.filled(H.name) ? (parseName(rec.raw(H.name)!) as { value: string }).value : "";
    const emailRaw = rec.filled(H.email) ? parseEmail(rec.raw(H.email)!) : null;
    const email = emailRaw && !isError(emailRaw) ? emailRaw.value : "";

    const yearParsed = rec.filled(H.year) ? parseInteger(1950, 2200)(rec.raw(H.year)!) : null;
    const monthParsed = rec.filled(H.month) ? parseInteger(1, 12)(rec.raw(H.month)!) : null;
    if (yearParsed && isError(yearParsed)) errors.push(`「${H.year}」${yearParsed.error}`);
    if (monthParsed && isError(monthParsed)) errors.push(`「${H.month}」${monthParsed.error}`);
    const year = yearParsed && !isError(yearParsed) ? yearParsed.value : null;
    const month = monthParsed && !isError(monthParsed) ? monthParsed.value : null;
    const dateParsed = rec.filled(H.enrollmentDate) ? parseDate(rec.raw(H.enrollmentDate)!) : null;
    if (dateParsed && isError(dateParsed)) errors.push(`「${H.enrollmentDate}」${dateParsed.error}`);
    const dateValue = dateParsed && !isError(dateParsed) ? dateParsed.value : null;

    // 照合: ID → 学籍番号 → メールアドレス → 氏名+入学年度
    let existing: StudentRow | null = null;
    const id = rec.raw(H.id) ?? "";
    const numberRaw = rec.filled(H.number) ? parseCode(rec.raw(H.number)!) : null;
    const number = numberRaw && !isError(numberRaw) ? numberRaw.value : "";
    if (id) {
      existing = byId.get(id) ?? null;
      if (!existing) errors.push(`ID「${id}」の生徒が見つかりません (新規登録の行は ID を空欄にしてください)`);
    } else if (number) {
      existing = byNumber.get(number) ?? null;
    } else if (email && byEmail.has(email)) {
      const same = byEmail.get(email)!;
      if (same.length === 1) existing = same[0];
      else errors.push(`メールアドレス「${email}」の生徒が${same.length}名います。学籍番号の列で指定してください`);
    } else if (name && year) {
      const same = students.filter((s) => {
        if (s.name.replace(/\s+/g, " ") !== name) return false;
        const parts = resolveEnrollmentParts(s);
        return parts.year === String(year) && (month === null || parts.month === String(month));
      });
      if (same.length === 1) existing = same[0];
      else if (same.length > 1) errors.push(`同じ氏名・入学年度の生徒が${same.length}名います。学籍番号の列で指定してください`);
    }

    if (existing) {
      const prev = claimed.get(existing.id);
      if (prev) errors.push(`${prev}行目と同じ生徒を指しています`);
      else claimed.set(existing.id, rec.line);
    }

    const isNew = !existing && errors.length === 0;
    const diff = diffFields(rec, FIELDS, existing, clearBlanks);
    errors.push(...diff.errors);
    const patch: Record<string, unknown> = { ...diff.patch };
    changes.push(...diff.changes);

    // 学籍番号の重複 (別の生徒の番号に変えようとしている / ファイル内で同じ番号の新規行がある)
    if (typeof patch.student_number === "string") {
      const owner = byNumber.get(patch.student_number);
      const prevLine = newNumbers.get(patch.student_number);
      if (owner && owner.id !== existing?.id) errors.push(`学籍番号「${patch.student_number}」は既に「${owner.name}」に使われています`);
      else if (prevLine) errors.push(`学籍番号「${patch.student_number}」が${prevLine}行目と重複しています`);
      else {
        newNumbers.set(patch.student_number, rec.line);
        usedNumbers.add(patch.student_number);
      }
    }

    // 入学日: 「入学日」列が変わっていればそれを、そうでなければ「入学年度・月」列が変わっていればその月の1日を採用
    // (ダウンロードしたCSVの入学年度だけを書き換えた場合も反映されるように)
    const currentDate = existing?.enrollment_date ?? null;
    let newDate: string | null = null;
    if (dateValue && !sameValue(dateValue, currentDate)) newDate = dateValue;
    else if (year) {
      const cur = existing ? resolveEnrollmentParts(existing) : null;
      const m = month ?? (cur && cur.month !== "—" ? Number(cur.month) : 4);
      if (!cur || cur.year !== String(year) || cur.month !== String(m)) {
        newDate = `${year}-${String(m).padStart(2, "0")}-01`;
      }
    }
    if (newDate && dateValue && newDate !== dateValue && sameValue(dateValue, currentDate)) {
      warnings.push("入学年度・月の変更を反映しました (入学日はその月の1日になります)");
    }
    if (newDate) {
      patch.enrollment_date = newDate;
      changes.push({ field: H.enrollmentDate, before: existing ? showValue(currentDate) : "", after: showValue(newDate) });
    }

    // 区分は既存生徒では変えない (学籍番号・クラスから判定されるため)
    const course = courseChar(rec.raw(H.course), (patch.class_name as string | undefined) ?? existing?.class_name);
    if (existing && rec.filled(H.course)) {
      const now = resolveCourseKind(existing);
      const want = courseChar(rec.raw(H.course));
      if (want && now && (want === "H" ? "高" : "専") !== now) {
        warnings.push("「区分」は学籍番号・クラス名から判定されるため変更されません。クラス名を変更してください");
      }
    }

    // 新規: 学籍番号の自動採番・クラス名の自動設定
    if (isNew) {
      if (!name) errors.push("新規登録には「氏名」が必要です");
      const enrollYear = year ?? (dateValue ? Number(dateValue.slice(0, 4)) : null);
      const enrollMonth = month ?? (dateValue ? Number(dateValue.slice(5, 7)) : 4);
      if (!patch.student_number) {
        if (!course || !enrollYear) {
          errors.push("新規登録には「学籍番号」、または「区分 (高/専)」と「入学年度」が必要です");
        } else if (errors.length === 0) {
          patch.student_number = nextNumber(course, enrollYear);
          changes.unshift({ field: H.number, before: "", after: `${patch.student_number} (自動採番)` });
        }
      }
      if (!patch.class_name && course && enrollYear) {
        patch.class_name = `${course === "H" ? "高等課程" : "専門課程"}${enrollYear}年${enrollMonth}月入学`;
        changes.push({ field: H.className, before: "", after: `${patch.class_name} (自動設定)` });
      }
    }

    // 連絡先 (leads)
    const leadPatch: Record<string, unknown> = {};
    const currentContact = existing ? contactById.get(existing.id)! : null;
    for (const f of CONTACT_FIELDS) {
      const raw = rec.raw(f.header);
      if (raw === undefined) continue;
      let value: string | null;
      if (raw === "") {
        if (!existing || !clearBlanks) continue;
        value = null;
      } else {
        const parsed = f.parse(raw);
        if (isError(parsed)) {
          errors.push(`「${f.header}」${parsed.error}`);
          continue;
        }
        value = parsed.value;
      }
      const before = currentContact ? currentContact[f.key] : null;
      if (sameAfterParse(before, value, f.parse)) continue;
      leadPatch[f.column] = value;
      changes.push({ field: f.header, before: existing ? showValue(before) : "", after: showValue(value) });
    }

    // ログインアカウント
    const studentLabel = existing?.name ?? name;
    let studentAccount: AccountPlan = { kind: "none" };
    let parentAccount: AccountPlan = { kind: "none" };
    const currentStudentEmail = existing?.user_id ? (emailById.get(existing.user_id) ?? "").toLowerCase() : "";
    const currentParentEmail = existing?.parent_user_id ? (emailById.get(existing.parent_user_id) ?? "").toLowerCase() : "";
    /**
     * 連携するアカウントのメールアドレス。「〜ログインアカウント」列に入力があればそれを、
     * 空欄 (または列がない) で、まだ連携していなければ連絡先のメールアドレス列を使う。
     */
    const accountEmailOf = (accountHeader: string, fallbackHeader: string, linked: boolean): string | null => {
      if (rec.filled(accountHeader)) {
        const parsed = parseEmail(rec.raw(accountHeader)!);
        if (isError(parsed)) {
          errors.push(`「${accountHeader}」${parsed.error}`);
          return null;
        }
        return parsed.value;
      }
      if (linked || !rec.filled(fallbackHeader)) return null;
      const parsed = parseEmail(rec.raw(fallbackHeader)!);
      return isError(parsed) ? null : parsed.value; // 形式エラーは連絡先の欄で表示済み
    };
    const wantStudent = accountEmailOf(H.account, H.email, !!existing?.user_id);
    const wantParent = accountEmailOf(H.parentAccount, H.parentEmail, !!existing?.parent_user_id);

    if (accountMode === "keep") {
      if (rec.filled(H.account) && wantStudent !== currentStudentEmail) {
        warnings.push("「本人ログインアカウント」は取り込み設定が「変更しない」のため反映されません");
      }
      if (rec.filled(H.parentAccount) && wantParent !== currentParentEmail) {
        warnings.push("「保護者ログインアカウント」は取り込み設定が「変更しない」のため反映されません");
      } else if (rec.filled(H.parentEmail)) {
        const parsed = parseEmail(rec.raw(H.parentEmail)!);
        const before = currentContact?.parentEmail?.toLowerCase() ?? "";
        if (!isError(parsed) && parsed.value !== before) {
          warnings.push("保護者のメールアドレスはログインアカウントとして管理しています。反映するには取り込み設定で「アカウントを連携」を選んでください");
        }
      }
    } else {
      // 本人
      if (wantStudent && wantStudent !== currentStudentEmail) {
        const account = accountByEmail.get(wantStudent);
        if (existing?.user_id) {
          warnings.push(`本人アカウントは既に「${currentStudentEmail || "別のアカウント"}」と連携済みのため変更しません (変更は生徒詳細画面から)`);
        } else if (account) {
          const linked = studentByUser.get(account.id);
          const prev = claimedAccounts.get(account.id);
          if (account.role !== "student") {
            warnings.push(`「${wantStudent}」は${ROLE_LABELS[account.role]}のアカウントのため本人として連携できません (ユーザー管理でロールを「在校生」にしてください)`);
          } else if (linked && linked.id !== existing?.id) {
            warnings.push(`「${wantStudent}」は既に「${linked.name}」と連携済みのため連携しません`);
          } else if (prev) {
            warnings.push(`「${wantStudent}」は${prev}行目の生徒と連携するため、この行では連携しません`);
          } else {
            claimedAccounts.set(account.id, rec.line);
            studentAccount = { kind: "link", userId: account.id, email: wantStudent };
          }
        } else if (accountMode === "create") {
          const prev = claimedAccounts.get(wantStudent);
          if (prev) warnings.push(`「${wantStudent}」は${prev}行目の生徒のアカウントとして作成するため、この行では連携しません`);
          else {
            claimedAccounts.set(wantStudent, rec.line);
            studentAccount = { kind: "create", email: wantStudent };
          }
        } else {
          warnings.push(`「${wantStudent}」のログインアカウントは未登録のため連携しません (作成する場合は取り込み設定で「アカウントを作成」を選んでください)`);
        }
      }
      // 保護者
      if (wantParent && wantParent !== currentParentEmail) {
        const account = accountByEmail.get(wantParent);
        if (wantStudent && wantParent === wantStudent) {
          warnings.push("本人と保護者のメールアドレスが同じため、保護者アカウントは連携しません");
        } else if (account) {
          if (account.role !== "parent") {
            warnings.push(`「${wantParent}」は${ROLE_LABELS[account.role]}のアカウントのため保護者として連携できません`);
          } else {
            parentAccount = { kind: "link", userId: account.id, email: wantParent };
          }
        } else if (accountMode === "create") {
          parentAccount = { kind: "create", email: wantParent };
        } else {
          warnings.push(`保護者「${wantParent}」のログインアカウントは未登録のため連携しません (作成する場合は取り込み設定で「アカウントを作成」を選んでください)`);
        }
      }
      if (studentAccount.kind !== "none") {
        changes.push({
          field: H.account,
          before: existing ? currentStudentEmail || "(未連携)" : "",
          after: `${studentAccount.email}${studentAccount.kind === "create" ? " (新規作成)" : ""}`,
        });
      }
      if (parentAccount.kind !== "none") {
        changes.push({
          field: H.parentAccount,
          before: existing ? currentParentEmail || "(未連携)" : "",
          after: `${parentAccount.email}${parentAccount.kind === "create" ? " (新規作成)" : ""}`,
        });
      }
    }

    const target = existing;
    const label = `${(patch.student_number as string | undefined) ?? existing?.student_number ?? ""} ${studentLabel}`.trim();
    const sAccount = studentAccount;
    const pAccount = parentAccount;
    const nameForAccounts = (patch.name as string | undefined) ?? existing?.name ?? name;
    const kanaForLead = (patch.kana as string | undefined) ?? existing?.kana ?? null;

    out.push(
      finalizeRow(
        {
          line: rec.line,
          label: label || "(氏名なし)",
          changes,
          errors,
          warnings,
          run: async (actx) => {
            const { db } = actx;
            const studentPatch: Record<string, unknown> = { ...patch };

            if (sAccount.kind === "link") studentPatch.user_id = sAccount.userId;
            if (sAccount.kind === "create") {
              studentPatch.user_id = await ensureAccount(actx, sAccount.email, "student", nameForAccounts);
            }
            if (pAccount.kind === "link") studentPatch.parent_user_id = pAccount.userId;
            if (pAccount.kind === "create") {
              studentPatch.parent_user_id = await ensureAccount(actx, pAccount.email, "parent", `${nameForAccounts} 保護者`);
            }

            let createdLeadId: string | null = null;
            if (Object.keys(leadPatch).length > 0) {
              if (target?.lead?.id) {
                const { error } = await db
                  .from("leads")
                  .update({ ...leadPatch, updated_at: new Date().toISOString() })
                  .eq("id", target.lead.id);
                if (error) throw new Error(`連絡先の更新に失敗しました: ${dbErrorMessage(error)}`);
              } else {
                const c = courseChar(undefined, (studentPatch.class_name as string | undefined) ?? target?.class_name) ?? course;
                const { data, error } = await db
                  .from("leads")
                  .insert({
                    name: nameForAccounts,
                    kana: kanaForLead,
                    status: "enrolled",
                    desired_course: c ? COURSE_LABELS[c] : null,
                    remarks: "生徒CSVの取り込みで作成 (在校生の連絡先)",
                    ...leadPatch,
                  })
                  .select("id")
                  .single();
                if (error || !data) throw new Error(`連絡先の登録に失敗しました: ${dbErrorMessage(error)}`);
                createdLeadId = (data as { id: string }).id;
                studentPatch.lead_id = createdLeadId;
              }
            }

            const { error } = target
              ? Object.keys(studentPatch).length > 0
                ? await db.from("students").update(studentPatch).eq("id", target.id)
                : { error: null }
              : await db.from("students").insert({ status: "enrolled", ...studentPatch });
            if (error) {
              if (createdLeadId) await db.from("leads").delete().eq("id", createdLeadId);
              throw new Error(dbErrorMessage(error));
            }
          },
        },
        isNew
      )
    );
  }
  return out;
}

export const studentsDataset: Dataset = {
  key: "students",
  label: "生徒",
  description: "在校生の基本情報・連絡先・担当馬・ログインアカウント",
  fileLabel: "生徒一覧",
  fileAscii: "students",
  columns: COLUMNS,
  listHref: "/admin/students",
  accounts: true,
  importNotes: [
    "照合の順番: ID → 学籍番号 → メールアドレス → 氏名+入学年度。どれにも一致しない行は新規登録になります。",
    "これまでお使いの「生徒情報」のExcel (氏名・区分・入学年度・月・メールアドレス…の列) も、CSV形式で保存すればそのまま取り込めます。学籍番号が空欄の新しい生徒には自動で採番します。",
    "郵便番号・住所・電話番号は先頭の0が消えていても補正して取り込みます。",
    "ログインアカウントの連携は、取り込み設定で選んだ方法で行います。CSVで連携を解除することはありません。",
  ],
  revalidate: ["/admin/students", "/admin/users", "/admin/leads", "/admin/horses"],
  exportTable,
  plan,
};
