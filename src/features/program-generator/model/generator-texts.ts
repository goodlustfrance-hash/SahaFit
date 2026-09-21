import type { SessionKind } from "./generator-templates";

/** Texts stored with a generated program. The Program model holds one column per language. */
export const LANGS = ["fr", "en", "es", "pt", "ru", "zh"] as const;
export type Lang = (typeof LANGS)[number];
export type Localized = Record<Lang, string>;

const l = (fr: string, en: string, es: string, pt: string, ru: string, zh: string): Localized => ({ fr, en, es, pt, ru, zh });

export const DISCIPLINE_NAMES = {
  fitness: l("Fitness général", "General fitness", "Fitness general", "Fitness geral", "Общий фитнес", "综合健身"),
  boxing: l("Boxe", "Boxing", "Boxeo", "Boxe", "Бокс", "拳击"),
  mma: l("MMA", "MMA", "MMA", "MMA", "ММА", "综合格斗"),
  muay_thai: l("Boxe thaï", "Muay Thai", "Muay Thai", "Muay Thai", "Тайский бокс", "泰拳"),
  grappling: l("Grappling", "Grappling", "Grappling", "Grappling", "Грэпплинг", "缠斗"),
} as const;

export const LEVEL_NAMES = {
  beginner: l("Débutant", "Beginner", "Principiante", "Iniciante", "Начинающий", "初级"),
  intermediate: l("Intermédiaire", "Intermediate", "Intermedio", "Intermediário", "Средний", "中级"),
  advanced: l("Avancé", "Advanced", "Avanzado", "Avançado", "Продвинутый", "高级"),
} as const;

export const GOAL_NAMES = {
  lose_weight: l("perte de poids", "weight loss", "pérdida de peso", "perda de peso", "снижение веса", "减脂"),
  build_muscle: l("prise de muscle", "muscle gain", "ganancia muscular", "ganho muscular", "набор мышц", "增肌"),
  get_stronger: l("force", "strength", "fuerza", "força", "сила", "力量"),
  improve_endurance: l("endurance", "endurance", "resistencia", "resistência", "выносливость", "耐力"),
  stay_fit: l("forme générale", "general fitness", "forma general", "forma geral", "общая форма", "保持体能"),
  competition: l(
    "préparation à la compétition",
    "competition prep",
    "preparación para competir",
    "preparação para competição",
    "подготовка к соревнованиям",
    "备赛",
  ),
} as const;

export const PROGRAM_WORD = l("Programme", "Program", "Programa", "Programa", "Программа", "计划");
export const WEEK_WORD = l("Semaine", "Week", "Semana", "Semana", "Неделя", "第");

export const WEEK_PHASES: Localized[] = [
  l(
    "Mise en route : apprenez les mouvements, gardez 2 à 3 répétitions en réserve.",
    "Getting started: learn the movements, keep 2 to 3 reps in reserve.",
    "Puesta en marcha: aprende los movimientos y guarda 2 o 3 repeticiones de reserva.",
    "Início: aprenda os movimentos e mantenha 2 a 3 repetições de reserva.",
    "Старт: осваивайте движения, оставляйте 2–3 повторения в запасе.",
    "起步：学习动作，每组保留 2–3 次余力。",
  ),
  l(
    "Volume : quelques répétitions de plus à chaque série.",
    "Volume: a few more reps on every set.",
    "Volumen: algunas repeticiones más en cada serie.",
    "Volume: algumas repetições a mais em cada série.",
    "Объём: немного больше повторений в каждом подходе.",
    "增量：每组多做几次。",
  ),
  l(
    "Intensité : une série de plus sur les exercices principaux.",
    "Intensity: one more set on the main exercises.",
    "Intensidad: una serie más en los ejercicios principales.",
    "Intensidade: mais uma série nos exercícios principais.",
    "Интенсивность: на один подход больше в основных упражнениях.",
    "强度：主要动作增加一组。",
  ),
  l(
    "Pic : la semaine la plus dure du cycle. Dormez et mangez bien.",
    "Peak: the hardest week of the cycle. Sleep and eat well.",
    "Pico: la semana más dura del ciclo. Duerme y come bien.",
    "Pico: a semana mais dura do ciclo. Durma e coma bem.",
    "Пик: самая тяжёлая неделя цикла. Высыпайтесь и хорошо питайтесь.",
    "峰值：本周期最难的一周，注意睡眠和饮食。",
  ),
];

