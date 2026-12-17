const router = require('express').Router()
const path = require('path')
const fs = require('fs')
const multer = require('multer')
const { authRequired, verifiedRequired } = require('../auth')

const uploadsDir = path.join(__dirname, '..', '..', 'uploads')
if (!fs.existsSync(uploadsDir)) fs.mkdirSync(uploadsDir, { recursive: true })

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, uploadsDir),
  filename: (req, file, cb) => {
    const ext = (path.extname(file.originalname) || '.jpg').toLowerCase().slice(0, 6)
    cb(null, `${Date.now()}_${Math.random().toString(36).slice(2, 8)}${ext}`)
  }
})

const upload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 }, // 5MB
  fileFilter: (req, file, cb) => {
    if (/^image\/(jpe?g|png|webp|gif)$/i.test(file.mimetype)) cb(null, true)
    else cb(new Error('仅支持 jpg / png / webp / gif 图片'))
  }
})

// 拍照 / 图片上传（需登录 + 已实名）
router.post('/', authRequired, verifiedRequired(), upload.single('file'), (req, res) => {
  if (!req.file) return res.status(422).json({ code: 422, message: '请选择图片文件' })
  res.json({ code: 0, message: 'ok', data: { url: `/uploads/${req.file.filename}` } })
})

module.exports = router
