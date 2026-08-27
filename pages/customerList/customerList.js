const customerService = require('../../services/customer')
const { exportCustomersToExcel } = require('../../services/export')
const { showError } = require('../../utils/ui')

const LIST_CACHE_FRESH_TIME = 30 * 1000

Page({
  data: {
    customers: [],
    filteredCustomers: [],
    keyword: '',
    statuses: ['全部状态'],
    statusIndex: 0,
    followFilter: '',
    filterTitle: '全部客户',
    loading: false,
    hasLoadedCustomers: false,
    exporting: false,
    swipedCustomerId: '',
    deletingCustomerId: ''
  },

  onLoad(options) {
    const followFilter = ['today', 'week', 'overdue'].includes(options.followType)
      ? options.followType
      : ''
    this.setData({
      statuses: ['全部状态'].concat(getApp().globalData.statuses),
      followFilter,
      filterTitle: this.getFilterTitle(followFilter)
    })
  },

  getFilterTitle(followFilter) {
    return {
      today: '今日到期客户',
      week: '本周到期客户',
      overdue: '已经逾期客户'
    }[followFilter] || '全部客户'
  },

  onShow() {
    const cachedCustomers = customerService.getCachedCustomers()
    if (cachedCustomers) this.renderCustomers(cachedCustomers)
    if (!cachedCustomers || customerService.getCustomerCacheAge() >= LIST_CACHE_FRESH_TIME) {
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
      showError(error, '客户列表加载失败')
    } finally {
      this.setData({ loading: false })
      if (fromPullDown) wx.stopPullDownRefresh()
    }
  },

  renderCustomers(customers) {
    this.setData({ customers, hasLoadedCustomers: true }, () => this.applyFilters())
  },

  onKeywordInput(event) {
    this.setData({ keyword: event.detail.value }, () => this.applyFilters())
  },

  onStatusChange(event) {
    this.setData({ statusIndex: Number(event.detail.value) }, () => this.applyFilters())
  },

  clearFilters() {
    this.setData({
      keyword: '',
      statusIndex: 0,
      followFilter: '',
      filterTitle: '全部客户'
    }, () => this.applyFilters())
  },

  clearFollowFilter() {
    this.setData({ followFilter: '', filterTitle: '全部客户' }, () => this.applyFilters())
  },

  applyFilters() {
    const keyword = this.data.keyword.trim().toLowerCase()
    const status = this.data.statuses[this.data.statusIndex]
    const filteredCustomers = this.data.customers.filter(item => {
      const matchesKeyword = !keyword || String(item.name || '').toLowerCase().includes(keyword)
      const matchesStatus = status === '全部状态' || item.status === status
      const type = item.followMeta && item.followMeta.type
      const matchesFollow = !this.data.followFilter ||
        (this.data.followFilter === 'week' ? ['today', 'week'].includes(type) : type === this.data.followFilter)
      return matchesKeyword && matchesStatus && matchesFollow
    })
    this.setData({ filteredCustomers })
  },

  onTouchStart(event) {
    const touch = event.touches && event.touches[0]
    if (!touch) return
    this.touchStartX = touch.clientX
    this.touchStartY = touch.clientY
    this.touchCustomerId = event.currentTarget.dataset.id
  },

  onTouchEnd(event) {
    const touch = event.changedTouches && event.changedTouches[0]
    if (!touch || !this.touchCustomerId) return
    const deltaX = touch.clientX - this.touchStartX
    const deltaY = touch.clientY - this.touchStartY
    if (Math.abs(deltaX) > Math.abs(deltaY) && deltaX < -45) {
      this.setData({ swipedCustomerId: this.touchCustomerId })
    } else if (Math.abs(deltaX) > Math.abs(deltaY) && deltaX > 30) {
      this.setData({ swipedCustomerId: '' })
    }
    this.touchCustomerId = ''
  },

  goAddCustomer() {
    wx.navigateTo({ url: '/pages/customerEdit/customerEdit' })
  },

  goDetail(event) {
    if (this.data.swipedCustomerId) {
      this.setData({ swipedCustomerId: '' })
      return
    }
    wx.navigateTo({ url: `/pages/customerDetail/customerDetail?id=${event.currentTarget.dataset.id}` })
  },

  confirmDelete(event) {
    const id = event.currentTarget.dataset.id
    const name = event.currentTarget.dataset.name || '该客户'
    if (!id || this.data.deletingCustomerId) return
    wx.showModal({
      title: '确认删除',
      content: `确定删除“${name}”吗？该客户的全部跟进记录也会一并删除。`,
      confirmText: '删除',
      confirmColor: '#dc2626',
      cancelText: '取消',
      success: result => {
        if (result.confirm) this.deleteCustomer(id)
        else this.setData({ swipedCustomerId: '' })
      }
    })
  },

  async deleteCustomer(id) {
    this.setData({ deletingCustomerId: id })
    wx.showLoading({ title: '正在删除', mask: true })
    try {
      await customerService.deleteCustomer(id)
      const customers = this.data.customers.filter(item => item._id !== id)
      this.setData({ customers, swipedCustomerId: '' }, () => this.applyFilters())
      wx.showToast({ title: '删除成功' })
    } catch (error) {
      showError(error, '删除失败')
    } finally {
      wx.hideLoading()
      this.setData({ deletingCustomerId: '' })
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
