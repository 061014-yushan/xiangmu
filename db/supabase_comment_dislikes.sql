-- ============================================================
-- 社区评论「不感兴趣」（线上 Supabase 迁移）
-- 一人一次，可取消；不感兴趣的评论在本人视角下折叠显示。可重复执行。
-- ============================================================

create table if not exists public.comment_dislikes (
  comment_id bigint not null references public.post_comments(id) on delete cascade,
  user_id    bigint not null references public.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (comment_id, user_id)
);
create index if not exists idx_comment_dislikes_user on public.comment_dislikes(user_id);

alter table public.comment_dislikes enable row level security;
grant all on public.comment_dislikes to service_role;
