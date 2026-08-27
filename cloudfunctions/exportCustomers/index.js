const cloud = require('wx-server-sdk')
const XLSX = require('xlsx')

cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })
const db = cloud.database()

async function getAllCustomers(openid) {
  const result = []
  const pageSize = 100
  let offset = 0
  while (true) {
    const response = await db.collection('customers').where({ _openid: openid }).skip(offset).limit(pageSize).get()
    result.push(...response.data)
    if (response.data.length < pageSize) break
    offset += response.data.length
  }
  return result
}

function buildWorkbook(customers) {
  const columns = [
    ['客户名称', 'name'], ['课题组', 'group'], ['联系人', 'contact'], ['联系电话', 'phone'],
    ['公司地址', 'address'], ['客户来源', 'source'], ['意向产品', 'product'], ['跟进状态', 'status'],
    ['跟进周期（天）', 'followCycle'], ['下次跟进时间', 'nextFollowDate'], ['备注', 'remark']
  ]
  const rows = [
    columns.map(([label]) => label),
    ...customers.map(customer => columns.map(([, key]) => customer[key] == null ? '' : customer[key]))
  ]
  const worksheet = XLSX.utils.aoa_to_sheet(rows)
  worksheet['!cols'] = columns.map(([label, key]) => ({
    wch: Math.max(label.length * 2, key === 'remark' || key === 'address' ? 24 : 14)
  }))
  const workbook = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(workbook, worksheet, '客户数据')
  return XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' })
}

exports.main = async () => {
  const openid = cloud.getWXContext().OPENID
  if (!openid) throw new Error('未获取到当前用户身份')
  const customers = await getAllCustomers(openid)
  const workbook = buildWorkbook(customers)
  const date = new Date().toISOString().slice(0, 10)
  const fileName = `客户数据-${date}.xlsx`
  const upload = await cloud.uploadFile({
    cloudPath: `exports/customer-data-${Date.now()}.xlsx`,
    fileContent: workbook
  })
  return { fileID: upload.fileID, fileName, count: customers.length }
}
