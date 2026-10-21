import { z } from "zod";

export const signUpSchema = z.object({
  firstName: z.string(),
  lastName: z.string(),
  email: z.string().email(),
  password: z.string().min(8),
  verifyPassword: z.string().min(8),
  accountType: z.enum(["individual", "coach"]),
  /** The page to come back to after the e-mail confirmation and the training profile */
  next: z.string().max(500).optional(),
  /**
   * The source of the link the visitor came with (?ref= of the presentation page), for the anonymous count of sign-ups
   * by source. A value that cannot be one is dropped: it never fails the sign-up.
   */
  source: z.string().max(200).optional().catch(undefined),
});

export type SignUpSchema = z.infer<typeof signUpSchema>;
