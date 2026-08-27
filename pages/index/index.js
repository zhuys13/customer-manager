const customerService = require('../../services/customer')
const { exportCustomersToExcel } = require('../../services/export')
const { showError } = require('../../utils/ui')
const { formatDate } = require('../../utils/date')

const HOME_CACHE_FRESH_TIME = 30 * 1000

Page({
  data: {
    todayCount: 0,
    weekCount: 0,
    overdueCount: 0,
    dueCustomers: [],
    loading: false,
    hasLoadedCustomers: false,
    exporting: false,
    reminderChecking: false,
    todayDueCount: 0,
    todayUnsentCount: 0,
    reminderTemplateId: ''
  },

  onLoad() {
    this.setData({ reminderTemplateId: getApp().globalData.reminderTemplateId })
  },

  onShow() {
    const cachedCustomers = customerService.getCachedCustomers()
    if (cachedCustomers) this.renderCustomers(cachedCustomers)
    if (!cachedCustomers || customerService.getCustomerCacheAge() >= HOME_CACHE_FRESH_TIME) {
      this.loadCustomers()
    }
  },

  onPullDownRefresh() {
    this.loadCustomers(true)
  },

  async loadCustomers(fromPullDown) {
    if (this.data.loading) {
      if (fromPullDown) wx.stopPullDownRefresh()
      return
    }
    this.setData({ loading: true })
    try {
      const customers = await customerService.getAllCustomers()
      this.renderCustomers(customers)
    } catch (error) {
      showError(error, '客户数据加载失败')
    } finally {
      this.setData({ loading: false })
      if (fromPullDown) wx.stopPullDownRefresh()
    }
  },

  renderCustomers(customers) {
    const today = formatDate(new Date())
    const dueCustomers = customers.filter(item => ['overdue', 'today', 'week'].includes(item.followMeta.type))
    const todayCustomers = customers.filter(item => item.followMeta.type === 'today')
    this.setData({
      overdueCount: customers.filter(item => item.followMeta.type === 'overdue').length,
      todayCount: todayCustomers.length,
      weekCount: customers.filter(item => ['today', 'week'].includes(item.followMeta.type)).length,
      dueCustomers: dueCustomers.slice(0, 8),
      todayDueCount: todayCustomers.length,
      todayUnsentCount: todayCustomers.filter(item => item.reminderSentDate !== today).length,
      hasLoadedCustomers: true
    })
  },

  goAddCustomer() {
    wx.navigateTo({ url: '/pages/customerEdit/customerEdit' })
  },

  goCustomerList() {
    wx.navigateTo({ url: '/pages/customerList/customerList' })
  },

  goFollowCustomerList(event) {
    const filter = event.currentTarget.dataset.filter
    if (!['today', 'week', 'overdue'].includes(filter)) return
    wx.navigateTo({ url: `/pages/customerList/customerList?followType=${filter}` })
  },

  goDetail(event) {
    wx.navigateTo({ url: `/pages/customerDetail/customerDetail?id=${event.currentTarget.dataset.id}` })
  },

  async enableReminder() {
    if (this.data.reminderChecking) return
    const templateId = this.data.reminderTemplateId
    if (!templateId) {
      wx.showModal({ title: '需先配置', content: '请在 app.js 中填写已申请的订阅消息模板 ID。', showCancel: false })
      return
    }
    this.setData({ reminderChecking: true })
    let cloudLoading = false
    try {
      const result = await wx.requestSubscribeMessage({ tmplIds: [templateId] })
      const accepted = result[templateId] === 'accept'
      if (!accepted) {
        wx.showToast({ title: '未开启提醒', icon: 'none' })
        return
      }
      if (this.data.hasLoadedCustomers) {
        let content = ''
        if (!this.data.todayDueCount) {
          content = '提醒已开启。当前没有今天到期的客户。'
        } else if (!this.data.todayUnsentCount) {
          content = '今天的到期提醒已经发送过了。'
        } else if (new Date().getHours() < 9) {
          content = `提醒已开启。今天有 ${this.data.todayDueCount} 位客户到期，将在 09:00 后推送。`
        }
        if (content) {
          wx.showModal({ title: '开启成功', content, showCancel: false })
          return
        }
      }
      wx.showLoading({ title: '正在确认提醒', mask: true })
      cloudLoading = true
      const checked = await wx.cloud.callFunction({
        name: 'sendFollowReminders',
        data: { action: 'activate' }
      })
      wx.hideLoading()
      cloudLoading = false
      const diagnostic = checked.result
      if (diagnostic && diagnostic.ok) {
        let content = '提醒已开启。当前没有今天到期的客户。'
        if (diagnostic.sent) {
          content = '今天的到期提醒已发送，请到微信“服务通知”中查看。'
          const today = formatDate(new Date())
          customerService.markReminderSentForDate(today)
          this.setData({ todayUnsentCount: 0 })
        }
        else if (diagnostic.alreadySent) content = '今天的到期提醒已经发送过了。'
        else if (diagnostic.dueToday) content = `提醒已开启。今天有 ${diagnostic.dueToday} 位客户到期，将在 09:00 后推送。`
        wx.showModal({ title: '开启成功', content, showCancel: false })
      } else {
        throw new Error((diagnostic && diagnostic.message) || '提醒云端检查失败')
      }
    } catch (error) {
      showError(error, '提醒授权失败')
    } finally {
      if (cloudLoading) wx.hideLoading()
      this.setData({ reminderChecking: false })
    }
  },

  async exportCustomers() {
    if (this.data.exporting) return
    this.setData({ exporting: true })
    wx.showLoading({ title: '正在导出' })
    try {
      await exportCustomersToExcel()
    } catch (error) {
      wx.hideLoading()
      showError(error, '导出失败，请稍后重试')
    } finally {
      wx.hideLoading()
      this.setData({ exporting: false })
    }
  }
})