export const SESSION_TITLES: Record<SessionKind, Localized> = {
  full_body_a: l("Corps entier A", "Full body A", "Cuerpo completo A", "Corpo inteiro A", "Всё тело A", "全身 A"),
  full_body_b: l("Corps entier B", "Full body B", "Cuerpo completo B", "Corpo inteiro B", "Всё тело B", "全身 B"),
  full_body_c: l("Corps entier C", "Full body C", "Cuerpo completo C", "Corpo inteiro C", "Всё тело C", "全身 C"),
  upper: l("Haut du corps", "Upper body", "Tren superior", "Parte superior", "Верх тела", "上肢"),
  lower: l("Bas du corps", "Lower body", "Tren inferior", "Parte inferior", "Низ тела", "下肢"),
  conditioning: l(
    "Cardio et condition physique",
    "Cardio and conditioning",
    "Cardio y acondicionamiento",
    "Cardio e condicionamento",
    "Кардио и выносливость",
    "有氧与体能",
  ),
  core: l("Gainage et abdominaux", "Core and abs", "Core y abdominales", "Core e abdominais", "Кор и пресс", "核心与腹肌"),
  boxing_rounds: l("Rounds de boxe", "Boxing rounds", "Asaltos de boxeo", "Rounds de boxe", "Боксёрские раунды", "拳击回合"),
  boxing_power: l("Puissance de frappe", "Punching power", "Potencia de golpeo", "Potência de golpe", "Сила удара", "出拳力量"),
  boxing_legs: l(
    "Jambes et explosivité",
    "Legs and explosiveness",
    "Piernas y explosividad",
    "Pernas e explosão",
    "Ноги и взрывная сила",
    "腿部与爆发力",
  ),
  boxing_cardio: l("Cardio du boxeur", "Boxer's cardio", "Cardio de boxeador", "Cardio de boxeador", "Кардио боксёра", "拳手有氧"),
  thai_rounds: l("Rounds pieds-poings", "Kickboxing rounds", "Asaltos de golpeo", "Rounds de trocação", "Ударные раунды", "踢拳回合"),
  thai_legs: l("Jambes et hanches", "Legs and hips", "Piernas y caderas", "Pernas e quadris", "Ноги и бёдра", "腿部与髋部"),
  thai_clinch: l("Force de clinch", "Clinch strength", "Fuerza de clinch", "Força de clinch", "Сила в клинче", "缠抱力量"),
  thai_cardio: l("Cardio du nak muay", "Nak muay cardio", "Cardio de nak muay", "Cardio de nak muay", "Кардио тайбоксёра", "泰拳有氧"),
  mma_strength: l("Force générale", "General strength", "Fuerza general", "Força geral", "Общая сила", "综合力量"),
  mma_conditioning: l(
    "Condition physique MMA",
    "MMA conditioning",
    "Acondicionamiento MMA",
    "Condicionamento MMA",
    "Функциональная подготовка ММА",
    "综合格斗体能",
  ),
  mma_pull_grip: l(
    "Tirage, grip et nuque",
    "Pull, grip and neck",
    "Tirón, agarre y cuello",
    "Puxada, pegada e pescoço",
    "Тяга, хват и шея",
    "拉力、握力与颈部",
  ),
  mma_power: l("Puissance explosive", "Explosive power", "Potencia explosiva", "Potência explosiva", "Взрывная мощь", "爆发力"),
  ground_movement: l(
    "Mobilité au sol et gainage",
    "Ground movement and core",
    "Movilidad en el suelo y core",
    "Movimentação de solo e core",
    "Движения в партере и кор",
    "地面移动与核心",
  ),
  grappling_pull_grip: l("Tirage et grip", "Pull and grip", "Tirón y agarre", "Puxada e pegada", "Тяга и хват", "拉力与握力"),
  grappling_hips: l("Hanches et jambes", "Hips and legs", "Caderas y piernas", "Quadris e pernas", "Бёдра и ноги", "髋部与腿部"),
  grappling_push_neck: l("Poussée et nuque", "Push and neck", "Empuje y cuello", "Empurrar e pescoço", "Жим и шея", "推力与颈部"),
  grappling_conditioning: l(
    "Cardio du grappleur",
    "Grappler's cardio",
    "Cardio de grappler",
    "Cardio de grappler",
    "Кардио грэпплера",
    "缠斗有氧",
  ),
};

