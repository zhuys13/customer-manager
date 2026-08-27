function showError(error, fallback) {
  console.error(error)
  const message = error && (error.errMsg || error.message)
  wx.showToast({ title: message || fallback || '操作失败', icon: 'none' })
}

module.exports = { showError }
