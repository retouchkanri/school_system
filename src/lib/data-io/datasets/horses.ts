import type { SupabaseClient } from "@supabase/supabase-js";
import type { Horse } from "@/lib/types";
import { fmtDateTime } from "@/lib/format";
import {
  fail,
  ok,
  parseBool,
  parseCode,
  parseDate,
  parseInteger,
  parseName,
  parseText,
  type Parsed,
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
  name: "馬名",
  breed: "品種",
  sex: "性別",
  color: "毛色",
  birth: "生年月日",
  age: "年齢",
  stall: "馬房",
  owner: "所有者",
  arrived: "来場日",
  departed: "退場日",
  active: "在厩状況",
  retouch: "リタッチ馬",
  microchip: "マイクロチップ番号",
  insCompany: "保険会社",
  insExpires: "保険満了日",
  notes: "メモ",
  record: "レコード番号",
  created: "登録日時",
} as const;

const COLUMNS: ColumnDef[] = [
  { header: H.id, importable: true, hint: "システムの管理番号。更新時の照合に使います (新規登録の行は空欄)" },
  { header: H.name, aliases: ["名前", "馬の名前"], importable: true, required: true },
  { header: H.breed, importable: true },
  { header: H.sex, importable: true, hint: "牡 / 牝 / 騸 (セン)" },
  { header: H.color, importable: true },
  { header: H.birth, importable: true, hint: "日付 (例: 2015/04/01)" },
  { header: H.age, importable: true, hint: "数字" },
  { header: H.stall, importable: true },
  { header: H.owner, aliases: ["馬主", "馬主・所有者"], importable: true },
  { header: H.arrived, aliases: ["入厩日", "入厩年月日"], importable: true, hint: "日付" },
  { header: H.departed, aliases: ["退厩日", "退厩年月日"], importable: true, hint: "日付" },
  { header: H.active, aliases: ["在厩"], importable: true, hint: "在厩 / 退厩 (「在厩中(日向)」「退厩済(売却)」のような表記も可。新規で空欄なら在厩)" },
  { header: H.retouch, aliases: ["リタッチ"], importable: true, hint: "○ = リタッチ馬 (一口支援の対象)、空欄 = 対象外" },
  { header: H.microchip, aliases: ["マイクロチップ"], importable: true },
  { header: H.insCompany, importable: true },
  { header: H.insExpires, importable: true, hint: "日付" },
  { header: H.notes, importable: true, hint: "自由記入" },
  {
    header: H.record,
    importable: true,
    hint: "馬匹管理データのレコード番号。ID が空欄のとき照合に使います",
  },
  { header: H.created, hint: "出力のみ" },
];

const SEX_ALIASES: Record<string, string> = {
  牡: "牡",
  オス: "牡",
  雄: "牡",
  おす: "牡",
  牝: "牝",
  メス: "牝",
  雌: "牝",
  めす: "牝",
  騸: "騸",
  セン: "騸",
  せん: "騸",
  セン馬: "騸",
  去勢: "騸",
};

function parseSex(raw: string): Parsed<string> {
  const v = SEX_ALIASES[raw.normalize("NFKC").trim()];
  return v ? ok(v) : fail("は「牡 / 牝 / 騸」のいずれかで入力してください");
}

const parseActive = parseBool(["在厩", "在厩中"], ["退厩", "退厩済", "退厩済み"]);

/** 在厩していない状態を表す語 (馬匹管理データの「死亡馬(処分)」「賃貸中(所有)」「競走馬(所有)」など) */
const AWAY_WORDS = /退厩|死亡|売却|賃貸|競走馬|譲渡|返還|移籍|転出|処分|放牧|預託/;

/** 「在厩状況」列の値を解釈 (「在厩中(日向)」「退厩済(売却)」など馬匹管理データの表記にも対応) */
function parseActiveLoose(raw: string): Parsed<boolean> {
  const s = raw.normalize("NFKC").trim();
  if (s.includes("在厩")) return ok(true);
  if (AWAY_WORDS.test(s)) return ok(false);
  return parseActive(s);
}

function recordNumberOf(h: Pick<Horse, "notes">): string | null {
  return String(h.notes ?? "").match(/レコード番号:(\d+)/)?.[1] ?? null;
}

const FIELDS: FieldSpec<Horse>[] = [
  { header: H.name, column: "name", parse: parseName, current: (h) => h.name, required: true },
  { header: H.breed, column: "breed", parse: parseText, current: (h) => h.breed },
  { header: H.sex, column: "sex", parse: parseSex, current: (h) => h.sex },
  { header: H.color, column: "color", parse: parseText, current: (h) => h.color },
  { header: H.birth, column: "birth_date", parse: parseDate, current: (h) => h.birth_date },
  { header: H.age, column: "age", parse: parseInteger(0, 60), current: (h) => h.age },
  { header: H.stall, column: "stall", parse: parseText, current: (h) => h.stall },
  { header: H.owner, column: "owner", parse: parseName, current: (h) => h.owner },
  { header: H.arrived, column: "arrived_on", parse: parseDate, current: (h) => h.arrived_on },
  { header: H.departed, column: "departed_on", parse: parseDate, current: (h) => h.departed_on },
  {
    header: H.active,
    column: "active",
    parse: parseActiveLoose,
    current: (h) => h.active,
    show: (v) => (v ? "在厩" : "退厩"),
    required: true,
  },
  {
    header: H.retouch,
    column: "is_retouch",
    parse: parseBool(["リタッチ", "リタッチ馬"], ["対象外"]),
    current: (h) => h.is_retouch,
    show: (v) => (v ? "○" : "(対象外)"),
    blank: false,
  },
  { header: H.microchip, column: "microchip", parse: parseCode, current: (h) => h.microchip },
  { header: H.insCompany, column: "insurance_company", parse: parseText, current: (h) => h.insurance_company },
  { header: H.insExpires, column: "insurance_expires_on", parse: parseDate, current: (h) => h.insurance_expires_on },
  { header: H.notes, column: "notes", parse: parseText, current: (h) => h.notes },
];

