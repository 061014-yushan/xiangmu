-- 评论热度演示数据（幂等）：用于展示「高赞 + 最新靠前、久无互动逐渐下沉」的排序
-- 仅在 likes=0（未初始化）时补演示点赞数，不覆盖用户后续真实点赞

-- 帖子 1 下的两条老评论：一条高赞、一条中赞
UPDATE post_comments SET likes=12 WHERE id=1 AND likes=0;
UPDATE post_comments SET likes=5  WHERE id=2 AND likes=0;
UPDATE post_comments SET likes=4  WHERE id=3 AND likes=0;
UPDATE post_comments SET likes=2  WHERE id=4 AND likes=0;

-- 帖子 2 下补几条不同时间 / 不同点赞数的评论，便于直观看到热度排序
INSERT INTO post_comments (post_id, author_id, content, likes, created_at)
SELECT 2, 1, '已经联系志愿者，今晚先安置到临时猫窝，明早送医院做体检。', 9, '2026-12-16 10:00:00'
 WHERE NOT EXISTS (SELECT 1 FROM post_comments WHERE post_id=2 AND content='已经联系志愿者，今晚先安置到临时猫窝，明早送医院做体检。');

INSERT INTO post_comments (post_id, author_id, content, likes, created_at)
SELECT 2, 2, '我带了猫粮和航空箱，马上到，先别急着挪动它。', 3, '2026-12-16 11:30:00'
 WHERE NOT EXISTS (SELECT 1 FROM post_comments WHERE post_id=2 AND content='我带了猫粮和航空箱，马上到，先别急着挪动它。');

INSERT INTO post_comments (post_id, author_id, content, likes, created_at)
SELECT 2, 3, '附近好像还有一只小的，谁能一起过来看看？', 1, '2026-12-17 09:00:00'
 WHERE NOT EXISTS (SELECT 1 FROM post_comments WHERE post_id=2 AND content='附近好像还有一只小的，谁能一起过来看看？');
