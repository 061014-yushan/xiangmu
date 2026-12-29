-- 动物档案浏览量：详情页每次访问 +1，用于守护驿站「全部」卡片取最热门的 5 张登记封面轮播
ALTER TABLE public.animals ADD COLUMN IF NOT EXISTS views INTEGER NOT NULL DEFAULT 0;
