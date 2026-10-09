import { User } from "@prisma/client";

import { authClient } from "@/features/auth/lib/auth-client";

// aiCredits and the news e-mail opt-in: read from the database where shown (the session cookie can be days old)
export interface SessionUser
  extends Omit<
    User,
    | "image"
    | "createdAt"
    | "updatedAt"
    | "onboardingPreferences"
    | "coachLogo"
    | "stripeCustomerId"
    | "aiCredits"
    | "newsEmailOptIn"
    | "newsEmailOptInAt"
  > {
  image?: string | null;
}

export type Session = typeof authClient.$Infer.Session;
