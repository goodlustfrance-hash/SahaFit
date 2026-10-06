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
});

export type SignUpSchema = z.infer<typeof signUpSchema>;
