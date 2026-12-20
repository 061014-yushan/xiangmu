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
export const adoptionLabel = (t) => ADOPTION_TYPES[t]?.label || '流浪领养'
export const animalTypeText = (t) => (t === 'cat' ? '猫' : t === 'dog' ? '狗' : '其他')
