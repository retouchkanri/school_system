/**
 * データベース + ストレージのバックアップ (VPS 上で毎日自動実行: タスク SchoolSystem-Backup)
 *
 * 取得するもの:
 *   - public スキーマの全テーブル (生徒・馬・リード・出欠・騎乗報告・学費 など)
 *   - auth.users / auth.identities (ログインアカウント。パスワードはハッシュのまま保存)
 *   - Supabase Storage の全バケットの全ファイル (写真・提出書類など)
 *   全テーブルは 1 つの読み取り専用トランザクション (REPEATABLE READ) で取得するため、
 *   テーブル間で整合した時点のスナップショットになる。
 *
 * 出力:  <BACKUP_DIR>/<YYYYMMDD-HHmmss>/
 *          manifest.json             取得日時・テーブルごとの行数・ファイル数
 *          db/<schema>.<table>.ndjson.gz   1行=1レコード(JSON)
 *          storage/<bucket>/<path>   ストレージの実ファイル
 *        BACKUP_KEEP_DAYS (既定 30) 日より古いバックアップは自動削除。
 *
 * 必要な .env.local:
 *   DATABASE_URL  Supabase の Session pooler 接続文字列 (ポート 5432)
 *                 例: postgresql://postgres.<ref>:<DBパスワード>@aws-1-ap-south-1.pooler.supabase.com:5432/postgres
 *   NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY  (ストレージ取得用)
 *   BACKUP_DIR (任意, 既定 <プロジェクト>/backups)  BACKUP_KEEP_DAYS (任意, 既定 30)
 *
 * 使い方:  node scripts/backup-db.mjs
 * 復元:    node scripts/restore-db.mjs <バックアップフォルダ>   (詳細は restore-db.mjs 冒頭)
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

const DATABASE_URL = process.env.DATABASE_URL;
const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const BACKUP_DIR = path.resolve(process.env.BACKUP_DIR || path.join(ROOT, "backups"));
const KEEP_DAYS = Number(process.env.BACKUP_KEEP_DAYS || 30);
/** public 以外で保存するテーブル (ログインアカウント) */
const EXTRA_TABLES = [
  ["auth", "users"],
  ["auth", "identities"],
];

function log(msg) {
  console.log(`[${new Date().toISOString()}] ${msg}`);
}

function stamp(d = new Date()) {
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
}

async function writeGzLines(file, lines) {
  await new Promise((resolve, reject) => {
    const gz = zlib.createGzip();
    const out = fs.createWriteStream(file);
    gz.pipe(out);
    out.on("finish", resolve);
    out.on("error", reject);
    gz.on("error", reject);
    for (const l of lines) gz.write(l + "\n");
    gz.end();
  });
}

async function backupDatabase(dir) {
  const client = new pg.Client({ connectionString: DATABASE_URL, ssl: { rejectUnauthorized: false } });
  await client.connect();
  const tables = {};
  try {
    await client.query("begin isolation level repeatable read read only");
    const { rows: list } = await client.query(
      `select table_schema, table_name from information_schema.tables
        where table_schema = 'public' and table_type = 'BASE TABLE' order by table_name`,
    );
    const all = [...list.map((r) => [r.table_schema, r.table_name]), ...EXTRA_TABLES];
    fs.mkdirSync(path.join(dir, "db"), { recursive: true });
    for (const [schema, table] of all) {
      const ident = `${client.escapeIdentifier(schema)}.${client.escapeIdentifier(table)}`;
      const { rows } = await client.query(`select row_to_json(t)::text as j from ${ident} t`);
      await writeGzLines(path.join(dir, "db", `${schema}.${table}.ndjson.gz`), rows.map((r) => r.j));
      tables[`${schema}.${table}`] = rows.length;
    }
    const { rows: v } = await client.query("show server_version");
    await client.query("commit");
    return { tables, serverVersion: v[0].server_version };
  } finally {
    await client.end();
  }
}