export type SessionFamily = "strength" | "conditioning" | "rounds" | "core" | "ground" | "power";

export const SESSION_FAMILY: Record<SessionKind, SessionFamily> = {
  full_body_a: "strength",
  full_body_b: "strength",
  full_body_c: "strength",
  upper: "strength",
  lower: "strength",
  conditioning: "conditioning",
  core: "core",
  boxing_rounds: "rounds",
  boxing_power: "power",
  boxing_legs: "strength",
  boxing_cardio: "conditioning",
  thai_rounds: "rounds",
  thai_legs: "strength",
  thai_clinch: "strength",
  thai_cardio: "conditioning",
  mma_strength: "strength",
  mma_conditioning: "rounds",
  mma_pull_grip: "strength",
  mma_power: "power",
  ground_movement: "ground",
  grappling_pull_grip: "strength",
  grappling_hips: "strength",
  grappling_push_neck: "strength",
  grappling_conditioning: "conditioning",
};

export const FAMILY_DESCRIPTIONS: Record<SessionFamily, Localized> = {
  strength: l(
    "Renforcement. Échauffez-vous 5 à 10 minutes. Choisissez une charge qui laisse 2 répétitions en réserve et reposez-vous 60 à 120 secondes entre les séries.",
    "Strength work. Warm up for 5 to 10 minutes. Pick a load that leaves 2 reps in reserve and rest 60 to 120 seconds between sets.",
    "Fuerza. Calienta de 5 a 10 minutos. Elige una carga que deje 2 repeticiones de reserva y descansa de 60 a 120 segundos entre series.",
    "Força. Aqueça de 5 a 10 minutos. Escolha uma carga que deixe 2 repetições de reserva e descanse 60 a 120 segundos entre as séries.",
    "Силовая работа. Разминка 5–10 минут. Подберите вес с запасом в 2 повторения, отдых между подходами 60–120 секунд.",
    "力量训练。先热身 5–10 分钟。选择能保留 2 次余力的重量，组间休息 60–120 秒。",
  ),
  conditioning: l(
    "Cardio par intervalles. Donnez tout pendant l'effort, puis récupérez 20 à 40 secondes entre les séries.",
    "Interval cardio. Go hard during each effort, then recover 20 to 40 seconds between sets.",
    "Cardio por intervalos. Da el máximo en cada esfuerzo y recupera de 20 a 40 segundos entre series.",
    "Cardio intervalado. Dê o máximo em cada esforço e recupere 20 a 40 segundos entre as séries.",
    "Интервальное кардио. Работайте на максимум, затем отдыхайте 20–40 секунд между подходами.",
    "间歇有氧。每次发力全力以赴，组间休息 20–40 秒。",
  ),
  rounds: l(
    "Travail en rounds avec 1 minute de repos entre chaque. Restez technique et relâché, accélérez sur les 30 dernières secondes.",
    "Round-based work with 1 minute of rest between rounds. Stay technical and relaxed, speed up for the last 30 seconds.",
    "Trabajo por asaltos con 1 minuto de descanso entre ellos. Mantén la técnica y acelera los últimos 30 segundos.",
    "Trabalho em rounds com 1 minuto de descanso entre eles. Mantenha a técnica e acelere nos últimos 30 segundos.",
    "Работа раундами с отдыхом 1 минута. Сохраняйте технику и расслабленность, ускоряйтесь в последние 30 секунд.",
    "回合制训练，回合间休息 1 分钟。保持技术和放松，最后 30 秒加速。",
  ),
  core: l(
    "Gainage et sangle abdominale. Mouvements contrôlés, respiration régulière, 30 à 45 secondes de repos.",
    "Core work. Controlled movements, steady breathing, 30 to 45 seconds of rest.",
    "Trabajo de core. Movimientos controlados, respiración regular, 30 a 45 segundos de descanso.",
    "Trabalho de core. Movimentos controlados, respiração regular, 30 a 45 segundos de descanso.",
    "Работа на кор. Контролируемые движения, ровное дыхание, отдых 30–45 секунд.",
    "核心训练。动作受控，呼吸平稳，休息 30–45 秒。",
  ),
  ground: l(
    "Déplacements au sol et gainage. Cherchez la fluidité avant la vitesse.",
    "Ground movement and core. Look for smoothness before speed.",
    "Desplazamientos en el suelo y core. Busca fluidez antes que velocidad.",
    "Movimentação de solo e core. Busque fluidez antes da velocidade.",
    "Передвижения в партере и кор. Сначала плавность, потом скорость.",
    "地面移动与核心。先求流畅，再求速度。",
  ),
  power: l(
    "Puissance. Chaque répétition doit être explosive : peu de répétitions, repos complet de 90 à 120 secondes.",
    "Power. Every rep must be explosive: low reps, full rest of 90 to 120 seconds.",
    "Potencia. Cada repetición debe ser explosiva: pocas repeticiones y descanso completo de 90 a 120 segundos.",
    "Potência. Cada repetição deve ser explosiva: poucas repetições e descanso completo de 90 a 120 segundos.",
    "Мощность. Каждое повторение взрывное: мало повторений, полный отдых 90–120 секунд.",
    "爆发力。每次动作都要爆发：次数少，完全休息 90–120 秒。",
  ),
};

