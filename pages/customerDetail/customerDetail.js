const customerService = require('../../services/customer')
const { decorateCustomer, formatDate } = require('../../utils/date')
const { showError } = require('../../utils/ui')

const DETAIL_CACHE_FRESH_TIME = 30 * 1000

Page({
  data: {
    id: '',
    customer: {},
    followRecords: [],
    loading: false,
    hasLoadedCustomer: false,
    hasLoadedRecords: false
  },

  onLoad(options) {
    if (!options.id) {
      wx.showToast({ title: '缺少客户 ID', icon: 'none' })
      return
    }
    this.setData({ id: options.id })
  },

  onShow() {
    if (!this.data.id) return
    const cachedCustomer = customerService.getCachedCustomer(this.data.id)
    const cachedRecords = customerService.getCachedFollowRecords(this.data.id)
    if (cachedCustomer) this.renderCustomer(cachedCustomer)
    if (cachedRecords) this.renderFollowRecords(cachedRecords)
    const customerStale = !cachedCustomer || customerService.getCustomerCacheAge() >= DETAIL_CACHE_FRESH_TIME
    const recordsStale = !cachedRecords || customerService.getFollowRecordCacheAge(this.data.id) >= DETAIL_CACHE_FRESH_TIME
    if (customerStale || recordsStale) this.loadDetail()
  },

  onPullDownRefresh() {
    this.loadDetail(true)
  },

  async loadDetail(fromPullDown) {
    if (this.data.loading) {
      if (fromPullDown) wx.stopPullDownRefresh()
      return
    }
    this.setData({ loading: true })
    try {
      const detail = await customerService.getCustomerDetail(this.data.id)
      this.renderCustomer(detail.customer)
      this.renderFollowRecords(detail.followRecords)
    } catch (error) {
      showError(error, '客户详情加载失败')
    } finally {
      this.setData({ loading: false })
      if (fromPullDown) wx.stopPullDownRefresh()
    }
  },

  renderCustomer(customer) {
    this.setData({
      customer: decorateCustomer(customer),
      hasLoadedCustomer: true
    })
  },

  renderFollowRecords(records) {
    const followRecords = records.map(item => Object.assign({}, item, {
      communicationDateText: formatDate(item.communicationDate || item.createTime),
      nextFollowDateText: formatDate(item.nextFollowDate)
    }))
    this.setData({ followRecords, hasLoadedRecords: true })
  },

  addFollow() {
    wx.navigateTo({ url: `/pages/followEdit/followEdit?id=${this.data.id}` })
  },

  editCustomer() {
    wx.navigateTo({ url: `/pages/customerEdit/customerEdit?id=${this.data.id}` })
  },

  callCustomer() {
    if (!this.data.customer.phone) return
    wx.makePhoneCall({ phoneNumber: this.data.customer.phone })
  }
})
