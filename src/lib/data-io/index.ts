import { studentsDataset } from "./datasets/students";
import { horsesDataset } from "./datasets/horses";
import { leadsDataset } from "./datasets/leads";
import { applicationsDataset } from "./datasets/applications";
import { attendanceDataset, bookingsDataset, ridingReportsDataset } from "./datasets/records";
import type { Dataset, DatasetKey } from "./engine";
import type { DatasetMeta } from "./meta";

/** 画面に並べる順 */
export const DATASETS: Dataset[] = [
  studentsDataset,
  horsesDataset,
  leadsDataset,
  applicationsDataset,
  bookingsDataset,
  ridingReportsDataset,
  attendanceDataset,
];

export function getDataset(key: string): Dataset | null {
  return DATASETS.find((d) => d.key === key) ?? null;
}

/** 画面 (クライアント) に渡すための情報 */
export function datasetMeta(d: Dataset): DatasetMeta {
  return {
    key: d.key as DatasetKey,
    label: d.label,
    description: d.description,
    listHref: d.listHref,
    importable: !!d.plan,
    period: d.period?.label ?? null,
    accounts: !!d.accounts,
    importNotes: d.importNotes ?? [],
    columns: d.columns.map((c) => ({
      header: c.header,
      importable: !!c.importable,
      required: !!c.required,
      hint: c.hint ?? null,
      aliases: c.aliases ?? [],
    })),
  };
}
