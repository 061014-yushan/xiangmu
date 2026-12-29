-- 线上 Supabase：用户隐私设置（关注者是否对外开放，默认公开）
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS followers_public INTEGER NOT NULL DEFAULT 1;
