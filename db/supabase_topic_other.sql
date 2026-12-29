-- 守护驿站新增「其他」专题：放宽 animals / updates 的 topic CHECK 约束，允许 other
-- 已在线上 Supabase 执行；本地/新环境建库后执行本文件即可。
ALTER TABLE public.animals DROP CONSTRAINT IF EXISTS animals_topic_check;
ALTER TABLE public.animals ADD CONSTRAINT animals_topic_check
  CHECK (topic IN ('stray', 'home', 'exotic', 'other'));

ALTER TABLE public.updates DROP CONSTRAINT IF EXISTS updates_topic_check;
ALTER TABLE public.updates ADD CONSTRAINT updates_topic_check
  CHECK (topic IN ('stray', 'home', 'exotic', 'other'));

-- 顺带放宽 animals.type 约束：选择「其他（含异宠）」时前端会把具体类型（如 兔子、鹦鹉）直接存入 type，
-- 原 CHECK (type IN ('cat','dog','other')) 会拦截这类登记，改为只要求非空。
ALTER TABLE public.animals DROP CONSTRAINT IF EXISTS animals_type_check;
ALTER TABLE public.animals ADD CONSTRAINT animals_type_check CHECK (btrim(type) <> '');
