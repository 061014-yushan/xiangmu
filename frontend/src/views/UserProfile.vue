<template>
  <div v-if="d">
    <!-- 用户信息卡（抖音式布局：背景图 → 头像+昵称 → 数据行 → 按钮行 → 简介） -->
    <div class="card prof-head">
      <!-- 主页背景图：用户可自行更换，未设置时使用系统默认统一背景 -->
      <div class="prof-cover" :class="{ 'has-custom': !!d.user.cover }">
        <img v-if="d.user.cover" :src="assetUrl(d.user.cover)" class="prof-cover-img" alt="主页背景" />
        <img v-else :src="defaultCover" class="prof-cover-img" alt="默认主页背景" />
      </div>

      <div class="prof-body">
      <div class="prof-top">
        <span class="prof-avatar">
          <img v-if="d.user.avatar" :src="assetUrl(d.user.avatar)" :alt="d.user.name" />
          <template v-else>{{ (d.user.name || 'U').slice(0, 1) }}</template>
        </span>
        <div class="prof-info">
          <div class="prof-name">
            <h2>{{ d.user.name }}</h2>
            <span class="chip">{{ ROLE[d.user.role] || d.user.role }}</span>
            <span v-if="d.user.verified" class="badge-verified">✓ 已实名</span>
            <span v-if="d.user.org_verified" class="badge-org" :title="d.user.org_name">🏥 {{ d.user.org_name || '认证机构' }}</span>
          </div>
          <p class="prof-meta muted small">毛孩号：{{ d.user.pet_no || route.params.id }} · {{ fmtDate(d.user.created_at) }} 加入毛孩之家</p>
        </div>
      </div>

      <div class="prof-stats">
        <div><b>{{ d.counts.likes }}</b><span>获赞</span></div>
        <button v-if="!followersHidden" type="button" class="prof-stat" title="查看粉丝（关注者）" @click="openFollowList('followers')">
          <b>{{ d.followers ?? 0 }}</b><span>粉丝</span>
        </button>
        <div v-else class="prof-stat" title="该用户未开放粉丝列表">
          <b>私密</b><span>粉丝</span>
        </div>
        <button type="button" class="prof-stat" title="查看关注" @click="openFollowList('following')">
          <b>{{ d.following ?? 0 }}</b><span>关注</span>
        </button>
        <div v-if="isMe" class="prof-stats-actions">
          <button type="button" class="btn sm ghost" @click="openEdit">编辑资料</button>
          <button type="button" class="btn sm ghost" @click="openSettings">设置</button>
        </div>
      </div>

      <div v-if="!isMe" class="prof-actions">
        <button type="button" class="btn sm" :class="{ ghost: follow.is_following }" :disabled="followBusy"
                :title="follow.is_following ? '点击取消关注' : ''" @click="toggleFollow">
          {{ followBtnText }}
        </button>
        <button type="button" class="btn sm ghost" :disabled="followBusy" @click="openChat">{{ chatBtnText }}</button>
        <span v-if="follow.mutual" class="tag approved">🤝 已互相关注</span>
        <span v-else-if="follow.follows_me" class="tag available">👋 TA 关注了你</span>
      </div>

      <p v-if="d.user.bio" class="prof-bio">{{ d.user.bio }}</p>
      <p v-else-if="isMe" class="muted small prof-bio-empty">还没有填写简介，点击「编辑资料」写一句吧</p>
      </div>

      <!-- 背景图操作按钮：放在内容层之上，避免被 .prof-body 遮挡无法点击 -->
      <div v-if="isMe" class="prof-cover-acts">
        <button type="button" class="prof-cover-btn" :disabled="coverBusy" @click="openCoverPicker">
          {{ coverBusy ? '处理中…' : '🖼 更换背景' }}
        </button>
      </div>
      <input ref="coverInput" type="file" accept="image/*" hidden @change="onCoverFile" />
    </div>

    <!-- 我的登记与申请（仅本人可见：从顶部收拢到「我的」） -->
    <div v-if="isMe" class="card prof-quick">
      <div class="prof-quick-title">我的登记与申请</div>
      <div class="prof-quick-grid">
        <router-link to="/my/applications" class="prof-quick-item">
          <span class="pq-ico">🧾</span><b>我的申请</b><small>我提交的领养申请</small>
        </router-link>
        <router-link to="/rescues/new" class="prof-quick-item">
          <span class="pq-ico">📝</span><b>救助登记</b><small>登记毛孩 / 领养</small>
        </router-link>
        <router-link to="/rescues" class="prof-quick-item">
          <span class="pq-ico">🐾</span><b>我的救助</b><small>我登记过的救助记录</small>
        </router-link>
      </div>
    </div>

    <!-- 分窗：社区动态 / 救助日记 / 点赞 / 收藏 / 浏览记录 -->
    <div class="upd-tabs prof-tabs">
      <button class="upd-tab" :class="{ active: tab === 'posts' }" @click="tab = 'posts'">
        <span class="upd-tab-ico">💬</span>
        <span class="upd-tab-tt">社区动态</span>
        <span class="upd-tab-sub">发布的求助、分享与讨论</span>
        <span class="upd-tab-n">{{ d.counts.posts }}</span>
      </button>
      <button class="upd-tab" :class="{ active: tab === 'updates' }" @click="tab = 'updates'">
        <span class="upd-tab-ico">📔</span>
        <span class="upd-tab-tt">救助日记</span>
        <span class="upd-tab-sub">救助中心动态 / 领养人分享</span>
        <span class="upd-tab-n">{{ d.counts.updates }}</span>
      </button>
      <button class="upd-tab" :class="{ active: tab === 'likes' }" @click="setItab('likes')">
        <span class="upd-tab-ico">❤️</span>
        <span class="upd-tab-tt">点赞</span>
        <span class="upd-tab-sub">点赞过的帖子</span>
        <span class="upd-tab-n">{{ itab === 'likes' ? itotal : '' }}</span>
      </button>
      <button class="upd-tab" :class="{ active: tab === 'favorites' }" @click="setItab('favorites')">
        <span class="upd-tab-ico">⭐</span>
        <span class="upd-tab-tt">收藏</span>
        <span class="upd-tab-sub">收藏过的帖子</span>
        <span class="upd-tab-n">{{ itab === 'favorites' ? itotal : '' }}</span>
      </button>
      <button v-if="isMe" class="upd-tab" :class="{ active: tab === 'views' }" @click="setItab('views')">
        <span class="upd-tab-ico">🕘</span>
        <span class="upd-tab-tt">浏览记录</span>
        <span class="upd-tab-sub">最近浏览的帖子</span>
        <span class="upd-tab-n">{{ itab === 'views' ? itotal : '' }}</span>
      </button>
    </div>

    <div v-if="isMe && (tab === 'posts' || tab === 'updates')" class="prof-bar">
      <router-link v-if="tab === 'posts'" to="/community" class="btn sm cta">✏️ 去社区发帖</router-link>
      <router-link v-else :to="{ path: '/topics', query: { tab: 'diary' } }" class="btn sm cta">📔 写救助日记</router-link>
    </div>

    <!-- 社区动态 -->
    <div v-if="tab === 'posts'">
      <EmptyState v-if="!d.posts.length" text="还没有发布过社区动态" icon="💬" />
      <div v-else class="prof-list">
        <div v-for="p in d.posts" :key="p.id" class="card prof-post">
          <img v-if="p.image_path" :src="assetUrl(p.image_path)" class="prof-post-img" :alt="p.title" @click="viewer = assetUrl(p.image_path)" />
          <div class="prof-post-body">
            <div class="prof-post-top">
              <span class="chip">{{ EMOJI[p.category] || '🐾' }} {{ p.category }}</span>
              <span v-if="p.category_src === 'ai'" class="tag rescuing">🔍 AI 图片识别</span>
              <span class="muted small prof-time">{{ fmtTime(p.created_at) }}</span>
            </div>
            <h3 @click="toggle(p)">{{ p.title }}</h3>
            <p v-if="p.content" class="prof-post-text" :class="{ clamp: opened !== p.id }">{{ p.content }}</p>
            <button v-if="p.content && p.content.length > 60" class="prof-expand" @click="toggle(p)">
              {{ opened === p.id ? '收起 ↑' : '展开全文 ↓' }}
            </button>
            <div v-if="p.tags" class="prof-tags">
              <span v-for="t in p.tags.split(',').filter(Boolean)" :key="t" class="chip">#{{ t }}</span>
            </div>
            <div class="prof-post-foot">
              <span class="muted small">🤍 {{ p.likes }} · 💬 {{ p.comments }}</span>
              <router-link to="/community" class="small">去社区查看 →</router-link>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- 毛孩日记 -->
    <div v-else-if="tab === 'updates'">
      <EmptyState v-if="!d.updates.length" text="还没有发布过救助日记" icon="📔" />
      <div v-else class="prof-list">
        <div v-for="u in d.updates" :key="u.id" class="card prof-post">
          <img v-if="u.image_path" :src="assetUrl(u.image_path)" class="prof-post-img" :alt="u.title" @click="viewer = assetUrl(u.image_path)" />
          <div class="prof-post-body">
            <div class="prof-post-top">
              <span class="chip src" :class="u.source">{{ u.source === 'center' ? '🏥 救助中心' : '🏠 领养人' }}</span>
              <span v-if="u.animal_name" class="chip animal">{{ EMOJI_A[u.animal_type] || '🐾' }} {{ u.animal_name }}</span>
              <span class="muted small prof-time">{{ fmtTime(u.created_at) }}</span>
            </div>
            <h3>{{ u.title }}</h3>
            <p v-if="u.content" class="prof-post-text">{{ u.content }}</p>
            <HealthCard v-if="u.source === 'center'" :health-info="u.health_info"
                        :condition-note="u.condition_note" :rescue-status="u.rescue_status" :pet-name="u.pet_name" />
            <div class="prof-post-foot">
              <span class="muted small">🤍 {{ u.likes }}</span>
              <router-link :to="{ path: '/topics', query: { tab: 'diary' } }" class="small">去救助日记 →</router-link>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- 收藏 / 点赞 / 浏览记录 -->
    <div v-else>
      <div v-if="iloading" class="muted small" style="padding:20px 0">加载中...</div>
      <EmptyState v-else-if="!ilist.length"
        :text="tab === 'favorites' ? '还没有收藏过帖子' : tab === 'likes' ? '还没有点赞过帖子' : '还没有浏览记录'"
        :icon="tab === 'favorites' ? '⭐' : tab === 'likes' ? '❤️' : '🕘'" />
      <div v-else class="prof-act-list">
        <router-link v-for="p in ilist" :key="p.id" :to="'/community/' + p.id" class="prof-act-row">
          <span class="prof-act-thumb">
            <img v-if="p.image_path" :src="assetUrl(p.image_path)" :alt="p.title" />
            <template v-else>{{ EMOJI[p.category] || '🐾' }}</template>
          </span>
          <span class="prof-act-main">
            <b class="prof-act-title">{{ p.title }}</b>
            <span class="prof-act-meta muted small">
              {{ EMOJI[p.category] || '🐾' }} {{ p.category }}
              <template v-if="p.author_name"> · {{ p.author_name }}</template>
              <template v-if="p.author_followers != null"> · {{ p.author_followers }} 粉丝</template>
              · 💬 {{ p.comments }} · 🤍 {{ p.likes }} · ⭐ {{ p.favorites || 0 }}
            </span>
          </span>
          <span class="muted small prof-act-time">
            {{ tab === 'views' ? '浏览于 ' : tab === 'likes' ? '点赞于 ' : '收藏于 ' }}{{ fmtTime(p.interacted_at) }}
          </span>
        </router-link>
      </div>
    </div>

    <!-- 选择背景图弹窗（仅本人）：使用系统默认背景，或上传本地图片 -->
    <div v-if="showCoverPick" class="modal-mask" @click.self="closeCoverPick">
      <div class="modal cover-pick-modal">
        <div class="pm-head">
          <div class="pm-logo">🖼</div>
          <div class="pm-titles"><h3>更换主页背景</h3><p>可以选择系统默认背景，也可以上传一张喜欢的图片</p></div>
          <button type="button" class="pm-x" :disabled="coverBusy" @click="closeCoverPick">✕</button>
        </div>
        <div class="cover-pick-grid">
          <button type="button" class="cover-pick-item" :class="{ active: !d.user.cover }" :disabled="coverBusy" @click="useDefaultCover">
            <span class="cover-pick-thumb">
              <img :src="defaultCover" alt="系统默认背景" />
              <em v-if="!d.user.cover" class="cover-pick-tag">当前使用</em>
            </span>
            <span class="cover-pick-name">系统默认背景</span>
            <span class="cover-pick-sub">平台统一提供的暖橙爪印背景</span>
          </button>
          <button type="button" class="cover-pick-item" :disabled="coverBusy" @click="pickCover">
            <span class="cover-pick-thumb up"><span class="cover-pick-plus">＋</span></span>
            <span class="cover-pick-name">上传图片</span>
            <span class="cover-pick-sub">从本地选一张图，可框选要展示的部分</span>
          </button>
        </div>
      </div>
    </div>

    <!-- 背景图框选弹窗（仅本人）：按主页背景区域比例框取要展示的部分 -->
    <div v-if="showCrop" class="modal-mask" @click.self="closeCrop">
      <div class="modal cover-crop-modal">
        <div class="pm-head">
          <div class="pm-logo">🖼</div>
          <div class="pm-titles"><h3>调整背景图</h3><p>拖动图片调整位置，可缩放；框内区域将作为你的主页背景</p></div>
          <button type="button" class="pm-x" :disabled="coverBusy" @click="closeCrop">✕</button>
        </div>
        <div class="cover-crop-body">
          <div
            ref="cropStage" class="cover-crop-stage" :style="{ aspectRatio: String(cropRatio) }"
            @pointerdown="onCropDown" @pointermove="onCropMove" @pointerup="onCropUp" @pointercancel="onCropUp" @wheel.prevent="onCropWheel"
          >
            <img ref="cropImg" class="cover-crop-img" :src="cropSrc" :style="cropImgStyle" alt="背景图预览" draggable="false" @load="onCropImgLoad" />
            <span class="cover-crop-hint">按住拖动调整位置</span>
          </div>
          <div class="cover-crop-zoom">
            <span class="muted small">缩放</span>
            <input type="range" min="1" max="3" step="0.01" :value="cropZoom" aria-label="缩放背景图" @input="onZoomInput" />
            <span class="muted small cover-crop-zoom-n">{{ Math.round(cropZoom * 100) }}%</span>
            <button type="button" class="btn sm ghost" @click="resetCropView">居中</button>
          </div>
        </div>
        <div class="m-foot">
          <button type="button" class="cover-default-link" :disabled="coverBusy" @click="useDefaultCover">改用系统默认背景</button>
          <button type="button" class="btn ghost" :disabled="coverBusy" @click="closeCrop">取消</button>
          <button type="button" class="btn" :disabled="coverBusy || !cropNatural.w" @click="confirmCrop">{{ coverBusy ? '上传中…' : '设为背景' }}</button>
        </div>
      </div>
    </div>

    <!-- 好友邀请弹窗：通过二维码 / 邀请链接打开本页（?add=1）时弹出 -->
    <div v-if="addPromptOpen && d && !isMe" class="modal-mask" @click.self="closeAddPrompt">
      <div class="modal add-friend-modal" style="max-width:420px">
        <div class="pm-head">
          <div class="pm-logo">🤝</div>
          <div class="pm-titles"><h3>加 TA 为好友</h3><p>你通过二维码或邀请链接找到了 {{ d.user.name }}</p></div>
          <button type="button" class="pm-x" @click="closeAddPrompt">✕</button>
        </div>
        <div class="addp-body">
          <span class="avatar addp-avatar">
            <img v-if="d.user.avatar" :src="assetUrl(d.user.avatar)" :alt="d.user.name" />
            <template v-else>{{ (d.user.name || 'U').slice(0, 1) }}</template>
          </span>
          <div class="addp-info">
            <b>{{ d.user.name }}</b>
            <span class="muted small">毛孩号：{{ d.user.id }}</span>
          </div>
          <div v-if="follow.mutual" class="addp-state ok">✅ 你们已经是好友啦，可以随时私信畅聊</div>
          <div v-else-if="follow.is_following" class="addp-state">已关注 TA，等对方回关后即成为好友</div>
          <div v-else-if="follow.follows_me" class="addp-state">TA 已经关注了你，回关即可成为好友</div>
          <div class="addp-acts">
            <button type="button" class="btn ghost" @click="closeAddPrompt">{{ follow.is_following ? '关闭' : '暂不添加' }}</button>
            <button v-if="!follow.is_following" type="button" class="btn" :disabled="followBusy" @click="acceptAddFriend">
              {{ followBusy ? '处理中…' : (follow.follows_me ? '回关成为好友' : '加为好友') }}
            </button>
          </div>
        </div>
      </div>
    </div>

    <!-- 编辑主页资料弹窗 -->
    <div v-if="showEdit" class="modal-mask" @click.self="showEdit = false">
      <div class="modal" style="max-width:480px">
        <div class="pm-head">
          <div class="pm-logo">✎</div>
          <div class="pm-titles"><h3>编辑主页资料</h3><p>头像、昵称与个性签名会展示给所有用户</p></div>
          <button type="button" class="pm-x" @click="showEdit = false">✕</button>
        </div>
        <form @submit.prevent="submitProfile" style="padding-top:14px">
          <label>头像</label>
          <div class="edit-avatar-row">
            <span class="prof-avatar edit-avatar-preview">
              <img v-if="ef.avatar" :src="assetUrl(ef.avatar)" alt="头像预览" />
              <template v-else>{{ (ef.name || 'U').slice(0, 1) }}</template>
            </span>
            <div class="edit-avatar-acts">
              <label class="btn sm ghost upload-label">
                {{ avatarBusy ? '上传中…' : '选择图片 / 拍照' }}
                <input type="file" accept="image/*" hidden :disabled="avatarBusy" @change="pickAvatar" />
              </label>
              <button v-if="ef.avatar" type="button" class="btn sm ghost" @click="ef.avatar = ''">恢复默认头像</button>
              <p class="muted small" style="margin:5px 0 0">支持 JPG / PNG，建议方形，不超过 5MB</p>
            </div>
          </div>
          <label>昵称 *</label>
          <input v-model.trim="ef.name" maxlength="20" placeholder="其他用户看到的名字" required />
          <label>个性签名</label>
          <textarea v-model.trim="ef.bio" maxlength="120" rows="3"
                    placeholder="写一句介绍自己，或关于毛孩的话…"></textarea>
          <div class="muted small" style="text-align:right">{{ (ef.bio || '').length }}/120</div>
          <p class="muted small">登录账号（{{ auth.user?.username }}）保持不变，仍用原账号密码登录。</p>
          <div class="m-foot">
            <button type="button" class="btn ghost" @click="showEdit = false">取消</button>
            <button class="btn" type="submit" :disabled="editBusy || avatarBusy">{{ editBusy ? '保存中…' : '保存资料' }}</button>
          </div>
        </form>
      </div>
    </div>

    <!-- 设置弹窗（仅本人）：账号与安全 + 隐私设置 -->
    <div v-if="showSettings" class="modal-mask" @click.self="showSettings = false">
      <div class="modal" style="max-width:520px">
        <div class="pm-head">
          <div class="pm-logo">⚙</div>
          <div class="pm-titles"><h3>设置</h3><p>管理账号安全与隐私偏好</p></div>
          <button type="button" class="pm-x" @click="showSettings = false">✕</button>
        </div>
        <div class="settings-body">
          <!-- 账号与安全 -->
          <div class="settings-sec-title">账号与安全</div>
          <div class="settings-row">
            <div class="settings-main">
              <b>绑定手机号</b>
              <p class="muted small">用于登录验证与找回密码</p>
            </div>
            <div class="settings-bind">
              <input v-model.trim="sf.phone" placeholder="输入手机号" maxlength="11" />
              <button type="button" class="btn sm" :disabled="setBusy || !/^1\d{10}$/.test(sf.phone)" @click="bindPhone">{{ sf.phone ? '绑定' : ' ' }}</button>
            </div>
          </div>
          <div class="settings-row">
            <div class="settings-main">
              <b>绑定邮箱</b>
              <p class="muted small">用于接收通知与账号恢复</p>
            </div>
            <div class="settings-bind">
              <input v-model.trim="sf.email" placeholder="输入邮箱" type="email" />
              <button type="button" class="btn sm" :disabled="setBusy || !/\S+@\S+\.\S+/.test(sf.email)" @click="bindEmail">{{ sf.email ? '绑定' : ' ' }}</button>
            </div>
          </div>
          <div class="settings-row">
            <div class="settings-main">
              <b>
                申请官方认证
                <span v-if="certStatus === 'approved'" class="tag available">✓ 已认证</span>
                <span v-else-if="certStatus === 'pending'" class="tag pending">⏳ 审核中</span>
                <span v-else-if="certStatus === 'rejected'" class="tag rejected">未通过</span>
              </b>
              <p class="muted small">
                企业 / 救助机构认证：每个用手机号注册的账号都可以申请「企业号」，由平台管理员审核资质，通过后即可在
                <router-link :to="{ path: '/topics', query: { tab: 'diary' } }">救助日记 · 救助中心动态</router-link>
                中发布宠物近照、病况、体检结果与救助进展。
              </p>
              <p v-if="certStatus === 'approved'" class="org-note ok">
                已认证机构：<b>{{ cert.org_name || auth.orgName }}</b> · 现在可以发布救助中心动态了
              </p>
              <p v-else-if="certStatus === 'pending'" class="muted small">
                申请已提交（{{ fmtTime(cert?.created_at) }}），等待管理员审核，审核结果会显示在这里。
              </p>
              <p v-else-if="certStatus === 'rejected'" class="org-note bad">
                上次申请未通过：{{ cert?.review_note || '资料不符合要求' }}，可修改资料后重新提交。
              </p>
            </div>
            <div class="settings-bind">
              <router-link v-if="certStatus === 'approved'" :to="{ path: '/topics', query: { tab: 'diary' } }" class="btn sm">发布救助动态</router-link>
              <router-link v-else-if="!auth.verified" to="/verify" class="btn sm ghost">先去实名</router-link>
              <button v-else-if="certStatus !== 'pending'" type="button" class="btn sm" @click="openCert">
                {{ certStatus === 'rejected' ? '重新申请' : '申请官方认证' }}
              </button>
            </div>
          </div>

          <!-- 隐私设置 -->
          <div class="settings-sec-title">隐私设置</div>
          <div class="settings-row">
            <div class="settings-main">
              <b>关注者对外开放</b>
              <p class="muted small">开启后，其他人可以查看你的粉丝（关注者）名单与数量；关闭后仅自己可见。</p>
            </div>
            <button type="button" class="priv-switch" :class="{ on: sf.followers_public }"
                    role="switch" :aria-checked="!!sf.followers_public" :disabled="setBusy"
                    @click="sf.followers_public = !sf.followers_public"><span></span></button>
          </div>
          <div class="settings-row">
            <div class="settings-main">
              <b>黑名单</b>
              <p class="muted small">查看并管理你拉黑的用户</p>
            </div>
            <button type="button" class="btn sm ghost" @click="openBlacklist">查看 →</button>
          </div>
        </div>
        <div class="m-foot">
          <button type="button" class="btn ghost" @click="showSettings = false">关闭</button>
          <button type="button" class="btn" :disabled="setBusy" @click="saveSettings">{{ setBusy ? '保存中…' : '保存设置' }}</button>
        </div>
      </div>
    </div>

    <!-- 企业认证申请弹窗 -->
    <div v-if="showCert" class="modal-mask" @click.self="showCert = false">
      <div class="modal" style="max-width:560px">
        <div class="pm-head">
          <div class="pm-logo">🏥</div>
          <div class="pm-titles"><h3>申请企业 / 机构认证</h3><p>认证通过后可发布救助中心动态</p></div>
          <button type="button" class="pm-x" @click="showCert = false">✕</button>
        </div>
        <form @submit.prevent="submitCert" style="padding-top:14px">
          <label>机构名称 *</label>
          <input v-model.trim="cf.orgName" maxlength="60" placeholder="如：暖爪动物救助中心" required />
          <div class="org-form-row">
            <div><label>统一社会信用代码 / 登记证号</label>
              <input v-model.trim="cf.licenseNo" maxlength="40" placeholder="选填" /></div>
            <div><label>机构联系人</label>
              <input v-model.trim="cf.contactName" maxlength="30" placeholder="选填" /></div>
          </div>
          <div class="org-form-row">
            <div><label>联系电话</label>
              <input v-model.trim="cf.contactPhone" maxlength="20" placeholder="默认使用注册手机号" /></div>
            <div><label>机构地址</label>
              <input v-model.trim="cf.address" maxlength="80" placeholder="选填" /></div>
          </div>
          <label>资质 / 业务范围说明 *</label>
          <textarea v-model.trim="cf.description" maxlength="500" rows="3"
                    placeholder="救助范围、固定场地、合作宠物医院等，供管理员核验" required></textarea>
          <p class="org-hint">📌 当前为演示平台，不接真实工商核验；提交后由管理员在「机构认证审核」中处理，结果在此查看。</p>
          <div class="m-foot">
            <button type="button" class="btn ghost" @click="showCert = false">取消</button>
            <button class="btn" type="submit" :disabled="certBusy">{{ certBusy ? '提交中…' : '提交申请' }}</button>
          </div>
        </form>
      </div>
    </div>

    <!-- 关注者 / 正在关注 列表弹窗 -->
    <div v-if="fl.show" class="modal-mask" @click.self="fl.show = false">
      <div class="modal follow-modal">
        <div class="pm-head">
          <div class="pm-logo">{{ fl.type === 'followers' ? '👥' : '💛' }}</div>
          <div class="pm-titles">
            <h3>{{ d.user.name }} 的{{ flTitle }}</h3>
            <p>共 {{ fl.total }} 人</p>
          </div>
          <button type="button" class="pm-x" @click="fl.show = false">✕</button>
        </div>
        <div class="follow-list">
          <div v-if="fl.loading" class="muted small follow-empty">加载中...</div>
          <div v-else-if="fl.type === 'followers' && followersHidden" class="muted small follow-empty">🔒 该用户未开放粉丝列表</div>
          <div v-else-if="!fl.list.length" class="muted small follow-empty">暂时还没有{{ flTitle }}～</div>
          <div v-for="u in fl.list" :key="u.id" class="follow-row">
            <span class="avatar">{{ (u.name || 'U').slice(0, 1) }}</span>
            <div class="follow-who">
              <router-link :to="'/users/' + u.id" class="prof-author" @click="fl.show = false">{{ u.name }}</router-link>
              <span class="chip">{{ ROLE[u.role] || u.role }}</span>
              <span v-if="u.verified" class="badge-verified">✓ 已实名</span>
              <span v-if="u.org_verified" class="badge-org" :title="u.org_name">🏥 {{ u.org_name || '认证机构' }}</span>
            </div>
            <button
              v-if="auth.user?.id !== u.id" type="button" class="btn sm"
              :class="{ ghost: u.is_following }" :disabled="followBusy" @click="toggleModalFollow(u)"
            >{{ u.is_following ? '已关注' : '+ 关注' }}</button>
          </div>
        </div>
      </div>
    </div>

    <div v-if="viewer" class="img-viewer" @click="viewer = ''"><img :src="viewer" /></div>
  </div>
  <div v-else class="empty">加载中...</div>
