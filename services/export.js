async function exportCustomersToExcel() {
  const response = await wx.cloud.callFunction({ name: 'exportCustomers' })
  const result = response.result
  const fileID = result && result.fileID
  if (!fileID) throw new Error((result && result.message) || '云函数未返回导出文件')
  const downloaded = await wx.cloud.downloadFile({ fileID })
  if (!downloaded.tempFilePath) throw new Error('导出文件下载失败')
  await wx.openDocument({
    filePath: downloaded.tempFilePath,
    fileType: 'xlsx',
    showMenu: true
  })
  return result
}

module.exports = { exportCustomersToExcel }
