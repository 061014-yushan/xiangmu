const router = require('express').Router()
const db = require('../db')
const { authRequired, roleRequired } = require('../auth')

function pad(n) { return String(n).padStart(2, '0') }
function localDate(d) { return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}` }

// 总览
router.get('/overview', authRequired, roleRequired('admin'), (req, res) => {
  const total = db.prepare('SELECT COUNT(*) n FROM animals').get().n
  const byStatus = {}
  db.prepare('SELECT status,COUNT(*) n FROM animals GROUP BY status').all().forEach(r => byStatus[r.status] = r.n)
  const byType = {}
  db.prepare('SELECT type,COUNT(*) n FROM animals GROUP BY type').all().forEach(r => byType[r.type] = r.n)
  const adopted = byStatus.adopted || 0
  const pendingApps = db.prepare("SELECT COUNT(*) n FROM adoption_applications WHERE status='pending'").get().n
  const dueFu = db.prepare("SELECT COUNT(*) n FROM followups WHERE done_date IS NULL AND due_date<=date('now','localtime')").get().n
  res.json({ code: 0, message: 'ok', data: { totalAnimals: total, byStatus, byType, adoptionRate: total ? Math.round(adopted / total * 100) : 0, pendingApplications: pendingApps, dueFollowups: dueFu } })
})

// 近 N 天趋势
router.get('/trend', authRequired, roleRequired('admin'), (req, res) => {
  const days = Math.min(parseInt(req.query.days) || 30, 90)
  const rescues = db.prepare("SELECT date(created_at) d, COUNT(*) n FROM rescue_records WHERE date(created_at)>=date('now','localtime',?) GROUP BY d").all(`-${days} day`)
  const adoptions = db.prepare("SELECT date(reviewed_at) d, COUNT(*) n FROM adoption_applications WHERE status='approved' AND reviewed_at IS NOT NULL AND date(reviewed_at)>=date('now','localtime',?) GROUP BY d").all(`-${days} day`)
  const map = {}
  for (let i = days - 1; i >= 0; i--) { const dt = localDate(new Date(Date.now() - i * 86400000)); map[dt] = { date: dt, rescues: 0, adoptions: 0 } }
  rescues.forEach(r => { if (map[r.d]) map[r.d].rescues = r.n })
  adoptions.forEach(r => { if (map[r.d]) map[r.d].adoptions = r.n })
  res.json({ code: 0, message: 'ok', data: Object.values(map) })
})

module.exports = router
