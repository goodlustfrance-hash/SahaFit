import { PROVIDER_INFO } from "../model/provider-kinds";
import { AiProviderError, describeFailure } from "../model/ai-provider-error";
import { compatComplete } from "./openai-compat.server";
import { anthropicClient, anthropicFailure } from "./anthropic.server";

import type { ProviderKind } from "../model/provider-kinds";

/**
 * The "Tester" button of Admin → Fournisseurs IA: a short question to the key's model, then, when the key is meant
 * for photos, a tiny red picture to name. Nothing about members is sent.
 */

/** 64 × 64 px, plain red */
const RED_SQUARE_PNG =
  "iVBORw0KGgoAAAANSUhEUgAAAEAAAABACAIAAAAlC+aJAAAACXBIWXMAAAPoAAAD6AG1e1JrAAAAn0lEQVR4nO2SUQkAQBSDlsT+oRbmQtyHPBgsgMpSOL3oBJ0AesXuQtxddIJOAL1idyHuLjpBJ4BesbsQdxedoBNAr9hdiLuLTtAJoFfsLsTdRSfoBNArdhfi7qITdALoFbsLcXfRCToB9Irdhbi76ASdAHrF7kLcXXSCTgC9Ynch7i46QSeAXrG7EHcXnaATQK/YXYi7i07QCaBX/LnQA88sgQAzZv/wAAAAAElFTkSuQmCC";
/** Enough for the models that think before answering (their thinking counts in the limit) */
const TEST_MAX_TOKENS = 1024;
const TEST_TIMEOUT_MS = 30_000;

export interface ProviderTestInput {
  kind: ProviderKind;
  apiKey: string;
  model: string;
  vision: boolean;
}

export interface ProviderTestResult {
  ok: boolean;
  message: string;
  latencyMs: number;
}

async function ask(input: ProviderTestInput, question: string, image?: string): Promise<string> {
  if (input.kind === "anthropic") {
    try {
      const response = await anthropicClient(input.apiKey, TEST_TIMEOUT_MS).messages.create({
        model: input.model,
        max_tokens: TEST_MAX_TOKENS,
        messages: [
          {
            role: "user",
            content: [
              ...(image
                ? [{ type: "image" as const, source: { type: "base64" as const, media_type: "image/png" as const, data: image } }]
                : []),
              { type: "text" as const, text: question },
            ],
          },
        ],
      });
      return response.content
        .map((block) => (block.type === "text" ? block.text : ""))
        .join("")
        .trim();
    } catch (error) {
      throw anthropicFailure(error);
    }
  }
  const result = await compatComplete(
    { kind: input.kind, apiKey: input.apiKey, model: input.model },
    {
      messages: [
        {
          role: "user",
          content: image
            ? [
                { type: "image_url", image_url: { url: `data:image/png;base64,${image}` } },
                { type: "text", text: question },
              ]
            : question,
        },
      ],
      maxTokens: TEST_MAX_TOKENS,
    },
    { timeoutMs: TEST_TIMEOUT_MS },
  );
  return result.text.trim();
}

const quote = (text: string) => (text ? ` (« ${text.slice(0, 40)} »)` : "");

export async function testProvider(input: ProviderTestInput): Promise<ProviderTestResult> {
  const started = Date.now();
  const elapsed = () => Date.now() - started;
  let reply: string;
  try {
    reply = await ask(input, "Réponds seulement par le mot OK.");
  } catch (error) {
    const failure = error instanceof AiProviderError ? error : anthropicFailure(error);
    return { ok: false, message: describeFailure(failure), latencyMs: elapsed() };
  }
  const textOk = `Clé valide, modèle ${input.model} joignable${quote(reply)}`;
  if (!input.vision) return { ok: true, message: `${textOk}.`, latencyMs: elapsed() };

  try {
    const color = await ask(input, "De quelle couleur est cette image ? Réponds en un mot.", RED_SQUARE_PNG);
    const sawRed = /rouge|red/i.test(color);
    return {
      ok: true,
      message: sawRed
        ? `${textOk}, et il lit les photos (Chef IA).`
        : `${textOk}. Photo envoyée, mais la réponse est douteuse${quote(color)} : vérifiez que ce modèle lit les images.`,
      latencyMs: elapsed(),
    };
  } catch (error) {
    const failure = error instanceof AiProviderError ? error : anthropicFailure(error);
    return {
      ok: false,
      message:
        `${textOk}, mais il ne lit pas les photos : ${describeFailure(failure)} ` +
        `Décochez « Photos » ou choisissez un modèle qui les lit${PROVIDER_INFO[input.kind].vision ? "" : " (ce fournisseur n'en a pas)"}.`,
      latencyMs: elapsed(),
    };
  }
}
