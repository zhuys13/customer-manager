function pad(value) {
  return String(value).padStart(2, '0')
}

function parseDate(value) {
  if (!value) return null
  if (value instanceof Date) return new Date(value.getTime())
  if (typeof value === 'object' && typeof value.toDate === 'function') return value.toDate()
  const matched = String(value).match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/)
  if (matched) return new Date(Number(matched[1]), Number(matched[2]) - 1, Number(matched[3]))
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? null : date
}

function startOfDay(value) {
  const date = parseDate(value) || new Date()
  return new Date(date.getFullYear(), date.getMonth(), date.getDate())
}

function formatDate(value) {
  const date = parseDate(value)
  if (!date) return ''
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

function addDays(value, days) {
  const date = startOfDay(value)
  date.setDate(date.getDate() + Number(days || 0))
  return formatDate(date)
}

function getFollowMeta(value) {
  const parsed = parseDate(value)
  if (!parsed) return { type: 'none', label: '未设置', rank: 3 }
  const followDate = startOfDay(parsed)
  const today = startOfDay(new Date())
  const diff = Math.round((followDate.getTime() - today.getTime()) / 86400000)
  if (diff < 0) return { type: 'overdue', label: `逾期 ${Math.abs(diff)} 天`, rank: 0 }
  if (diff === 0) return { type: 'today', label: '今日到期', rank: 1 }
  if (diff <= 7) return { type: 'week', label: `${diff} 天后到期`, rank: 2 }
  return { type: 'future', label: formatDate(followDate), rank: 3 }
}

function decorateCustomer(customer) {
  const followMeta = getFollowMeta(customer.nextFollowDate)
  return Object.assign({}, customer, {
    nextFollowDateText: formatDate(customer.nextFollowDate) || '未设置',
    followMeta,
    followClass: `follow-${followMeta.type}`
  })
}

function sortCustomers(customers) {
  return customers.map(decorateCustomer).sort((a, b) => {
    if (a.followMeta.rank !== b.followMeta.rank) return a.followMeta.rank - b.followMeta.rank
    const aTime = parseDate(a.nextFollowDate)
    const bTime = parseDate(b.nextFollowDate)
    if (aTime && bTime) return aTime.getTime() - bTime.getTime()
    if (aTime) return -1
    if (bTime) return 1
    return String(a.name || '').localeCompare(String(b.name || ''), 'zh-CN')
  })
}

module.exports = { addDays, decorateCustomer, formatDate, getFollowMeta, parseDate, sortCustomers, startOfDay }