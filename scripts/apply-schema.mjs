/**
 * supabase/schema.sql を新しい Supabase に適用する。
 *
 * 方法 A (推奨・Dashboard):
 *   SQL Editor に schema.sql を貼り付けて Run
 *
 * 方法 B (このスクリプト):
 *   .env.local に DATABASE_URL または SUPABASE_DB_PASSWORD を入れてから:
 *     node scripts/apply-schema.mjs
 *
 * DATABASE_URL 例:
 *   postgresql://postgres.[PROJECT_REF]:[PASSWORD]@aws-0-ap-northeast-1.pooler.supabase.com:6543/postgres
 *   postgresql://postgres:[PASSWORD]@db.[PROJECT_REF].supabase.co:5432/postgres
 */
import { readFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";
import pg from "pg";

dotenv.config({ path: ".env.local" });

const __dirname = dirname(fileURLToPath(import.meta.url));
const schemaPath = resolve(__dirname, "../supabase/schema.sql");

function buildConnectionString() {
  if (process.env.DATABASE_URL) return process.env.DATABASE_URL;

  const password = process.env.SUPABASE_DB_PASSWORD;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!password || !url) return null;

  const ref = new URL(url).hostname.split(".")[0];
  // Session mode pooler (DDL 向き)。リージョン不明時は直結ホストを使う。
  return `postgresql://postgres:${encodeURIComponent(password)}@db.${ref}.supabase.co:5432/postgres`;
}

async function main() {
  const connectionString = buildConnectionString();
  if (!connectionString) {
    console.error("✗ DATABASE_URL または SUPABASE_DB_PASSWORD が .env.local にありません。");
    console.error("  Dashboard → Project Settings → Database の接続文字列 / DB password を設定してください。");
    console.error("  もしくは SQL Editor で supabase/schema.sql を実行してください。");
    process.exit(1);
  }

  const sql = readFileSync(schemaPath, "utf8");
  const client = new pg.Client({
    connectionString,
    ssl: { rejectUnauthorized: false },
  });

  console.log("→ Connecting…");
  await client.connect();
  try {
    console.log(`→ Applying ${schemaPath} (${sql.length.toLocaleString()} chars)…`);
    await client.query(sql);
    console.log("✓ schema.sql を適用しました");
  } finally {
    await client.end();
  }
}

main().catch((err) => {
  console.error("✗ 適用に失敗:", err.message);
  process.exit(1);
});
