-- 企业 / 机构认证演示数据（幂等）：手机号注册的机构账号 + 一条待审核申请
-- 说明：演示平台阶段不接真实工商核验，机构信息为虚构，审核由管理员在平台上完成。

-- 1) 已通过认证的机构账号：center / Center@123（密码哈希由 db.js 统一替换为 bcrypt）
INSERT INTO users (username, password_hash, name, role, phone, real_name, id_card,
                   verified, verified_at, org_verified, org_name)
SELECT 'center', 'PLACEHOLDER', '暖爪救助中心', 'user', '13900001234', '机构管理员', NULL,
       1, datetime('now','localtime'), 1, '暖爪流浪动物救助中心'
 WHERE NOT EXISTS (SELECT 1 FROM users WHERE username = 'center');

INSERT INTO org_certifications
  (user_id, org_name, license_no, contact_name, contact_phone, address, description,
   status, review_note, reviewer_id, reviewed_at, created_at)
SELECT u.id, '暖爪流浪动物救助中心', '91310000MA1K0000XA', '林医生', '13900001234',
       '幸福小区南门 2 号 · 救助站',
       '社区流浪猫犬接收、隔离体检、绝育疫苗与领养对接，固定合作宠物医院 1 家。',
       'approved', '资质与场地核验通过，予以认证',
       (SELECT id FROM users WHERE username = 'admin'),
       '2026-12-01 09:30:00', '2026-11-28 10:00:00'
  FROM users u
 WHERE u.username = 'center'
   AND NOT EXISTS (SELECT 1 FROM org_certifications c WHERE c.user_id = u.id);

-- 2) 普通居民提交的待审核申请（用于演示管理员审核流程）
INSERT INTO org_certifications
  (user_id, org_name, license_no, contact_name, contact_phone, address, description,
   status, created_at)
SELECT u.id, '社区毛孩守护小队', '91310000MA1K0000XB', '王阿姨', '13800000003',
       '幸福小区 5 号楼活动室',
       '居民自发组成的社区救助小组，负责片区流浪猫喂食与临时安置，申请机构认证以便发布救助动态。',
       'pending', '2026-12-16 14:20:00'
  FROM users u
 WHERE u.username = 'resident'
   AND NOT EXISTS (SELECT 1 FROM org_certifications c WHERE c.user_id = u.id);
