/** The words of the BMR formulas shown on the calculator pages, in the page's language (the maths stay as they are). */
export interface FormulaLabels {
  men: string;
  women: string;
  lbm: string;
  weight: string;
  height: string;
  age: string;
  bodyFat: string;
  /** ":" as the language writes it (a non-breaking space before it in French) */
  colon: string;
}

const LABELS: Record<string, FormulaLabels> = {
  fr: { men: "Hommes", women: "Femmes", lbm: "Masse maigre", weight: "poids (kg)", height: "taille (cm)", age: "âge", bodyFat: "masse grasse (%)", colon: "\u00a0:" },
  en: { men: "Men", women: "Women", lbm: "Lean body mass", weight: "weight (kg)", height: "height (cm)", age: "age", bodyFat: "body fat (%)", colon: ":" },
  es: { men: "Hombres", women: "Mujeres", lbm: "Masa magra", weight: "peso (kg)", height: "altura (cm)", age: "edad", bodyFat: "grasa corporal (%)", colon: ":" },
  pt: { men: "Homens", women: "Mulheres", lbm: "Massa magra", weight: "peso (kg)", height: "altura (cm)", age: "idade", bodyFat: "gordura corporal (%)", colon: ":" },
  ru: { men: "Мужчины", women: "Женщины", lbm: "Безжировая масса", weight: "вес (кг)", height: "рост (см)", age: "возраст", bodyFat: "жир (%)", colon: ":" },
  "zh-CN": { men: "男性", women: "女性", lbm: "瘦体重", weight: "体重（kg）", height: "身高（cm）", age: "年龄", bodyFat: "体脂率（%）", colon: "：" },
  ar: { men: "الرجال", women: "النساء", lbm: "الكتلة الخالية من الدهون", weight: "الوزن (كغ)", height: "الطول (سم)", age: "العمر", bodyFat: "نسبة الدهون (%)", colon: ":" },
};

export function formulaLabels(locale: string): FormulaLabels {
  return LABELS[locale] ?? LABELS.en;
}
