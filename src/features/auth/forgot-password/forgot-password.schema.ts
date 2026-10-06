import { z } from "zod";

/** `invalidEmail`: the message in the page's language (site_pages.invalid_email). */
export const forgotPasswordSchemaFor = (invalidEmail: string) =>
  z.object({
    email: z.string().email(invalidEmail),
  });

export type ForgotPasswordSchema = z.infer<ReturnType<typeof forgotPasswordSchemaFor>>;
