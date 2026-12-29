-- 守护驿站新增「其他」专题：放宽 animals / updates 的 topic CHECK 约束，允许 other
-- 已在线上 Supabase 执行；本地/新环境建库后执行本文件即可。
ALTER TABLE public.animals DROP CONSTRAINT IF EXISTS animals_topic_check;
ALTER TABLE public.animals ADD CONSTRAINT animals_topic_check
  CHECK (topic IN ('stray', 'home', 'exotic', 'other'));

ALTER TABLE public.updates DROP CONSTRAINT IF EXISTS updates_topic_check;
ALTER TABLE public.updates ADD CONSTRAINT updates_topic_check
  CHECK (topic IN ('stray', 'home', 'exotic', 'other'));
