const cloud = require('wx-server-sdk')

cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })
const db = cloud.database()

const CUSTOMER_FIELDS = [
  'name', 'group', 'contact', 'phone', 'address', 'source', 'product',
  'remark', 'status', 'followCycle', 'nextFollowDate'
]

const FOLLOW_FIELDS = [
  'communicationDate', 'content', 'feedback', 'nextPlan', 'nextFollowDate', 'status'
]

function pick(source, fields) {
  return fields.reduce((result, field) => {
    if (Object.prototype.hasOwnProperty.call(source || {}, field)) result[field] = source[field]
    return result
  }, {})
}

function requireOpenid() {
  const openid = cloud.getWXContext().OPENID
  if (!openid) throw new Error('未获取到当前用户身份')
  return openid
}

async function getOwnedCustomer(id, openid) {
  if (!id) throw new Error('缺少客户 ID')
  const response = await db.collection('customers').doc(id).get()
  const customer = response.data
  if (!customer || customer._openid !== openid) throw new Error('客户不存在或无权访问')
  return customer
}

async function listCustomers(openid) {
  const result = []
  const pageSize = 100
  let offset = 0
  while (true) {
    const response = await db.collection('customers')
      .where({ _openid: openid })
      .skip(offset)
      .limit(pageSize)
      .get()
    result.push(...response.data)
    if (response.data.length < pageSize) break
    offset += response.data.length
  }
  return result
}

async function queryFollowRecords(customerId, openid) {
  const result = []
  const pageSize = 100
  let offset = 0
  while (true) {
    const response = await db.collection('follow_records')
      .where({ customerId, _openid: openid })
      .skip(offset)
      .limit(pageSize)
      .get()
    result.push(...response.data)
    if (response.data.length < pageSize) break
    offset += response.data.length
  }
  return result
}

async function listFollowRecords(customerId, openid) {
  await getOwnedCustomer(customerId, openid)
  return queryFollowRecords(customerId, openid)
}

async function getCustomerDetail(customerId, openid) {
  const [customer, followRecords] = await Promise.all([
    getOwnedCustomer(customerId, openid),
    queryFollowRecords(customerId, openid)
  ])
  return { customer, followRecords }
}

exports.main = async event => {
  try {
    const openid = requireOpenid()
    const action = event.action

    if (action === 'listCustomers') {
      return { ok: true, data: await listCustomers(openid) }
    }

    if (action === 'getCustomer') {
      return { ok: true, data: await getOwnedCustomer(event.id, openid) }
    }

    if (action === 'getCustomerDetail') {
      return { ok: true, data: await getCustomerDetail(event.id, openid) }
    }

    if (action === 'createCustomer') {
      const data = pick(event.data, CUSTOMER_FIELDS)
      const result = await db.collection('customers').add({
        data: Object.assign({}, data, {
          _openid: openid,
          createTime: db.serverDate(),
          updateTime: db.serverDate()
        })
      })
      return { ok: true, data: { _id: result._id } }
    }

    if (action === 'updateCustomer') {
      await getOwnedCustomer(event.id, openid)
      const data = pick(event.data, CUSTOMER_FIELDS)
      const result = await db.collection('customers').doc(event.id).update({
        data: Object.assign({}, data, { updateTime: db.serverDate() })
      })
      if (!result.stats || result.stats.updated !== 1) throw new Error('客户资料未更新')
      return { ok: true, data: result.stats }
    }

    if (action === 'deleteCustomer') {
      await getOwnedCustomer(event.id, openid)
      const followResult = await db.collection('follow_records')
        .where({ customerId: event.id })
        .remove()
      const customerResult = await db.collection('customers').doc(event.id).remove()
      if (!customerResult.stats || customerResult.stats.removed !== 1) throw new Error('客户删除失败')
      return {
        ok: true,
        data: {
          customerRemoved: customerResult.stats.removed,
          followRecordsRemoved: (followResult.stats && followResult.stats.removed) || 0
        }
      }
    }

    if (action === 'listFollowRecords') {
      return { ok: true, data: await listFollowRecords(event.customerId, openid) }
    }

    if (action === 'createFollowRecord') {
      await getOwnedCustomer(event.customerId, openid)
      const record = pick(event.data, FOLLOW_FIELDS)
      const result = await db.collection('follow_records').add({
        data: Object.assign({}, record, {
          customerId: event.customerId,
          _openid: openid,
          createTime: db.serverDate()
        })
      })
      const update = await db.collection('customers').doc(event.customerId).update({
        data: {
          status: record.status,
          nextFollowDate: record.nextFollowDate,
          lastFollowDate: record.communicationDate,
          lastFollowContent: record.content,
          updateTime: db.serverDate()
        }
      })
      if (!update.stats || update.stats.updated !== 1) throw new Error('跟进记录已保存，但客户状态更新失败')
      return { ok: true, data: { _id: result._id } }
    }

    throw new Error('不支持的数据操作')
  } catch (error) {
    return {
      ok: false,
      message: error.errMsg || error.message || '数据操作失败'
    }
  }
}
