import type { Locale } from "locales/types";

/**
 * A basic filter for the texts a coach writes and other members read (program, week and session titles and
 * descriptions, exercise notes, the coach's own exercises, the coach's name), asked for by the stores' rules on user
 * content next to report and block (coach-moderation.action.ts): slurs and sexual or violent insults in the app's 7
 * languages.
 *
 * A short curated list, matched on whole words once case, accents and look-alike letters are folded ("ENCULÉ",
 * "Ｆｕｃｋ", "fils-de-pute", "ёбаный", "الشرموطة"), so that normal words that contain one never trip it ("technique",
 * "computadora", "жидкость", "كسل"). Words that are also everyday words in one of the 7 languages are left out on
 * purpose: Spanish "con" (with) and "negro" (black, as in a black belt), French "retard" (late) and "crevé"
 * (exhausted), Portuguese "pede" (asks) and "bicha" (queue), Chinese 操 (exercises, as in 健身操), etc.
 */

/**
 * Whole words or phrases. A trailing "*" also matches the longer words that start with it (all of them insults). Kept
 * as wrapped lines rather than one word per line, so the list stays short to review.
 */
// prettier-ignore
const WORDS: Record<Exclude<Locale, "zh-CN">, readonly string[]> = {
  en: [
    "nigger", "niggers", "nigga", "niggas", "faggot", "faggots", "kike", "kikes", "spic", "spics", "wetback", "wetbacks",
    "tranny", "trannies", "retarded", "cunt", "cunts", "whore", "whores", "slut", "sluts", "slutty", "bitch", "bitches",
    "pussy", "dickhead", "dickheads", "fuck*", "motherfuck*", "cocksucker*", "rapist", "rapists", "kys",
    "go kill yourself", "kill urself", "heil hitler", "sieg heil",
  ],
  fr: [
    "connard", "connards", "connasse", "connasses", "conne", "connes", "salope", "salopes", "salopard", "salopards",
    "pute", "putes", "putain", "putains", "fdp", "enculé", "enculés", "enculée", "enculées", "enculer", "nique", "niquer",
    "ntm", "tarlouze", "tarlouzes", "tafiole", "tafioles", "gouine", "gouines", "bougnoule", "bougnoules", "youpin",
    "youpins", "youpine", "bicot", "bicots", "nègre", "nègres", "négresse", "négresses", "sale arabe", "sale juif",
    "sale juive", "sale noir", "sale noire", "suicide-toi", "va te pendre", "va crever",
  ],
  es: [
    "puta", "putas", "puto", "putos", "hijueputa", "hijoputa", "pendejo", "pendeja", "pendejos", "pendejas", "cabrón",
    "cabrona", "cabrones", "cabronas", "gilipollas", "maricón", "maricones", "sudaca", "sudacas", "negrata", "negratas",
    "malparido", "malparida", "malparidos", "culero", "culeros", "chinga tu madre", "chingada", "chingado",
  ],
  pt: [
    "caralho", "viado", "viados", "buceta", "bucetas", "boceta", "bocetas", "cuzão", "foda-se", "fodase", "vai se foder",
    "vai te foder", "vai tomar no cu",
  ],
  ru: [
    "сука", "суки", "суку", "сукой", "сучка", "сучки", "сукин", "блядь", "блять", "бляди", "блядина", "бля", "хуй", "хуя",
    "хую", "хуем", "хуйня", "хуе*", "нахуй", "похуй", "пизд*", "ебат*", "ебан*", "ебал*", "заеба*", "уёбок", "уёбище",
    "долбоёб*", "мудак", "мудаки", "мудака", "мудила", "ублюдок", "ублюдки", "шлюха", "шлюхи", "шлюху", "пидор*", "педик",
    "педики", "жид", "жиды", "жидовка", "черножопый", "черножопые", "гандон", "гондон", "чмо", "сдохни",
  ],
  ar: [
    "شرموطة", "شرموط", "شراميط", "عاهرة", "قحبة", "قحاب", "منيوك", "منيوكة", "متناك", "متناكة", "كس أمك", "كس اختك",
    "كسمك", "ابن الكلب", "يلعن أبوك", "يلعن أمك", "يلعن دينك", "لوطي", "اقتل نفسك",
  ],
};

