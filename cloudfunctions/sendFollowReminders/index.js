const cloud = require('wx-server-sdk')
const https = require('https')

cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })
const db = cloud.database()
const DEFAULT_TEMPLATE_ID = 'UrVunG0zLNqJaqWPy1fhoQgJh7QsOfEH2IPcArL0XyE'
const DEFAULT_APP_ID = 'wx930f9fc519d0afb2'

function postJson(url, data) {
  return new Promise((resolve, reject) => {
    const request = https.request(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json; charset=utf-8' }
    }, response => {
      let raw = ''
      response.setEncoding('utf8')
      response.on('data', chunk => { raw += chunk })
      response.on('end', () => {
        try {
          resolve(JSON.parse(raw))
        } catch (error) {
          reject(new Error(`微信接口返回了无法解析的数据（HTTP ${response.statusCode}）`))
        }
      })
    })
    request.setTimeout(10000, () => request.destroy(new Error('微信接口请求超时')))
    request.on('error', reject)
    request.end(JSON.stringify(data))
  })
}

async function getServerAccessToken() {
  const appid = process.env.WECHAT_APP_ID || DEFAULT_APP_ID
  const secret = process.env.WECHAT_APP_SECRET
  if (!secret) {
    const error = new Error('云函数缺少 WECHAT_APP_SECRET 环境变量')
    error.errCode = 'WECHAT_APP_SECRET_MISSING'
    throw error
  }
  const result = await postJson('https://api.weixin.qq.com/cgi-bin/stable_token', {
    grant_type: 'client_credential',
    appid,
    secret,
    force_refresh: false
  })
  if (!result.access_token) {
    const error = new Error(result.errmsg || '获取微信 access_token 失败')
    error.errCode = result.errcode
    throw error
  }
  return result.access_token
}

async function sendByServerApi(options, accessToken) {
  const result = await postJson(
    `https://api.weixin.qq.com/cgi-bin/message/subscribe/send?access_token=${encodeURIComponent(accessToken)}`,
    {
      touser: options.touser,
      template_id: options.templateId,
      page: options.page,
      miniprogram_state: options.miniprogramState,
      lang: options.lang,
      data: options.data
    }
  )
  if (result.errcode) {
    const error = new Error(result.errmsg || '订阅消息发送失败')
    error.errCode = result.errcode
    throw error
  }
  return result
}

function localDate() {
  const now = new Date(Date.now() + 8 * 60 * 60 * 1000)
  return now.toISOString().slice(0, 10)
}

function localHour() {
  return new Date(Date.now() + 8 * 60 * 60 * 1000).getUTCHours()
}

async function getDueCustomers(today) {
  const result = []
  const pageSize = 100
  let offset = 0
  while (true) {
    const response = await db.collection('customers')
      .where({ nextFollowDate: today })
      .skip(offset)
      .limit(pageSize)
      .get()
    result.push(...response.data)
    if (response.data.length < pageSize) break
    offset += response.data.length
  }
  return result
}

async function checkCurrentUser(today, templateId) {
  const openid = cloud.getWXContext().OPENID
  if (!openid) return { ok: false, message: '未获取到当前用户身份' }
  const response = await db.collection('customers').where({
    _openid: openid,
    nextFollowDate: today
  }).limit(100).get()
  return {
    ok: true,
    date: today,
    dueToday: response.data.length,
    templateConfigured: Boolean(templateId)
  }
}

async function sendGroups(customers, today, templateId, miniprogramState, accessToken) {
  const groups = customers.reduce((result, customer) => {
    const list = result.get(customer._openid) || []
    list.push(customer)
    result.set(customer._openid, list)
    return result
  }, new Map())
  const results = []

  for (const [openid, ownedCustomers] of groups) {
    try {
      const message = {
        touser: openid,
        page: 'pages/index/index',
        lang: 'zh_CN',
        data: {
          thing1: { value: `今日有${ownedCustomers.length}位客户待跟进` },
          thing20: { value: '客户跟进任务' },
          time11: { value: `${today} 09:00` }
        },
        templateId,
        miniprogramState
      }
      if (accessToken) {
        await sendByServerApi(message, accessToken)
      } else {
        await cloud.openapi.subscribeMessage.send(message)
      }
      await db.collection('customers').where({
        _openid: openid,
        nextFollowDate: today
      }).update({ data: { reminderSentDate: today } })
      results.push({ openid, count: ownedCustomers.length, success: true })
    } catch (error) {
      console.error('订阅消息发送失败', { openid, error: error.errMsg || error.message })
      results.push({
        openid,
        count: ownedCustomers.length,
        success: false,
        message: error.errMsg || error.message,
        errCode: error.errCode
      })
    }
  }
  return { groups, results }
}

async function activateCurrentUser(today, templateId, miniprogramState) {
  const openid = cloud.getWXContext().OPENID
  if (!openid) return { ok: false, message: '未获取到当前用户身份' }
  const response = await db.collection('customers').where({
    _openid: openid,
    nextFollowDate: today
  }).limit(100).get()
  const unsent = response.data.filter(item => item.reminderSentDate !== today)
  if (!unsent.length || localHour() < 9) {
    return {
      ok: true,
      date: today,
      dueToday: response.data.length,
      alreadySent: response.data.length > 0 && unsent.length === 0,
      sent: false
    }
  }
  const sent = await sendGroups(unsent, today, templateId, miniprogramState)
  const result = sent.results[0]
  return {
    ok: Boolean(result && result.success),
    date: today,
    dueToday: response.data.length,
    sent: Boolean(result && result.success),
    message: result && result.message,
    errCode: result && result.errCode
  }
}

exports.main = async event => {
  const templateId = process.env.REMINDER_TEMPLATE_ID || DEFAULT_TEMPLATE_ID
  const miniprogramState = process.env.MINIPROGRAM_STATE || 'trial'
  const today = localDate()

  if (event && event.action === 'check') return checkCurrentUser(today, templateId)
  if (event && event.action === 'activate') {
    return activateCurrentUser(today, templateId, miniprogramState)
  }

  const dueCustomers = await getDueCustomers(today)
  const targets = dueCustomers.filter(item => item._openid && item.reminderSentDate !== today)
  let accessToken
  try {
    accessToken = targets.length ? await getServerAccessToken() : null
  } catch (error) {
    const summary = {
      date: today,
      total: targets.length,
      users: new Set(targets.map(item => item._openid)).size,
      miniprogramState,
      results: [],
      success: false,
      message: error.message,
      errCode: error.errCode
    }
    console.error('到期提醒服务端鉴权失败', JSON.stringify(summary))
    return summary
  }
  const sent = await sendGroups(targets, today, templateId, miniprogramState, accessToken)
  const summary = {
    date: today,
    total: targets.length,
    users: sent.groups.size,
    miniprogramState,
    results: sent.results
  }
  console.log('到期提醒执行结果', JSON.stringify(summary))
  return summary
}