</template>

<script setup>
import { ref, computed, onMounted, watch, nextTick } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import { Profiles, OrgCert, Social, Users, Upload } from '@/api'
import { ROLE } from '@/utils/labels'
import EmptyState from '@/components/EmptyState.vue'
import HealthCard from '@/components/HealthCard.vue'
import { assetUrl } from '@/utils/assets'
import { toast } from '@/utils/toast'
import defaultCover from '@/assets/default-cover.svg'

const EMOJI = { 猫咪: '🐱', 狗狗: '🐶', 兔子: '🐰', 鸟类: '🐦', 爬宠: '🦎', 其他: '🐾' }
const EMOJI_A = { cat: '🐱', dog: '🐶', other: '🐾' }
const route = useRoute()
const router = useRouter()
const auth = useAuthStore()
const d = ref(null)
const tab = ref('posts')
const opened = ref(null)
const viewer = ref('')

// 主页背景图（仅本人可更换；未设置时展示系统默认背景）
// 选图后弹出框选弹窗：裁剪框比例 = 当前资料卡实际宽高比，可拖动 / 滚轮或滑杆缩放，确认后裁剪上传
const coverInput = ref(null)
const coverBusy = ref(false)
const showCoverPick = ref(false)
const showCrop = ref(false)
const cropStage = ref(null)
const cropImg = ref(null)
const cropSrc = ref('')
const cropRatio = ref(2.8)
const cropNatural = ref({ w: 0, h: 0 })
const cropStageSize = ref({ w: 0, h: 0 })
const cropZoom = ref(1)
const cropOffset = ref({ x: 0, y: 0 })
const cropOriginal = ref(null)
const cropObjectUrl = ref('')
let cropDrag = null

