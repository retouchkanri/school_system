import Link from "next/link";
import { Download, Upload } from "lucide-react";
import { btnSmall } from "@/components/ui";

/** 一覧画面の右上に置く「CSVダウンロード / CSV取り込み」ボタン */
export default function CsvButtons({ dataset, importable = true }: { dataset: string; importable?: boolean }) {
  return (
    <div className="flex flex-wrap gap-2">
      <a href={`/admin/data/export/${dataset}`} className={btnSmall}>
        <Download className="h-3.5 w-3.5" aria-hidden />
        CSVダウンロード
      </a>
      {importable && (
        <Link href={`/admin/data?dataset=${dataset}#import`} className={btnSmall}>
          <Upload className="h-3.5 w-3.5" aria-hidden />
          CSV取り込み
        </Link>
      )}
    </div>
  );
}
