require('dotenv').config()
const path = require('path')
const fs = require('fs')
const express = require('express')
const cors = require('cors')

// 触发数据库初始化（建库 + 种子数据）
require('./src/db')

const app = express()
app.use(cors())
app.use(express.json())
// 接口数据一律不缓存：数据库里换了封面/内容后，刷新即可看到最新结果
app.use('/api', (req, res, next) => { res.set('Cache-Control', 'no-store'); next() })

// 统一错误处理
app.use((err, req, res, next) => {
  console.error(err)
  res.status(err.status || 500).json({ code: err.status || 500, message: err.message || '服务器错误' })
})

app.get('/api/health', (req, res) => res.json({ code: 0, message: 'ok', data: { status: 'up' } }))

app.use('/api/auth', require('./src/routes/auth'))
app.use('/api/animals', require('./src/routes/animals'))
app.use('/api/rescue-records', require('./src/routes/rescue'))
app.use('/api', require('./src/routes/applications'))
app.use('/api/followups', require('./src/routes/followups'))
app.use('/api/users', require('./src/routes/users'))
app.use('/api', require('./src/routes/social'))
app.use('/api/stats', require('./src/routes/stats'))
app.use('/api', require('./src/routes/community'))
app.use('/api', require('./src/routes/updates'))
app.use('/api', require('./src/routes/activities'))
app.use('/api/org-cert', require('./src/routes/orgcert'))
app.use('/api/videos', require('./src/routes/videos'))

// 用户上传的图片（拍照 / 宠物照片）
app.use('/uploads', express.static(path.join(__dirname, 'uploads')))
app.use('/api/upload', require('./src/routes/upload'))

// 404 for unknown api
app.use('/api', (req, res) => res.status(404).json({ code: 404, message: '接口不存在' }))

// 托管构建后的前端（生产单端口）
const dist = path.join(__dirname, '..', 'frontend', 'dist')
if (fs.existsSync(dist)) {
  // 带哈希的静态资源可长期缓存；入口 index.html 禁止缓存，保证每次发版后刷新即可看到新页面
  app.use(express.static(dist, {
    index: false,
    setHeaders: (res, filePath) => {
      if (filePath.endsWith('index.html')) res.setHeader('Cache-Control', 'no-store, must-revalidate')
    }
  }))
  app.get(/^(?!\/api).*/, (req, res) => {
    res.setHeader('Cache-Control', 'no-store, must-revalidate')
    res.setHeader('Pragma', 'no-cache')
    res.setHeader('Expires', '0')
    res.sendFile(path.join(dist, 'index.html'))
  })
}

const PORT = process.env.PORT || 3000
app.listen(PORT, '0.0.0.0', () => console.log(`API listening on 0.0.0.0:${PORT}`))
