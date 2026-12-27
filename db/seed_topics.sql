-- ============================================================
-- 救助专题演示数据（幂等，可重复启动）
--   救助类别（topic）：stray 流浪宠物 / home 家养宠物 / exotic 家养异宠
--   领养方式（adoption_type）：stray 流浪领养 / transfer 转让领养（主人无力抚养转给他人）
-- 说明：演示阶段数据为虚构，仅用于展示分类、筛选与联系方式。
-- ============================================================

-- 1) 家养宠物 · 转让领养（主人因出差 / 搬家 / 场地限制等原因转让）
INSERT INTO animals (name, type, status, found_location, found_at, description, health_note,
                     vaccinated, neutered, cover_image, created_by, topic, adoption_type, transfer_contact)
SELECT '奶盖', 'cat', 'available', '幸福小区 5 号楼（家养）', '2026-12-08',
       '英短蓝白，1 岁半，亲人黏人、会用猫砂。原主人长期出差无人照顾，寻找有耐心的新主人，可视频看猫。',
       '健康，已免疫已绝育', 1, 1, '/uploads/pet-naigai.jpg',
       (SELECT id FROM users WHERE username = 'center'), 'home', 'transfer', '微信：naigai_home（备注领养）'
 WHERE NOT EXISTS (SELECT 1 FROM animals WHERE name = '奶盖');

INSERT INTO animals (name, type, status, found_location, found_at, description, health_note,
                     vaccinated, neutered, cover_image, created_by, topic, adoption_type, transfer_contact)
SELECT '布丁', 'dog', 'available', '东湖路 18 号（家养）', '2026-12-05',
       '金毛串串，2 岁，性格温顺、会定点如厕、能听懂坐下和握手。原主人调去外地工作无法携带，希望找个稳定的家。',
       '健康，已免疫已绝育', 1, 1, '/uploads/pet-buding.jpg',
       (SELECT id FROM users WHERE username = 'center'), 'home', 'transfer', '电话：13800000088（王先生）'
 WHERE NOT EXISTS (SELECT 1 FROM animals WHERE name = '布丁');

INSERT INTO animals (name, type, status, found_location, found_at, description, health_note,
                     vaccinated, neutered, cover_image, created_by, topic, adoption_type, transfer_contact)
SELECT '雪球', 'other', 'available', '和平里 3 号楼（家养）', '2026-12-09',
       '垂耳兔，约 1 岁，吃提摩西草和兔粮，性格安静不怕人。家里小朋友过敏，忍痛转让，需有笼养空间和陪伴时间。',
       '健康，已驱虫', 0, 1, '/uploads/pet-xueqiu.jpg',
       (SELECT id FROM users WHERE username = 'center'), 'home', 'transfer', '微信：snowball_bunny'
 WHERE NOT EXISTS (SELECT 1 FROM animals WHERE name = '雪球');

-- 2) 家养异宠：守宫缺钙（救助中）+ 卡皮巴拉转让（待领养）
INSERT INTO animals (name, type, status, found_location, found_at, description, health_note,
                     vaccinated, neutered, cover_image, created_by, topic, adoption_type, transfer_contact)
SELECT '小钙', 'other', 'rescuing', '阳光花园 6 号楼（家养弃养）', '2026-12-11',
       '豹纹守宫，约 2 岁。前主人长期未补钙、未开加热垫，接回时四肢无力、爬行困难，现由救助中心补钙与 UVB 照射治疗中。',
       '缺钙（代谢性骨病），治疗中', 0, 0, '/uploads/pet-xiaogai.jpg',
       (SELECT id FROM users WHERE username = 'center'), 'exotic', 'stray', NULL
 WHERE NOT EXISTS (SELECT 1 FROM animals WHERE name = '小钙');

INSERT INTO animals (name, type, status, found_location, found_at, description, health_note,
                     vaccinated, neutered, cover_image, created_by, topic, adoption_type, transfer_contact)
SELECT '圆滚滚', 'other', 'available', '东湖路 22 号（家养）', '2026-12-03',
       '卡皮巴拉（水豚），约 1 岁，性格温顺亲人、爱吃牧草和蔬果。因原场地无法继续提供水池与活动空间转让，需有足够场地和饲养经验。',
       '健康', 0, 0, '/uploads/pet-gungun.jpg',
       (SELECT id FROM users WHERE username = 'center'), 'exotic', 'transfer', '微信：capy_home（备注领养）'
 WHERE NOT EXISTS (SELECT 1 FROM animals WHERE name = '圆滚滚');

-- 3) 老数据兜底：已有日记的专题与关联动物保持一致（幂等）
UPDATE updates
   SET topic = (SELECT a.topic FROM animals a WHERE a.id = updates.animal_id)
 WHERE animal_id IS NOT NULL
   AND EXISTS (SELECT 1 FROM animals a WHERE a.id = updates.animal_id AND a.topic <> updates.topic);

-- 4) 毛孩日记：家养异宠 / 家养宠物专题演示（虚构，仅首次写入）
INSERT INTO updates (animal_id, author_id, source, title, content, image_path,
                     pet_name, condition_note, rescue_status, health_info, topic, likes, created_at)
SELECT (SELECT id FROM animals WHERE name = '小钙'),
       (SELECT id FROM users WHERE username = 'center'), 'center',
       '小钙补钙第 7 天：后肢开始有力，能自己爬上加热石',
       '小钙是上周接回的豹纹守宫，前主人长期没补钙，刚来时四肢软得几乎爬不动。现在每天钙粉 + 维生素 D3、UVB 灯照射 8 小时，今天已经能自己爬上加热石了。继续观察两周，恢复后会开放领养。',
       '/uploads/pet-xiaogai.jpg', '小钙', '缺钙（代谢性骨病）恢复期', '治疗中',
       '{"vaccinated":"不适用","cold":"无","overall":"亚健康","issues":"缺钙、四肢无力、食欲偏低"}',
       'exotic', 12, '2026-12-15 10:20:00'
 WHERE NOT EXISTS (SELECT 1 FROM updates WHERE title = '小钙补钙第 7 天：后肢开始有力，能自己爬上加热石');

INSERT INTO updates (animal_id, author_id, source, title, content, image_path,
                     pet_name, condition_note, rescue_status, health_info, topic, likes, created_at)
SELECT (SELECT id FROM animals WHERE name = '奶盖'),
       (SELECT id FROM users WHERE username = 'center'), 'center',
       '奶盖完成转让前体检，一切正常，等待新主人',
       '奶盖今天在合作医院做了转让前基础体检：体温、心肺、口腔和皮肤都正常，疫苗和绝育记录齐全。原主人因长期出差转让，希望新主人能接受回访，有意向可直接按页面联系方式沟通。',
       '/uploads/pet-naigai.jpg', '奶盖', '健康，无明显异常', '待领养',
       '{"vaccinated":"已接种","cold":"无","overall":"健康","issues":"无"}',
       'home', 7, '2026-12-14 15:00:00'
 WHERE NOT EXISTS (SELECT 1 FROM updates WHERE title = '奶盖完成转让前体检，一切正常，等待新主人');
