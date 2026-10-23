import { z } from "zod";
import { NextRequest, NextResponse } from "next/server";
import { locales } from "locales/types";

import { findObjectionableText } from "@/features/coach/model/objectionable-text";
import { takeSignUp } from "@/features/auth/server/signup-limit";
import { emailHasAccount, isEmailTakenError } from "@/features/auth/server/existing-account.server";
import { auth } from "@/features/auth/lib/better-auth";

const signUpSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8),
  firstName: z.string().min(1),
  lastName: z.string().min(1),
  name: z.string().optional(),
  /** The app's language: the confirmation e-mail is written in it */
  locale: z.enum(locales).optional(),
});

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => null);

    const parsed = signUpSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "INVALID_INPUT", details: parsed.error.format() },
        { status: 400 }
      );
    }

    const { email, password, firstName, lastName } = parsed.data;
    if (!takeSignUp(req.headers, email)) return NextResponse.json({ error: "TOO_MANY_SIGNUPS" }, { status: 429 });
    const name = parsed.data.name || `${firstName} ${lastName}`;
    // Same word filter as signUpAction: a coach's name is shown to their students
    if (findObjectionableText(firstName, lastName, name)) return NextResponse.json({ error: "OBJECTIONABLE_NAME" }, { status: 400 });

    // An address that already has an account is told so (409), and never counted as a sign-up (existing-account.server.ts)
    if (await emailHasAccount(email)) return NextResponse.json({ error: "EMAIL_ALREADY_EXISTS" }, { status: 409 });

    // Utiliser l'API serveur de Better Auth pour créer l'utilisateur (rôle "user", celui du plugin admin par défaut)
    const result = await auth.api.signUpEmail({
      body: {
        email,
        password,
        name,
        firstName,
        lastName,
        ...(parsed.data.locale ? { locale: parsed.data.locale } : {}),
      },
    });

    // Retourner l'utilisateur et le token
    return NextResponse.json({
      user: result.user,
      token: result.token,
    });
  } catch (error) {
    console.error("Signup error:", error);

    // Gérer les erreurs spécifiques
    if (isEmailTakenError(error)) {
      return NextResponse.json(
        { error: "EMAIL_ALREADY_EXISTS" },
        { status: 409 }
      );
    }

    return NextResponse.json(
      { error: "INTERNAL_SERVER_ERROR" },
      { status: 500 }
    );
  }
}