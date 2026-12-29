// 救助类别（专题）与领养方式 的统一文案 / 样式配置
import { assetUrl } from './assets'

export const TOPICS = {
  stray: {
    key: 'stray', label: '街角守望', ico: '🐕', cls: 'stray',
    image: assetUrl('/uploads/topic-stray.jpg'), pos: '50% 42%',
    short: '流浪猫狗等',
    desc: '守望街角、小区、公园里的流浪猫狗，给它们一处落脚的地方',
    examples: '流浪猫 · 流浪狗 · 走失宠物'
  },
  home: {
    key: 'home', label: '宠爱接力', ico: '🏠', cls: 'home',
    images: [assetUrl('/uploads/topic-home-1.jpg'), assetUrl('/uploads/topic-home-2.jpg')], pos: '50% 36%',
    short: '家养猫狗兔鸟',
    desc: '因出差、搬家、过敏等原因无法继续饲养，把心爱的毛孩托付给下一个家',
    examples: '猫咪 · 狗狗 · 兔子 · 鸟类'
  },
  exotic: {
    key: 'exotic', label: '异宠守护', ico: '🦎', cls: 'exotic',
    image: assetUrl('/uploads/topic-exotic-2.jpg'), pos: '50% 30%',
    short: '守宫 / 卡皮 / 爬宠',
    desc: '守宫缺钙、卡皮巴拉、蜥蜴、鹦鹉等特别伙伴的救助与守护',
    examples: '守宫 · 卡皮巴拉 · 蜥蜴 · 鹦鹉'
  },
  other: {
    key: 'other', label: '其他', ico: '🐾', cls: 'other',
    short: '未归类救助',
    desc: '暂时无法归入以上三类，或类别待确认的毛孩救助',
    examples: '未识别 · 类别待确认'
  }
}
export const TOPIC_LIST = Object.values(TOPICS)
// 专题背景图列表：单图 image / 多图 images 统一成数组，供背景板组件使用
export const topicImages = (t) => (t?.images?.length ? t.images : t?.image ? [t.image] : [])

export const ADOPTION_TYPES = {
  stray: {
    key: 'stray', label: '流浪领养', ico: '🏕️', cls: 'stray',
    desc: '流浪动物经救助、体检后开放领养，可在详情页在线提交领养申请'
  },
  transfer: {
    key: 'transfer', label: '转让领养', ico: '🔁', cls: 'transfer',
    desc: '原主人无力继续饲养，转让给靠谱的新主人，详情页直接展示联系方式'
  }
}
export const ADOPTION_LIST = Object.values(ADOPTION_TYPES)

export const topicLabel = (t) => TOPICS[t]?.label || '街角守望'

// 未从专题入口进入登记页时，按表单内容自动识别所属专题；识别不出来归入「其他」
const TOPIC_EXOTIC_RE = /(守宫|蜥蜴|蜥|变色龙|壁虎|蛇|龟|鳖|蛙|蜘蛛|蝎|蜈蚣|卡皮巴拉|水豚|蜜袋鼯|刺猬|貂|鱼|锦鲤|虾|蟹|鹦鹉|八哥|玄凤|虎皮|文鸟|鸽)/i
const TOPIC_HOME_RE = /(兔|仓鼠|龙猫|豚鼠|荷兰猪|鸟|金丝雀|柯尔鸭|宠物猪|小香猪)/i
const TOPIC_CATDOG_RE = /(猫|狗|犬|喵|汪)/i
export function guessTopic({ type, typeOther, name, desc, adoptionType } = {}) {
  const rawType = String(type || '')
  const customType = [['cat', 'dog', 'other'].includes(rawType) ? '' : rawType, typeOther || ''].join(' ').trim()
  const text = `${name || ''} ${customType} ${desc || ''}`.trim()
  // 原主人转让 / 送养，多为家养宠物 → 宠爱接力
  if (adoptionType === 'transfer') return 'home'
  // 异宠关键词优先（守宫、蜥蜴、蛇、龟、鹦鹉、卡皮巴拉等）→ 异宠守护
  if (TOPIC_EXOTIC_RE.test(customType) || (!['cat', 'dog'].includes(rawType) && TOPIC_EXOTIC_RE.test(text))) return 'exotic'
  // 猫、狗或文字里明确提到猫狗 → 街角守望
  if (rawType === 'cat' || rawType === 'dog' || TOPIC_CATDOG_RE.test(text)) return 'stray'
  // 兔、鸟、仓鼠、龙猫等家养小宠 → 宠爱接力
  if (TOPIC_HOME_RE.test(text)) return 'home'
  return 'other'
}
export const adoptionLabel = (t) => ADOPTION_TYPES[t]?.label || '流浪领养'
// 类型：cat / dog / other 为内置值；「其他」时允许把用户填写的具体类型（如 兔子、鹦鹉）直接存进 type
export const animalTypeText = (t) => {
  if (!t || t === 'other') return '其他'
  if (t === 'cat') return '猫'
  if (t === 'dog') return '狗'
  return String(t)
}
// 常见「其他」类型，供输入时联想 / 快速选择
export const OTHER_TYPE_PRESETS = ['兔子', '鹦鹉', '乌龟', '仓鼠', '龙猫', '荷兰猪', '守宫', '蜥蜴', '金鱼', '刺猬', '貂', '蛇']
// 按类型取一个合适的 emoji（没有封面图时的占位）
export const animalTypeEmoji = (t, topic) => {
  if (t === 'cat') return '🐱'
  if (t === 'dog') return '🐶'
  const s = String(t || '')
  if (/兔/.test(s)) return '🐰'
  if (/(鸟|鹦鹉|雀|鸽|鸡|鸭|鹅)/.test(s)) return '🦜'
  if (/(龟|鳖)/.test(s)) return '🐢'
  if (/(仓鼠|鼠|龙猫|豚鼠|荷兰猪)/.test(s)) return '🐹'
  if (/(守宫|蜥|蛇|壁虎|爬)/.test(s)) return '🦎'
  if (/(鱼|虾|蟹|龟)/.test(s)) return '🐠'
  if (/貂/.test(s)) return '🦦'
  if (/刺猬/.test(s)) return '🦔'
  if (topic === 'exotic') return '🦎'
  return '🐾'
}
