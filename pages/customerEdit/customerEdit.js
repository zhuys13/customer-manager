const customerService = require('../../services/customer')
const { addDays, formatDate } = require('../../utils/date')
const { showError } = require('../../utils/ui')

Page({
  data: {
    id: '',
    isEdit: false,
    loading: false,
    submitting: false,
    name: '',
    group: '',
    contact: '',
    phone: '',
    address: '',
    source: '',
    product: '',
    remark: '',
    statuses: [],
    statusIndex: 0,
    cycleOptions: ['7 天', '15 天', '30 天', '自定义'],
    cycleValues: [7, 15, 30, 0],
    cycleIndex: 0,
    customCycle: '',
    nextFollowDate: addDays(new Date(), 7)
  },

  onLoad(options) {
    const statuses = getApp().globalData.statuses
    this.setData({ statuses })
    if (options.id) {
      this.setData({ id: options.id, isEdit: true })
      wx.setNavigationBarTitle({ title: '编辑客户' })
      this.loadCustomer(options.id)
    }
  },

  async loadCustomer(id) {
    this.setData({ loading: true })
    try {
      const customer = await customerService.getCustomer(id)
      const statuses = this.data.statuses
      const statusIndex = Math.max(0, statuses.indexOf(customer.status))
      const followCycle = Number(customer.followCycle || 7)
      const cycleIndex = [7, 15, 30].includes(followCycle) ? [7, 15, 30].indexOf(followCycle) : 3
      this.setData({
        name: customer.name || '',
        group: customer.group || '',
        contact: customer.contact || '',
        phone: customer.phone || '',
        address: customer.address || '',
        source: customer.source || '',
        product: customer.product || '',
        remark: customer.remark || '',
        statusIndex,
        cycleIndex,
        customCycle: cycleIndex === 3 ? String(followCycle) : '',
        nextFollowDate: formatDate(customer.nextFollowDate) || addDays(new Date(), followCycle)
      })
    } catch (error) {
      showError(error, '客户信息加载失败')
    } finally {
      this.setData({ loading: false })
    }
  },

  onInput(event) {
    const field = event.currentTarget.dataset.field
    this.setData({ [field]: event.detail.value })
  },

  onStatusChange(event) {
    this.setData({ statusIndex: Number(event.detail.value) })
  },

  onCycleChange(event) {
    const cycleIndex = Number(event.detail.value)
    const days = this.data.cycleValues[cycleIndex]
    const next = days ? addDays(new Date(), days) : this.data.nextFollowDate
    this.setData({ cycleIndex, nextFollowDate: next })
  },

  onCustomCycleInput(event) {
    const value = event.detail.value.replace(/\D/g, '')
    const days = Number(value)
    this.setData({ customCycle: value, nextFollowDate: days ? addDays(new Date(), days) : this.data.nextFollowDate })
  },

  onDateChange(event) {
    this.setData({ nextFollowDate: event.detail.value })
  },

  validate() {
    const name = this.data.name.trim()
    const contact = this.data.contact.trim()
    const phone = this.data.phone.trim()
    if (!name) return '请填写客户名称'
    if (!contact) return '请填写联系人'
    if (phone && !/^1[3-9]\d{9}$/.test(phone)) return '请输入正确的 11 位手机号'
    if (this.data.cycleIndex === 3 && Number(this.data.customCycle) <= 0) return '请填写有效的跟进周期'
    if (!this.data.nextFollowDate) return '请选择下次跟进日期'
    return ''
  },

  async saveCustomer() {
    if (this.data.submitting) return
    const validationMessage = this.validate()
    if (validationMessage) {
      wx.showToast({ title: validationMessage, icon: 'none' })
      return
    }
    const followCycle = this.data.cycleIndex === 3
      ? Number(this.data.customCycle)
      : this.data.cycleValues[this.data.cycleIndex]
    const payload = {
      name: this.data.name.trim(),
      group: this.data.group.trim(),
      contact: this.data.contact.trim(),
      phone: this.data.phone.trim(),
      address: this.data.address.trim(),
      source: this.data.source.trim(),
      product: this.data.product.trim(),
      remark: this.data.remark.trim(),
      status: this.data.statuses[this.data.statusIndex],
      followCycle,
      nextFollowDate: this.data.nextFollowDate
    }
    this.setData({ submitting: true })
    try {
      if (this.data.isEdit) await customerService.updateCustomer(this.data.id, payload)
      else await customerService.createCustomer(payload)
      wx.showToast({ title: this.data.isEdit ? '更新成功' : '保存成功' })
      setTimeout(() => wx.navigateBack(), 700)
    } catch (error) {
      showError(error, this.data.isEdit ? '更新失败' : '保存失败')
      this.setData({ submitting: false })
    }
  }
})