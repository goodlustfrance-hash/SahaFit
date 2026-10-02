import { z } from "zod";
import { NextRequest, NextResponse } from "next/server";

import { prisma } from "@/shared/lib/prisma";
import { getMobileCompatibleSession } from "@/shared/api/mobile-auth";
import { saveOnboardingPreferences } from "@/features/fitness-profile/server/onboarding-preferences.server";

const preferencesSchema = z.object({
  goals: z.array(z.string()),
  fitnessLevel: z.enum(["beginner", "intermediate", "advanced"]).nullable(),
  equipment: z.array(z.string()),
  muscles: z.array(z.string()),
  duration: z.number().nullable(),
  weeklyFrequency: z.number().min(1).max(7),
  notificationDays: z.array(z.number()).optional(),
  notificationTime: z.string().optional(),
  // Training profile shared with the web app (see src/features/fitness-profile)
  sex: z.enum(["male", "female", "other"]).nullable().optional(),
  birthYear: z.number().int().nullable().optional(),
  heightCm: z.number().nullable().optional(),
  weightKg: z.number().nullable().optional(),
  goal: z.string().nullable().optional(),
  disciplines: z.array(z.string()).optional(),
  healthDataConsent: z.boolean().optional(),
  // No accountType: it is chosen at sign-up, then changed by a coach plan or an administrator, never here.
  // A client that still sends it is not refused: the key is dropped and the stored type stays.
});

export async function GET(req: NextRequest) {
  try {
    const session = await getMobileCompatibleSession(req);

    if (!session?.user) {
      return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
    }

    const user = await prisma.user.findUnique({
      where: { id: session.user.id },
      select: { onboardingPreferences: true },
    });

    return NextResponse.json({
      preferences: user?.onboardingPreferences ?? null,
    });
  } catch (error) {
    console.error("Get preferences error:", error);
    return NextResponse.json({ error: "INTERNAL_SERVER_ERROR" }, { status: 500 });
  }
}

export async function PUT(req: NextRequest) {
  try {
    const session = await getMobileCompatibleSession(req);

    if (!session?.user) {
      return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
    }

    const body = await req.json();
    const parsed = preferencesSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json({ error: "INVALID_INPUT", details: parsed.error.format() }, { status: 400 });
    }

    // Merge, so that a client that does not know a key (accountType, disciplines...) does not erase it
    const current = await prisma.user.findUnique({ where: { id: session.user.id }, select: { onboardingPreferences: true } });
    const existing = (current?.onboardingPreferences ?? {}) as Record<string, unknown>;

    // Same consent rules as the web form: body data only with the consent (sent now, or stored when the client does not
    // know the key); without it the body data is cleared, and the weight leaves the runs too
    await saveOnboardingPreferences(session.user.id, { ...existing, ...parsed.data });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Update preferences error:", error);
    return NextResponse.json({ error: "INTERNAL_SERVER_ERROR" }, { status: 500 });
  }
}
