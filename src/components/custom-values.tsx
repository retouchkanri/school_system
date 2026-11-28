import { customValueEntries, type FormField } from "@/lib/form-config";

/** 追加項目の回答を「項目名: 値」で表示する (値が無ければ何も表示しない) */
export default function CustomValues({
  fields,
  values,
  className = "",
}: {
  fields: FormField[];
  values: unknown;
  className?: string;
}) {
  const entries = customValueEntries(fields, values);
  if (entries.length === 0) return null;
  return (
    <dl className={`space-y-0.5 text-xs ${className}`}>
      {entries.map((e) => (
        <div key={e.id} className="flex gap-1.5">
          <dt className="shrink-0 font-semibold text-gray-500">{e.label}:</dt>
          <dd className="whitespace-pre-wrap text-gray-700">{e.value}</dd>
        </div>
      ))}
    </dl>
  );
}
