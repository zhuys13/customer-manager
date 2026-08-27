const { formatDate, parseDate, sortCustomers } = require('../utils/date')
const CUSTOMER_CACHE_KEY = 'customer-list-cache-v1'
const FOLLOW_CACHE_PREFIX = 'customer-follow-cache-v1:'

function readCustomerCache() {
  try {
    const cache = wx.getStorageSync(CUSTOMER_CACHE_KEY)
    if (!cache || !Array.isArray(cache.customers)) return null
    return cache
  } catch (error) {
    console.warn('读取客户缓存失败', error)
    return null
  }
}

function writeCustomerCache(customers) {
  try {
    wx.setStorageSync(CUSTOMER_CACHE_KEY, {
      updatedAt: Date.now(),
      customers
    })
  } catch (error) {
    console.warn('保存客户缓存失败', error)
  }
}

function updateCustomerCache(updater) {
  const cache = readCustomerCache()
  if (!cache) return
  writeCustomerCache(updater(cache.customers.slice()))
}

function followCacheKey(customerId) {
  return `${FOLLOW_CACHE_PREFIX}${customerId}`
}

function readFollowCache(customerId) {
  try {
    const cache = wx.getStorageSync(followCacheKey(customerId))
    if (!cache || !Array.isArray(cache.records)) return null
    return cache
  } catch (error) {
    console.warn('读取跟进记录缓存失败', error)
    return null
  }
}

function writeFollowCache(customerId, records) {
  try {
    wx.setStorageSync(followCacheKey(customerId), {
      updatedAt: Date.now(),
      records
    })
  } catch (error) {
    console.warn('保存跟进记录缓存失败', error)
  }
}

function sortFollowRecords(records) {
  return records.slice().sort((a, b) => {
    const aDate = parseDate(a.communicationDate || a.createTime)
    const bDate = parseDate(b.communicationDate || b.createTime)
    return (bDate ? bDate.getTime() : 0) - (aDate ? aDate.getTime() : 0)
  })
}

function getCachedCustomer(id) {
  const cache = readCustomerCache()
  return cache ? cache.customers.find(item => item._id === id) || null : null
}

function getCachedFollowRecords(customerId) {
  const cache = readFollowCache(customerId)
  return cache ? sortFollowRecords(cache.records) : null
}

function getFollowRecordCacheAge(customerId) {
  const cache = readFollowCache(customerId)
  return cache ? Math.max(0, Date.now() - Number(cache.updatedAt || 0)) : Infinity
}

function getCachedCustomers() {
  const cache = readCustomerCache()
  return cache ? sortCustomers(cache.customers) : null
}

function getCustomerCacheAge() {
  const cache = readCustomerCache()
  return cache ? Math.max(0, Date.now() - Number(cache.updatedAt || 0)) : Infinity
}

async function call(action, data) {
  const response = await wx.cloud.callFunction({
    name: 'customerData',
    data: Object.assign({ action }, data || {})
  })
  const result = response.result
  if (!result || !result.ok) throw new Error((result && result.message) || '云端数据操作失败')
  return result.data
}

async function getAllCustomers() {
  const customers = await call('listCustomers')
  writeCustomerCache(customers)
  return sortCustomers(customers)
}

async function getCustomer(id) {
  const customer = await call('getCustomer', { id })
  updateCustomerCache(customers => customers.map(item => item._id === id ? customer : item))
  return customer
}

async function getCustomerDetail(id) {
  const detail = await call('getCustomerDetail', { id })
  updateCustomerCache(customers => customers.map(item => item._id === id ? detail.customer : item))
  writeFollowCache(id, detail.followRecords)
  return {
    customer: detail.customer,
    followRecords: sortFollowRecords(detail.followRecords)
  }
}

async function createCustomer(data) {
  const result = await call('createCustomer', { data })
  updateCustomerCache(customers => customers.concat([Object.assign({ _id: result._id }, data)]))
  return result
}

async function updateCustomer(id, data) {
  const result = await call('updateCustomer', { id, data })
  updateCustomerCache(customers => customers.map(item => (
    item._id === id ? Object.assign({}, item, data) : item
  )))
  return result
}

async function deleteCustomer(id) {
  const result = await call('deleteCustomer', { id })
  updateCustomerCache(customers => customers.filter(item => item._id !== id))
  try {
    wx.removeStorageSync(followCacheKey(id))
  } catch (error) {
    console.warn('清除跟进记录缓存失败', error)
  }
  return result
}

async function getFollowRecords(customerId) {
  const records = await call('listFollowRecords', { customerId })
  writeFollowCache(customerId, records)
  return sortFollowRecords(records)
}

async function createFollowRecord(customerId, record) {
  const result = await call('createFollowRecord', { customerId, data: record })
  updateCustomerCache(customers => customers.map(item => item._id === customerId
    ? Object.assign({}, item, {
      status: record.status,
      nextFollowDate: record.nextFollowDate,
      lastFollowDate: record.communicationDate,
      lastFollowContent: record.content
    })
    : item))
  const followCache = readFollowCache(customerId)
  if (followCache) {
    writeFollowCache(customerId, followCache.records.concat([
      Object.assign({ _id: result._id }, record)
    ]))
  }
  return result
}

function markReminderSentForDate(date) {
  updateCustomerCache(customers => customers.map(item => formatDate(item.nextFollowDate) === date
    ? Object.assign({}, item, { reminderSentDate: date })
    : item))
}

module.exports = {
  createCustomer,
  createFollowRecord,
  deleteCustomer,
  getAllCustomers,
  getCachedCustomer,
  getCachedCustomers,
  getCachedFollowRecords,
  getCustomer,
  getCustomerCacheAge,
  getCustomerDetail,
  getFollowRecordCacheAge,
  getFollowRecords,
  markReminderSentForDate,
  updateCustomer
}