function openCoverPicker() {
  if (coverBusy.value) return
  showCoverPick.value = true
}

function closeCoverPick() {
  if (coverBusy.value) return
  showCoverPick.value = false
}

function pickCover() {
  if (coverBusy.value) return
  coverInput.value?.click()
}

// 使用系统默认背景：把 cover 置空（后端会清掉自定义背景）
async function useDefaultCover() {
  if (coverBusy.value) return
  if (!d.value?.user?.cover) {
    showCoverPick.value = false
    return
  }
  coverBusy.value = true
  try {
    const updated = (await Users.updateMe({ cover: null })).data
    auth.applyUser(updated)
    if (d.value) Object.assign(d.value.user, { cover: updated.cover ?? null })
    showCoverPick.value = false
    closeCrop()
    toast('已使用系统默认背景', 'ok')
  } catch { /* 统一提示 */ }
  coverBusy.value = false
}

function cropScale() {
  const { w: Vw, h: Vh } = cropStageSize.value
  const { w: Iw, h: Ih } = cropNatural.value
  if (!Vw || !Vh || !Iw || !Ih) return 0
  return Math.max(Vw / Iw, Vh / Ih) * cropZoom.value
}

function clampOffset() {
  const k = cropScale()
  if (!k) return
  const { w: Vw, h: Vh } = cropStageSize.value
  const { w: Iw, h: Ih } = cropNatural.value
  const maxX = Math.max(0, (Iw * k - Vw) / 2)
  const maxY = Math.max(0, (Ih * k - Vh) / 2)
  cropOffset.value.x = Math.max(-maxX, Math.min(maxX, cropOffset.value.x))
  cropOffset.value.y = Math.max(-maxY, Math.min(maxY, cropOffset.value.y))
}

