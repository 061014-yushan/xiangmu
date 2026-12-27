-- ============================================================
-- 初始化演示数据（SQLite 版）
-- 说明：密码哈希示例用 $2a$10$... 占位；实际运行时由后端
--       启动 seed 脚本用 bcrypt 重新写入，这里给出测试账号明文：
--   admin     / Admin@123      （管理员）
--   volunteer / Volunteer@123  （志愿者）
--   resident  / Resident@123   （居民，领养人）
-- ============================================================
PRAGMA foreign_keys = ON;

-- 用户（id 1/2/3 固定，方便脚本引用）
INSERT OR IGNORE INTO users (id, username, password_hash, name, role, phone) VALUES
  (1, 'admin',     '$2b$10$PLACEHOLDER_HASH_ADMIN',     '救助站管理员', 'admin',     '13800000001'),
  (2, 'volunteer', '$2b$10$PLACEHOLDER_HASH_VOLUNTEER', '社区志愿者小李', 'volunteer', '13800000002'),
  (3, 'resident',  '$2b$10$PLACEHOLDER_HASH_RESIDENT',  '居民王女士',   'user',      '13800000003');

-- 动物档案（覆盖各状态，便于演示筛选与状态机）
INSERT INTO animals (id, name, type, status, found_location, found_at, description, health_note, vaccinated, neutered, cover_image, created_by) VALUES
  (1, '小橘', 'cat', 'available', '幸福小区3号楼下',  '2026-11-20', '橘猫，约1岁，亲人', '健康，已驱虫', 1, 1, '/uploads/pet-xiaoju.jpg', 2),
  (2, '煤球', 'cat', 'rescuing',  '阳光花园车库',    '2026-12-01', '黑猫，胆小',       '待送医检查',   0, 0, '/uploads/pet-meiqiu.jpg', 2),
  (3, '大黄', 'dog', 'adopted',   '人民路菜市场后门', '2026-10-15', '土狗，性格温顺',   '健康',         1, 1, '/uploads/pet-dahuang.jpg', 1),
  (4, '小雪', 'cat', 'observed',  '和平里1号楼门口',  '2026-12-10', '白色长毛猫，疑似走失', '—',         0, 0, '/uploads/pet-xiaoxue.jpg', 3),
  (5, '豆豆', 'dog', 'available', '东湖公园南门',    '2026-11-28', '串串幼犬，约3个月', '轻微皮肤病，治疗中', 1, 0, '/uploads/pet-doudou.jpg', 2);

-- 救助记录（时间线）
INSERT INTO rescue_records (animal_id, rescuer_id, action, description, created_at) VALUES
  (1, 2, '发现',   '3号楼热心居民发现并联系志愿者', '2026-11-20 09:00:00'),
  (1, 2, '接回',   '带回临时安置点',               '2026-11-20 14:30:00'),
  (1, 1, '疫苗',   '完成首针疫苗与驱虫',           '2026-11-22 10:00:00'),
  (1, 1, '绝育',   '完成绝育手术，恢复良好',       '2026-11-25 15:00:00'),
  (2, 2, '发现',   '车库内发现，投喂三天后尝试接近', '2026-12-01 18:20:00'),
  (3, 1, '发现',   '菜市场后门流浪狗',             '2026-10-15 08:00:00'),
  (3, 1, '疫苗',   '完成疫苗',                     '2026-10-18 10:00:00');

-- 领养申请（大黄已通过并完成领养；小橘有一条待审核）
INSERT INTO adoption_applications (id, animal_id, applicant_id, reason, contact, status, reviewer_id, reviewed_at, adopted_at, created_at) VALUES
  (1, 3, 3, '家里有院子，想给大黄一个稳定的家，有养狗经验。', '13800000003', 'approved', 1, '2026-10-20 10:00:00', '2026-10-22', '2026-10-19 20:00:00'),
  (2, 1, 3, '喜欢橘猫，住处可以养猫，家人同意。',             '13800000003', 'pending',  NULL, NULL, NULL, '2026-12-05 21:00:00');

-- 回访记录（对应已领养的大黄，due_date 已到期未回访 → 演示"待回访"提醒）
INSERT INTO followups (animal_id, application_id, followup_by, due_date, done_date, result, note) VALUES
  (3, 1, 1, '2026-11-22', NULL, NULL, NULL);

