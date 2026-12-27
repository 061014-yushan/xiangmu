-- 线上 Supabase：动物档案增加地图定位坐标（GCJ-02，腾讯地图坐标系）
ALTER TABLE public.animals ADD COLUMN IF NOT EXISTS latitude double precision;
ALTER TABLE public.animals ADD COLUMN IF NOT EXISTS longitude double precision;

-- 演示档案定位坐标（幂等，仅补齐尚无坐标的记录）
UPDATE public.animals SET latitude=30.5842, longitude=114.3056 WHERE id=1  AND latitude IS NULL;
UPDATE public.animals SET latitude=30.5728, longitude=114.3214 WHERE id=2  AND latitude IS NULL;
UPDATE public.animals SET latitude=30.5931, longitude=114.2875 WHERE id=3  AND latitude IS NULL;
UPDATE public.animals SET latitude=30.5794, longitude=114.2968 WHERE id=4  AND latitude IS NULL;
UPDATE public.animals SET latitude=30.5462, longitude=114.4095 WHERE id=5  AND latitude IS NULL;
UPDATE public.animals SET latitude=30.5846, longitude=114.3061 WHERE id=7  AND latitude IS NULL;
UPDATE public.animals SET latitude=30.5521, longitude=114.4023 WHERE id=8  AND latitude IS NULL;
UPDATE public.animals SET latitude=30.5798, longitude=114.2975 WHERE id=9  AND latitude IS NULL;
UPDATE public.animals SET latitude=30.5732, longitude=114.3220 WHERE id=10 AND latitude IS NULL;
UPDATE public.animals SET latitude=30.5518, longitude=114.4031 WHERE id=11 AND latitude IS NULL;
