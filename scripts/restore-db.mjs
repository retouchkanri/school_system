/**
 * scripts/backup-db.mjs で取得したバックアップから復元する。
 *
 * 使い方:
 *   node scripts/restore-db.mjs <バックアップフォルダ> --dry-run   全工程を実行して最後にロールバック (データは変わらない。動作確認用)
 *   node scripts/restore-db.mjs <バックアップフォルダ> --yes       本番復元
 *   オプション --no-storage  ストレージ(写真・書類)の復元を省略
 *
 * 例: node scripts/restore-db.mjs backups/20261210-030000 --dry-run
 *
 * 動作:
 *   1. 1つのトランザクション内で
 *      - auth.users / auth.identities を投入 (同じIDが既にあれば既存を残す)
 *      - public スキーマの全テーブルを空にして (TRUNCATE)、バックアップの行を外部キー順に投入
 *      - 連番(シーケンス)を最大値に合わせる
 *      - 行数がバックアップの manifest と一致するか確認 → 一致しなければロールバック
 *   2. コミット後、ストレージのファイルを upsert で戻す
 *   どこかで失敗した場合 DB は一切変更されない (トランザクションがロールバックされる)。
 *
 * 新しい Supabase プロジェクトへ復元する場合は、先に supabase/schema.sql を適用し、
 * .env.local (DATABASE_URL / NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY) を新プロジェクトに向けてから実行する。
 */
import { createClient } from "@supabase/supabase-js";
import dotenv from "dotenv";
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { fileURLToPath } from "node:url";
import pg from "pg";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
dotenv.config({ path: path.join(ROOT, ".env.local"), quiet: true });

const args = process.argv.slice(2);
const DRY = args.includes("--dry-run");
const YES = args.includes("--yes");
const NO_STORAGE = args.includes("--no-storage");
const dirArg = args.find((a) => !a.startsWith("--"));
const CHUNK = 500;

function log(msg) {
  console.log(`[${new Date().toISOString()}] ${msg}`);
}

function readRows(file) {
  const text = zlib.gunzipSync(fs.readFileSync(file)).toString("utf8");
  return text.split("\n").filter(Boolean).map((l) => JSON.parse(l));
}

/** 生成列を除いた、投入可能な列 */
async function insertableColumns(client, schema, table) {
  const { rows } = await client.query(
    `select column_name from information_schema.columns
      where table_schema = $1 and table_name = $2 and is_generated = 'NEVER'
      order by ordinal_position`,
    [schema, table],
  );
  return rows.map((r) => r.column_name);
}

async function insertRows(client, schema, table, rows, onConflictNothing) {
  if (!rows.length) return 0;
  const cols = await insertableColumns(client, schema, table);
  const ident = `${client.escapeIdentifier(schema)}.${client.escapeIdentifier(table)}`;
  const colList = cols.map((c) => client.escapeIdentifier(c)).join(", ");
  let inserted = 0;
  for (let i = 0; i < rows.length; i += CHUNK) {
    const chunk = rows.slice(i, i + CHUNK);
    const res = await client.query(
      `insert into ${ident} (${colList}) overriding system value
         select ${colList} from json_populate_recordset(null::${ident}, $1::json)
       ${onConflictNothing ? "on conflict do nothing" : ""}`,
      [JSON.stringify(chunk)],
    );
    inserted += res.rowCount;
  }
  return inserted;
}

