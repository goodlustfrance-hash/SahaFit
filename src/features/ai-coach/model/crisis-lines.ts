/**
 * Emergency and crisis numbers by country, for the AI coach. The member's country comes from the request (Vercel's
 * x-vercel-ip-country header, read at each request and never stored): its numbers go into the member block of the
 * chat request, so the coach gives the right ones, and to the top of the chat's "Emergency numbers" list.
 *
 * Every number was checked on 21 October 2026 on the page written next to it: a government or health-ministry page,
 * or the line's own site. A crisis line is listed only where one could be checked, and only a free one (except
 * Switzerland's 143, the national line, which costs a few cents); elsewhere the country has its emergency numbers only.
 * Change a number only with a new source.
 */

export interface CrisisLine {
  /** The line's own name, as it presents itself (not translated: members look for it under that name). */
  name: string;
  /** As the line writes it; only the digits are dialled. */
  number: string;
}

export interface CountryNumbers {
  /** ISO 3166-1 alpha-2 code, upper case, as Vercel's x-vercel-ip-country header gives it. */
  country: string;
  /** The numbers to call in a medical emergency, the first one preferred. */
  emergency: readonly string[];
  /** Listening and suicide-prevention lines; none when no line could be checked. */
  crisis: readonly CrisisLine[];
}

/** For a country missing below or a member whose country is unknown: 112 works from a mobile in most countries. */
export const FALLBACK_EMERGENCY = "112";