const cropImgStyle = computed(() => {
  const k = cropScale()
  if (!k) return {}
  const { w: Vw, h: Vh } = cropStageSize.value
  const { w: Iw, h: Ih } = cropNatural.value
  const dw = Iw * k
  const dh = Ih * k
  return {
    width: `${dw}px`,
    height: `${dh}px`,
    left: `${(Vw - dw) / 2 + cropOffset.value.x}px`,
    top: `${(Vh - dh) / 2 + cropOffset.value.y}px`
  }
})

function measureCropStage() {
  const el = cropStage.value
  if (!el) return
  const r = el.getBoundingClientRect()
  cropStageSize.value = { w: r.width, h: r.height }
  clampOffset()
}

function onCropImgLoad() {
  const img = cropImg.value
  if (!img) return
  cropNatural.value = { w: img.naturalWidth, h: img.naturalHeight }
  resetCropView()
  measureCropStage()
}

function resetCropView() {
  cropZoom.value = 1
  cropOffset.value = { x: 0, y: 0 }
}

function onZoomInput(e) {
  const v = parseFloat(e.target.value)
  cropZoom.value = Math.max(1, Math.min(3, Number.isFinite(v) ? v : 1))
  clampOffset()
}

function onCropWheel(e) {
  const next = cropZoom.value + (e.deltaY < 0 ? 0.08 : -0.08)
  cropZoom.value = Math.max(1, Math.min(3, +next.toFixed(2)))
  clampOffset()
}