/** 外部キーの依存順 (親テーブルが先) に並べる */
async function fkOrder(client, tables) {
  const { rows } = await client.query(
    `select c.conrelid::regclass::text as child, c.confrelid::regclass::text as parent
       from pg_constraint c
       join pg_namespace n on n.oid = (select relnamespace from pg_class where oid = c.conrelid)
      where c.contype = 'f' and n.nspname = 'public'`,
  );
  const norm = (t) => t.replace(/^public\./, "").replace(/"/g, "");
  const deps = new Map(tables.map((t) => [t, new Set()]));
  const selfRef = new Set();
  for (const r of rows) {
    const child = norm(r.child);
    const parent = norm(r.parent);
    if (!deps.has(child) || !deps.has(parent)) continue;
    if (child === parent) selfRef.add(child);
    else deps.get(child).add(parent);
  }
  const order = [];
  const done = new Set();
  while (order.length < tables.length) {
    const ready = tables.filter((t) => !done.has(t) && [...deps.get(t)].every((p) => done.has(p)));
    if (!ready.length) throw new Error(`外部キーが循環しています: ${tables.filter((t) => !done.has(t)).join(", ")}`);
    for (const t of ready) {
      order.push(t);
      done.add(t);
    }
  }
  return { order, selfRef };
}

/** 自己参照テーブルは親行が先になるよう並べ替える (id / parent 列を推定) */
async function sortSelfRef(client, table, rows) {
  const { rows: fk } = await client.query(
    `select a.attname as col from pg_constraint c
       join pg_attribute a on a.attrelid = c.conrelid and a.attnum = any(c.conkey)
      where c.contype = 'f' and c.conrelid = $1::regclass and c.confrelid = $1::regclass`,
    [`public.${table}`],
  );
  if (!fk.length) return rows;
  const col = fk[0].col;
  const placed = new Set();
  const out = [];
  let rest = rows;
  while (rest.length) {
    const next = rest.filter((r) => r[col] == null || placed.has(r[col]) || !rows.some((x) => x.id === r[col]));
    if (!next.length) return [...out, ...rest];
    for (const r of next) {
      out.push(r);
      placed.add(r.id);
    }
    rest = rest.filter((r) => !next.includes(r));
  }
  return out;
}

async function restoreDatabase(dir, manifest) {
  const client = new pg.Client({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false } });
  await client.connect();
  try {
    await client.query("begin");
    await client.query("set local statement_timeout = 0");

    // 1) ログインアカウント
    for (const t of ["auth.users", "auth.identities"]) {
      const file = path.join(dir, "db", `${t}.ndjson.gz`);
      if (!fs.existsSync(file)) continue;
      const [schema, table] = t.split(".");
      const rows = readRows(file);
      const n = await insertRows(client, schema, table, rows, true);
      log(`${t}: ${rows.length} 行中 ${n} 行を追加 (残りは既に存在)`);
    }

    // 2) public テーブル
    const { rows: live } = await client.query(
      `select table_name from information_schema.tables where table_schema = 'public' and table_type = 'BASE TABLE'`,
    );
    const liveTables = live.map((r) => r.table_name);
    const backupTables = Object.keys(manifest.tables).filter((k) => k.startsWith("public.")).map((k) => k.slice(7));
    const missing = backupTables.filter((t) => !liveTables.includes(t));
    if (missing.length) throw new Error(`DB に存在しないテーブルがあります (先に schema.sql を適用): ${missing.join(", ")}`);
    const notInBackup = liveTables.filter((t) => !backupTables.includes(t));
    if (notInBackup.length) log(`注意: バックアップに無いテーブルは空になります: ${notInBackup.join(", ")}`);

    await client.query(`truncate ${liveTables.map((t) => `public.${client.escapeIdentifier(t)}`).join(", ")} restart identity cascade`);
    log(`public の ${liveTables.length} テーブルを空にしました`);

    const { order, selfRef } = await fkOrder(client, backupTables);
    for (const t of order) {
      let rows = readRows(path.join(dir, "db", `public.${t}.ndjson.gz`));
      if (selfRef.has(t)) rows = await sortSelfRef(client, t, rows);
      await insertRows(client, "public", t, rows, false);
    }

    // 3) シーケンス
    const { rows: seqs } = await client.query(
      `select c.table_name, c.column_name, pg_get_serial_sequence('public.' || quote_ident(c.table_name), c.column_name) as seq
         from information_schema.columns c
        where c.table_schema = 'public' and pg_get_serial_sequence('public.' || quote_ident(c.table_name), c.column_name) is not null`,
    );
    for (const s of seqs) {
      await client.query(
        `select setval($1, coalesce((select max(${client.escapeIdentifier(s.column_name)}) from public.${client.escapeIdentifier(s.table_name)}), 0) + 1, false)`,
        [s.seq],
      );
    }

    // 4) 件数確認
    const mismatches = [];
    for (const t of backupTables) {
      const { rows } = await client.query(`select count(*)::int n from public.${client.escapeIdentifier(t)}`);
      if (rows[0].n !== manifest.tables[`public.${t}`]) mismatches.push(`${t}: 期待 ${manifest.tables[`public.${t}`]} / 実際 ${rows[0].n}`);
    }
    if (mismatches.length) throw new Error(`行数が一致しません:\n  ${mismatches.join("\n  ")}`);
    const total = backupTables.reduce((a, t) => a + manifest.tables[`public.${t}`], 0);
    log(`public: ${backupTables.length} テーブル / ${total} 行を投入し、件数が manifest と一致`);

    if (DRY) {
      await client.query("rollback");
      log("--dry-run のためロールバックしました (データは変更されていません)");
    } else {
      await client.query("commit");
      log("コミットしました");
    }
  } catch (e) {
    await client.query("rollback").catch(() => {});
    throw e;
  } finally {
    await client.end();
  }
}

