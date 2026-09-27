import { Locale } from "locales/types";

// All SEO metadata in one place for easy maintenance
export const HEART_RATE_ZONES_SEO: Record<
  Locale,
  {
    title: string;
    description: string;
    keywords: string[];
  }
> = {
  en: {
    title: "Measure your heart rate and discover your training zones",
    description:
      "Calculate your personalized heart rate training zones with our free calculator. Basic & Karvonen formulas, age-based chart, complete guide to optimize your cardio workouts.",
    keywords: [
      "heart rate zones calculator",
      "target heart rate calculator",
      "maximum heart rate",
      "training zones",
      "VO2 max zone",
      "anaerobic zone",
      "aerobic zone",
      "fat burn zone",
      "Karvonen formula",
      "heart rate training",
      "THR calculator",
      "MHR calculator",
      "cardio zones",
      "fitness calculator",
      "heart rate by age",
    ],
  },
  es: {
    title: "Calcula tu frecuencia cardíaca y descubre tus zonas de entrenamiento",
    description:
      "Calcula tus zonas de frecuencia cardíaca personalizadas con nuestra calculadora gratuita. Fórmulas Basic y Karvonen, tabla por edad, guía completa para optimizar tu cardio.",
    keywords: [
      "calculadora zonas frecuencia cardiaca",
      "frecuencia cardiaca objetivo",
      "frecuencia cardiaca máxima",
      "zonas entrenamiento",
      "zona VO2 max",
      "zona anaeróbica",
      "zona aeróbica",
      "zona quema grasa",
      "fórmula Karvonen",
      "entrenamiento frecuencia cardiaca",
      "calculadora FCM",
      "zonas cardio",
      "calculadora fitness",
    ],
  },
  fr: {
    title: "Calcule ta fréquence cardiaque et découvre tes zones d'entraînement",
    description:
      "Calcule tes zones de fréquence cardiaque personnalisées avec notre calculateur gratuit. Formules Basic & Karvonen, tableau par âge, guide complet pour optimiser tes entraînements cardio.",
    keywords: [
      "calculateur zones fréquence cardiaque",
      "calcul FCM",
      "zones cardiaques entraînement",
      "fréquence cardiaque maximale",
      "formule Karvonen",
      "zone combustion graisses",
      "zone aérobie",
      "zone anaérobie",
      "VO2 max zone",
      "calculateur THR",
      "zones cardio training",
      "fréquence cardiaque repos",
      "calculateur fitness gratuit",
    ],
  },
  pt: {
    title: "Calcule a sua frequência cardíaca e descubra as suas zonas de treino",
    description:
      "Calcule suas zonas de frequência cardíaca personalizadas com nossa calculadora gratuita. Fórmulas Basic e Karvonen, tabela por idade, guia completo para otimizar seu treino cardio.",
    keywords: [
      "calculadora zonas frequência cardíaca",
      "frequência cardíaca alvo",
      "frequência cardíaca máxima",
      "zonas treino",
      "zona VO2 max",
      "zona anaeróbica",
      "zona aeróbica",
      "zona queima gordura",
      "fórmula Karvonen",
      "treino frequência cardíaca",
      "calculadora FCM",
      "zonas cardio",
      "calculadora fitness",
    ],
  },
  ru: {
    title: "Измерьте пульс и узнайте свои тренировочные зоны",
    description:
      "Рассчитайте персональные зоны пульса с помощью нашего бесплатного калькулятора. Формулы Basic и Карвонена, таблица по возрасту, полное руководство для оптимизации кардио тренировок.",
    keywords: [
      "калькулятор зон пульса",
      "целевой пульс",
      "максимальный пульс",
      "тренировочные зоны",
      "зона VO2 max",
      "анаэробная зона",
      "аэробная зона",
      "зона жиросжигания",
      "формула Карвонена",
      "тренировка по пульсу",
      "калькулятор ЧСС",
      "кардио зоны",
      "фитнес калькулятор",
    ],
  },
  "zh-CN": {
    title: "测量你的心率，发现你的训练区间",
    description: "使用我们的免费计算器计算您的个性化心率训练区间。Basic和Karvonen公式，按年龄分类表，优化有氧运动的完整指南。",
    keywords: [
      "心率区间计算器",
      "目标心率",
      "最大心率",
      "训练区间",
      "VO2最大值区间",
      "无氧区间",
      "有氧区间",
      "燃脂区间",
      "Karvonen公式",
      "心率训练",
      "心率计算器",
      "有氧区间",
      "健身计算器",
    ],
  },
  ar: {
    title: "احسب معدل ضربات قلبك واكتشف مناطق تدريبك",
    description:
      "احسب مناطق معدل ضربات قلبك المخصّصة مع حاسبتنا المجانية. المعادلة الأساسية ومعادلة كارفونين (Karvonen)، وجدول حسب العمر، ودليل كامل لتحسين تمارين الكارديو.",
    keywords: [
      "حاسبة مناطق معدل ضربات القلب",
      "حساب معدل ضربات القلب",
      "الحد الأقصى لمعدل ضربات القلب",
      "معدل ضربات القلب المستهدف",
      "مناطق التدريب",
      "معادلة كارفونين",
      "منطقة حرق الدهون",
      "المنطقة الهوائية",
      "المنطقة اللاهوائية",
      "منطقة VO2 max",
      "معدل ضربات القلب أثناء الراحة",
      "قياس النبض بالهاتف",
      "معدل ضربات القلب حسب العمر",
      "حاسبة لياقة مجانية",
    ],
  },
};
