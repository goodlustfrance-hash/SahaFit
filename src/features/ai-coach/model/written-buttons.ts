import { isAiModuleId, type AiModuleId } from "./modules";

/**
 * A button the model wrote as text ("[Buttons shown: calorie_calculator]") instead of calling open_module: the marker
 * is taken out of the answer and the module becomes a real button (chat.server.ts). Pure, shared by the server and the
 * chat screen (a marker already streamed is never shown).
 */

const MARKER = /(?:\*{1,2}|_{1,2})?\[\s*(buttons?(?:\s+shown)?|boutons?(?:\s+affich[ée]s?)?|open_module|modules?)\s*[:：]\s*([^\]\n]*)\](?:\*{1,2}|_{1,2})?/gi;
/** Words only a written button uses: "[Module : Haut du corps]" in a plan is the coach's text, not a button */
const BUTTON_WORDS = /^(?:buttons?\s+shown|boutons?\s+affich[ée]s?|open_module)$/i;
/** The start of a marker at the very end of a text still being written */
const OPEN_MARKER = /(?:\*{1,2}|_{1,2})?\[\s*(?:buttons?\s+shown|boutons?\s+affich|open_module)[^\]\n]*$/i;

export function splitWrittenButtons(text: string): { text: string; moduleIds: AiModuleId[] } {
  const moduleIds: AiModuleId[] = [];
  const cleaned = text.replace(MARKER, (marker: string, word: string, list: string) => {
    const ids = list
      .split(/[,;、，\s]+/)
      .map((raw) => raw.trim().replace(/^["'`]|["'`]$/g, ""))
      .filter(isAiModuleId);
    if (ids.length === 0 && !BUTTON_WORDS.test(word.trim())) return marker;
    for (const id of ids) if (!moduleIds.includes(id)) moduleIds.push(id);
    return "";
  });
  return { text: cleaned.replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim(), moduleIds };
}

/** The answer as shown: without any marker, even one still being written. */
export const withoutWrittenButtons = (text: string): string => splitWrittenButtons(text.replace(OPEN_MARKER, "")).text;

type CoachLocale = "fr" | "en" | "es" | "pt" | "ru" | "zh-CN" | "ar";

/** The text of a button the model did not name itself */
const DEFAULT_LABELS: Record<CoachLocale, Record<AiModuleId, string>> = {
  fr: {
    fridge: "Ouvrir le Chef IA",
    combat: "Ouvrir Combat",
    bag_rounds: "Rounds au sac",
    pilates: "Découvrir le Pilates",
    programs: "Voir les programmes",
    program_generator: "Créer mon programme",
    workout_builder: "Créer ma séance",
    pilates_workout: "Ma séance Pilates",
    hiit: "Lancer un HIIT",
    videos: "Séances vidéo",
    running: "Lancer une course",
    running_history: "Mes courses",
    progress: "Mes progrès",
    tools: "Voir les outils",
    calorie_calculator: "Calculer mes calories",
    bmi_calculator: "Calculer mon IMC",
    heart_rate_zones: "Mes zones cardiaques",
    one_rep_max: "Calculer mon 1RM",
    profile: "Compléter mon profil",
  },
  en: {
    fridge: "Open the AI Chef",
    combat: "Open Combat",
    bag_rounds: "Heavy-bag rounds",
    pilates: "Discover Pilates",
    programs: "See the programs",
    program_generator: "Create my program",
    workout_builder: "Build my workout",
    pilates_workout: "My Pilates workout",
    hiit: "Start a HIIT",
    videos: "Video workouts",
    running: "Start a run",
    running_history: "My runs",
    progress: "My progress",
    tools: "See the tools",
    calorie_calculator: "Work out my calories",
    bmi_calculator: "Work out my BMI",
    heart_rate_zones: "My heart-rate zones",
    one_rep_max: "Work out my 1RM",
    profile: "Complete my profile",
  },
  es: {
    fridge: "Abrir el Chef IA",
    combat: "Abrir Combate",
    bag_rounds: "Asaltos al saco",
    pilates: "Descubrir Pilates",
    programs: "Ver los programas",
    program_generator: "Crear mi programa",
    workout_builder: "Crear mi sesión",
    pilates_workout: "Mi sesión de Pilates",
    hiit: "Empezar un HIIT",
    videos: "Sesiones en vídeo",
    running: "Salir a correr",
    running_history: "Mis carreras",
    progress: "Mi progreso",
    tools: "Ver las herramientas",
    calorie_calculator: "Calcular mis calorías",
    bmi_calculator: "Calcular mi IMC",
    heart_rate_zones: "Mis zonas cardíacas",
    one_rep_max: "Calcular mi 1RM",
    profile: "Completar mi perfil",
  },
  pt: {
    fridge: "Abrir o Chef IA",
    combat: "Abrir Combate",
    bag_rounds: "Rounds no saco",
    pilates: "Descobrir o Pilates",
    programs: "Ver os programas",
    program_generator: "Criar o meu programa",
    workout_builder: "Criar a minha sessão",
    pilates_workout: "A minha sessão de Pilates",
    hiit: "Começar um HIIT",
    videos: "Sessões em vídeo",
    running: "Começar uma corrida",
    running_history: "As minhas corridas",
    progress: "O meu progresso",
    tools: "Ver as ferramentas",
    calorie_calculator: "Calcular as minhas calorias",
    bmi_calculator: "Calcular o meu IMC",
    heart_rate_zones: "As minhas zonas cardíacas",
    one_rep_max: "Calcular o meu 1RM",
    profile: "Completar o meu perfil",
  },
  ru: {
    fridge: "Открыть ИИ-шефа",
    combat: "Открыть единоборства",
    bag_rounds: "Раунды на мешке",
    pilates: "Открыть пилатес",
    programs: "Программы",
    program_generator: "Создать программу",
    workout_builder: "Создать тренировку",
    pilates_workout: "Тренировка пилатеса",
    hiit: "Начать HIIT",
    videos: "Видеотренировки",
    running: "Начать пробежку",
    running_history: "Мои пробежки",
    progress: "Мой прогресс",
    tools: "Все инструменты",
    calorie_calculator: "Рассчитать калории",
    bmi_calculator: "Рассчитать ИМТ",
    heart_rate_zones: "Пульсовые зоны",
    one_rep_max: "Рассчитать 1ПМ",
    profile: "Заполнить профиль",
  },
  "zh-CN": {
    fridge: "打开 AI 大厨",
    combat: "打开格斗",
    bag_rounds: "沙袋回合",
    pilates: "了解普拉提",
    programs: "查看训练计划",
    program_generator: "创建我的计划",
    workout_builder: "创建我的训练",
    pilates_workout: "我的普拉提训练",
    hiit: "开始 HIIT",
    videos: "视频训练",
    running: "开始跑步",
    running_history: "我的跑步记录",
    progress: "我的进步",
    tools: "查看工具",
    calorie_calculator: "计算我的热量",
    bmi_calculator: "计算我的 BMI",
    heart_rate_zones: "我的心率区间",
    one_rep_max: "计算我的 1RM",
    profile: "完善我的资料",
  },
  ar: {
    fridge: "افتح الشيف الذكي",
    combat: "افتح القتال",
    bag_rounds: "جولات كيس الملاكمة",
    pilates: "اكتشف البيلاتس",
    programs: "عرض البرامج",
    program_generator: "أنشئ برنامجي",
    workout_builder: "أنشئ حصتي",
    pilates_workout: "حصة البيلاتس",
    hiit: "ابدأ HIIT",
    videos: "حصص الفيديو",
    running: "ابدأ الجري",
    running_history: "جولات الجري",
    progress: "تقدّمي",
    tools: "عرض الأدوات",
    calorie_calculator: "احسب سعراتي",
    bmi_calculator: "احسب مؤشر كتلة الجسم",
    heart_rate_zones: "مناطق نبضي",
    one_rep_max: "احسب 1RM",
    profile: "أكمل ملفي",
  },
};

export function defaultModuleLabel(module: AiModuleId, locale: string): string {
  const labels = DEFAULT_LABELS[locale as CoachLocale] ?? DEFAULT_LABELS[(locale.split("-")[0] as CoachLocale) ?? "fr"] ?? DEFAULT_LABELS.fr;
  return labels[module];
}
