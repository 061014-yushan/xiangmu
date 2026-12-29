-- ============================================================
-- 社区帖子互动：收藏 / 点赞明细 / 浏览记录（线上 Supabase 迁移）
-- 可重复执行。
-- ============================================================

create table if not exists public.post_favorites (
  user_id    bigint not null references public.users(id) on delete cascade,
  post_id    bigint not null references public.posts(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, post_id)
);
create index if not exists idx_post_favorites_post on public.post_favorites(post_id);

create table if not exists public.post_likes (
  user_id    bigint not null references public.users(id) on delete cascade,
  post_id    bigint not null references public.posts(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, post_id)
);
create index if not exists idx_post_likes_post on public.post_likes(post_id);

create table if not exists public.post_views (
  user_id    bigint not null references public.users(id) on delete cascade,
  post_id    bigint not null references public.posts(id) on delete cascade,
  viewed_at  timestamptz not null default now(),
  primary key (user_id, post_id)
);
create index if not exists idx_post_views_post on public.post_views(post_id);

alter table public.post_favorites enable row level security;
alter table public.post_likes enable row level security;
alter table public.post_views enable row level security;

grant all on public.post_favorites to service_role;
grant all on public.post_likes to service_role;
grant all on public.post_views to service_role;
