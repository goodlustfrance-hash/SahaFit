/**
 * "hiit.moves" dictionary, zh-CN translation (Simplified Chinese, mainland): display name and one short coaching cue per move of
 * src/features/hiit/model/hiit-moves.ts (same keys as hiit-moves.en.ts). Names are the ones Chinese fitness apps use; they are
 * also spoken by the voice at the start of each work interval, so they contain no brackets or Latin abbreviations.
 * Cues are written by SahaFit's development team, not yet validated by a coach.
 */
export const hiitMovesZhCn = {
  squat: { name: "深蹲", cue: "臀部向后坐，脚跟踩实，背部挺直。" },
  lunge: { name: "交替弓步蹲", cue: "前膝保持在脚的正上方。空间不够就原地做。" },
  jump_squat: { name: "深蹲跳", cue: "轻柔落地，紧接着做下一个深蹲。" },
  split_jump: { name: "弓步跳", cue: "在空中换腿，落地时前膝弯曲。" },
  tuck_jump: { name: "收腹跳", cue: "膝盖提向胸口，用前脚掌轻柔落地。" },
  skater: { name: "滑冰跳", cue: "从一只脚跳到另一只脚，每次落地都要缓冲。" },
  high_knees: { name: "高抬腿", cue: "膝盖抬到髋部高度，用前脚掌着地。" },
  butt_kicks: { name: "后踢腿", cue: "脚跟踢向臀部，挺胸，双臂跟着节奏摆动。" },
  knee_drive: { name: "站姿提膝", cue: "双手向下迎向抬起的膝盖，不跳跃，收紧核心。" },
  mountain_climber: { name: "登山跑", cue: "臀部压低，肩膀在双手正上方，控制节奏。" },
  plank: { name: "平板支撑", cue: "从头到脚跟保持一条直线，平稳呼吸。" },
  plank_jack: { name: "平板开合跳", cue: "双脚跳开再并拢，臀部保持稳定。" },
  bicycle_crunch: { name: "自行车卷腹", cue: "手肘靠向对侧膝盖，下背部贴紧地面。" },
  russian_twist: { name: "俄罗斯转体", cue: "上身后倾，背部挺直，从腰部发力转动。" },
  spider_crawl: { name: "蜘蛛爬", cue: "膝盖靠向同侧手肘，臀部压低。" },
  pushup: { name: "俯卧撑", cue: "身体收紧，胸部贴近地面，手肘与身体约成 45°。" },
  incline_pushup: { name: "上斜俯卧撑", cue: "双手撑在稳固的物体上（桌子、台面），身体挺直。" },
  plyo_pushup: { name: "爆发式俯卧撑", cue: "用力推起，让双手离地，落地时屈肘缓冲。" },
  shadow_boxing: { name: "空击", cue: "双手护头，收下巴，每次出拳后迅速收手。" },
  jumping_jack: { name: "开合跳", cue: "用前脚掌轻柔落地，膝盖微屈。" },
  step_jack: { name: "踏步开合", cue: "一只脚向侧面迈出，再换另一只，双臂上举，不跳跃。" },
  star_jump: { name: "星星跳", cue: "从半蹲开始，在空中张开双臂和双腿，轻柔落地。" },
  burpee: { name: "波比跳", cue: "先做成一条直线的平板支撑，再跳起并双臂举过头顶。" },
  squat_thrust: { name: "深蹲后踢腿", cue: "双脚向后踢出，再收回并站起。不做俯卧撑。" },
  step_back_burpee: { name: "后撤步波比", cue: "双脚逐一向后撤，再收回并站起。" },
  sprawl: { name: "扑地防摔", cue: "双腿向后甩出，髋部压向地面，迅速起身。" },
  jump_rope: { name: "跳绳", cue: "用前脚掌小幅度跳，靠手腕摇绳。" },
  kb_swing: { name: "壶铃摆荡", cue: "用髋部发力，背部平直，壶铃摆到胸口高度。" },
  kb_one_arm_swing: { name: "单臂壶铃摆荡", cue: "背部平直，肩膀下沉，做到一半时换手。" },
  goblet_squat: { name: "高脚杯深蹲", cue: "壶铃贴在胸前，手肘位于双膝内侧。" },
  kb_thruster: { name: "壶铃深蹲推举", cue: "先下蹲，再顺势一口气把壶铃推过头顶。" },
  kb_high_pull: { name: "壶铃相扑高拉", cue: "双脚宽距站立，用髋部发力上拉，再把手肘抬高。" },
} as const;