async function loadHorses(db: SupabaseClient): Promise<Horse[]> {
  return fetchAll<Horse>((from, to) => db.from("horses").select("*").order("name").order("id").range(from, to));
}

async function exportTable(db: SupabaseClient) {
  const horses = await loadHorses(db);
  return {
    headers: COLUMNS.map((c) => c.header),
    rows: horses.map((h) => [
      h.id,
      h.name,
      h.breed,
      h.sex,
      h.color,
      h.birth_date,
      h.age,
      h.stall,
      h.owner,
      h.arrived_on,
      h.departed_on,
      h.active ? "在厩" : "退厩",
      h.is_retouch ? "○" : "",
      h.microchip,
      h.insurance_company,
      h.insurance_expires_on,
      h.notes,
      recordNumberOf(h),
      fmtDateTime(h.created_at),
    ]),
  };
}

async function plan(records: ImportRecord[], ctx: PlanContext): Promise<PlannedRow[]> {
  const horses = await loadHorses(ctx.db);
  const byId = new Map(horses.map((h) => [h.id, h]));
  const byRecord = new Map<string, Horse>();
  const byName = new Map<string, Horse[]>();
  for (const h of horses) {
    const rec = recordNumberOf(h);
    if (rec) byRecord.set(rec, h);
    const key = h.name.trim();
    byName.set(key, [...(byName.get(key) ?? []), h]);
  }

  const claimed = new Map<string, number>(); // horse id → CSV 行番号
  const newNames = new Map<string, number>(); // 新規の馬名 → CSV 行番号
  const out: PlannedRow[] = [];

  for (const rec of records) {
    const errors: string[] = [];
    const warnings: string[] = [];
    const nameParsed = rec.filled(H.name) ? parseName(rec.raw(H.name)!) : null;
    const name = nameParsed && "value" in nameParsed ? nameParsed.value : "";
    const recordNo = rec.filled(H.record) ? rec.raw(H.record)!.normalize("NFKC").trim() : "";

    // 照合: ID → レコード番号 → 馬名
    let existing: Horse | null = null;
    const id = rec.raw(H.id) ?? "";
    if (id) {
      existing = byId.get(id) ?? null;
      if (!existing) errors.push(`ID「${id}」の馬が見つかりません (新規登録の行は ID を空欄にしてください)`);
    } else if (recordNo && byRecord.has(recordNo)) {
      existing = byRecord.get(recordNo)!;
    } else if (name) {
      const same = byName.get(name) ?? [];
      if (same.length === 1) existing = same[0];
      else if (same.length > 1) errors.push(`同じ馬名「${name}」の馬が${same.length}頭登録されています。ID 列で対象を指定してください`);
    }

    if (existing) {
      const prev = claimed.get(existing.id);
      if (prev) errors.push(`${prev}行目と同じ馬を指しています`);
      else claimed.set(existing.id, rec.line);
    } else if (name && errors.length === 0) {
      const prev = newNames.get(name);
      if (prev) errors.push(`${prev}行目と同じ馬名の新規登録です`);
      else newNames.set(name, rec.line);
    }

    const isNew = !existing && errors.length === 0;
    const diff = diffFields(rec, FIELDS, existing, ctx.options.clearBlanks);
    errors.push(...diff.errors);
    if (isNew && !name) errors.push("新規登録には「馬名」が必要です");

    const patch = diff.patch;
    if (isNew && recordNo) {
      // 次回以降の取り込みでレコード番号から照合できるよう、メモに残す
      const memo = typeof patch.notes === "string" && patch.notes ? ` / ${patch.notes}` : "";
      patch.notes = `レコード番号:${recordNo}${memo}`;
    }

    const label = existing ? existing.name : name || "(馬名なし)";
    const target = existing;
    out.push(
      finalizeRow(
        {
          line: rec.line,
          label,
          changes: diff.changes,
          errors,
          warnings,
          run: async ({ db }) => {
            if (target) {
              const { error } = await db.from("horses").update(patch).eq("id", target.id);
              if (error) throw new Error(dbErrorMessage(error));
            } else {
              const { error } = await db.from("horses").insert({ active: true, is_retouch: false, ...patch });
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

export const horsesDataset: Dataset = {
  key: "horses",
  label: "馬",
  description: "馬台帳 (基本情報・在厩状況・リタッチ馬・保険など)",
  fileLabel: "馬一覧",
  fileAscii: "horses",
  columns: COLUMNS,
  listHref: "/admin/horses",
  importNotes: [
    "照合の順番: ID → レコード番号 → 馬名。どれにも一致しない行は新規登録になります。",
    "同じ馬名が複数頭いる場合は、ダウンロードしたCSVの ID 列を残したまま編集してください。",
    "馬匹管理データ (レコード番号・入厩年月日・退厩年月日・在厩状況 などの列) もそのまま取り込めます。",
  ],
  revalidate: ["/admin/horses", "/admin/retouch"],
  exportTable,
  plan,
};
