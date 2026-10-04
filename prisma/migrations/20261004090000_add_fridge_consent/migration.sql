-- Chef IA: when the member agreed that their photos, ingredients and choices go to the AI provider (Anthropic)
ALTER TABLE "fridge_usage" ADD COLUMN "consentAt" TIMESTAMP(3);
