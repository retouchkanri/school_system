import { Badge } from "@/components/ui";
import { asCustomValues, formatFieldValue, type FormField } from "@/lib/form-config";

/** 一覧の「報告内容」欄にまとめて表示する標準項目 */
const DETAIL_BUILTINS = ["content", "horse_condition", "horse_mood", "incident"];

export interface RidingDetailData {
  content: string;
  horse_condition: string | null;
  horse_mood: string | null;
  incident: string | null;
  custom_fields?: Record<string, unknown> | null;
}

/**
 * 騎乗報告の内容 (騎乗内容・馬の状態・馬の様子・ヒヤリハット・追加項目) を、
 * 入力フォーム設定の並び順・項目名で表示する。
 * includeHidden=true (職員向け) なら、非表示にした項目も過去の値があれば表示する。
 */
export default function RidingReportDetails({
  fields,
  report,
  includeHidden = false,
  clamp = false,
}: {
  fields: FormField[];
  report: RidingDetailData;
  includeHidden?: boolean;
  clamp?: boolean;
}) {
  const custom = asCustomValues(report.custom_fields);
  const builtinValues: Record<string, unknown> = {
    content: report.content,
    horse_condition: report.horse_condition,
    horse_mood: report.horse_mood,
    incident: report.incident,
  };

  const rows = fields.flatMap((f) => {
    if (f.type === "heading") return [];
    if (f.hidden && !includeHidden) return [];
    if (f.builtin && !DETAIL_BUILTINS.includes(f.id)) return [];
    const raw = f.builtin ? builtinValues[f.id] : custom[f.id];
    const text = typeof raw === "string" ? raw.trim() : formatFieldValue(f, raw);
    if (!text) return [];
    return [{ f, text }];
  });

  if (rows.length === 0) return <span className="text-gray-400">—</span>;

  return (
    <div className="space-y-1.5">
      {rows.map(({ f, text }) => {
        if (f.id === "content") {
          return (
            <p key={f.id} className={`whitespace-pre-wrap text-gray-800 ${clamp ? "line-clamp-3" : ""}`} title={text}>
              {text}
            </p>
          );
        }
        if (f.id === "incident") {
          return (
            <p key={f.id} className="whitespace-pre-wrap bg-amber-50 px-2 py-1 text-xs text-amber-800" title={text}>
              <span className="font-semibold">{f.label}:</span> {text}
            </p>
          );
        }
        if (f.id === "horse_mood") {
          return (
            <p key={f.id} className="text-xs text-gray-600">
              <span className="font-semibold text-gray-500">{f.label}:</span> <Badge tone="gray">{text}</Badge>
            </p>
          );
        }
        return (
          <p key={f.id} className={`whitespace-pre-wrap text-xs text-gray-700 ${clamp ? "line-clamp-2" : ""}`} title={text}>
            <span className="font-semibold text-gray-500">{f.label}:</span> {text}
          </p>
        );
      })}
    </div>
  );
}
