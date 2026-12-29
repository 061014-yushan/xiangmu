-- 毛孩号：注册年份(4位) + 全局注册序号(10位，不足前面补 0)，如 20260000000001
-- 序号 = 该用户是平台第几个注册的（按注册先后递增）；新用户注册时由后端自动生成
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS pet_no TEXT;

-- 回填已注册用户：按注册时间先后排序（同一时刻按 id 升序），年份取注册当年
WITH ranked AS (
  SELECT id,
         EXTRACT(YEAR FROM COALESCE(NULLIF(created_at::text, '')::timestamptz, NOW()))::int AS y,
         ROW_NUMBER() OVER (ORDER BY created_at ASC NULLS LAST, id ASC) AS rn
  FROM public.users
)
UPDATE public.users u
SET pet_no = r.y::text || LPAD(r.rn::text, 10, '0')
FROM ranked r
WHERE u.id = r.id AND (u.pet_no IS NULL OR u.pet_no = '');

CREATE UNIQUE INDEX IF NOT EXISTS users_pet_no_key ON public.users(pet_no);

-- 序号用数据库序列递增（删除用户后也不复用），保证毛孩号序号就是「第几个注册的」
CREATE SEQUENCE IF NOT EXISTS public.users_pet_seq START WITH 1 INCREMENT BY 1;
SELECT setval(
  'public.users_pet_seq',
  GREATEST(COALESCE((SELECT MAX((RIGHT(pet_no, 10))::bigint) FROM public.users WHERE pet_no ~ '^[0-9]{14}$'), 0), 0) + 1,
  false
);
CREATE OR REPLACE FUNCTION public.next_pet_no() RETURNS text
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT to_char(now() AT TIME ZONE 'Asia/Shanghai', 'YYYY') || lpad(nextval('public.users_pet_seq')::text, 10, '0')
$$;
REVOKE ALL ON FUNCTION public.next_pet_no() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.next_pet_no() TO service_role;
