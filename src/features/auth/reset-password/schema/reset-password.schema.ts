import { z } from "zod";

/** The rule messages, in the page's language (site_pages.reset and site_pages.password). */
export interface ResetPasswordMessages {
  minLength: string;
  uppercase: string;
  lowercase: string;
  number: string;
  mismatch: string;
}

export const resetPasswordSchemaFor = (messages: ResetPasswordMessages) =>
  z
    .object({
      password: z
        .string()
        .min(8, messages.minLength)
        .regex(/[A-Z]/, messages.uppercase)
        .regex(/[a-z]/, messages.lowercase)
        .regex(/[0-9]/, messages.number),
      confirmPassword: z.string(),
    })
    .refine((data) => data.password === data.confirmPassword, {
      message: messages.mismatch,
      path: ["confirmPassword"],
    });

export type ResetPasswordFormData = z.infer<ReturnType<typeof resetPasswordSchemaFor>>;
