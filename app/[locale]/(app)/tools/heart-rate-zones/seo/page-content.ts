import { Locale } from "locales/types";

interface PageContent {
  heroSubtitle: string;
}

// Page content separate from SEO metadata
const HEART_RATE_ZONES_CONTENT_BASE: Record<Exclude<Locale, "ar">, PageContent> = {
  en: {
    heroSubtitle:
      "Measure your pulse with your phone's camera, then discover your personalized training zones to perform better and burn more fat",
  },
  es: {
    heroSubtitle:
      "Mide tu pulso con la cámara del móvil y descubre tus zonas de entrenamiento personalizadas para rendir más y quemar más grasa",
  },
  fr: {
    heroSubtitle:
      "Mesure ton pouls avec la caméra de ton téléphone, puis découvre tes zones d'entraînement personnalisées pour performer et brûler plus de graisses",
  },
  pt: {
    heroSubtitle:
      "Meça o seu pulso com a câmara do telemóvel e descubra as suas zonas de treino personalizadas para render mais e queimar mais gordura",
  },
  ru: {
    heroSubtitle:
      "Измерьте пульс камерой телефона и узнайте свои персональные тренировочные зоны, чтобы тренироваться эффективнее и сжигать больше жира",
  },
  "zh-CN": {
    heroSubtitle: "用手机摄像头测量脉搏，发现你的个性化训练区间，提升表现、燃烧更多脂肪",
  },
};

// Arabic pages reuse the French texts until they are translated
export const HEART_RATE_ZONES_CONTENT = { ...HEART_RATE_ZONES_CONTENT_BASE, ar: HEART_RATE_ZONES_CONTENT_BASE.fr };
