// 关注 / 私信公共规则（本地 Express 与 Edge Function 保持同一套业务语义）
//
// 规则：
//   1. 必须先关注对方，才能主动给 TA 发私信；对方给你发过消息后，你无需回关也可以回复；
//   2. 单向关注（未互关）时一轮只能发 1 条：发出后要等对方回复，才能继续发下一条；
//   3. 双方互相关注（双向关注）后不再限制条数；
//   4. 取关导致不再是互关时，恢复「一轮 1 条、等对方回复」的节奏（不会清空历史消息）。

function buildRelation(isFollowing, followsMe, sentCount, lastSender = null, hasReceived = false, anonymous = false) {
  const is_following = !!isFollowing
  const follows_me = !!followsMe
  const mutual = is_following && follows_me
  const sent_count = Number(sentCount) || 0
  const has_received = !!hasReceived
  const last_sender = lastSender === 'me' || lastSender === 'them' ? lastSender : null

  // 未互关时：
  //   - 已关注对方可以发起第一条；
  //   - 对方给我发过消息，我就可以回复（无需先回关）；
  //   - 但如果最后一条是我发的，就必须等对方回复后才能继续。
  const maySend = mutual || ((is_following || has_received) && last_sender !== 'me')
  const can_send = !anonymous && maySend

  let reason = 'ok'
  if (anonymous) reason = 'login_required'
  else if (!can_send) {
    if (last_sender === 'me') reason = 'waiting_reply'
    else if (!is_following) reason = follows_me ? 'follow_back' : 'need_follow'
    else reason = 'waiting_reply'
  }

  return {
    is_following,
    follows_me,
    mutual,
    sent_count,
    has_received,
    last_sender,
    // 互关后不限条数，remaining 为 null；否则表示这一轮还能发几条（0 或 1）
    remaining: mutual ? null : (can_send ? 1 : 0),
    can_send,
    reason
  }
}

// 当前登录用户 meId 对 otherId 的关注 / 私信额度关系；meId 为空表示游客
function relationOf(db, meId, otherId) {
  if (!meId) return buildRelation(false, false, 0, null, false, true)
  const isFollowing = !!db.prepare(
    'SELECT 1 AS x FROM follows WHERE follower_id=? AND following_id=?'
  ).get(meId, otherId)
  const followsMe = !!db.prepare(
    'SELECT 1 AS x FROM follows WHERE follower_id=? AND following_id=?'
  ).get(otherId, meId)
  const sent = db.prepare(
    'SELECT COUNT(*) AS n FROM messages WHERE sender_id=? AND receiver_id=?'
  ).get(meId, otherId).n
  const received = db.prepare(
    'SELECT COUNT(*) AS n FROM messages WHERE sender_id=? AND receiver_id=?'
  ).get(otherId, meId).n
  const last = db.prepare(
    `SELECT sender_id FROM messages
      WHERE (sender_id=? AND receiver_id=?) OR (sender_id=? AND receiver_id=?)
      ORDER BY id DESC LIMIT 1`
  ).get(meId, otherId, otherId, meId)
  const lastSender = last ? (last.sender_id === meId ? 'me' : 'them') : null
  return buildRelation(isFollowing, followsMe, sent, lastSender, received > 0)
}

function followCounts(db, userId) {
  const followers = db.prepare('SELECT COUNT(*) AS n FROM follows WHERE following_id=?').get(userId).n
  const following = db.prepare('SELECT COUNT(*) AS n FROM follows WHERE follower_id=?').get(userId).n
  return { followers, following }
}

module.exports = { buildRelation, relationOf, followCounts }
