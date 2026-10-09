/**
 * "account" namespace, Simplified Chinese: deleting one's account (profile card and public page), and the news e-mails
 * (profile switch, unsubscribe page).
 */
export const accountZhCN = {
  delete: {
    title: "删除我的账户",
    hint: "永久删除你的账户和数据。",
    button: "删除我的账户",
    dialog_title: "要删除你的账户吗？",
    what: "你的个人资料、训练、跑步、计划、进度和设置将被永久删除，且无法恢复。",
    web_subscription: "你在网站上开通的订阅会立即取消。",
    store_subscription: "你的 {store} 订阅不会自动取消：请在 {store} 中取消，否则会继续扣费。",
    store_manage: "在 {store} 中取消",
    web_subscription_app: "你当前的订阅会立即取消。",
    store_subscription_other: "你在另一部手机上开通的订阅不会自动取消：请在开通它的那部手机上取消，否则会继续扣费。",
    confirm_label: "请输入你的电子邮箱以确认：{email}",
    cancel: "取消",
    confirm: "永久删除",
    deleting: "正在删除…",
    error_email: "该邮箱与你的账户不符。",
    error_admin: "管理员账户不能删除自己。",
    error_billing: "无法取消你的订阅：未删除任何内容。请稍后重试。",
    error: "删除失败，请重试。",
  },
  deletion_page: {
    title: "删除你的 SahaFit 账户",
    intro: "你可以随时在应用或网站上删除你的账户和数据。",
    steps_title: "在应用或 saha-fit.com 上",
    step_1: "登录你的账户。",
    step_2: "打开你的个人资料。",
    step_3: "点击“删除我的账户”，输入你的电子邮箱并确认。",
    no_access_title: "无法登录你的账户",
    no_access: "请用你账户的邮箱写信至 {email}：我们会在 30 天内删除你的账户并向你确认。",
    deleted_title: "立即删除的内容",
    deleted: "你的个人资料以及与账户相关的所有数据：训练和组数、跑步、计划、收藏、进度、与 AI 教练的对话、设置和通知。",
    kept_title: "保留的内容",
    kept: "法律要求保留的付款发票，由我们的支付服务商保存。在 Google Play 或 App Store 中的购买记录保留在你的 Google 或 Apple 账户历史中。技术备份会在 30 天内自动消失。",
    subscription_title: "你的订阅怎么办？",
    subscription: "在网站上开通的订阅会自动取消。在应用中开通的订阅需要在 Google Play 或 App Store 中取消。",
    kept_ios: "法律要求保留的付款发票。在 App Store 中的购买记录保留在你的 Apple 账户历史中。技术备份会在 30 天内自动消失。",
    kept_android: "法律要求保留的付款发票。在 Google Play 中的购买记录保留在你的 Google 账户历史中。技术备份会在 30 天内自动消失。",
    subscription_ios:
      "App Store 订阅不会随账户一起取消：请在 iPhone 的 设置 › 你的姓名 › 订阅 中取消，否则会继续扣费。在你确认删除之前，App 会告诉你订阅会如何处理。",
    subscription_android:
      "Google Play 订阅不会随账户一起取消：请在 Google Play › 付款和订阅 › 订阅 中取消，否则会继续扣费。在你确认删除之前，App 会告诉你订阅会如何处理。",
  },
  /** The profile's switch for the announcement e-mails (off by default) */
  news_email: {
    label: "通过邮件接收新闻",
    hint: "SahaFit 的新功能、新闻和活动。你可以随时退订。",
    error: "设置未能保存，请重试。",
  },
  /** The page an e-mail's unsubscribe link opens (no account needed) */
  unsubscribed_page: {
    meta_title: "退订新闻邮件",
    ok_title: "已退订",
    ok_text: "你将不再通过邮件收到 SahaFit 的新闻。与你账户相关的邮件仍会照常发送。",
    ok_reenable: "改变主意了？你可以在个人资料中重新开启。",
    ok_button: "在个人资料中重新开启",
    invalid_title: "此链接无效",
    invalid_text: "退订链接不完整或已被修改。你可以在个人资料中关闭新闻邮件。",
    invalid_button: "打开个人资料",
    home: "返回首页",
  },
} as const;
