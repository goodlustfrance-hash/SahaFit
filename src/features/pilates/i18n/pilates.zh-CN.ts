/**
 * "pilates" namespace, zh-CN translation (Simplified Chinese, mainland, informal 你 like the HIIT and running modules, full-width
 * punctuation, a space between Chinese and Latin text or numbers): the /pilates page and its entry points. Same keys as
 * pilates.en.ts, which defines the types; Chinese has no singular form, so the plurals only have "#zero" and "#other".
 * Vocabulary: Mat Pilates = 垫上普拉提, move = 动作, program = 训练计划, The Hundred = 百次拍击, Roll up = 卷起,
 * Teaser = V 字悬体, Swan = 天鹅式 (the move names of data/exercise-i18n/names/zh-CN.json, which writes them without spaces).
 */
export const pilatesZhCn = {
  tab: "普拉提",
  tab_tooltip: "垫上普拉提：动作、视频和训练计划",
  meta_title: "在家练普拉提：动作、视频和训练计划",
  meta_description: "和 SahaFit 一起练垫上普拉提：36 个动作图文详解，关键动作配有视频，还有从新手到进阶的 4 至 8 周训练计划。",
  badge: "新",
  title: "普拉提",
  subtitle: "只需一张垫子，就能强化核心、改善体态、提升柔韧性：每个动作都有图片和视频讲解，训练计划随你一起进步。",
  cta_programs: "查看训练计划",
  cta_generate: "创建我的普拉提计划",
  nav_label: "本页内容",
  nav: {
    videos: "视频",
    moves: "动作",
    programs: "训练计划",
    principles: "原则",
  },
  stats: {
    "moves#other": "{count} 个动作",
    "videos#zero": "视频即将上线",
    "videos#other": "{count} 个视频",
    levels: "3 个级别",
  },
  videos_title: "动作视频",
  videos_hint: "老师逐一示范每个动作：练之前先看一遍。",
  play: "观看视频：{name}",
  moves_title: "全部动作",
  moves_hint: "每个动作都配有图片和动作要领，按级别排列。先从基础动作开始。",
  focus: {
    breathing: "呼吸",
    core: "核心",
    back: "背部",
    hips: "髋部与臀部",
    mobility: "灵活性",
    strength: "力量",
  },
  with_video: "视频",
  picture_only: "图片和要领",
  show_all: "查看全部动作",
  show_less: "收起",
  programs_title: "普拉提训练计划",
  programs_hint: "每周 3 至 4 次训练，每次 30 至 45 分钟：难度每周递增。",
  programs_soon: "普拉提训练计划即将上线。在此之前，你可以花一分钟创建自己的计划。",
  principles_title: "普拉提的 6 大原则",
  principles_hint: "约瑟夫·普拉提的训练方法建立在六大原则之上：做每个动作时都要牢记。",
  principles: {
    breathing: { title: "呼吸", text: "吸气准备，呼气发力：吸气时肋骨向两侧扩张。" },
    centering: { title: "核心", text: "一切从核心出发：深层腹肌、盆底肌和下背部协同发力。" },
    control: { title: "控制", text: "不借助惯性：动作的每个阶段都要控制到位，伸出和收回都一样。" },
    precision: { title: "精准", text: "次数不多，但要做准：身体对位优先于动作幅度。" },
    concentration: { title: "专注", text: "意念跟随身体：感受正在发力的肌肉。" },
    flow: { title: "流畅", text: "动作之间衔接顺畅，就像一段编舞。" },
  },
  equipment_title: "器材",
  equipment_text: "一张厚垫子就够了。可选：一个垫在头下的靠垫、一个小球和一条弹力带。",
  safety:
    "普拉提适合所有年龄和所有水平的人。如果你有背部或颈部疼痛、正处于孕期或康复期，请先咨询医疗专业人士，并选择每个动作最简单的版本。",
  programs_card_title: "普拉提：动作、视频和训练计划",
  programs_card_hint: "百次拍击、卷起、V 字悬体……配有图片和视频讲解。",
} as const;
