# 客户跟进助手

微信云开发小程序，用于客户报备、跟进记录、到期工作台、筛选查询和 Excel 导出。

## 云开发准备

1. 在当前环境创建 `customers` 和 `follow_records` 两个数据库集合，并按实际团队范围配置读写权限。
2. 在微信开发者工具中分别右键 `cloudfunctions/exportCustomers`、`cloudfunctions/sendFollowReminders`，选择“上传并部署：云端安装依赖”。
3. 若启用到期服务通知：
   - 在微信公众平台申请一次性订阅消息模板；
   - 将模板 ID 填入 `app.js` 的 `reminderTemplateId`；
   - 在 `sendFollowReminders` 云函数环境变量中配置同一 `REMINDER_TEMPLATE_ID`；
   - 当前云函数使用模板字段 `thing1`（客户名称）、`date2`（跟进日期）、`thing3`（提醒内容），若所选模板字段不同，请同步修改云函数的 `data`。
4. 定时提醒默认每天 09:00（北京时间）执行，可在 `cloudfunctions/sendFollowReminders/config.json` 调整。

## 数据说明

客户的 `nextFollowDate` 使用 `YYYY-MM-DD` 字符串，便于工作台计算与定时提醒查询。新增跟进记录时，会同步更新客户的状态、最近跟进内容和下次跟进日期。