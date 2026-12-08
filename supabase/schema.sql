-- ============================================================
-- 東関東馬事高等学院・東関東馬事専門学院 統合管理システム
-- データベーススキーマ (単一ファイル / Supabase SQL Editor で Run)
--
-- 含む内容:
--   - 全テーブル・ENUM・RLS・ストレージ
--   - 追記機能 (馬台帳 / 騎乗評価 / 怪我・保険 / 写真 / 学費)
--   - 在校生入力・入力フォーム設定 (旧 2026-11-28 ファイル分)
-- 何度実行しても安全 (IF NOT EXISTS / DROP POLICY IF EXISTS)。
-- ============================================================

-- ---------- ENUMS ----------
do $$ begin
  create type user_role as enum ('admin','applicant','student','parent','supporter');
exception when duplicate_object then null;
end $$;

do $$ begin
  create type lead_status as enum (
  'material_requested',  -- 資料請求
  'material_sent',       -- 資料発送
  'video_watched',       -- 動画視聴
  'survey_answered',     -- 仮審査回答
  'ai_judged',           -- AI判定
  'visit_reserved',      -- 見学予約
  'payment_confirmed',   -- 入金確認
  'visit_attended',      -- 体験参加
  'exp_survey_answered', -- アンケート
  'applied',             -- 出願
  'aptitude_done',       -- 性格診断
  'interview',           -- 面接
  'decision_sent',       -- 合否通知
  'enrollment_procedure',-- 入学手続き
  'admission_fee_paid',  -- 入学金確認
  'uniform_ordered',     -- 制服注文
  'dorm_ready',          -- 入寮準備
  'enrolled'             -- 入学式(入学確定)
);
exception when duplicate_object then null;
end $$;

do $$ begin
  create type video_status as enum ('unwatched','in_progress','completed');
exception when duplicate_object then null;
end $$;
do $$ begin
  create type ai_judgement as enum ('approved','caution','rejected');
exception when duplicate_object then null;
end $$;
do $$ begin
  create type booking_status as enum ('reserved','attended','cancelled','no_show');
exception when duplicate_object then null;
end $$;
do $$ begin
  create type payment_method as enum ('credit_card','bank_transfer');
exception when duplicate_object then null;
end $$;
do $$ begin
  create type payment_status as enum ('pending','paid','confirmed','refunded');
exception when duplicate_object then null;
end $$;
do $$ begin
  create type payment_type as enum ('open_campus','admission_fee','uniform','materials','tuition');
exception when duplicate_object then null;
end $$;
do $$ begin
  create type respondent_type as enum ('student','parent');
exception when duplicate_object then null;
end $$;
do $$ begin
  create type application_status as enum ('draft','submitted','under_review','interview_scheduled','decided');
exception when duplicate_object then null;
end $$;
do $$ begin
  create type admission_result as enum ('accepted','rejected','waitlist');
exception when duplicate_object then null;
end $$;
do $$ begin
  create type procedure_status as enum ('not_started','in_progress','completed');
exception when duplicate_object then null;
end $$;
do $$ begin
  create type audience_type as enum ('enrollee','student','parent','supporter','all');
exception when duplicate_object then null;
end $$;
do $$ begin
  create type attendance_status as enum ('present','absent','late','early_leave');
exception when duplicate_object then null;
end $$;
do $$ begin
  create type meal_type as enum ('breakfast','lunch','dinner');
exception when duplicate_object then null;
end $$;
do $$ begin
  create type approval_status as enum ('pending','approved','rejected');
exception when duplicate_object then null;
end $$;
do $$ begin
  create type student_state as enum ('enrolled','graduated','withdrawn');
exception when duplicate_object then null;
end $$;
do $$ begin
  create type notify_channel as enum ('email','line');
exception when duplicate_object then null;
end $$;
do $$ begin
  create type career_outcome_type as enum ('employment','further_education','other');
exception when duplicate_object then null;
end $$;
do $$ begin
  create type reimbursement_status as enum ('pending','notified','paid');
exception when duplicate_object then null;
end $$;

-- ---------- PROFILES ----------
create table if not exists profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  role user_role not null default 'applicant',
  full_name text not null,
  email text,
  phone text,
  line_id text,
  avatar_url text,
  created_at timestamptz not null default now()
);

-- 既存DBへの追記用 (再実行しても安全)
alter table profiles add column if not exists avatar_url text;

-- ---------- 馬 ----------
create table if not exists horses (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  breed text,
  age int,
  stall text,               -- 馬房
  is_retouch boolean not null default false, -- リタッチ馬(一口支援対象)
  photo_url text,
  notes text,
  created_at timestamptz not null default now()
);

