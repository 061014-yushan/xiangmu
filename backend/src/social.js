// 关注 / 私信公共规则（本地 Express 与 Edge Function 保持同一套业务语义）
//
// 规则：
//   1. 必须先关注对方，才能给 TA 发私信；
//   2. 对方回关（互相关注）之前，发送方最多只能发 1 条消息；
//   3. 对方回关后（互相关注）不再限制条数；
//   4. 取关后如果不再是互关状态，会重新按「最多 1 条」判断（已发过则不能再发）。

const MAX_UNMUTUAL_MESSAGES = 1

function buildRelation(isFollowing, followsMe, sentCount, anonymous = false) {
  const is_following = !!isFollowing
  const follows_me = !!followsMe
  const mutual = is_following && follows_me
  const sent_count = Number(sentCount) || 0
  const can_send = !anonymous && is_following && (mutual || sent_count < MAX_UNMUTUAL_MESSAGES)
  let reason = 'ok'
  if (anonymous) reason = 'login_required'
  else if (!is_following) reason = follows_me ? 'follow_back' : 'need_follow'
  else if (!mutual && sent_count >= MAX_UNMUTUAL_MESSAGES) reason = 'limit_reached'
  return {
    is_following,
    follows_me,
    mutual,
    sent_count,
    // 互关后不限条数，remaining 为 null；否则表示回关前还剩几条可发
    remaining: mutual ? null : Math.max(0, MAX_UNMUTUAL_MESSAGES - sent_count),
    can_send,
    reason
  }
}

// 当前登录用户 meId 对 otherId 的关注 / 私信额度关系；meId 为空表示游客
function relationOf(db, meId, otherId) {
  if (!meId) return buildRelation(false, false, 0, true)
  const isFollowing = !!db.prepare(
    'SELECT 1 AS x FROM follows WHERE follower_id=? AND following_id=?'
  ).get(meId, otherId)
  const followsMe = !!db.prepare(
    'SELECT 1 AS x FROM follows WHERE follower_id=? AND following_id=?'
  ).get(otherId, meId)
  const sent = db.prepare(
    'SELECT COUNT(*) AS n FROM messages WHERE sender_id=? AND receiver_id=?'
  ).get(meId, otherId).n
  return buildRelation(isFollowing, followsMe, sent)
}

function followCounts(db, userId) {
  const followers = db.prepare('SELECT COUNT(*) AS n FROM follows WHERE following_id=?').get(userId).n
  const following = db.prepare('SELECT COUNT(*) AS n FROM follows WHERE follower_id=?').get(userId).n
  return { followers, following }
}

module.exports = { MAX_UNMUTUAL_MESSAGES, buildRelation, relationOf, followCounts }
