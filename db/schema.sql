-- ローズマリー（冷蔵庫管理ツール）: gajumaruのSupabaseプロジェクトに相乗り
-- 他アプリと衝突しないよう rosemary_ プレフィックスを付ける。
-- user_id は端末ごとに割り当てるランダムなCookie値（本人確認ではなく、データを分けるためだけ）。

create table if not exists public.rosemary_items (
  id          uuid        primary key default gen_random_uuid(),
  user_id     text        not null,
  name        text        not null,
  category    text        not null,
  expiry_type text        not null default '不明',
  expiry_date date,
  memo        text        not null default '',
  created_at  timestamptz not null default now()
);
create index if not exists rosemary_items_user_idx on public.rosemary_items (user_id);
alter table public.rosemary_items enable row level security;

create table if not exists public.rosemary_tools (
  id         uuid        primary key default gen_random_uuid(),
  user_id    text        not null,
  name       text        not null,
  created_at timestamptz not null default now()
);
create index if not exists rosemary_tools_user_idx on public.rosemary_tools (user_id);
alter table public.rosemary_tools enable row level security;

create table if not exists public.rosemary_settings (
  user_id          text        primary key,
  allergy_selected text[]      not null default '{}',
  notif_on         boolean     not null default false,
  updated_at       timestamptz not null default now()
);
alter table public.rosemary_settings enable row level security;

-- 家族設定（誰と食べるか選ぶ用）。ひとりにつき1行、続柄ごとのアレルギー・好き嫌いを持つ。
create table if not exists public.rosemary_family_members (
  id               uuid        primary key default gen_random_uuid(),
  user_id          text        not null,
  relation         text        not null,
  name             text        not null default '',
  allergy_selected text[]      not null default '{}',
  preferences      text        not null default '',
  created_at       timestamptz not null default now()
);
alter table public.rosemary_family_members add column if not exists name text not null default '';
create index if not exists rosemary_family_members_user_idx on public.rosemary_family_members (user_id);
alter table public.rosemary_family_members enable row level security;

-- このアプリは Next.js の API Route（サーバー側）からのみ DB に接続し、
-- ブラウザに Supabase の公開キーを出さない。anon / authenticated ロールには
-- 権限を渡さず RLS を有効のままにしておく（万一 URL を知られてもアプリ経由以外では触れない）。
