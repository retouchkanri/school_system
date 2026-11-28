/**
 * テスト用の在校生・保護者アカウントを「テスト用の生徒情報」に連携する。
 *
 * student1@example.com / student2@example.com / parent1@example.com は、
 * 生徒情報 (students) と連携していないと各メニューで「生徒情報が登録されていません」と表示される。
 * 実在の生徒にテスト用アカウントを連携すると個人情報が見えてしまうため、
 * 学籍番号 TEST-xxx のテスト用生徒レコードを作成 (既にあれば再連携) して紐付ける。
 *
 * 何度実行しても同じ状態になる (冪等)。テスト終了後は管理画面の
 * 「生徒一覧 → 生徒詳細 → 生徒情報の削除」でテスト用生徒を削除できる。
 *
 * 使い方:  node scripts/link-test-accounts.mjs
 *          (npm run setup でも、既存データがある場合に自動で実行される)
 */
import { createClient } from "@supabase/supabase-js";
import dotenv from "dotenv";
import { pathToFileURL } from "url";

/** テスト用生徒レコード。学籍番号 TEST- で始まるものは CSV 照合の削除対象から除外される */
export const TEST_STUDENTS = [
  {
    student_number: "TEST-001",
    name: "鈴木 陸(テスト)",
    kana: "スズキ リク",
    studentEmail: "student1@example.com",
    parentEmail: "parent1@example.com",
  },
  {
    student_number: "TEST-002",
    name: "高橋 結衣(テスト)",
    kana: "タカハシ ユイ",
    studentEmail: "student2@example.com",
    parentEmail: null,
  },
];

const TEST_CLASS_NAME = "テスト用";

function todayJst() {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Tokyo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const get = (t) => parts.find((p) => p.type === t)?.value;
  return `${get("year")}-${get("month")}-${get("day")}`;
}

async function profileIdByEmail(db, email) {
  if (!email) return null;
  const { data, error } = await db.from("profiles").select("id, role").ilike("email", email).limit(1);
  if (error) throw new Error(`profiles の取得に失敗 (${email}): ${error.message}`);
  return data?.[0]?.id ?? null;
}

/**
 * テスト用アカウントをテスト用生徒に連携する。
 * 既に何らかの生徒と連携済みのアカウント (npm run setup -- --force のサンプル生徒など) はそのままにする。
 * @returns {Promise<string[]>} 実行内容のログ
 */
export async function ensureTestStudents(db) {
  const log = [];
  for (const t of TEST_STUDENTS) {
    const studentUserId = await profileIdByEmail(db, t.studentEmail);
    if (!studentUserId) {
      log.push(`- ${t.studentEmail} が存在しないためスキップ (先に npm run setup を実行してください)`);
      continue;
    }
    const parentUserId = await profileIdByEmail(db, t.parentEmail);

    // 既にテスト用以外の生徒に連携済みなら何もしない (サンプルデータ投入済みの開発環境など)
    const { data: linked, error: linkedErr } = await db
      .from("students")
      .select("id, student_number")
      .eq("user_id", studentUserId)
      .neq("student_number", t.student_number)
      .limit(1);
    if (linkedErr) throw new Error(`students の取得に失敗: ${linkedErr.message}`);
    if (linked && linked.length > 0) {
      log.push(`- ${t.studentEmail} は既に ${linked[0].student_number} と連携済みのためスキップ`);
      continue;
    }

    const { data: existing, error: exErr } = await db
      .from("students")
      .select("id")
      .eq("student_number", t.student_number)
      .maybeSingle();
    if (exErr) throw new Error(`students の取得に失敗: ${exErr.message}`);

    if (existing) {
      const { error } = await db
        .from("students")
        .update({ user_id: studentUserId, parent_user_id: parentUserId, status: "enrolled" })
        .eq("id", existing.id);
      if (error) throw new Error(`${t.student_number} の更新に失敗: ${error.message}`);
      log.push(`✓ ${t.student_number} ${t.name} を ${t.studentEmail}${t.parentEmail ? ` / ${t.parentEmail}` : ""} に再連携`);
    } else {
      const { error } = await db.from("students").insert({
        student_number: t.student_number,
        name: t.name,
        kana: t.kana,
        class_name: TEST_CLASS_NAME,
        enrollment_date: todayJst(),
        status: "enrolled",
        user_id: studentUserId,
        parent_user_id: parentUserId,
      });
      if (error) throw new Error(`${t.student_number} の作成に失敗: ${error.message}`);
      log.push(`✓ ${t.student_number} ${t.name} を作成し ${t.studentEmail}${t.parentEmail ? ` / ${t.parentEmail}` : ""} に連携`);
    }
  }
  return log;
}

async function main() {
  dotenv.config({ path: ".env.local" });
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) {
    console.error("✗ .env.local に NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY が必要です");
    process.exit(1);
  }
  const db = createClient(url, serviceKey, { auth: { autoRefreshToken: false, persistSession: false } });
  const log = await ensureTestStudents(db);
  for (const line of log) console.log(line);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((e) => {
    console.error("✗", e.message);
    process.exit(1);
  });
}
