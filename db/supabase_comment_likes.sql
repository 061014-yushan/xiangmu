-- ============================================================
-- 社区评论点赞（线上 Supabase 迁移）
-- 一人一赞，可取消；可重复执行。
-- ============================================================

alter table public.post_comments add column if not exists likes integer not null default 0;

create table if not exists public.comment_likes (
  comment_id bigint not null references public.post_comments(id) on delete cascade,
  user_id    bigint not null references public.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (comment_id, user_id)
);
create index if not exists idx_comment_likes_user on public.comment_likes(user_id);

alter table public.comment_likes enable row level security;
grant all on public.comment_likes to service_role;