async function listAllObjects(storage, bucket, prefix = "") {
  const files = [];
  for (let offset = 0; ; offset += 1000) {
    const { data, error } = await storage.from(bucket).list(prefix, { limit: 1000, offset, sortBy: { column: "name", order: "asc" } });
    if (error) throw new Error(`storage list ${bucket}/${prefix}: ${error.message}`);
    for (const item of data ?? []) {
      const full = prefix ? `${prefix}/${item.name}` : item.name;
      if (item.id === null) files.push(...(await listAllObjects(storage, bucket, full))); // フォルダ
      else files.push(full);
    }
    if ((data?.length ?? 0) < 1000) break;
  }
  return files;
}

async function backupStorage(dir) {
  const sb = createClient(SUPABASE_URL, SERVICE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: buckets, error } = await sb.storage.listBuckets();
  if (error) throw new Error(`listBuckets: ${error.message}`);
  const result = {};
  for (const b of buckets ?? []) {
    const files = await listAllObjects(sb.storage, b.name);
    let bytes = 0;
    for (const f of files) {
      const { data, error: dErr } = await sb.storage.from(b.name).download(f);
      if (dErr) throw new Error(`download ${b.name}/${f}: ${dErr.message}`);
      const buf = Buffer.from(await data.arrayBuffer());
      const dest = path.join(dir, "storage", b.name, ...f.split("/"));
      fs.mkdirSync(path.dirname(dest), { recursive: true });
      fs.writeFileSync(dest, buf);
      bytes += buf.length;
    }
    result[b.name] = { files: files.length, bytes, public: b.public };
  }
  return result;
}

function pruneOld() {
  const cutoff = Date.now() - KEEP_DAYS * 86400_000;
  let removed = 0;
  for (const name of fs.readdirSync(BACKUP_DIR)) {
    if (!/^\d{8}-\d{6}$/.test(name)) continue;
    const full = path.join(BACKUP_DIR, name);
    // 完了済み (manifest あり) のバックアップだけを日数で削除。失敗した途中のフォルダは 1 日後に削除。
    const done = fs.existsSync(path.join(full, "manifest.json"));
    const age = fs.statSync(full).mtimeMs;
    if ((done && age < cutoff) || (!done && age < Date.now() - 86400_000)) {
      fs.rmSync(full, { recursive: true, force: true });
      removed++;
    }
  }
  return removed;
}

async function main() {
  if (!DATABASE_URL) throw new Error(".env.local に DATABASE_URL がありません (Session pooler の接続文字列)");
  if (!SUPABASE_URL || !SERVICE_KEY) throw new Error(".env.local に NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY がありません");
  const started = new Date();
  const dir = path.join(BACKUP_DIR, stamp(started));
  fs.mkdirSync(dir, { recursive: true });
  log(`バックアップ開始 → ${dir}`);

  const db = await backupDatabase(dir);
  const totalRows = Object.values(db.tables).reduce((a, b) => a + b, 0);
  log(`DB: ${Object.keys(db.tables).length} テーブル / ${totalRows} 行`);

  const storage = await backupStorage(dir);
  const totalFiles = Object.values(storage).reduce((a, b) => a + b.files, 0);
  log(`Storage: ${Object.keys(storage).length} バケット / ${totalFiles} ファイル`);

  // manifest は最後に書く (manifest がある = 完了したバックアップ)
  fs.writeFileSync(
    path.join(dir, "manifest.json"),
    JSON.stringify(
      {
        createdAt: started.toISOString(),
        finishedAt: new Date().toISOString(),
        supabaseUrl: SUPABASE_URL,
        serverVersion: db.serverVersion,
        tables: db.tables,
        storage,
      },
      null,
      2,
    ),
  );
  const removed = pruneOld();
  log(`完了 (${((Date.now() - started) / 1000).toFixed(1)} 秒)。${KEEP_DAYS} 日より古いバックアップを ${removed} 件削除`);
}

main().catch((e) => {
  log(`✗ バックアップ失敗: ${e.message || e}`);
  process.exit(1);
});
