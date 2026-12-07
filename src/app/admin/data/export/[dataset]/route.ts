import { requireRole } from "@/lib/auth";
import { adminDb } from "@/lib/supabase/admin";
import { toDateInput } from "@/lib/format";
import { csvResponse, toCsv } from "@/lib/csv";
import { getDataset } from "@/lib/data-io";
import { validPeriod } from "@/lib/data-io/engine";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * CSV ダウンロード (管理者専用)。
 *   /admin/data/export/students            … 全件
 *   /admin/data/export/students?template=1 … 見出し行だけ (取り込み用のひな形)
 *   /admin/data/export/riding_reports?from=2026-04-01&to=2026-04-30 … 期間指定
 */
export async function GET(req: Request, { params }: { params: Promise<{ dataset: string }> }) {
  await requireRole("admin");
  const { dataset: key } = await params;
  const dataset = getDataset(key);
  if (!dataset) return new Response("Not found", { status: 404 });

  const sp = new URL(req.url).searchParams;
  const today = toDateInput();

  if (sp.get("template") === "1") {
    const headers = dataset.columns.filter((c) => c.importable).map((c) => c.header);
    return csvResponse(toCsv(headers, []), `${dataset.fileLabel}_取り込み用テンプレート.csv`, `${dataset.fileAscii}-template.csv`);
  }

  const period = validPeriod({ from: sp.get("from") ?? undefined, to: sp.get("to") ?? undefined });
  try {
    const { headers, rows } = await dataset.exportTable(adminDb(), period);
    const range = period.from || period.to ? `_${period.from ?? ""}〜${period.to ?? ""}` : "";
    return csvResponse(
      toCsv(headers, rows),
      `${dataset.fileLabel}${range}_${today}.csv`,
      `${dataset.fileAscii}-${today}.csv`
    );
  } catch (e) {
    console.error(`[csv export] ${key}`, e);
    return new Response("CSVの作成に失敗しました。時間をおいて再度お試しください。", {
      status: 500,
      headers: { "Content-Type": "text/plain; charset=utf-8" },
    });
  }
}