export const EXERCISE_NOTES: Record<"main" | "accessory" | "power" | "core" | "hold" | "interval" | "round", Localized> = {
  main: l(
    "Exercice principal : technique propre, 90 à 120 s de repos.",
    "Main lift: clean technique, 90 to 120 s rest.",
    "Ejercicio principal: técnica limpia, 90 a 120 s de descanso.",
    "Exercício principal: técnica limpa, 90 a 120 s de descanso.",
    "Основное упражнение: чистая техника, отдых 90–120 с.",
    "主要动作：技术规范，休息 90–120 秒。",
  ),
  accessory: l(
    "Exercice complémentaire : 60 s de repos.",
    "Accessory exercise: 60 s rest.",
    "Ejercicio complementario: 60 s de descanso.",
    "Exercício complementar: 60 s de descanso.",
    "Вспомогательное упражнение: отдых 60 с.",
    "辅助动作：休息 60 秒。",
  ),
  power: l(
    "Explosif : arrêtez la série dès que la vitesse baisse.",
    "Explosive: stop the set as soon as speed drops.",
    "Explosivo: detén la serie en cuanto baje la velocidad.",
    "Explosivo: pare a série assim que a velocidade cair.",
    "Взрывная работа: прекращайте подход, как только падает скорость.",
    "爆发：速度一下降就停止该组。",
  ),
  core: l(
    "Contrôlez la descente, 45 s de repos.",
    "Control the way down, 45 s rest.",
    "Controla la bajada, 45 s de descanso.",
    "Controle a descida, 45 s de descanso.",
    "Контролируйте опускание, отдых 45 с.",
    "控制下放，休息 45 秒。",
  ),
  hold: l(
    "Maintien statique : corps aligné, respirez.",
    "Static hold: body aligned, keep breathing.",
    "Mantén la posición: cuerpo alineado, respira.",
    "Isometria: corpo alinhado, respire.",
    "Статика: тело ровное, дышите.",
    "静态保持：身体成一直线，保持呼吸。",
  ),
  interval: l(
    "Effort intense, 20 à 40 s de repos.",
    "Hard effort, 20 to 40 s rest.",
    "Esfuerzo intenso, 20 a 40 s de descanso.",
    "Esforço intenso, 20 a 40 s de descanso.",
    "Интенсивная работа, отдых 20–40 с.",
    "高强度，休息 20–40 秒。",
  ),
  round: l(
    "Round : 1 minute de repos entre les rounds.",
    "Round: 1 minute rest between rounds.",
    "Asalto: 1 minuto de descanso entre asaltos.",
    "Round: 1 minuto de descanso entre rounds.",
    "Раунд: отдых 1 минута между раундами.",
    "回合：回合间休息 1 分钟。",
  ),
};
