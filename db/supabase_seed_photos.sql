-- ============================================================
-- 演示数据配图补齐（幂等，可在 SQLite / Postgres 重复执行）
--   把早期占位渐变图（seed-*.png）与不存在的 /images/*.jpg 换成
--   对应的真实宠物照片（backend/uploads/pet-*.jpg），同时补齐原本为空的配图。
-- ============================================================

-- 1) 动物档案封面
UPDATE animals SET cover_image = '/uploads/pet-xiaoju.jpg'
 WHERE name = '小橘' AND (cover_image IS NULL OR cover_image IN ('', '/images/cat1.jpg', '/uploads/seed-cat.png'));
UPDATE animals SET cover_image = '/uploads/pet-meiqiu.jpg'
 WHERE name = '煤球' AND (cover_image IS NULL OR cover_image IN ('', '/images/cat2.jpg', '/uploads/seed-cat.png'));
UPDATE animals SET cover_image = '/uploads/pet-dahuang.jpg'
 WHERE name = '大黄' AND (cover_image IS NULL OR cover_image IN ('', '/images/dog1.jpg', '/uploads/seed-dog.png'));
UPDATE animals SET cover_image = '/uploads/pet-xiaoxue.jpg'
 WHERE name = '小雪' AND (cover_image IS NULL OR cover_image = '');
UPDATE animals SET cover_image = '/uploads/pet-doudou.jpg'
 WHERE name = '豆豆' AND (cover_image IS NULL OR cover_image IN ('', '/images/dog2.jpg', '/uploads/seed-dog.png'));
UPDATE animals SET cover_image = '/uploads/pet-naigai.jpg'
 WHERE name = '奶盖' AND (cover_image IS NULL OR cover_image IN ('', '/uploads/seed-cat.png'));
UPDATE animals SET cover_image = '/uploads/pet-buding.jpg'
 WHERE name = '布丁' AND (cover_image IS NULL OR cover_image IN ('', '/uploads/seed-dog.png'));
UPDATE animals SET cover_image = '/uploads/pet-xueqiu.jpg'
 WHERE name = '雪球' AND (cover_image IS NULL OR cover_image IN ('', '/uploads/seed-rabbit.png'));
UPDATE animals SET cover_image = '/uploads/pet-xiaogai.jpg'
 WHERE name = '小钙' AND (cover_image IS NULL OR cover_image IN ('', '/uploads/seed-other.png'));
UPDATE animals SET cover_image = '/uploads/pet-gungun.jpg'
 WHERE name = '圆滚滚' AND (cover_image IS NULL OR cover_image IN ('', '/uploads/seed-other.png'));

-- 2) 社区动态配图
UPDATE posts SET image_path = '/uploads/pet-xiaoju.jpg'
 WHERE title = '小区门口捡到一只受伤的小橘猫' AND (image_path IS NULL OR image_path = '/uploads/seed-cat.png');
UPDATE posts SET image_path = '/uploads/pet-meiqiu.jpg'
 WHERE title = '已接走：车库里的黑猫煤球' AND (image_path IS NULL OR image_path = '/uploads/seed-cat.png');
UPDATE posts SET image_path = '/uploads/pet-doudou.jpg'
 WHERE title = '东湖公园的串串小狗在等一个家' AND (image_path IS NULL OR image_path = '/uploads/seed-dog.png');
UPDATE posts SET image_path = '/uploads/post-rabbit-grass.jpg'
 WHERE title = '草丛里好像有只小动物在叫' AND (image_path IS NULL OR image_path = '/uploads/seed-rabbit.png');
UPDATE posts SET image_path = '/uploads/pet-xiaoju.jpg'
 WHERE title = '楼下那只橘猫好像不怕人了' AND (image_path IS NULL OR image_path = '');

-- 3) 守护驿站 · 救助日记配图
UPDATE updates SET image_path = '/uploads/pet-xiaoju.jpg'
 WHERE title = '小橘体检通过，疫苗驱虫绝育全部完成' AND (image_path IS NULL OR image_path = '/uploads/seed-cat.png');
UPDATE updates SET image_path = '/uploads/pet-xiaoju.jpg'
 WHERE title = '小橘疫苗补种完成：体检各项正常' AND (image_path IS NULL OR image_path = '/uploads/seed-cat.png');
UPDATE updates SET image_path = '/uploads/pet-meiqiu.jpg'
 WHERE title = '煤球隔离观察中：呼吸道小感染，用药中' AND (image_path IS NULL OR image_path = '');
UPDATE updates SET image_path = '/uploads/pet-dahuang.jpg'
 WHERE title = '大黄到家一个月：成了全家的守门员' AND (image_path IS NULL OR image_path = '/uploads/seed-dog.png');
UPDATE updates SET image_path = '/uploads/pet-dahuang.jpg'
 WHERE title = '大黄近况：体重涨了 1 斤，开始学握手' AND (image_path IS NULL OR image_path = '');
UPDATE updates SET image_path = '/uploads/pet-xiaogai.jpg'
 WHERE title = '小钙补钙第 7 天：后肢开始有力，能自己爬上加热石' AND (image_path IS NULL OR image_path = '/uploads/seed-other.png');
UPDATE updates SET image_path = '/uploads/pet-naigai.jpg'
 WHERE title = '奶盖完成转让前体检，一切正常，等待新主人' AND (image_path IS NULL OR image_path = '/uploads/seed-cat.png');
UPDATE updates SET image_path = '/uploads/pet-tuanzi.jpg'
 WHERE title = '团子一周复诊：猫藓明显好转，营养补充进行中' AND (image_path IS NULL OR image_path = '');

-- 4) 爱心活动封面
UPDATE activities SET cover_image = '/uploads/activity-vet-class.jpg'
 WHERE title LIKE '文明养宠公益课堂%' AND (cover_image IS NULL OR cover_image = '/uploads/seed-other.png');
UPDATE activities SET cover_image = '/uploads/activity-rehome-birds.jpg'
 WHERE title LIKE '回顾｜秋天那场%' AND (cover_image IS NULL OR cover_image = '/uploads/seed-rabbit.png');