function onCropDown(e) {
  if (!cropStageSize.value.w) return
  cropDrag = { id: e.pointerId, startX: e.clientX, startY: e.clientY, ox: cropOffset.value.x, oy: cropOffset.value.y }
  if (e.currentTarget && e.currentTarget.setPointerCapture) {
    try { e.currentTarget.setPointerCapture(e.pointerId) } catch { /* ignore */ }
  }
}
function onCropMove(e) {
  if (!cropDrag || cropDrag.id !== e.pointerId) return
  cropOffset.value.x = cropDrag.ox + (e.clientX - cropDrag.startX)
  cropOffset.value.y = cropDrag.oy + (e.clientY - cropDrag.startY)
  clampOffset()
}
function onCropUp(e) {
  if (!cropDrag) return
  cropDrag = null
  if (e && e.currentTarget && e.currentTarget.releasePointerCapture) {
    try { e.currentTarget.releasePointerCapture(e.pointerId) } catch { /* ignore */ }
  }
}

function closeCrop() {
  showCrop.value = false
  cropDrag = null
  if (cropObjectUrl.value) { URL.revokeObjectURL(cropObjectUrl.value); cropObjectUrl.value = '' }
  cropSrc.value = ''
  cropOriginal.value = null
}

function onCoverFile(e) {
  const file = e.target.files?.[0]
  e.target.value = ''
  if (!file) return
  if (!/^image\//.test(file.type)) return toast('请选择图片文件')
  if (file.size > 5 * 1024 * 1024) return toast('图片不能超过 5MB')
  // 裁剪框比例跟随当前资料卡实际宽高比，所见即所得
  const card = document.querySelector('.prof-head')
  const rect = card && card.getBoundingClientRect()
  // 限制在合理范围内，避免新账号资料卡内容很少时裁剪框变成一条细缝
  cropRatio.value = rect && rect.height ? Math.min(3.4, Math.max(2.2, rect.width / rect.height)) : 2.9
  cropOriginal.value = file
  cropObjectUrl.value = URL.createObjectURL(file)
  cropSrc.value = cropObjectUrl.value
  cropZoom.value = 1
  cropOffset.value = { x: 0, y: 0 }
  cropNatural.value = { w: 0, h: 0 }
  cropStageSize.value = { w: 0, h: 0 }
  showCoverPick.value = false
  showCrop.value = true
  nextTick(measureCropStage)
}

function buildCroppedBlob() {
  return new Promise((resolve, reject) => {
    const img = cropImg.value
    const k = cropScale()
    const { w: Vw, h: Vh } = cropStageSize.value
    const { w: Iw, h: Ih } = cropNatural.value
    if (!img || !k || !Vw || !Vh || !Iw || !Ih) return reject(new Error('no image'))
    const left = (Vw - Iw * k) / 2 + cropOffset.value.x
    const top = (Vh - Ih * k) / 2 + cropOffset.value.y
    // 裁剪框对应的原图区域
    const sx = Math.max(0, -left / k)
    const sy = Math.max(0, -top / k)
    const sw = Math.min(Iw - sx, Vw / k)
    const sh = Math.min(Ih - sy, Vh / k)
    const OUT_W = 1600
    const OUT_H = Math.max(1, Math.round(OUT_W / cropRatio.value))
    const canvas = document.createElement('canvas')
    canvas.width = OUT_W
    canvas.height = OUT_H
    const ctx = canvas.getContext('2d')
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, OUT_W, OUT_H)
    ctx.drawImage(img, sx, sy, sw, sh, 0, 0, OUT_W, OUT_H)
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('crop failed'))), 'image/jpeg', 0.92)
  })
}