/** Chinese is written without spaces: found anywhere in the text. */
// prettier-ignore
const CHINESE = [
  "傻逼", "傻屄", "煞笔", "肏", "屄", "草泥马", "他妈的", "妈了个逼", "婊子", "贱人", "贱货", "骚货", "王八蛋", "狗娘养的", "杂种",
  "黑鬼", "死基佬", "去死吧",
];

/** Arabic writes "the", "and" and "oh" (يا) as part of the next word: الشرموطة is the same insult as شرموطة. */
const ARABIC_PREFIXES = ["ال", "و", "وال", "يا"];

/**
 * Everyday words written in two parts, one of which is a listed word: French "pique-nique" (picnic) holds "nique".
 * Joined into one word before matching (" pique nique" becomes " piquenique", which also covers "pique-niquer").
 */
const CLEAN_PHRASES = ["pique nique"];

/** Cyrillic letters drawn like Latin ones: "fuсk" (Cyrillic с) reads "fuck" and "мудaк" (Latin a) reads "мудак". */
const LOOK_ALIKES: Record<string, string> = { а: "a", е: "e", о: "o", р: "p", с: "c", х: "x", у: "y" };

/**
 * Lower case, without accents, invisible characters, Arabic short vowels or stretching, with the look-alike Cyrillic
 * and Arabic letters merged.
 */
function fold(text: string): string {
  return (
    text
      // Splits accents off and turns full-width or styled letters (ｆ, 𝐟) into plain ones
      .normalize("NFKD")
      .replace(/\p{M}/gu, "")
      // Invisible characters (zero-width space or joiner, soft hyphen, word joiner) would otherwise split a word in two
      .replace(/\p{Cf}/gu, "")
      .toLowerCase()
      .replace(/[аеорсху]/g, (letter) => LOOK_ALIKES[letter])
      // Arabic: the stretching stroke (tatweel) goes, alef wasla reads alef, taa marbuta haa, alef maqsura yaa
      .replace(/ـ/g, "")
      .replace(/ٱ/g, "ا")
      .replace(/ة/g, "ه")
      .replace(/ى/g, "ي")
  );
}

/** The folded words separated by single spaces, with a space at both ends so that a whole word reads " word ". */
function words(text: string): string {
  const separated = fold(text)
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
  return ` ${separated} `;
}

interface Entry {
  /** The insult as it was written in the list, for tests and logs */
  source: string;
  /** What to look for in words(text) */
  needles: string[];
}

const JOINED_PHRASES = CLEAN_PHRASES.map((phrase) => {
  const folded = words(phrase).trim();
  return { spaced: ` ${folded}`, joined: ` ${folded.replaceAll(" ", "")}` };
});

const ENTRIES: Entry[] = [
  ...Object.values(WORDS)
    .flat()
    .map((source): Entry => {
      const prefix = source.endsWith("*");
      const phrase = words(prefix ? source.slice(0, -1) : source).trim();
      const forms = /\p{Script=Arabic}/u.test(phrase) ? [phrase, ...ARABIC_PREFIXES.map((before) => `${before}${phrase}`)] : [phrase];
      return { source, needles: forms.map((form) => (prefix ? ` ${form}` : ` ${form} `)) };
    }),
  ...CHINESE.map((source): Entry => ({ source, needles: [fold(source)] })),
];

/** The first objectionable word or phrase of the list found in these texts, or null when they are all clean. */
export function findObjectionableText(...texts: Array<string | null | undefined>): string | null {
  for (const text of texts) {
    if (!text) continue;
    const haystack = JOINED_PHRASES.reduce((current, { spaced, joined }) => current.replaceAll(spaced, joined), words(text));
    const found = ENTRIES.find(({ needles }) => needles.some((needle) => haystack.includes(needle)));
    if (found) return found.source;
  }
  return null;
}
