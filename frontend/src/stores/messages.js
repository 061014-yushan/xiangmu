import { defineStore } from 'pinia'
import { Messages } from '@/api'

// 顶部导航「消息」未读角标：登录后轮询未读数，进入会话后由消息页触发刷新
export const useMessageStore = defineStore('messages', {
  state: () => ({ unread: 0, timer: null }),
  actions: {
    async refresh() {
      if (!localStorage.getItem('token')) { this.unread = 0; return }
      try {
        const d = (await Messages.unread()).data
        this.unread = Math.max(0, Number(d.count) || 0)
      } catch { /* 静默失败，不打扰浏览 */ }
    },
    setUnread(n) { this.unread = Math.max(0, Number(n) || 0) },
    startPolling() {
      this.stopPolling()
      this.refresh()
      this.timer = setInterval(() => {
        if (!document.hidden) this.refresh()
      }, 30000)
    },
    stopPolling() {
      if (this.timer) { clearInterval(this.timer); this.timer = null }
    }
  }
})