async function confirmCrop() {
  if (coverBusy.value) return
  coverBusy.value = true
  try {
    const blob = await buildCroppedBlob()
    const file = new File([blob], 'cover.jpg', { type: 'image/jpeg' })
    const up = (await Upload.upload(file)).data
    const updated = (await Users.updateMe({ cover: up.path || up.url })).data
    auth.applyUser(updated)
    if (d.value) Object.assign(d.value.user, { cover: updated.cover })
    closeCrop()
    toast('背景图已更换', 'ok')
  } catch { /* 统一提示 */ }
  coverBusy.value = false
}

// 编辑主页资料（仅本人）
const showEdit = ref(false)
const editBusy = ref(false)
const avatarBusy = ref(false)
const ef = ref({ name: '', bio: '', avatar: '' })
function openEdit() {
  const u = d.value?.user || auth.user || {}
  ef.value = { name: u.name || '', bio: u.bio || '', avatar: u.avatar || auth.user?.avatar || '' }
  showEdit.value = true
}
async function pickAvatar(e) {
  const file = e.target.files?.[0]
  e.target.value = ''
  if (!file) return
  if (!/^image\//.test(file.type)) return toast('请选择图片文件')
  if (file.size > 5 * 1024 * 1024) return toast('图片不能超过 5MB')
  avatarBusy.value = true
  try {
    const up = (await Upload.upload(file)).data
    ef.value.avatar = up.path || up.url || ''
    toast('头像已上传，点「保存资料」生效', 'ok')
  } catch { /* 统一提示 */ }
  avatarBusy.value = false
}
async function submitProfile() {
  const name = (ef.value.name || '').trim()
  if (!name) return toast('请填写昵称')
  editBusy.value = true
  try {
    const updated = (await Users.updateMe({
      name,
      bio: (ef.value.bio || '').trim(),
      avatar: ef.value.avatar || null
    })).data
    auth.applyUser(updated)
    if (d.value) Object.assign(d.value.user, updated)
    showEdit.value = false
    toast('主页资料已更新', 'ok')
  } catch { /* 统一提示 */ }
  editBusy.value = false
}

// 设置：账号安全 + 隐私偏好（仅本人）
const showSettings = ref(false)
const setBusy = ref(false)
const sf = ref({ followers_public: true, phone: '', email: '' })
function openSettings() {
  const u = d.value?.user || auth.user || {}
  sf.value = {
    followers_public: u.followers_public !== false,
    phone: u.phone || '',
    email: u.email || ''
  }
  showSettings.value = true
}
async function bindPhone() {
  if (!/^1\d{10}$/.test(sf.value.phone)) return toast('请输入正确的手机号')
  setBusy.value = true
  try {
    const updated = (await Users.updateMe({ phone: sf.value.phone })).data
    auth.applyUser(updated)
    if (d.value) Object.assign(d.value.user, updated)
    sf.value.phone = ''
    toast('手机号绑定成功', 'ok')
  } catch { /* 统一提示 */ }
  setBusy.value = false
}
async function bindEmail() {
  if (!/\S+@\S+\.\S+/.test(sf.value.email)) return toast('请输入正确的邮箱')
  setBusy.value = true
  try {
    const updated = (await Users.updateMe({ email: sf.value.email })).data
    auth.applyUser(updated)
    if (d.value) Object.assign(d.value.user, updated)
    sf.value.email = ''
    toast('邮箱绑定成功', 'ok')
  } catch { /* 统一提示 */ }
  setBusy.value = false
}
async function saveSettings() {
  setBusy.value = true
  try {
    const updated = (await Users.updateMe({ followers_public: !!sf.value.followers_public })).data
    auth.applyUser(updated)
    if (d.value) Object.assign(d.value.user, updated)
    showSettings.value = false
    toast('设置已保存', 'ok')
  } catch { /* 统一提示 */ }
  setBusy.value = false
}
function openBlacklist() {
  toast('黑名单功能开发中，敬请期待', 'info')
}

// 企业 / 机构认证（仅本人）
const cert = ref(null)
const showCert = ref(false)
const certBusy = ref(false)
const myPhone = ref('')
const cf = ref({ orgName: '', licenseNo: '', contactName: '', contactPhone: '', address: '', description: '' })
const certStatus = computed(() => cert.value?.status || (auth.orgVerified ? 'approved' : 'none'))

const isMe = computed(() => !!auth.user && Number(auth.user.id) === Number(route.params.id))
const followersHidden = computed(() => !isMe.value && (d.value?.followers === null || d.value?.user?.followers_public === false))
function fmtDate(s) { return s ? String(s).slice(0, 10) : '' }
function fmtTime(s) { return s ? String(s).slice(0, 16) : '' }
function toggle(p) { opened.value = opened.value === p.id ? null : p.id }

// ---------- 关注 / 私信 ----------
const followBusy = ref(false)
const follow = computed(() => d.value?.follow || {
  is_following: false, follows_me: false, mutual: false,
  sent_count: 0, remaining: 1, can_send: false, reason: 'login_required'
})
const followBtnText = computed(() => {
  const f = follow.value
  if (f.is_following) return '已关注'
  return f.follows_me ? '回关 TA' : '+ 关注'
})
const chatBtnText = computed(() => {
  const f = follow.value
  if (f.is_following) return '💬 发私信'
  return f.follows_me ? '💬 回关并私信' : '💬 关注并私信'
})
function goLogin() { router.push({ path: '/login', query: { redirect: route.fullPath } }) }
function applyFollowResult(res) {
  if (!d.value) return
  d.value.follow = res.relation
  d.value.followers = res.followers
  if (d.value.counts) d.value.counts.followers = res.followers
}

// 好友邀请落地：通过 /users/:id?add=1（二维码 / 邀请链接）打开时弹出「加为好友」
const addPromptOpen = ref(false)
function clearAddQuery() {
  if (!route.query.add) return
  const q = { ...route.query }
  delete q.add
  router.replace({ path: route.path, query: q })
}
function closeAddPrompt() {
  addPromptOpen.value = false
  clearAddQuery()
}
async function acceptAddFriend() {
  if (!auth.isLoggedIn) return goLogin()
  if (!d.value || followBusy.value) return
  followBusy.value = true
  try {
    const res = (await Social.follow(d.value.user.id)).data
    applyFollowResult(res)
    toast(res.relation.mutual ? '你们已经是好友，可以无限畅聊了' : '已添加 TA 为好友，对方回关后即可互聊', 'ok')
    closeAddPrompt()
  } catch { /* 统一提示 */ }
  followBusy.value = false
}
async function toggleFollow() {
  if (!auth.isLoggedIn) return goLogin()
  if (!d.value || followBusy.value) return
  followBusy.value = true
  try {
    const uid = d.value.user.id
    const res = follow.value.is_following ? (await Social.unfollow(uid)).data : (await Social.follow(uid)).data
    applyFollowResult(res)
    if (res.following) toast(res.relation.mutual ? '已回关，现在可以无限畅聊了' : '已关注 TA，可以给 TA 发私信了', 'ok')
    else toast('已取消关注', 'ok')
  } catch { /* 统一提示 */ }
  followBusy.value = false
}
// 发私信：还没关注时先自动关注（含「回关并私信」），再进入私信页；单向关注一次 1 条，等对方回复后继续
async function openChat() {
  if (!auth.isLoggedIn) return goLogin()
  if (!d.value || followBusy.value) return
  const uid = d.value.user.id
  if (!follow.value.is_following) {
    followBusy.value = true
    try {
      const res = (await Social.follow(uid)).data
      applyFollowResult(res)
      toast(res.relation.mutual ? '已回关，去发私信吧' : '已关注对方，去发私信吧', 'ok')
    } catch { followBusy.value = false; return }
    followBusy.value = false
  }
  router.push({ path: '/messages', query: { to: String(uid) } })
}

// 关注者 / 正在关注列表
const fl = ref({ show: false, type: 'followers', list: [], total: 0, loading: false })
const flTitle = computed(() => fl.value.type === 'followers' ? '粉丝' : '关注')
async function openFollowList(type) {
  if (type === 'followers' && followersHidden.value) {
    fl.value = { show: true, type, list: [], total: 0, loading: false }
    return
  }
  fl.value = { show: true, type, list: [], total: 0, loading: true }
  try {
    const api = type === 'followers' ? Social.followers : Social.following
    const data = (await api(route.params.id, { pageSize: 50 })).data
    if (fl.value.type !== type) return
    fl.value.list = data.list || []
    fl.value.total = data.total || 0
  } catch { /* 统一提示 */ }
  fl.value.loading = false
}
async function toggleModalFollow(u) {
  if (!auth.isLoggedIn) { fl.value.show = false; return goLogin() }
  if (followBusy.value) return
  followBusy.value = true
  try {
    const res = u.is_following ? (await Social.unfollow(u.id)).data : (await Social.follow(u.id)).data
    u.is_following = !!res.following
    toast(res.following ? '已关注' : '已取消关注', 'ok')
  } catch { /* 统一提示 */ }
  followBusy.value = false
}

async function loadCert() {
  if (!isMe.value) { cert.value = null; return }
  try {
    const d = (await OrgCert.my()).data
    cert.value = d.cert
    myPhone.value = d.phone || ''
    // 审核通过后同步登录态里的机构标识（发布权限由后端查库，这里只用于前端体验）
    if (d.org_verified !== auth.orgVerified) await auth.me()
  } catch { /* 统一提示 */ }
}
function openCert() {
  cf.value = { orgName: cert.value?.org_name || '', licenseNo: cert.value?.license_no || '',
               contactName: cert.value?.contact_name || '', contactPhone: cert.value?.contact_phone || myPhone.value || '',
               address: cert.value?.address || '', description: cert.value?.description || '' }
  showCert.value = true
}
async function submitCert() {
  if (!cf.value.orgName || !cf.value.description) return
  certBusy.value = true
  try {
    await OrgCert.apply(cf.value)
    toast('认证申请已提交，等待管理员审核', 'ok')
    showCert.value = false
    await loadCert()
  } catch { /* 统一提示 */ }
  certBusy.value = false
}

// 收藏 / 点赞 / 浏览记录
const itab = ref('favorites')
const ilist = ref([])
const itotal = ref(0)
const iloading = ref(false)
const iloaded = ref({})
function setItab(t) {
  if (tab.value === t) return
  tab.value = t
  itab.value = t
  ilist.value = []
  itotal.value = 0
  iloading.value = true
  loadInteractions(true)
}
async function loadInteractions(force = false) {
  if (!d.value) return
  const t = itab.value
  if (!force && iloaded.value[t]) return
  iloading.value = true
  try {
    const data = (await Profiles.interactions(route.params.id, { type: t, pageSize: 20 })).data
    if (itab.value !== t) return
    ilist.value = data.list || []
    itotal.value = data.total || 0
    iloaded.value = { ...iloaded.value, [t]: true }
  } catch { if (itab.value === t) ilist.value = [] }
  if (itab.value === t) iloading.value = false
}

async function load() {
  d.value = null
  addPromptOpen.value = false
  opened.value = null
  iloaded.value = {}
  ilist.value = []
  itotal.value = 0
  try {
    const data = (await Profiles.get(route.params.id)).data
    d.value = data
    // 支持用毛孩号访问：拿到真实用户后规范化为 /users/:id，后续关注/私信/互动等接口统一用内部 id
    const needNormalize = String(data.user.id) !== String(route.params.id)
    if (needNormalize) router.replace({ path: `/users/${data.user.id}`, query: { ...route.query } })
    if (!isMe.value && itab.value === 'views') itab.value = 'favorites'
    // 用毛孩号首次进入时先不拉互动记录（等地址规范化为内部 id 后由 watch 触发第二次加载）
    if (!needNormalize) loadInteractions(true)
    if (!isMe.value && route.query.add === '1') addPromptOpen.value = true
  }
  catch { /* 统一提示 */ }
}
watch(() => route.params.id, () => { load(); loadCert(); fl.value.show = false })
onMounted(() => { load(); loadCert() })
</script>
