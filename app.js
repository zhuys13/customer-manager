App({
  globalData: {
    statuses: ['初步接洽', '需求沟通', '方案报价', '商务谈判', '成交合作', '流失搁置'],
    followCycles: [7, 15, 30],
    // 开通微信订阅消息后填入模板 ID。
    reminderTemplateId: 'UrVunG0zLNqJaqWPy1fhoQgJh7QsOfEH2IPcArL0XyE'
  },
  onLaunch() {
    wx.cloud.init({
      env: 'cloud1-d4gclmvnz63861448',
      traceUser: true
    })
  }
})
