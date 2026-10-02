/**
 * "home" namespace, zh-CN translation (Simplified Chinese, mainland, informal 你 like the HIIT and running modules, full-width
 * punctuation): the home page (/). Same keys as home.en.ts, which defines the types; Chinese has no singular form, so the
 * streak only has "#zero" and "#other". Vocabulary kept consistent with hiit.zh-CN: work = 运动, round = 轮, video
 * sessions = 视频跟练, 10-minute express = 10 分钟速练. The challenge texts stay true to the pages they open.
 */
export const homeZhCn = {
  meta_title: "SahaFit：你的健身教练，免费开始",
  meta_description: "定制训练、引导式 HIIT 与 Tabata、跑步、格斗运动、训练计划和视频跟练：免费开始，升级 Premium 解锁更多。",
  greeting_morning: "早上好",
  greeting_afternoon: "下午好",
  greeting_evening: "晚上好",
  greeting_name: "{greeting}，{name}！",
  greeting_guest: "{greeting}！",
  welcome: "欢迎来到 SahaFit！",
  hero_title: "准备好动起来了吗？",
  hero_subtitle:
    "在 {brand}，每个人都能找到自己的位置。{members}：创建你的档案，享受量身定制的训练：HIIT、跑步、格斗运动和视频跟练。{coaches}：创建你的专业档案，为学员设计个性化训练计划。为每一种目标打造的运动体验，随时触手可及。",
  hero_members: "运动爱好者",
  hero_coaches: "教练",
  hero_cta: "创建我的训练",
  hero_quick: "10 分钟速练",
  week: {
    title: "你的一周",
    ring_label: "本周已完成 {count} 次训练，目标 {goal} 次",
    sessions_unit: "训练",
    minutes: "{n} 分钟",
    "streak#zero": "暂无连续训练",
    "streak#other": "连续 {count} 天",
    empty: "本周的第一次训练在等你！",
    progress: "再练 {n} 次就能达成本周目标。",
    goal_reached: "本周目标已达成，太棒了！",
    see_stats: "我的统计",
    loading: "正在加载你的一周…",
  },
  challenge: {
    label: "每日挑战",
    minutes: "{n} 分钟",
    cta: "接受挑战",
  },
  challenges: {
    tabata: { title: "4 分钟 Tabata", text: "8 轮，每轮运动 20 秒、休息 10 秒：短时、高强度、高效。" },
    express_video: { title: "视频速练", text: "跟着视频里的教练练 10 分钟，无需器械，随时随地。" },
    run: { title: "跑步 20 分钟", text: "按你自己的节奏跑：GPS 记录距离和配速。" },
    shadow: { title: "3 回合空击", text: "语音播报组合拳，就像教练在拳台角落指挥。" },
    walk: { title: "室内快走", text: "20 分钟无跳跃，非常适合轻松恢复运动。" },
    builder: { title: "你的定制训练", text: "选择器械和肌群，SahaFit 为你安排动作。" },
    no_jump: { title: "无跳跃有氧", text: "15 分钟练到出汗，又不会吵到邻居。" },
  },
  services_title: "SahaFit 全部功能",
  services_subtitle: "选择你的训练场。",
  services: {
    builder: { title: "定制训练", text: "器械、肌群、动作：3 步即可生成。" },
    ai_coach: { title: "AI 教练", text: "提出问题，获得为你量身定制的回答。" },
    hiit: { title: "HIIT 与 Tabata", text: "语音引导的间歇训练，每个动作都有示范。" },
    videos: { title: "视频跟练", text: "减脂：跟着视频里的教练一起练。" },
    running: { title: "跑步", text: "GPS、配速、目标和历史记录。" },
    combat: { title: "格斗", text: "拳击、泰拳、综合格斗和缠斗。" },
    programs: { title: "训练计划", text: "按周引导，一次接一次地练。" },
    tools: { title: "工具", text: "卡路里、BMI、心率区间等。" },
    stats: { title: "我的进步", text: "统计数据、训练规律和个人纪录。" },
  },
  new_badge: "新",
  more_title: "更多",
  leaderboard: "排行榜",
  profile: "我的资料",
  share: "分享 SahaFit",
} as const;