export const COUNTRY_NUMBERS: readonly CountryNumbers[] = [
  {
    country: "FR",
    // https://www.gendarmerie.interieur.gouv.fr/contact/les-numeros-d-urgence (15 SAMU, 112 European number)
    emergency: ["15", "112"],
    // https://3114.fr/ and https://www.info.gouv.fr/actualite/3114-le-numero-national-de-prevention-du-suicide (free, 24/7)
    crisis: [{ name: "3114, numéro national de prévention du suicide", number: "3114" }],
  },
  {
    country: "BE",
    // https://112.be/en/who-and-how-call (112: ambulance and fire service)
    emergency: ["112"],
    crisis: [
      // https://www.preventionsuicide.be/la-ligne-decoute-0800-32-123 (free, anonymous, 24/7, in French)
      { name: "Centre de Prévention du Suicide", number: "0800 32 123" },
      // https://www.zelfmoord1813.be/ik-heb-hulp-nodig/bellen-met-de-zelfmoordlijn (free, anonymous, 24/7, in Dutch)
      { name: "Zelfmoordlijn 1813", number: "1813" },
    ],
  },
  {
    country: "CH",
    // https://www.ch.ch/en/safety-and-justice/emergencies-and-danger/ (144 ambulance, 112)
    emergency: ["144", "112"],
    // Same page: 143, the Helping Hand (La Main Tendue), 24/7, CHF 0.20-0.70 per call
    crisis: [{ name: "La Main Tendue / Die Dargebotene Hand", number: "143" }],
  },
  {
    country: "LU",
    // https://sante.public.lu/fr/urgences-gardes/autres-urgences/ (112, free, 24/7)
    emergency: ["112"],
    // https://454545.lu/notre-offre/telephone/ and https://www.prevention-suicide.lu/en/i-need-help/i-am-thinking-of-suicide/
    // (free and anonymous, 11:00-23:00, until 03:00 on Friday and Saturday)
    crisis: [{ name: "SOS Détresse", number: "45 45 45" }],
  },
  {
    country: "CA",
    // https://988.ca/get-help/help-right-now (911 in immediate danger)
    emergency: ["911"],
    // https://988.ca/ and https://www.canada.ca/en/public-health/services/suicide-prevention.html (call or text, 24/7)
    crisis: [{ name: "9-8-8: Suicide Crisis Helpline", number: "988" }],
  },
  {
    country: "MA",
    // https://www.sante.gov.ma/urgences/Pages/default.aspx (141 SAMU, free) and https://ma.diplomatie.gouv.fr/fr/urgence
    // (protection civile 15, 150 from a mobile; service-public.ma also gives 150)
    emergency: ["141", "150"],
    crisis: [],
  },
  {
    country: "DZ",
    // https://www.protectioncivile.dz/?controller=article&action=contenu&ida=62&idr=48 (protection civile: 14 or 1021)
    emergency: ["14", "1021"],
    crisis: [],
  },
  {
    country: "TN",
    // http://www.santetunisie.rns.tn/fr/sante-en-tunisie/medecine-d-urgence/les-services-d-aide-medicale-urgente-samu
    // (190 SAMU, free) and https://www.diplomatie.gouv.fr/fr/information-par-pays/tunisie/conseils-aux-voyageurs-contacts-utiles
    // (198 protection civile)
    emergency: ["190", "198"],
    crisis: [],
  },
  {
    country: "US",
    // https://www.samhsa.gov/mental-health/988/faqs (911 in immediate danger)
    emergency: ["911"],
    // https://988lifeline.org/get-help/ (free, confidential, call or text, 24/7)
    crisis: [{ name: "988 Suicide & Crisis Lifeline", number: "988" }],
  },
  {
    country: "GB",
    // https://www.nidirect.gov.uk/articles/emergency-situations-and-keeping-safe (999 or 112)
    emergency: ["999", "112"],
    // https://www.samaritans.org/how-we-can-help/if-youre-having-difficult-time/ (free, 24 hours a day, 365 days a year)
    crisis: [{ name: "Samaritans", number: "116 123" }],
  },
  {
    country: "ES",
    // https://www.sanidad.gob.es/linea024/home.htm (112 in imminent danger)
    emergency: ["112"],
    // Same page: Línea 024, free, confidential, 24/7
    crisis: [{ name: "Línea 024 de atención a la conducta suicida", number: "024" }],
  },
  {
    country: "PT",
    // https://www.inem.pt/2017/05/30/ligue-112/ (112, free, 24/7)
    emergency: ["112"],
    // https://www.sns24.gov.pt/servico/linha-nacional-de-prevencao-do-suicidio and
    // https://portugal.gov.pt/gc25/comunicacao/noticias/nova-linha-de-prevencao-do-suicidio-entra-em-funcionamento (free, 24/7)
    crisis: [{ name: "Linha Nacional de Prevenção do Suicídio (SNS 24)", number: "1411" }],
  },
  {
    country: "BR",
    // https://www.gov.br/mcom/pt-br/noticias/noticias_alt/2026/setembro/emergencia-voce-sabe-para-quem-ligar-quando-precisa-de-ajuda
    // (192 SAMU, 193 bombeiros)
    emergency: ["192", "193"],
    // https://cvv.org.br/ligue-188/ (24 hours a day, no call charge)
    crisis: [{ name: "CVV – Centro de Valorização da Vida", number: "188" }],
  },
  {
    country: "RU",
    // https://mchs.gov.ru/deyatelnost/bezopasnost-grazhdan/kak-pravilno-vyzvat-skoruyu_5 (112, ambulance 103)
    emergency: ["112", "103"],
    // No free nationwide line for adults could be checked on an official site (8-800-2000-122 is for children and teenagers)
    crisis: [],
  },
  {
    country: "CN",
    // https://www.gov.cn/ztzl/yjzn/content_562406.htm (120 ambulance, free)
    emergency: ["120"],
    // https://www.news.cn/politics/20250508/b45e439c15bb4732858ad5c7640e9ba9/c.html (Xinhua: the National Health
    // Commission's single psychological assistance hotline, open in every province since May 2025, at least 18 h a day)
    crisis: [{ name: "12356 心理援助热线", number: "12356" }],
  },
  {
    country: "SA",
    // https://my.gov.sa/en/content/93 (997 ambulance, 911 unified emergency number)
    emergency: ["997", "911"],
    // The National Center for Mental Health Promotion's 920033360 answers in the daytime only and its cost is not stated
    crisis: [],
  },
  {
    country: "AE",
    // https://u.ae/en/information-and-services/justice-safety-and-the-law/Safety/handling-emergencies (998 ambulance, 999 police)
    emergency: ["998", "999"],
    // https://hope.hw.gov.ae/ (UAE residents) and https://www.emiratesfoundation.ae/EF/hope (free, 8 am-8 pm daily)
    crisis: [{ name: "800 HOPE – Mental Support Line", number: "800 4673" }],
  },
  {
    country: "EG",
    // http://www.eao.gov.eg/Arabic/Pages/EmergencyNumber.aspx (123 ambulance)
    emergency: ["123"],
    // The Ministry of Health's 2020 hotlines could not be confirmed as still running
    crisis: [],
  },
];

const BY_COUNTRY = new Map(COUNTRY_NUMBERS.map((entry) => [entry.country, entry]));

/** The member's country from the request's x-vercel-ip-country header, or null (missing, unknown "XX", malformed). */
export function countryFromHeader(value: string | null | undefined): string | null {
  const code = value?.trim().toUpperCase() ?? "";
  return /^[A-Z]{2}$/.test(code) && code !== "XX" ? code : null;
}

/** The numbers of a country, or null when it is unknown or not listed (then FALLBACK_EMERGENCY). */
export function numbersForCountry(country: string | null | undefined): CountryNumbers | null {
  return (country && BY_COUNTRY.get(country)) || null;
}

/** Every listed country, the member's first. */
export function countriesForMember(country: string | null | undefined): CountryNumbers[] {
  const own = numbersForCountry(country);
  return own ? [own, ...COUNTRY_NUMBERS.filter((entry) => entry !== own)] : [...COUNTRY_NUMBERS];
}

/** What a tel: link dials: the digits only ("0800 32 123" → "080032123"). */
export function dialable(number: string): string {
  return number.replace(/\D/g, "");
}
