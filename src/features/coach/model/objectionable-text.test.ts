import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";
import zhCN from "locales/zh-CN";
import ru from "locales/ru";
import pt from "locales/pt";
import fr from "locales/fr";
import es from "locales/es";
import en from "locales/en";
import ar from "locales/ar";

import { findObjectionableText } from "./objectionable-text";

import * as generatorTexts from "@/features/program-generator/model/generator-texts";
import { DISCIPLINE_WEEK_TIPS } from "@/features/program-generator/model/discipline-week-tips";

/** Every string of a nested object (locale messages, translation files). */
const strings = (value: unknown): string[] =>
  typeof value === "string" ? [value] : value && typeof value === "object" ? Object.values(value).flatMap(strings) : [];

const data = (path: string): unknown => JSON.parse(readFileSync(new URL(`../../../../data/${path}`, import.meta.url), "utf8"));

describe("findObjectionableText", () => {
  it("finds slurs and insults in each of the app's languages", () => {
    expect(findObjectionableText("Programme pour les connards")).toBe("connards");
    expect(findObjectionableText("You stupid bitch")).toBe("bitch");
    expect(findObjectionableText("Rutina de un pendejo")).toBe("pendejo");
    expect(findObjectionableText("Treino do caralho")).toBe("caralho");
    expect(findObjectionableText("Программа для сука")).toBe("сука");
    expect(findObjectionableText("你这个傻逼")).toBe("傻逼");
    expect(findObjectionableText("برنامج شرموطة")).toBe("شرموطة");
  });

  it("ignores case, accents, full-width letters and punctuation between the words of a phrase", () => {
    expect(findObjectionableText("ENCULÉ")).toBe("enculé");
    expect(findObjectionableText("encule")).toBe("enculé");
    expect(findObjectionableText("Ｆｕｃｋ this")).toBe("fuck*");
    expect(findObjectionableText("Hijo de PUTA")).toBe("puta");
    expect(findObjectionableText("CABRON")).toBe("cabrón");
    expect(findObjectionableText("Suicide-toi")).toBe("suicide-toi");
    expect(findObjectionableText("va... te pendre")).toBe("va te pendre");
    expect(findObjectionableText("Foda se")).toBe("foda-se");
    expect(findObjectionableText("ХУЙ")).toBe("хуй");
    expect(findObjectionableText("уебок")).toBe("уёбок");
  });

  it("sees through invisible characters and Latin and Cyrillic letters that look the same", () => {
    expect(findObjectionableText("fu\u200Bck")).toBe("fuck*");
    expect(findObjectionableText("fu\u00ADck")).toBe("fuck*");
    expect(findObjectionableText("sa\u2060lope")).toBe("salope");
    expect(findObjectionableText("fu\u0441k")).toBe("fuck*");
    expect(findObjectionableText("муд\u0061к")).toBe("мудак");
    expect(findObjectionableText("شرمو\u200Cطة")).toBe("شرموطة");
  });

  it("finds the longer forms of the words marked with *", () => {
    expect(findObjectionableText("motherfuckers")).toBe("motherfuck*");
    expect(findObjectionableText("a fucking hard workout")).toBe("fuck*");
    expect(findObjectionableText("ёбаный тренер")).toBe("ебан*");
    expect(findObjectionableText("пиздец")).toBe("пизд*");
  });

  it("reads Arabic with or without hamza, taa marbuta, short vowels, stretching or an attached article", () => {
    expect(findObjectionableText("كس أمك")).toBe("كس أمك");
    expect(findObjectionableText("كس امك")).toBe("كس أمك");
    expect(findObjectionableText("شرموطه")).toBe("شرموطة");
    expect(findObjectionableText("شَرْمُوطَة")).toBe("شرموطة");
    expect(findObjectionableText("شرمـــوطة")).toBe("شرموطة");
    expect(findObjectionableText("يا ابن الشرموطة")).toBe("شرموطة");
    expect(findObjectionableText("والشرموطة")).toBe("شرموطة");
  });

  it("finds Chinese words anywhere, since Chinese has no spaces", () => {
    expect(findObjectionableText("这个教练是王八蛋吧")).toBe("王八蛋");
    expect(findObjectionableText("肏")).toBe("肏");
  });

  it("checks every text it is given and ignores missing ones", () => {
    expect(findObjectionableText(null, undefined, "", "Force", "Coach salope")).toBe("salope");
    expect(findObjectionableText()).toBeNull();
    expect(findObjectionableText(null, "")).toBeNull();
  });

  it("never trips on everyday or fitness words that contain or look like one", () => {
    // prettier-ignore
    const clean = [
      // English: the insult inside a longer word, and words close to one
      "Scunthorpe", "technique", "computer", "deputy", "classic", "assassin", "cocktail", "Dickens", "therapist",
      "physiotherapist", "a niggling knee", "don't kill yourself on the first set", "a snigger", "spice", "Fucsia",
      // French
      "en retard", "je suis crevé", "la pédale du vélo", "du fromage râpé", "connecter", "connaissance", "constipation",
      "Ne te pends pas à la barre", "la salle noire", "sucre", "punition", "putting", "Idée de pique-nique protéiné",
      "pique-niquer au parc", "un pique nique", "deux pique-niques",
      // Spanish
      "Press con mancuernas", "cinturón negro", "computadora", "disputa", "reputación", "conos de entrenamiento",
      "sale de la sala", "pechuga de pollo",
      // Portuguese
      "Ele pede água", "fazer bicha", "veado", "um carinho", "computador", "disputar",
      // Russian
      "жидкость", "педикюр", "сукно", "блюдо", "хобби", "кусок", "мудрость", "суккуленты", "хуже",
      // Chinese
      "体操", "早操", "健身操", "操场", "这套操你妈妈也能做", "鸡胸肉", "巴西", "基础", "除去死皮", "抹杀了你的努力", "妈妈的鞋",
      // Arabic
      "كسل", "كسر", "كسرة خبز", "تمارين", "شرب الماء", "كلب", "عبد الله",
    ];
    for (const text of clean) expect({ text, found: findObjectionableText(text) }).toEqual({ text, found: null });
    // The joined phrase hides only itself
    expect(findObjectionableText("Pique-nique, nique ta mère")).toBe("nique");
  });

  it("never trips on the app's own texts in its 7 languages", () => {
    const texts = [en, fr, es, pt, ru, zhCN, ar].flatMap(strings);
    expect(texts.length).toBeGreaterThan(10_000);
    expect(texts.filter((text) => findObjectionableText(text))).toEqual([]);
  });

  it("never trips on the exercise names and instructions, nor on the generated programs' texts", () => {
    const texts = [
      ...strings(data("free-exercise-db/exercises.json")),
      ...strings(data("free-exercise-db/translations-fr.json")),
      ...["ar", "es", "pt", "ru", "zh-CN"].flatMap((locale) => [
        ...strings(data(`exercise-i18n/names/${locale}.json`)),
        ...strings(data(`exercise-i18n/instructions/${locale}.json`)),
      ]),
      ...strings(generatorTexts),
      ...strings(DISCIPLINE_WEEK_TIPS),
    ];
    expect(texts.length).toBeGreaterThan(30_000);
    expect(texts.filter((text) => findObjectionableText(text))).toEqual([]);
  });
});
