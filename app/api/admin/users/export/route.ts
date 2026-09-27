import { NextResponse } from "next/server";

import { prisma } from "@/shared/lib/prisma";
import { parseFitnessProfile } from "@/features/fitness-profile/model/fitness-profile.schema";
import { displayName, isBanActive, premiumStatus, signupMethods } from "@/features/admin/users/model/user-admin";
import { serverAuth } from "@/entities/user/model/get-server-session-user";

/** Byte order mark: without it Excel reads the UTF-8 accents as garbage */
const BOM = String.fromCharCode(0xfeff);

/** Every account as a CSV the admin opens in Excel or Google Sheets (";" and a BOM, as French Excel expects). */
export async function GET() {
  const admin = await serverAuth();
  if (admin?.role !== "admin") return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const users = await prisma.user.findMany({
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      email: true,
      emailVerified: true,
      name: true,
      firstName: true,
      lastName: true,
      createdAt: true,
      role: true,
      banned: true,
      banExpires: true,
      isPremium: true,
      premiumUntil: true,
      onboardingPreferences: true,
      accounts: { select: { providerId: true } },
      _count: { select: { WorkoutSession: true } },
    },
  });

  const now = new Date();
  const header = ["Nom", "E-mail", "Inscrit le", "Méthode", "E-mail confirmé", "Rôle", "Type de compte", "Premium", "Banni", "Séances", "Id"];
  const rows = users.map((user) => {
    const premium = premiumStatus(user, now);
    return [
      displayName(user),
      user.email,
      user.createdAt.toISOString().slice(0, 10),
      signupMethods(user.accounts.map((account) => account.providerId)).join(" + "),
      user.emailVerified ? "oui" : "non",
      user.role === "admin" ? "admin" : "membre",
      parseFitnessProfile(user.onboardingPreferences).accountType === "coach" ? "coach" : "particulier",
      premium.kind === "lifetime" ? "à vie" : premium.kind === "until" ? `jusqu'au ${premium.until.toISOString().slice(0, 10)}` : "non",
      isBanActive(user, now) ? "oui" : "non",
      String(user._count.WorkoutSession),
      user.id,
    ];
  });

  const csv = [header, ...rows].map((row) => row.map(csvCell).join(";")).join("\r\n");
  const date = now.toISOString().slice(0, 10);
  return new NextResponse(`${BOM}${csv}\r\n`, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="sahafit-inscrits-${date}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}

/** Quotes a value when needed; a leading =, +, - or @ is neutralised so a name cannot run as a spreadsheet formula. */
function csvCell(value: string): string {
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return /[";\r\n]/.test(safe) ? `"${safe.replace(/"/g, "\"\"")}"` : safe;
}