-- 社区演示：测试用户视为已实名
UPDATE users SET verified = 1, verified_at = '2026-11-01 09:00:00', real_name = '演示管理员'   WHERE id = 1;
UPDATE users SET verified = 1, verified_at = '2026-11-01 09:00:00', real_name = '志愿者小李' WHERE id = 2;
UPDATE users SET verified = 1, verified_at = '2026-11-01 09:00:00', real_name = '王女士'     WHERE id = 3;

-- 社区动态（配图为 backend/uploads 下对应的真实宠物照片）
INSERT INTO posts (id, author_id, title, content, image_path, tags, category, category_src, likes, created_at) VALUES
  (1, 3, '小区门口捡到一只受伤的小橘猫',   '前腿被玻璃划伤了，我先用湿巾擦了血，谁有救助经验帮帮忙？',          '/uploads/pet-xiaoju.jpg',    '小猫,小区门口,急需救助', '猫咪', 'tags', 12, '2026-12-14 08:30:00'),
  (2, 2, '已接走：车库里的黑猫煤球',       '投喂了三天终于敢靠近了，已送救助站检查，谢谢大家围观。',              '/uploads/pet-meiqiu.jpg',    '黑猫,救助成功',         '猫咪', 'tags', 25, '2026-12-02 20:10:00'),
  (3, 3, '东湖公园的串串小狗在等一个家',   '疫苗绝育都做好了，性格超好，想领养的朋友看过来。',                    '/uploads/pet-doudou.jpg',    '小狗,待领养',           '狗狗', 'tags', 18, '2026-12-12 15:40:00'),
  (4, 2, '草丛里好像有只小动物在叫',       '听声音像小兔子，暂时没找到，有看到的朋友吗？',                        '/uploads/post-rabbit-grass.jpg', '',              '兔子', 'ai',   5,  '2026-12-15 19:22:00'),
  (5, 3, '楼下那只橘猫好像不怕人了',       '每天傍晚都在花坛边，喂了火腿肠居然吃了，太可爱了。',                  '/uploads/pet-xiaoju.jpg',  '橘猫',                 '猫咪', 'tags', 9,  '2026-12-16 07:50:00');

-- 社区评论
INSERT INTO post_comments (post_id, author_id, content, created_at) VALUES
  (1, 2, '我在附近，现在过去。你拍个定位发群里，别让它跑掉。', '2026-12-14 09:05:00'),
  (1, 1, '收到，救助车已出发，先给小猫垫个毯子保暖。',         '2026-12-14 09:20:00'),
  (3, 3, '已联系领养意向家庭，这周六过来看豆豆。',             '2026-12-12 18:00:00'),
  (4, 3, '我也听到了！是不是在 3 号楼后面？',                  '2026-12-15 20:11:00');

-- 毛孩日记（救助中心动态 + 领养人分享）
INSERT INTO updates (id, animal_id, author_id, source, title, content, image_path, likes, created_at) VALUES
  (1, 1, 2, 'center',  '小橘体检通过，疫苗驱虫绝育全部完成',
   '小橘的全面体检结果出来了：一切健康！疫苗已打满、完成驱虫和绝育，恢复得很好。现在性格越来越亲人，会主动蹭人，适合有经验的家庭领养，欢迎预约来院里见面。',
   '/uploads/pet-xiaoju.jpg', 18, '2026-12-10 10:00:00'),
  (2, 2, 1, 'center',  '煤球隔离观察中：呼吸道小感染，用药中',
   '煤球送站检查后确诊轻微上呼吸道感染，目前用药治疗，精神一天天好起来。它刚来时特别胆小躲在笼后，这两天已经开始摇尾巴讨食了，进步很大。',
   '/uploads/pet-meiqiu.jpg', 9, '2026-12-13 16:40:00'),
  (3, 3, 3, 'adopter', '大黄到家一个月：成了全家的守门员',
   '大黄接回家正好一个月！从最初躲在床底到现在每天在门口等我们下班，毛发也养得油光水滑。它和家里的小朋友相处得很好，谢谢救助团队当初的照顾和后续回访。',
   '/uploads/pet-dahuang.jpg', 32, '2026-12-08 20:30:00'),
  (4, 3, 3, 'adopter', '大黄近况：体重涨了 1 斤，开始学握手',
   '上个月的大黄还有点瘦，现在已经圆了一圈，体重涨了 1 斤。每天散步两趟，还教会了握手和转圈。附上今天的"工作照"，它现在觉得自己是看家主力。',
   '/uploads/pet-dahuang.jpg', 15, '2026-12-15 19:00:00');
