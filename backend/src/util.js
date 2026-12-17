function pad(n) { return String(n).padStart(2, '0') }

function fmt(d) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`
}

function now() { return fmt(new Date()) }
function today() { return now().slice(0, 10) }
function addDays(n) { const d = new Date(); d.setDate(d.getDate() + n); return fmt(d).slice(0, 10) }

module.exports = { now, today, addDays }
