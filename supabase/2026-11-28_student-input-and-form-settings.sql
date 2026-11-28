-- =====================================================================
-- 2026-11-28 追加分: 在校生による出欠・騎乗報告の入力 / 管理者による入力フォーム設定
--
-- Supabase Dashboard → SQL Editor にこのファイルの内容を貼り付けて Run してください。
-- 何度実行しても安全です (supabase/schema.sql の末尾にも同じ内容を追記済み)。
-- =====================================================================

-- 入力フォームの項目設定 (管理画面「入力フォーム設定」で編集)
create table if not exists form_settings (
  form_key text primary key,                     -- 'riding_report' | 'attendance'
  fields jsonb not null default '[]'::jsonb,     -- 項目の並び・名称・必須/任意・表示/非表示・選択肢
  updated_by uuid references profiles(id) on delete set null,
  updated_at timestamptz not null default now()
);
alter table form_settings enable row level security;
drop policy if exists "fset_read" on form_settings;
create policy "fset_read" on form_settings for select using (auth.uid() is not null);
drop policy if exists "fset_admin" on form_settings;
create policy "fset_admin" on form_settings for all using (is_admin()) with check (is_admin());

-- 騎乗報告: 追加項目の回答と、職員の確認
alter table riding_reports add column if not exists custom_fields jsonb not null default '{}'::jsonb;
alter table riding_reports add column if not exists confirmed_at timestamptz;  -- 職員が内容を確認した日時 (null = 未確認)
alter table riding_reports add column if not exists confirmed_by uuid references profiles(id) on delete set null;

-- 出欠: 追加項目の回答と、職員の確認 (生徒本人の入力は recorded_by = 本人)
alter table attendance_records add column if not exists custom_fields jsonb not null default '{}'::jsonb;
alter table attendance_records add column if not exists confirmed_at timestamptz;
alter table attendance_records add column if not exists confirmed_by uuid references profiles(id) on delete set null;

create index if not exists riding_reports_unconfirmed_idx on riding_reports(report_date desc) where confirmed_at is null;
create index if not exists attendance_records_unconfirmed_idx on attendance_records(date) where confirmed_at is null;

-- 職員が入力した既存の記録は確認済みとして扱う
update attendance_records a set confirmed_at = a.created_at, confirmed_by = a.recorded_by
where a.confirmed_at is null and a.recorded_by in (select id from profiles where role = 'admin');
update riding_reports r set confirmed_at = r.created_at, confirmed_by = r.reported_by
where r.confirmed_at is null and r.reported_by in (select id from profiles where role = 'admin');

-- PostgREST に新しい列を即時反映させる
notify pgrst, 'reload schema';
