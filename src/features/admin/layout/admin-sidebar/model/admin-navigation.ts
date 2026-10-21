import { BellRing, Bot, Clapperboard, CreditCard, Dumbbell, Funnel, Images, LayoutDashboard, Megaphone, Users } from "lucide-react";

/** Sections of the admin area, shared by the desktop sidebar and the phone menu. */
export const ADMIN_NAVIGATION = [
  { name: "Tableau de bord", href: "/admin/dashboard", icon: LayoutDashboard, description: "Les chiffres de SahaFit." },
  { name: "Inscrits", href: "/admin/users", icon: Users, description: "Rôles, accès premium, bannir, supprimer." },
  { name: "Parcours des membres", href: "/admin/funnel", icon: Funnel, description: "De l'inscription à l'abonnement, en totaux anonymes." },
  { name: "Paiements", href: "/admin/billing", icon: CreditCard, description: "Stripe, abonnés, revenu mensuel." },
  { name: "Annonces", href: "/admin/announcements", icon: Megaphone, description: "Nouveautés, news et événements pour les membres." },
  { name: "Alertes IA", href: "/admin/ai-signals", icon: BellRing, description: "Blessures, démotivation, bugs repérés par le coach IA." },
  { name: "Fournisseurs IA", href: "/admin/ai", icon: Bot, description: "Clés IA, test et ordre de secours." },
  { name: "Exercices", href: "/admin/exercises", icon: Clapperboard, description: "Vidéo, GIF ou photo de chaque exercice." },
  { name: "Médiathèque", href: "/admin/media", icon: Images, description: "Importer des vidéos et des photos." },
  { name: "Programmes", href: "/admin/programs", icon: Dumbbell, description: "Créer et modifier les programmes." },
] as const;

/** The pathname carries the locale (/fr/admin/users): compare on the part after it. */
export function isAdminSectionActive(pathname: string, href: string): boolean {
  const path = pathname.replace(/^\/[a-z]{2}(-[A-Z]{2})?(?=\/)/, "");
  return path === href || path.startsWith(`${href}/`);
}
