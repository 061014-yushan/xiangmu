-- 活动封面同步（幂等）：老库补 cover_images 列后，把演示活动封面换成用户提供的实拍图
-- 仅在 cover_images 尚未初始化时执行，之后用户在平台上做的修改不会被覆盖

-- 志愿招募封面换成用户提供的无水印实拍图（仅替换旧的占位图，不覆盖用户后续修改）
UPDATE activities SET cover_image='/uploads/activity-tnr-kittens.jpg', cover_images=''
 WHERE id=1 AND cover_image='/uploads/1797478498176_tahomb.webp';

UPDATE activities SET cover_image='/uploads/activity-adoption-day.jpg', cover_images=''
 WHERE id=3 AND (cover_images IS NULL OR cover_images='');

UPDATE activities SET cover_image='/uploads/activity-warm-nest-1.jpg',
  cover_images='/uploads/activity-warm-nest-1.jpg,/uploads/activity-warm-nest-2.jpg,/uploads/activity-warm-nest-3.jpg'
 WHERE id=2 AND (cover_images IS NULL OR cover_images='');
