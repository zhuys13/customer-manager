const customerService = require('../../services/customer')
const { addDays, formatDate } = require('../../utils/date')
const { showError } = require('../../utils/ui')

Page({
  data: {
    customerId: '',
    customerName: '',
    communicationDate: formatDate(new Date()),
    content: '',
    feedback: '',
    nextPlan: '',
    nextFollowDate: addDays(new Date(), 7),
    statuses: [],
    statusIndex: 0,
    submitting: false
  },

  onLoad(options) {
    const statuses = getApp().globalData.statuses
    this.setData({ customerId: options.id || '', statuses })
    if (options.id) this.loadCustomer(options.id)
  },

  async loadCustomer(id) {
    try {
      const customer = await customerService.getCustomer(id)
      const statusIndex = Math.max(0, this.data.statuses.indexOf(customer.status))
      const followCycle = Number(customer.followCycle || 7)
      this.setData({
        customerName: customer.name || '',
        statusIndex,
        nextFollowDate: addDays(new Date(), followCycle)
      })
    } catch (error) {
      showError(error, '客户信息加载失败')
    }
  },

  onInput(event) {
    const field = event.currentTarget.dataset.field
    this.setData({ [field]: event.detail.value })
  },

  onCommunicationDateChange(event) {
    this.setData({ communicationDate: event.detail.value })
  },

  onNextDateChange(event) {
    this.setData({ nextFollowDate: event.detail.value })
  },

  onStatusChange(event) {
    this.setData({ statusIndex: Number(event.detail.value) })
  },

  validate() {
    if (!this.data.customerId) return '缺少客户 ID'
    if (!this.data.communicationDate) return '请选择沟通日期'
    if (!this.data.content.trim()) return '请填写沟通内容'
    if (!this.data.nextPlan.trim()) return '请填写下次跟进计划'
    if (!this.data.nextFollowDate) return '请选择下次跟进日期'
    return ''
  },

  async saveFollow() {
    if (this.data.submitting) return
    const validationMessage = this.validate()
    if (validationMessage) {
      wx.showToast({ title: validationMessage, icon: 'none' })
      return
    }
    this.setData({ submitting: true })
    try {
      await customerService.createFollowRecord(this.data.customerId, {
        communicationDate: this.data.communicationDate,
        content: this.data.content.trim(),
        feedback: this.data.feedback.trim(),
        nextPlan: this.data.nextPlan.trim(),
        nextFollowDate: this.data.nextFollowDate,
        status: this.data.statuses[this.data.statusIndex]
      })
      wx.showToast({ title: '跟进已保存' })
      setTimeout(() => wx.navigateBack(), 700)
    } catch (error) {
      showError(error, '跟进记录保存失败')
      this.setData({ submitting: false })
    }
  }
})