/**
 * The calculator pages of /tools (path without the locale), the only ones a page's structured data names as related:
 * a name that is not here does not type-check, and calculator-pages.test.ts checks each path against the routes of
 * app/[locale]/(app)/tools. Search engines read these links in the JSON-LD and crawl them: an address of a page that
 * does not exist ends at the sign-up page (the tools are members-only by default, proxy.ts) and shows as excluded.
 */
export const CALCULATOR_PAGES = {
  "bmi-calculator": "/tools/bmi-calculator",
  "calorie-calculator": "/tools/calorie-calculator",
  "mifflin-st-jeor-calculator": "/tools/calorie-calculator/mifflin-st-jeor-calculator",
  "harris-benedict-calculator": "/tools/calorie-calculator/harris-benedict-calculator",
  "katch-mcardle-calculator": "/tools/calorie-calculator/katch-mcardle-calculator",
  "cunningham-calculator": "/tools/calorie-calculator/cunningham-calculator",
  "oxford-calculator": "/tools/calorie-calculator/oxford-calculator",
  "calorie-calculator-comparison": "/tools/calorie-calculator/calorie-calculator-comparison",
  "heart-rate-zones": "/tools/heart-rate-zones",
  "one-rep-max": "/tools/one-rep-max",
} as const;

export type CalculatorPage = keyof typeof CALCULATOR_PAGES;