-- ---------- ステップ1: 資料請求 (リード) ----------
create table if not exists leads (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  kana text,
  grade text,                -- 学年
  birth_date date,
  gender text,
  school_name text,
  guardian_name text,        -- 保護者氏名
  postal_code text,
  address text,
  phone text,
  email text,
  line_id text,
  desired_course text,       -- 希望学科
  interested_jobs text[],    -- 興味のある仕事
  horse_experience boolean default false,
  horse_experience_detail text,
  referral_source text,      -- 何を見て知ったか
  status lead_status not null default 'material_requested',
  material_sent_date date,   -- 資料送付日
  assigned_staff uuid references profiles(id),
  user_id uuid references profiles(id), -- マイページアカウント連携
  ai_type text,              -- AI判定タイプ (例: 明るく素直タイプ)
  ai_summary text,           -- AI要約
  ai_judgement ai_judgement, -- ○参加可能 等
  ai_enrollment_probability int, -- 入学確率(%)
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 資料請求フォーム追加項目 (既存DBへの追記用: 再実行しても安全)
alter table leads add column if not exists relationship text; -- 続柄: 本人・保護者・学校の先生・代理人等
alter table leads add column if not exists remarks text;      -- 備考欄 (本人記入。スタッフ用の notes とは別)
alter table leads add column if not exists ai_enrollment_summary text; -- 体験終了アンケートのAI分析メッセージ (本人向け)

-- ---------- ステップ2: 動画視聴 ----------
create table if not exists video_progress (
  id uuid primary key default gen_random_uuid(),
  lead_id uuid not null references leads(id) on delete cascade,
  video_title text not null default '学院紹介動画',
  status video_status not null default 'unwatched',
  progress_percent int not null default 0,
  updated_at timestamptz not null default now(),
  unique (lead_id, video_title)
);

-- ---------- ステップ2: 入学仮審査アンケート ----------
create table if not exists pre_screening_surveys (
  id uuid primary key default gen_random_uuid(),
  lead_id uuid not null references leads(id) on delete cascade unique,
  answers jsonb not null,
  submitted_at timestamptz not null default now()
);

-- ---------- ステップ3: 学校見学・オープンキャンパス ----------
create table if not exists open_campus_events (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  event_date date not null,
  start_time text,
  capacity int not null default 20,
  fee int not null default 8000,
  description text,
  created_at timestamptz not null default now()
);

create table if not exists open_campus_bookings (
  id uuid primary key default gen_random_uuid(),
  lead_id uuid not null references leads(id) on delete cascade,
  event_id uuid not null references open_campus_events(id) on delete cascade,
  status booking_status not null default 'reserved',
  payment_method payment_method,
  payment_status payment_status not null default 'pending',
  created_at timestamptz not null default now(),
  unique (lead_id, event_id)
);

-- ---------- ステップ4: 体験終了アンケート ----------
create table if not exists experience_surveys (
  id uuid primary key default gen_random_uuid(),
  lead_id uuid not null references leads(id) on delete cascade,
  respondent respondent_type not null,
  answers jsonb not null,
  submitted_at timestamptz not null default now(),
  unique (lead_id, respondent)
);

-- ---------- ステップ5: 出願 ----------
create table if not exists applications (
  id uuid primary key default gen_random_uuid(),
  lead_id uuid not null references leads(id) on delete cascade unique,
  documents jsonb not null default '{}'::jsonb, -- 願書/写真/成績/作文 提出チェック
  essay text,                                   -- 作文
  status application_status not null default 'draft',
  interview_date date,
  submitted_at timestamptz,
  created_at timestamptz not null default now()
);

-- ---------- ステップ5: 性格・適性検査 ----------
create table if not exists aptitude_tests (
  id uuid primary key default gen_random_uuid(),
  lead_id uuid not null references leads(id) on delete cascade unique,
  answers jsonb not null,      -- {q1: 1-5, ...}
  scores jsonb,                -- 特性スコア {leader, steady, sensitivity, stress, animal, group_life, dorm, service}
  suitability jsonb,           -- 適性 {jockey, groom, ranch, instructor}
  ai_report text,              -- AIレポート
  completed_at timestamptz not null default now()
);

-- ---------- ステップ6: 合否通知 ----------
create table if not exists admission_decisions (
  id uuid primary key default gen_random_uuid(),
  lead_id uuid not null references leads(id) on delete cascade unique,
  result admission_result not null,
  notified_via text[] not null default '{}', -- email / line / postal
  documents_sent jsonb not null default '{}'::jsonb, -- 合否通知/学費/入学規約/学用品一覧/制服案内/入学までの流れ
  notified_at timestamptz,
  created_at timestamptz not null default now()
);
alter table admission_decisions add column if not exists ai_probability int; -- AI自動判定時の総合評価スコア(0-100)。管理者による手動登録時はnull
alter table admission_decisions add column if not exists ai_summary text;   -- AI自動判定の理由(スタッフ確認用)。管理者による手動登録時はnull
alter table admission_decisions add column if not exists amended_at timestamptz; -- 管理者がAI自動判定等を変更した日時。未変更ならnull

-- ---------- ステップ7: 入学手続き ----------
create table if not exists enrollment_procedures (
  id uuid primary key default gen_random_uuid(),
  lead_id uuid not null references leads(id) on delete cascade unique,
  photo_submitted boolean not null default false,      -- 顔写真
  insurance_card_submitted boolean not null default false, -- 保険証
  my_number_submitted boolean not null default false,  -- マイナンバー
  uniform_size text,     -- 制服サイズ
  boots_size text,       -- ブーツサイズ
  helmet_size text,      -- ヘルメットサイズ
  drivers_license boolean not null default false,
  emergency_contacts jsonb not null default '[]'::jsonb,
  guarantor jsonb not null default '{}'::jsonb,        -- 保証人
  allergies text,
  medications text,      -- 常備薬
  medical_conditions text, -- 持病
  agreement_accepted boolean not null default false,   -- 規約同意
  signature text,        -- 電子署名
  signed_at timestamptz,
  status procedure_status not null default 'not_started',
  updated_at timestamptz not null default now()
);
-- 本人確認書類の画像 (顔写真/保険証/マイナンバーそれぞれ表裏): {photo_front, photo_back, insurance_front, insurance_back, my_number_front, my_number_back}
alter table enrollment_procedures add column if not exists document_files jsonb not null default '{}'::jsonb;

-- ---------- 決済 ----------
create table if not exists payments (
  id uuid primary key default gen_random_uuid(),
  lead_id uuid references leads(id) on delete cascade,
  student_id uuid,
  type payment_type not null,
  amount int not null,
  method payment_method,
  status payment_status not null default 'pending',
  paid_at timestamptz,
  confirmed_by uuid references profiles(id),
  created_at timestamptz not null default now()
);

-- ---------- ステップ8/在校生: 一斉配信 ----------
create table if not exists announcements (
  id uuid primary key default gen_random_uuid(),
  audience audience_type not null,
  title text not null,
  body text not null,
  send_email boolean not null default true,
  send_line boolean not null default true,
  published_at timestamptz not null default now(),
  created_by uuid references profiles(id)
);

-- ---------- 在校生 ----------
create table if not exists students (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references profiles(id),
  parent_user_id uuid references profiles(id),
  lead_id uuid references leads(id),
  student_number text not null unique,
  name text not null,
  kana text,
  class_name text,           -- クラス
  dorm_room text,            -- 寮部屋
  assigned_horse_id uuid references horses(id), -- 担当馬
  stall_number text,         -- 配属馬房
  enrollment_date date,
  status student_state not null default 'enrolled',
  created_at timestamptz not null default now()
);
-- 入学者専用ページに掲載する案内情報 (設定・更新時にメール/LINEでも通知される)
alter table students add column if not exists orientation_info text; -- オリエンテーション情報
alter table students add column if not exists items_to_bring text;   -- 持ち物
alter table students add column if not exists dorm_info text;        -- 寮情報 (部屋番号以外の案内文)
alter table students add column if not exists class_schedule text;   -- 授業スケジュール
alter table students add column if not exists uniform_status text;   -- 制服発送状況
alter table students add column if not exists info_sent_at timestamptz; -- 上記案内をメール/LINEで最後に送信した日時

do $$ begin
  alter table payments add constraint payments_student_fk
  foreign key (student_id) references students(id) on delete cascade;
exception when duplicate_object then null;
end $$;

-- 1. 日常の出欠管理 / 5. 欠席・遅刻・早退
create table if not exists attendance_records (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references students(id) on delete cascade,
  date date not null,
  status attendance_status not null default 'present',
  note text,
  custom_fields jsonb not null default '{}'::jsonb, -- 入力フォーム追加項目の回答
  confirmed_at timestamptz,                         -- 職員が内容を確認した日時 (null = 未確認)
  confirmed_by uuid references profiles(id) on delete set null,
  recorded_by uuid references profiles(id),
  created_at timestamptz not null default now(),
  unique (student_id, date)
);

-- 2. 研修管理
create table if not exists training_records (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references students(id) on delete cascade,
  title text not null,
  category text,             -- 校外研修/資格/実習 等
  date date not null,
  result text,
  instructor text,
  notes text,
  created_at timestamptz not null default now()
);

-- 3. 授業日報(騎乗報告)
create table if not exists riding_reports (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references students(id) on delete cascade,
  horse_id uuid not null references horses(id),
  report_date date not null,
  lesson text,               -- 時限・授業名
  content text not null,     -- 騎乗内容
  horse_condition text,      -- 馬の状態
  fell_off boolean not null default false, -- 落馬の有無
  rideability smallint,      -- 乗りやすさ 1〜5 (null = 未回答)
  horse_mood text,           -- 馬の機嫌・気性
  incident text,             -- ヒヤリハット・特記事項
  custom_fields jsonb not null default '{}'::jsonb, -- 入力フォーム追加項目の回答
  confirmed_at timestamptz,  -- 職員が内容を確認した日時 (null = 未確認)
  confirmed_by uuid references profiles(id) on delete set null,
  reported_by uuid references profiles(id),
  created_at timestamptz not null default now()
);

-- 4. 外泊届け(保護者承認)
create table if not exists overnight_leave_requests (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references students(id) on delete cascade,
  start_date date not null,
  end_date date not null,
  destination text not null,
  reason text,
  parent_approval approval_status not null default 'pending',
  parent_comment text,
  approved_at timestamptz,
  staff_acknowledged boolean not null default false,
  created_at timestamptz not null default now()
);

-- 6. 食事管理
create table if not exists meal_records (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references students(id) on delete cascade,
  date date not null,
  meal meal_type not null,
  eaten boolean not null default true,
  note text,
  created_at timestamptz not null default now(),
  unique (student_id, date, meal)
);

-- 7/8. 一斉メール・LINE
create table if not exists bulk_messages (
  id uuid primary key default gen_random_uuid(),
  audience text not null,    -- students / parents / both
  title text not null,
  body text not null,
  via_email boolean not null default true,
  via_line boolean not null default true,
  recipient_count int not null default 0,
  sent_by uuid references profiles(id),
  sent_at timestamptz not null default now()
);

-- 送信ログ (メール/LINE シミュレーション)
create table if not exists notifications (
  id uuid primary key default gen_random_uuid(),
  channel notify_channel not null,
  recipient text not null,
  title text not null,
  body text,
  related_type text,         -- lead_followup / announcement / bulk / decision 等
  sent_at timestamptz not null default now()
);

-- パスワード再設定トークン (サービスロール専用。公開ポリシーなし)
create table if not exists password_reset_tokens (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references profiles(id) on delete cascade,
  token text not null unique,
  expires_at timestamptz not null,
  used_at timestamptz,
  created_at timestamptz not null default now()
);

-- 定期アンケート (在校生・保護者)
create table if not exists student_surveys (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  description text,
  target text not null default 'students', -- students / parents
  questions jsonb not null,   -- [{id, text, type}]
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists student_survey_responses (
  id uuid primary key default gen_random_uuid(),
  survey_id uuid not null references student_surveys(id) on delete cascade,
  student_id uuid not null references students(id) on delete cascade,
  answers jsonb not null,
  submitted_at timestamptz not null default now(),
  unique (survey_id, student_id)
);

-- リタッチ馬 月次AI要約 (一口支援者と共有)
create table if not exists horse_monthly_summaries (
  id uuid primary key default gen_random_uuid(),
  horse_id uuid not null references horses(id) on delete cascade,
  year int not null,
  month int not null,
  summary text not null,
  report_count int not null default 0,
  shared boolean not null default false,  -- 支援者へ公開
  created_at timestamptz not null default now(),
  unique (horse_id, year, month)
);

-- 一口支援者
create table if not exists supporters (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references profiles(id),
  horse_id uuid not null references horses(id) on delete cascade,
  name text not null,
  since date,
  created_at timestamptz not null default now()
);

-- フォローアップ送信ログ
create table if not exists follow_up_logs (
  id uuid primary key default gen_random_uuid(),
  lead_id uuid not null references leads(id) on delete cascade,
  rule text not null,
  channel notify_channel not null,
  sent_at timestamptz not null default now()
);
-- 手動送信と自動送信を見分けるため (true = cronによる自動送信)
alter table follow_up_logs add column if not exists automated boolean not null default false;

-- フォロー自動送信の設定 (ルールごと。管理画面のフォロー対象ページから変更する)
create table if not exists follow_up_settings (
  rule text primary key,
  auto_enabled boolean not null default false, -- 自動送信のON/OFF
  min_days int not null default 3,             -- 条件成立から何日経過したら自動送信するか
  last_run_at timestamptz,                     -- 最後に自動送信処理が走った日時
  last_sent_count int not null default 0,      -- 直近の自動送信で送った件数
  updated_at timestamptz not null default now()
);

-- 成績表 (先生が科目ごとに記載)
create table if not exists grade_records (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references students(id) on delete cascade,
  term text not null,        -- 例: "1年次 前期"
  subject text not null,     -- 科目 (実技/学科/馬術理論 等)
  score int,                 -- 点数 (0-100、任意)
  evaluation text,           -- 評価 (S/A/B/C/D 等、任意)
  comment text,               -- 先生からのコメント
  recorded_by uuid references profiles(id),
  created_at timestamptz not null default now()
);

-- 社会人基礎力チェック (半年に一度、成長度合いの評価)
create table if not exists competency_assessments (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references students(id) on delete cascade,
  term text not null,        -- 例: "2026年度 前期"
  scores jsonb not null default '{}'::jsonb, -- {主体性:4, 働きかけ力:3, ...} 各1-5
  growth_comment text,       -- どれだけの成長があったか
  overall_comment text,      -- 総評
  recorded_by uuid references profiles(id),
  created_at timestamptz not null default now(),
  unique (student_id, term)
);

-- 進路 (卒業・就職・進学までの記録)
create table if not exists career_records (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references students(id) on delete cascade,
  outcome_type career_outcome_type not null,
  organization text not null, -- 就職先/進学先名
  position text,               -- 職種/コース名
  decided_date date,
  notes text,
  created_by uuid references profiles(id),
  created_at timestamptz not null default now()
);

-- 諸経費返金 (研修等でかかった諸経費を学校が返金する連絡)
create table if not exists reimbursements (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references students(id) on delete cascade,
  title text not null,        -- 例: "○○研修 交通費"
  amount int not null,
  status reimbursement_status not null default 'pending',
  notes text,
  notified_at timestamptz,
  paid_at timestamptz,
  created_by uuid references profiles(id),
  created_at timestamptz not null default now()
);

-- 入力フォームの項目設定 (管理画面「入力フォーム設定」で編集)
-- form_key: 'riding_report' | 'attendance'
create table if not exists form_settings (
  form_key text primary key,
  fields jsonb not null default '[]'::jsonb, -- 項目の並び・名称・必須/任意・表示/非表示・選択肢
  updated_by uuid references profiles(id) on delete set null,
  updated_at timestamptz not null default now()
);

-- ---------- ヘルパー関数 ----------
create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles where id = auth.uid() and role = 'admin');
$$;

create or replace function public.my_lead_ids()
returns setof uuid language sql stable security definer set search_path = public as $$
  select id from leads where user_id = auth.uid();
$$;

create or replace function public.my_student_ids()
returns setof uuid language sql stable security definer set search_path = public as $$
  select id from students where user_id = auth.uid() or parent_user_id = auth.uid();
$$;

-- ---------- RLS ----------
alter table profiles enable row level security;
alter table horses enable row level security;
alter table leads enable row level security;
alter table video_progress enable row level security;
alter table pre_screening_surveys enable row level security;
alter table open_campus_events enable row level security;
alter table open_campus_bookings enable row level security;
alter table experience_surveys enable row level security;
alter table applications enable row level security;
alter table aptitude_tests enable row level security;
alter table admission_decisions enable row level security;
alter table enrollment_procedures enable row level security;
alter table payments enable row level security;
alter table announcements enable row level security;
alter table students enable row level security;
alter table attendance_records enable row level security;
alter table training_records enable row level security;
alter table riding_reports enable row level security;
alter table overnight_leave_requests enable row level security;
alter table meal_records enable row level security;
alter table bulk_messages enable row level security;
alter table notifications enable row level security;
alter table student_surveys enable row level security;
alter table student_survey_responses enable row level security;
alter table horse_monthly_summaries enable row level security;
alter table supporters enable row level security;
alter table follow_up_logs enable row level security;
alter table follow_up_settings enable row level security;
alter table password_reset_tokens enable row level security; -- ポリシーなし = サービスロールのみアクセス可
alter table grade_records enable row level security;
alter table competency_assessments enable row level security;
alter table career_records enable row level security;
alter table reimbursements enable row level security;
alter table form_settings enable row level security;

-- profiles
drop policy if exists "profiles_own_read" on profiles;
create policy "profiles_own_read" on profiles for select using (id = auth.uid() or is_admin());
drop policy if exists "profiles_own_update" on profiles;
create policy "profiles_own_update" on profiles for update using (id = auth.uid() or is_admin());
drop policy if exists "profiles_admin_all" on profiles;
create policy "profiles_admin_all" on profiles for all using (is_admin());

-- 資料請求フォームは未ログインでも送信可
drop policy if exists "leads_public_insert" on leads;
create policy "leads_public_insert" on leads for insert with check (true);
drop policy if exists "leads_own_read" on leads;
create policy "leads_own_read" on leads for select using (user_id = auth.uid() or is_admin());
drop policy if exists "leads_own_update" on leads;
create policy "leads_own_update" on leads for update using (user_id = auth.uid() or is_admin());
drop policy if exists "leads_admin_delete" on leads;
create policy "leads_admin_delete" on leads for delete using (is_admin());

-- リード配下テーブル(本人 or 管理者)
drop policy if exists "vp_rw" on video_progress;
create policy "vp_rw" on video_progress for all
  using (lead_id in (select my_lead_ids()) or is_admin())
  with check (lead_id in (select my_lead_ids()) or is_admin());
drop policy if exists "pss_rw" on pre_screening_surveys;
create policy "pss_rw" on pre_screening_surveys for all
  using (lead_id in (select my_lead_ids()) or is_admin())
  with check (lead_id in (select my_lead_ids()) or is_admin());
drop policy if exists "ocb_rw" on open_campus_bookings;
create policy "ocb_rw" on open_campus_bookings for all
  using (lead_id in (select my_lead_ids()) or is_admin())
  with check (lead_id in (select my_lead_ids()) or is_admin());
drop policy if exists "exs_rw" on experience_surveys;
create policy "exs_rw" on experience_surveys for all
  using (lead_id in (select my_lead_ids()) or is_admin())
  with check (lead_id in (select my_lead_ids()) or is_admin());
drop policy if exists "app_rw" on applications;
create policy "app_rw" on applications for all
  using (lead_id in (select my_lead_ids()) or is_admin())
  with check (lead_id in (select my_lead_ids()) or is_admin());
drop policy if exists "apt_rw" on aptitude_tests;
create policy "apt_rw" on aptitude_tests for all
  using (lead_id in (select my_lead_ids()) or is_admin())
  with check (lead_id in (select my_lead_ids()) or is_admin());
drop policy if exists "adm_read" on admission_decisions;
create policy "adm_read" on admission_decisions for select
  using (lead_id in (select my_lead_ids()) or is_admin());
drop policy if exists "adm_admin" on admission_decisions;
create policy "adm_admin" on admission_decisions for all using (is_admin());
drop policy if exists "enp_rw" on enrollment_procedures;
create policy "enp_rw" on enrollment_procedures for all
  using (lead_id in (select my_lead_ids()) or is_admin())
  with check (lead_id in (select my_lead_ids()) or is_admin());
drop policy if exists "pay_read" on payments;
create policy "pay_read" on payments for select
  using (lead_id in (select my_lead_ids()) or student_id in (select my_student_ids()) or is_admin());
drop policy if exists "pay_admin" on payments;
create policy "pay_admin" on payments for all using (is_admin());
drop policy if exists "ful_admin" on follow_up_logs;
create policy "ful_admin" on follow_up_logs for all using (is_admin());
drop policy if exists "fus_admin" on follow_up_settings;
create policy "fus_admin" on follow_up_settings for all using (is_admin());

-- イベント・お知らせは閲覧可
drop policy if exists "oce_read" on open_campus_events;
create policy "oce_read" on open_campus_events for select using (true);
drop policy if exists "oce_admin" on open_campus_events;
create policy "oce_admin" on open_campus_events for all using (is_admin());
drop policy if exists "ann_read" on announcements;
create policy "ann_read" on announcements for select using (auth.uid() is not null);
drop policy if exists "ann_admin" on announcements;
create policy "ann_admin" on announcements for all using (is_admin());
drop policy if exists "horses_read" on horses;
create policy "horses_read" on horses for select using (auth.uid() is not null);
drop policy if exists "horses_admin" on horses;
create policy "horses_admin" on horses for all using (is_admin());

-- 在校生関連
drop policy if exists "stu_read" on students;
create policy "stu_read" on students for select
  using (user_id = auth.uid() or parent_user_id = auth.uid() or is_admin());
drop policy if exists "stu_admin" on students;
create policy "stu_admin" on students for all using (is_admin());
drop policy if exists "att_read" on attendance_records;
create policy "att_read" on attendance_records for select
  using (student_id in (select my_student_ids()) or is_admin());
drop policy if exists "att_admin" on attendance_records;
create policy "att_admin" on attendance_records for all using (is_admin());
drop policy if exists "trn_read" on training_records;
create policy "trn_read" on training_records for select
  using (student_id in (select my_student_ids()) or is_admin());
drop policy if exists "trn_admin" on training_records;
create policy "trn_admin" on training_records for all using (is_admin());
drop policy if exists "rid_rw" on riding_reports;
create policy "rid_rw" on riding_reports for all
  using (student_id in (select my_student_ids()) or is_admin())
  with check (student_id in (select my_student_ids()) or is_admin());
drop policy if exists "ovn_rw" on overnight_leave_requests;
create policy "ovn_rw" on overnight_leave_requests for all
  using (student_id in (select my_student_ids()) or is_admin())
  with check (student_id in (select my_student_ids()) or is_admin());
drop policy if exists "meal_read" on meal_records;
create policy "meal_read" on meal_records for select
  using (student_id in (select my_student_ids()) or is_admin());
drop policy if exists "meal_admin" on meal_records;
create policy "meal_admin" on meal_records for all using (is_admin());
drop policy if exists "blk_admin" on bulk_messages;
create policy "blk_admin" on bulk_messages for all using (is_admin());
drop policy if exists "ntf_admin" on notifications;
create policy "ntf_admin" on notifications for all using (is_admin());
drop policy if exists "ssv_read" on student_surveys;
create policy "ssv_read" on student_surveys for select using (auth.uid() is not null);
drop policy if exists "ssv_admin" on student_surveys;
create policy "ssv_admin" on student_surveys for all using (is_admin());
drop policy if exists "ssr_rw" on student_survey_responses;
create policy "ssr_rw" on student_survey_responses for all
  using (student_id in (select my_student_ids()) or is_admin())
  with check (student_id in (select my_student_ids()) or is_admin());
drop policy if exists "hms_read" on horse_monthly_summaries;
create policy "hms_read" on horse_monthly_summaries for select
  using ((shared and auth.uid() is not null) or is_admin());
drop policy if exists "hms_admin" on horse_monthly_summaries;
create policy "hms_admin" on horse_monthly_summaries for all using (is_admin());
drop policy if exists "sup_read" on supporters;
create policy "sup_read" on supporters for select using (user_id = auth.uid() or is_admin());
drop policy if exists "sup_admin" on supporters;
create policy "sup_admin" on supporters for all using (is_admin());

-- ---------- ストレージ: アバター画像 ----------
insert into storage.buckets (id, name, public)
values ('avatars', 'avatars', true)
on conflict (id) do nothing;

drop policy if exists "avatars_public_read" on storage.objects;
create policy "avatars_public_read" on storage.objects for select
  using (bucket_id = 'avatars');
drop policy if exists "avatars_own_write" on storage.objects;
create policy "avatars_own_write" on storage.objects for insert
  with check (bucket_id = 'avatars' and auth.uid()::text = (storage.foldername(name))[1]);
drop policy if exists "avatars_own_update" on storage.objects;
create policy "avatars_own_update" on storage.objects for update
  using (bucket_id = 'avatars' and auth.uid()::text = (storage.foldername(name))[1]);
drop policy if exists "avatars_own_delete" on storage.objects;
create policy "avatars_own_delete" on storage.objects for delete
  using (bucket_id = 'avatars' and auth.uid()::text = (storage.foldername(name))[1]);

-- ---------- ストレージ: 出願書類 (入学願書・顔写真・成績証明書) ----------
-- 非公開バケット。ダウンロードはサーバー側(サービスロール)で署名付きURLを発行する。
insert into storage.buckets (id, name, public)
values ('application-documents', 'application-documents', false)
on conflict (id) do nothing;

drop policy if exists "appdocs_own_read" on storage.objects;
create policy "appdocs_own_read" on storage.objects for select
  using (bucket_id = 'application-documents' and auth.uid()::text = (storage.foldername(name))[1]);
drop policy if exists "appdocs_own_write" on storage.objects;
create policy "appdocs_own_write" on storage.objects for insert
  with check (bucket_id = 'application-documents' and auth.uid()::text = (storage.foldername(name))[1]);
drop policy if exists "appdocs_own_update" on storage.objects;
create policy "appdocs_own_update" on storage.objects for update
  using (bucket_id = 'application-documents' and auth.uid()::text = (storage.foldername(name))[1]);
drop policy if exists "appdocs_admin_read" on storage.objects;
create policy "appdocs_admin_read" on storage.objects for select
  using (bucket_id = 'application-documents' and is_admin());

-- ---------- ストレージ: 入学手続きの本人確認書類 (顔写真・保険証・マイナンバー、表裏) ----------
-- 非公開バケット。ダウンロードはサーバー側(サービスロール)で署名付きURLを発行する。
insert into storage.buckets (id, name, public)
values ('enrollment-documents', 'enrollment-documents', false)
on conflict (id) do nothing;

drop policy if exists "enrdocs_own_read" on storage.objects;
create policy "enrdocs_own_read" on storage.objects for select
  using (bucket_id = 'enrollment-documents' and auth.uid()::text = (storage.foldername(name))[1]);
drop policy if exists "enrdocs_own_write" on storage.objects;
create policy "enrdocs_own_write" on storage.objects for insert
  with check (bucket_id = 'enrollment-documents' and auth.uid()::text = (storage.foldername(name))[1]);
drop policy if exists "enrdocs_own_update" on storage.objects;
create policy "enrdocs_own_update" on storage.objects for update
  using (bucket_id = 'enrollment-documents' and auth.uid()::text = (storage.foldername(name))[1]);
drop policy if exists "enrdocs_admin_read" on storage.objects;
create policy "enrdocs_admin_read" on storage.objects for select
  using (bucket_id = 'enrollment-documents' and is_admin());

-- 成績・社会人基礎力・進路・諸経費 (本人 or 保護者 = 閲覧のみ、記載・編集は管理者(職員)のみ)
drop policy if exists "grd_read" on grade_records;
create policy "grd_read" on grade_records for select
  using (student_id in (select my_student_ids()) or is_admin());
drop policy if exists "grd_admin" on grade_records;
create policy "grd_admin" on grade_records for all using (is_admin());
drop policy if exists "cpt_read" on competency_assessments;
create policy "cpt_read" on competency_assessments for select
  using (student_id in (select my_student_ids()) or is_admin());
drop policy if exists "cpt_admin" on competency_assessments;
create policy "cpt_admin" on competency_assessments for all using (is_admin());
drop policy if exists "car_read" on career_records;
create policy "car_read" on career_records for select
  using (student_id in (select my_student_ids()) or is_admin());
drop policy if exists "car_admin" on career_records;
create policy "car_admin" on career_records for all using (is_admin());
drop policy if exists "rmb_read" on reimbursements;
create policy "rmb_read" on reimbursements for select
  using (student_id in (select my_student_ids()) or is_admin());
drop policy if exists "rmb_admin" on reimbursements;
create policy "rmb_admin" on reimbursements for all using (is_admin());

-- 入力フォーム設定
drop policy if exists "fset_read" on form_settings;
create policy "fset_read" on form_settings for select using (auth.uid() is not null);
drop policy if exists "fset_admin" on form_settings;
create policy "fset_admin" on form_settings for all using (is_admin()) with check (is_admin());

-- ---------- セキュリティ強化 (再実行安全 / 既存DBにもそのまま適用可) ----------

-- profiles: 本人更新に WITH CHECK を付与
drop policy if exists "profiles_own_update" on profiles;
create policy "profiles_own_update" on profiles for update
  using (id = auth.uid() or is_admin())
  with check (id = auth.uid() or is_admin());

-- profiles.role の自己変更(権限昇格)をトリガーで禁止。
-- サーバー(service_role)と管理者のみ role を変更できる。
create or replace function public.prevent_role_escalation()
returns trigger language plpgsql as $$
begin
  if new.role is distinct from old.role
     and current_user not in ('service_role', 'postgres', 'supabase_admin', 'supabase_auth_admin')
     and not is_admin() then
    raise exception 'role change is not allowed';
  end if;
  return new;
end;
$$;
drop trigger if exists trg_prevent_role_escalation on profiles;
create trigger trg_prevent_role_escalation
  before update on profiles
  for each row execute function public.prevent_role_escalation();

-- leads: 本人による直接更新を廃止 (status / ai_judgement 等の選考列を守る。全ての更新はサーバーアクション経由)
drop policy if exists "leads_own_update" on leads;
drop policy if exists "leads_admin_update" on leads;
create policy "leads_admin_update" on leads for update using (is_admin()) with check (is_admin());

-- open_campus_bookings: 本人は閲覧のみ (payment_status / status の自己書き換えを防止)
drop policy if exists "ocb_rw" on open_campus_bookings;
drop policy if exists "ocb_read" on open_campus_bookings;
create policy "ocb_read" on open_campus_bookings for select
  using (lead_id in (select my_lead_ids()) or is_admin());
drop policy if exists "ocb_admin" on open_campus_bookings;
create policy "ocb_admin" on open_campus_bookings for all using (is_admin()) with check (is_admin());

-- payments: 予約との紐付け (銀行振込確認・Webhook確定時に対象予約を特定するため)
alter table payments add column if not exists booking_id uuid references open_campus_bookings(id) on delete set null;

-- 決済ステータスに「キャンセル」を追加 (予約キャンセル時、決済レコードは削除せずキャンセル扱いで残す)
alter type payment_status add value if not exists 'cancelled';

-- 既存DBに二重行があると一意インデックス作成が失敗するため、先に重複を整理する
-- (confirmed/paid を優先して残し、それ以外は最新の1件を残す — アプリ側の判定ロジックと同一)
delete from payments
where type in ('admission_fee','uniform','materials')
  and lead_id is not null
  and id not in (
    select distinct on (lead_id, type) id
    from payments
    where type in ('admission_fee','uniform','materials')
      and lead_id is not null
    order by lead_id, type, (status in ('confirmed','paid')) desc, created_at desc, id desc
  );

-- 入学手続き系の支払い(入学金・制服代・教材費)は1リード1件に制限 (二重行の発生を防止)
create unique index if not exists payments_lead_type_uniq
  on payments(lead_id, type) where type in ('admission_fee','uniform','materials');

-- 本人アカウントは1生徒にのみ連携可能 (保護者は複数の子を持てるため制限しない)
create unique index if not exists students_user_id_uniq
  on students(user_id) where user_id is not null;

-- ---------- 欠席・遅刻・早退の事前連絡 (生徒/保護者が提出 → 職員が受理・却下) ----------
do $$ begin
  create type absence_request_status as enum ('pending','acknowledged','rejected');
exception when duplicate_object then null;
end $$;

create table if not exists absence_requests (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references students(id) on delete cascade,
  date date not null,                                       -- 欠席・遅刻する日
  kind attendance_status not null,                          -- absent / late / early_leave (present は使わない)
  reason text not null,                                     -- 理由 (必須)
  detail text,                                              -- 補足 (任意)
  submitted_by uuid references profiles(id),                -- 提出者 (生徒本人 or 保護者)
  submitted_role text,                                      -- 'student' | 'parent' (表示用)
  status absence_request_status not null default 'pending',
  staff_comment text,                                       -- 職員コメント
  handled_by uuid references profiles(id),
  handled_at timestamptz,
  reflected_to_attendance boolean not null default false,   -- 出欠記録へ反映済みか
  created_at timestamptz not null default now()
);
create index if not exists absence_requests_student_date_idx on absence_requests(student_id, date);

alter table absence_requests enable row level security;
drop policy if exists "abs_rw" on absence_requests;
create policy "abs_rw" on absence_requests for all
  using (student_id in (select my_student_ids()) or is_admin())
  with check (student_id in (select my_student_ids()) or is_admin());

-- ============================================================
-- 追加機能 (馬台帳 / 騎乗評価 / 怪我・保険 / 写真共有 / 学費)
-- ここから下は既存DBへの追記用。再実行しても安全。
-- ============================================================

-- ---------- A. 馬台帳 (140頭規模の在厩管理) ----------
alter table horses add column if not exists sex text;                 -- 牡 / 牝 / 騸
alter table horses add column if not exists color text;               -- 毛色
alter table horses add column if not exists birth_date date;          -- 生年月日
alter table horses add column if not exists microchip text;           -- マイクロチップ番号
alter table horses add column if not exists owner text;               -- 馬主・所有者
alter table horses add column if not exists arrived_on date;          -- 来場日
alter table horses add column if not exists departed_on date;         -- 退場日
alter table horses add column if not exists active boolean not null default true; -- 在厩中か
alter table horses add column if not exists insurance_company text;   -- 保険会社
alter table horses add column if not exists insurance_expires_on date;-- 保険満了日

-- 入退記録 (入厩・退厩・移動・返還)
create table if not exists horse_movements (
  id uuid primary key default gen_random_uuid(),
  horse_id uuid not null references horses(id) on delete cascade,
  kind text not null,          -- 'arrival' | 'departure' | 'transfer' | 'return'
  date date not null,
  counterpart text,            -- 相手先の牧場・クラブ名
  reason text,
  notes text,
  created_by uuid references profiles(id),
  created_at timestamptz not null default now()
);
create index if not exists horse_movements_horse_date_idx on horse_movements(horse_id, date desc);

-- 予防接種歴
create table if not exists horse_vaccinations (
  id uuid primary key default gen_random_uuid(),
  horse_id uuid not null references horses(id) on delete cascade,
  vaccine_name text not null,
  date date not null,
  next_due_date date,
  veterinarian text,
  lot_number text,
  notes text,
  created_by uuid references profiles(id),
  created_at timestamptz not null default now()
);
create index if not exists horse_vaccinations_horse_date_idx on horse_vaccinations(horse_id, date desc);

-- 装蹄歴
create table if not exists horse_farrier_records (
  id uuid primary key default gen_random_uuid(),
  horse_id uuid not null references horses(id) on delete cascade,
  date date not null,
  kind text,                   -- 全装 / 部分装蹄 / 削蹄 / 裸足 等
  farrier text,                -- 装蹄師
  next_due_date date,
  notes text,
  created_by uuid references profiles(id),
  created_at timestamptz not null default now()
);
create index if not exists horse_farrier_records_horse_date_idx on horse_farrier_records(horse_id, date desc);

alter table horse_movements enable row level security;
alter table horse_vaccinations enable row level security;
alter table horse_farrier_records enable row level security;

drop policy if exists "hmv_read" on horse_movements;
create policy "hmv_read" on horse_movements for select using (auth.uid() is not null);
drop policy if exists "hmv_admin" on horse_movements;
create policy "hmv_admin" on horse_movements for all using (is_admin());
drop policy if exists "hvc_read" on horse_vaccinations;
create policy "hvc_read" on horse_vaccinations for select using (auth.uid() is not null);
drop policy if exists "hvc_admin" on horse_vaccinations;
create policy "hvc_admin" on horse_vaccinations for all using (is_admin());
drop policy if exists "hfr_read" on horse_farrier_records;
create policy "hfr_read" on horse_farrier_records for select using (auth.uid() is not null);
drop policy if exists "hfr_admin" on horse_farrier_records;
create policy "hfr_admin" on horse_farrier_records for all using (is_admin());

-- ---------- B. 騎乗報告への評価項目 (馬ごとの評価集計用) ----------
-- 新規作成時は riding_reports の CREATE に含まれ済み。既存DB向けに残す。
alter table riding_reports add column if not exists fell_off boolean not null default false;
alter table riding_reports add column if not exists rideability smallint;
alter table riding_reports add column if not exists horse_mood text;
alter table riding_reports add column if not exists incident text;

-- ---------- C. 怪我記録と保険申請 ----------
do $$ begin
  create type insurance_claim_status as enum ('draft','submitted','reviewing','approved','rejected','paid');
exception when duplicate_object then null;
end $$;

create table if not exists injury_records (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references students(id) on delete cascade,
  date date not null,
  occurred_at text,            -- 発生場面: 騎乗中 / 厩舎作業中 / 授業中 / 寮生活 / その他
  horse_id uuid references horses(id) on delete set null, -- 関連する馬 (任意)
  body_part text,
  description text not null,
  severity text,               -- 軽傷 / 通院 / 入院 / その他
  treatment text,              -- 応急処置・処置内容
  hospital text,               -- 受診先
  doctor_note text,
  recorded_by uuid references profiles(id),
  created_at timestamptz not null default now()
);
create index if not exists injury_records_student_date_idx on injury_records(student_id, date desc);

create table if not exists insurance_claims (
  id uuid primary key default gen_random_uuid(),
  injury_record_id uuid references injury_records(id) on delete set null,
  student_id uuid not null references students(id) on delete cascade,
  claimant_role text,          -- 'student' | 'parent'
  submitted_by uuid references profiles(id),
  status insurance_claim_status not null default 'submitted',
  insurance_company text,
  claim_amount int,
  incident_summary text not null,
  documents jsonb not null default '[]'::jsonb, -- アップロードした書類のパス配列
  staff_comment text,
  handled_by uuid references profiles(id),
  handled_at timestamptz,
  paid_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists insurance_claims_student_idx on insurance_claims(student_id, created_at desc);

alter table injury_records enable row level security;
alter table insurance_claims enable row level security;

drop policy if exists "inj_read" on injury_records;
create policy "inj_read" on injury_records for select
  using (student_id in (select my_student_ids()) or is_admin());
drop policy if exists "inj_admin" on injury_records;
create policy "inj_admin" on injury_records for all using (is_admin());

-- 保険申請は本人・保護者からの提出(insert)も許可する
drop policy if exists "icl_read" on insurance_claims;
create policy "icl_read" on insurance_claims for select
  using (student_id in (select my_student_ids()) or is_admin());
drop policy if exists "icl_insert" on insurance_claims;
create policy "icl_insert" on insurance_claims for insert
  with check (student_id in (select my_student_ids()) or is_admin());
drop policy if exists "icl_admin" on insurance_claims;
create policy "icl_admin" on insurance_claims for all using (is_admin()) with check (is_admin());

-- ---------- D. 写真共有 (学校 → 在校生・保護者) ----------
create table if not exists shared_photos (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  description text,
  taken_on date,
  student_id uuid references students(id) on delete cascade, -- 個人宛。null なら全体公開
  audience text not null default 'both',                     -- 'student' | 'parent' | 'both'
  files jsonb not null default '[]'::jsonb,                  -- ストレージのパス配列
  created_by uuid references profiles(id),
  notified_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists shared_photos_student_idx on shared_photos(student_id, created_at desc);

alter table shared_photos enable row level security;
drop policy if exists "sph_read" on shared_photos;
create policy "sph_read" on shared_photos for select
  using (
    (auth.uid() is not null and student_id is null)
    or student_id in (select my_student_ids())
    or is_admin()
  );
drop policy if exists "sph_admin" on shared_photos;
create policy "sph_admin" on shared_photos for all using (is_admin()) with check (is_admin());

-- ---------- ストレージ: 共有写真 ----------
-- 非公開バケット。閲覧はサーバー側(サービスロール)で署名付きURLを発行する。
insert into storage.buckets (id, name, public)
values ('student-photos', 'student-photos', false)
on conflict (id) do nothing;

drop policy if exists "stuphotos_admin_read" on storage.objects;
create policy "stuphotos_admin_read" on storage.objects for select
  using (bucket_id = 'student-photos' and is_admin());
drop policy if exists "stuphotos_admin_write" on storage.objects;
create policy "stuphotos_admin_write" on storage.objects for insert
  with check (bucket_id = 'student-photos' and is_admin());
drop policy if exists "stuphotos_admin_update" on storage.objects;
create policy "stuphotos_admin_update" on storage.objects for update
  using (bucket_id = 'student-photos' and is_admin());
drop policy if exists "stuphotos_admin_delete" on storage.objects;
create policy "stuphotos_admin_delete" on storage.objects for delete
  using (bucket_id = 'student-photos' and is_admin());

-- ---------- E. 学費・納付管理 ----------
-- 既存DB向け (新規作成時は enum 定義に 'tuition' 済み)
alter type payment_type add value if not exists 'tuition';

alter table payments add column if not exists due_date date;          -- 納付期限
alter table payments add column if not exists installment_label text; -- 例: 前期 / 第1回
alter table payments add column if not exists memo text;

create index if not exists payments_student_due_idx on payments(student_id, due_date);

-- ---------- F. 在校生入力・フォーム設定 (既存DBへの追記用 / 新規は CREATE 済み) ----------
create table if not exists form_settings (
  form_key text primary key,
  fields jsonb not null default '[]'::jsonb,
  updated_by uuid references profiles(id) on delete set null,
  updated_at timestamptz not null default now()
);
alter table form_settings enable row level security;
drop policy if exists "fset_read" on form_settings;
create policy "fset_read" on form_settings for select using (auth.uid() is not null);
drop policy if exists "fset_admin" on form_settings;
create policy "fset_admin" on form_settings for all using (is_admin()) with check (is_admin());

alter table riding_reports add column if not exists fell_off boolean not null default false;
alter table riding_reports add column if not exists rideability smallint;
alter table riding_reports add column if not exists horse_mood text;
alter table riding_reports add column if not exists incident text;
alter table riding_reports add column if not exists custom_fields jsonb not null default '{}'::jsonb;
alter table riding_reports add column if not exists confirmed_at timestamptz;
alter table riding_reports add column if not exists confirmed_by uuid references profiles(id) on delete set null;

alter table attendance_records add column if not exists custom_fields jsonb not null default '{}'::jsonb;
alter table attendance_records add column if not exists confirmed_at timestamptz;
alter table attendance_records add column if not exists confirmed_by uuid references profiles(id) on delete set null;

create index if not exists riding_reports_unconfirmed_idx on riding_reports(report_date desc) where confirmed_at is null;
create index if not exists attendance_records_unconfirmed_idx on attendance_records(date) where confirmed_at is null;

-- 職員が入力した既存の記録は確認済みとして扱う (空DBでは 0 件更新)
update attendance_records a set confirmed_at = a.created_at, confirmed_by = a.recorded_by
where a.confirmed_at is null and a.recorded_by in (select id from profiles where role = 'admin');
update riding_reports r set confirmed_at = r.created_at, confirmed_by = r.reported_by
where r.confirmed_at is null and r.reported_by in (select id from profiles where role = 'admin');

notify pgrst, 'reload schema';
