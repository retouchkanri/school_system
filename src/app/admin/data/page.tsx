import Link from "next/link";
import { Download, FileDown } from "lucide-react";
import { requireRole } from "@/lib/auth";
import { DATASETS, datasetMeta } from "@/lib/data-io";
import type { DatasetMeta } from "@/lib/data-io/meta";
import { PageHeader, Card, Badge, btnSmall, inputCls } from "@/components/ui";
import ImportPanel from "./import-panel";

// 取り込み (server action) はこのページから実行されるため、実行時間の上限をここで延ばす
export const maxDuration = 60;

function DownloadCard({ meta }: { meta: DatasetMeta }) {
  const href = `/admin/data/export/${meta.key}`;
  return (
    <div className="flex flex-col gap-3 rounded-lg border border-gray-200 bg-white p-4">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <h4 className="text-sm font-bold text-gray-900">{meta.label}</h4>
          {meta.importable ? <Badge tone="green">取り込み可</Badge> : <Badge>出力のみ</Badge>}
        </div>
        <p className="mt-1 text-xs leading-relaxed text-gray-500">{meta.description}</p>
      </div>

      {meta.period ? (
        // 期間指定つきのダウンロード (GET フォームでそのままファイルが落ちる)
        <form method="GET" action={href} className="mt-auto flex flex-wrap items-end gap-2">
          <div>
            <label className="mb-0.5 block text-[11px] font-semibold text-gray-500">{meta.period} (から)</label>
            <input type="date" name="from" className={`${inputCls} !py-1 text-xs`} />
          </div>
          <div>
            <label className="mb-0.5 block text-[11px] font-semibold text-gray-500">(まで)</label>
            <input type="date" name="to" className={`${inputCls} !py-1 text-xs`} />
          </div>
          <button type="submit" className={btnSmall}>
            <Download className="h-3.5 w-3.5" aria-hidden />
            ダウンロード
          </button>
        </form>
      ) : (
        <div className="mt-auto flex flex-wrap gap-2">
          <a href={href} className={btnSmall}>
            <Download className="h-3.5 w-3.5" aria-hidden />
            ダウンロード
          </a>
          {meta.importable && (
            <a href={`${href}?template=1`} className={btnSmall}>
              <FileDown className="h-3.5 w-3.5" aria-hidden />
              空のテンプレート
            </a>
          )}
          <Link href={meta.listHref} className="self-center text-xs text-brand-700 hover:underline">
            一覧を見る
          </Link>
        </div>
      )}
      {meta.period && <p className="-mt-1 text-[11px] text-gray-400">期間を空欄にすると全件をダウンロードします</p>}
    </div>
  );
}

export default async function DataIoPage({ searchParams }: { searchParams: Promise<{ dataset?: string }> }) {
  await requireRole("admin");
  const sp = await searchParams;
  const metas = DATASETS.map(datasetMeta);
  const importable = metas.filter((m) => m.importable);
  const initial = importable.find((m) => m.key === sp.dataset)?.key ?? importable[0].key;

  return (
    <div>
      <PageHeader
        title="CSVデータ入出力"
        description="生徒・馬・資料請求者・出願者などのデータを、CSVでダウンロードしたり、CSVから一括で登録・更新したりできます"
      />

      <Card title="CSVダウンロード" className="mb-6">
        <p className="mb-4 text-xs leading-relaxed text-gray-500">
          ダウンロードしたファイルは Excel でそのまま開けます (文字化けしません)。
          個人情報を含むため、保存場所やメール添付での送付にはご注意ください。
        </p>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {metas.map((m) => (
            <DownloadCard key={m.key} meta={m} />
          ))}
        </div>
      </Card>

      <div id="import" className="scroll-mt-20">
        <Card title="CSV取り込み (一括登録・更新)">
          <ImportPanel datasets={importable} initialDataset={initial} />
        </Card>
      </div>
    </div>
  );
}