async function restoreStorage(dir, manifest) {
  const root = path.join(dir, "storage");
  const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: existing } = await sb.storage.listBuckets();
  const names = new Set((existing ?? []).map((b) => b.name));
  for (const [bucket, info] of Object.entries(manifest.storage ?? {})) {
    if (!names.has(bucket)) {
      const { error } = await sb.storage.createBucket(bucket, { public: !!info.public });
      if (error) throw new Error(`createBucket ${bucket}: ${error.message}`);
    }
    const base = path.join(root, bucket);
    if (!fs.existsSync(base)) continue;
    const files = fs.readdirSync(base, { recursive: true, withFileTypes: true }).filter((d) => d.isFile());
    for (const f of files) {
      const full = path.join(f.parentPath ?? f.path, f.name);
      const key = path.relative(base, full).split(path.sep).join("/");
      const { error } = await sb.storage.from(bucket).upload(key, fs.readFileSync(full), { upsert: true });
      if (error) throw new Error(`upload ${bucket}/${key}: ${error.message}`);
    }
    log(`storage ${bucket}: ${files.length} ファイルを復元`);
  }
}

async function main() {
  if (!dirArg) throw new Error("バックアップフォルダを指定してください (例: backups/20261210-030000)");
  if (!DRY && !YES) throw new Error("本番復元は --yes を付けて実行してください (動作確認のみなら --dry-run)");
  if (!process.env.DATABASE_URL) throw new Error(".env.local に DATABASE_URL がありません");
  const dir = path.resolve(ROOT, dirArg);
  const manifestFile = path.join(dir, "manifest.json");
  if (!fs.existsSync(manifestFile)) throw new Error(`manifest.json がありません (未完了のバックアップ?): ${dir}`);
  const manifest = JSON.parse(fs.readFileSync(manifestFile, "utf8"));
  log(`復元元: ${dir} (取得 ${manifest.createdAt})${DRY ? " [dry-run]" : ""}`);
  if (manifest.supabaseUrl !== process.env.NEXT_PUBLIC_SUPABASE_URL) {
    log(`注意: 取得元 ${manifest.supabaseUrl} と復元先 ${process.env.NEXT_PUBLIC_SUPABASE_URL} が異なります`);
  }
  await restoreDatabase(dir, manifest);
  if (!DRY && !NO_STORAGE) await restoreStorage(dir, manifest);
  log("完了");
}

main().catch((e) => {
  log(`✗ 復元失敗: ${e.message || e}`);
  process.exit(1);
});
