/**
 * The AI providers SahaFit can use (Admin → Fournisseurs IA). Anthropic has its own API; the others all offer the
 * OpenAI chat completions API, so one client serves them, with their address and a few differences listed here.
 * Pure data, shared by the admin page and the server.
 */

export const PROVIDER_KINDS = ["anthropic", "openai", "gemini", "mistral", "deepseek", "openrouter"] as const;
export type ProviderKind = (typeof PROVIDER_KINDS)[number];

export interface ProviderKindInfo {
  name: string;
  /** "anthropic": the Anthropic API; "openai": the OpenAI chat completions API at `baseUrl` */
  api: "anthropic" | "openai";
  baseUrl?: string;
  /** Model proposed when a key is added (the admin can type another one) */
  defaultModel: string;
  suggestedModels: string[];
  /** The default models read photos (Chef IA) */
  vision: boolean;
  /** How the answer is asked to follow a JSON schema: strictly, or only as JSON (the schema is in the instructions too) */
  json: "schema" | "object";
  /** Name of the answer length parameter (the newer OpenAI models refuse max_tokens) */
  maxTokensParam: "max_tokens" | "max_completion_tokens";
  /** Where the data goes, shown next to the provider (the privacy policy lists them) */
  region: string;
  /** A warning shown when choosing it */
  warning?: string;
  /** Where to create a key */
  keysUrl: string;
}

export const PROVIDER_INFO: Record<ProviderKind, ProviderKindInfo> = {
  anthropic: {
    name: "Anthropic (Claude)",
    api: "anthropic",
    defaultModel: "claude-haiku-4-5",
    suggestedModels: ["claude-haiku-4-5", "claude-sonnet-5-5"],
    vision: true,
    json: "schema",
    maxTokensParam: "max_tokens",
    region: "États-Unis",
    keysUrl: "https://console.anthropic.com/settings/keys",
  },
  openai: {
    name: "OpenAI (ChatGPT)",
    api: "openai",
    baseUrl: "https://api.openai.com/v1",
    defaultModel: "gpt-5-mini",
    suggestedModels: ["gpt-5-mini", "gpt-5-nano", "gpt-4.1-mini", "gpt-4o-mini"],
    vision: true,
    json: "schema",
    maxTokensParam: "max_completion_tokens",
    region: "États-Unis",
    keysUrl: "https://platform.openai.com/api-keys",
  },
  gemini: {
    name: "Google Gemini",
    api: "openai",
    baseUrl: "https://generativelanguage.googleapis.com/v1beta/openai",
    defaultModel: "gemini-2.5-flash",
    suggestedModels: ["gemini-2.5-flash", "gemini-2.5-flash-lite", "gemini-2.5-pro"],
    vision: true,
    json: "schema",
    maxTokensParam: "max_tokens",
    region: "États-Unis (Google)",
    warning:
      "Prenez une clé d'un projet Google avec la facturation activée : avec l'offre gratuite, Google peut lire et réutiliser les messages pour ses produits.",
    keysUrl: "https://aistudio.google.com/apikey",
  },
  mistral: {
    name: "Mistral AI",
    api: "openai",
    baseUrl: "https://api.mistral.ai/v1",
    defaultModel: "mistral-small-latest",
    suggestedModels: ["mistral-small-latest", "mistral-medium-latest", "mistral-large-latest"],
    vision: true,
    json: "schema",
    maxTokensParam: "max_tokens",
    region: "Union européenne (France)",
    keysUrl: "https://console.mistral.ai/api-keys",
  },
  deepseek: {
    name: "DeepSeek",
    api: "openai",
    baseUrl: "https://api.deepseek.com",
    defaultModel: "deepseek-chat",
    suggestedModels: ["deepseek-chat"],
    vision: false,
    json: "object",
    maxTokensParam: "max_tokens",
    region: "Chine",
    warning:
      "Serveurs en Chine, sans décision d'adéquation de l'UE : à éviter pour les messages du Coach IA (santé, blessures) de membres européens. La politique de confidentialité ne le cite pas : ajoutez-le avant de l'activer. Pas d'analyse de photos.",
    keysUrl: "https://platform.deepseek.com/api_keys",
  },
  openrouter: {
    name: "OpenRouter",
    api: "openai",
    baseUrl: "https://openrouter.ai/api/v1",
    defaultModel: "google/gemini-2.5-flash",
    suggestedModels: [
      "google/gemini-2.5-flash",
      "openai/gpt-5-mini",
      "anthropic/claude-haiku-4.5",
      "mistralai/mistral-small-3.2-24b-instruct",
    ],
    vision: true,
    json: "schema",
    maxTokensParam: "max_tokens",
    region: "États-Unis, puis le fournisseur du modèle choisi",
    warning:
      "La lecture des photos dépend du modèle choisi : testez la clé, et décochez « Photos » si le modèle ne les lit pas. Évitez les modèles gratuits (« :free ») : leurs fournisseurs peuvent garder les messages.",
    keysUrl: "https://openrouter.ai/settings/keys",
  },
};

export const isProviderKind = (value: unknown): value is ProviderKind =>
  typeof value === "string" && (PROVIDER_KINDS as readonly string[]).includes(value);

/** The last characters of a key, to recognise it in the list without showing it */
export const keyHint = (apiKey: string): string => apiKey.trim().slice(-4);
