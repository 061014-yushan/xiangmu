-- 救助中心动态演示数据（幂等补种）：认证机构发布的「宠物近照 + 病况 + 体检项 + 救助情况」
-- health_info 为 JSON 字符串：vaccinated 疫苗 / cold 感冒呼吸道 / overall 整体健康 / issues 具体异常项
-- 演示阶段体检结论均为虚构，仅用于展示平台字段与版式。

INSERT INTO updates
  (animal_id, author_id, source, title, content, image_path,
   pet_name, condition_note, rescue_status, health_info, likes, created_at)
SELECT NULL, (SELECT id FROM users WHERE username='center'), 'center',
       '团子入院体检：确诊猫藓，同步查出轻度缺钙',
       '今天给新接回的布偶猫「团子」做了入院全套体检。除了肉眼可见的腹部猫藓，血常规与生化还提示轻度缺钙和营养不良，暂时没有呼吸道感染。已安排单独隔离、外用抗真菌药和营养补充，两周后复诊；疫苗需等皮肤状况稳定后再补种。',
       '/uploads/center-update-ringworm.jpg',
       '团子', '腹部及耳后猫藓伴局部脱毛', '治疗中',
       '{"vaccinated":"未接种","cold":"无","overall":"需治疗","issues":"猫藓、轻度缺钙、营养不良"}',
       26, '2026-12-16 11:20:00'
 WHERE NOT EXISTS (SELECT 1 FROM updates WHERE title = '团子入院体检：确诊猫藓，同步查出轻度缺钙');

INSERT INTO updates
  (animal_id, author_id, source, title, content, image_path,
   pet_name, condition_note, rescue_status, health_info, likes, created_at)
SELECT NULL, (SELECT id FROM users WHERE username='center'), 'center',
       '团子一周复诊：猫藓明显好转，营养补充进行中',
       '复诊记录：皮肤患处开始长出新毛，真菌检查转弱阳性，精神和食欲都正常，无咳嗽流涕等感冒症状。钙剂与高蛋白处方粮继续使用，体重回升 120g。整体从「需治疗」调整为「亚健康」，预计再观察两周即可进入待领养名单。',
       '/uploads/pet-tuanzi.jpg',
       '团子', '猫藓好转，仍有轻度缺钙', '康复中',
       '{"vaccinated":"待补种","cold":"无","overall":"亚健康","issues":"猫藓（好转）、轻度缺钙"}',
       14, '2026-12-17 09:05:00'
 WHERE NOT EXISTS (SELECT 1 FROM updates WHERE title = '团子一周复诊：猫藓明显好转，营养补充进行中');

INSERT INTO updates
  (animal_id, author_id, source, title, content, image_path,
   pet_name, condition_note, rescue_status, health_info, likes, created_at)
SELECT 1, (SELECT id FROM users WHERE username='center'), 'center',
       '小橘疫苗补种完成：体检各项正常',
       '小橘今天完成第二针猫三联补种，观察半小时无过敏反应。体检复查：体温、心肺、皮肤均正常，无猫藓复发、无感冒症状，营养状况良好。救助流程到此闭环，转入待领养名单，欢迎预约见面。',
       '/uploads/pet-xiaoju.jpg',
       '小橘', '无异常，疫苗后观察正常', '待领养',
       '{"vaccinated":"已接种","cold":"无","overall":"健康","issues":"无"}',
       31, '2026-12-15 15:40:00'
 WHERE NOT EXISTS (SELECT 1 FROM updates WHERE title = '小橘疫苗补种完成：体检各项正常');
