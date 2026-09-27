"use client";

import { useState } from "react";
import { usePathname } from "next/navigation";
import Link from "next/link";
import Image from "next/image";
import { ArrowLeft, LogOut, Menu, X, UserCog } from "lucide-react";
import Logo from "@public/logo.png";

import { ADMIN_NAVIGATION, isAdminSectionActive } from "../model/admin-navigation";

import type { SessionUser } from "@/entities/user/types/session-user";

import { cn } from "@/shared/lib/utils";
import { PLACEHOLDERS } from "@/shared/constants/placeholders";
import { paths } from "@/shared/constants/paths";
import { SiteConfig } from "@/shared/config/site-config";
import { useLogout } from "@/features/auth/model/useLogout";
import { displayFirstNameAndFirstLetterLastName } from "@/entities/user/lib/display-name";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Button } from "@/components/ui/button";

interface AdminHeaderProps {
  user: SessionUser;
}

export function AdminHeader({ user }: AdminHeaderProps) {
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const logout = useLogout(paths.root);
  const pathname = usePathname();

  return (
    <header className="border-b border-gray-200 bg-white px-4 py-3 sm:px-6 sm:py-4 dark:border-gray-700 dark:bg-gray-800">
      <div className="flex items-center justify-between gap-2">
        {/* Logo and title */}
        <div className="flex min-w-0 items-center gap-2 sm:gap-4">
          <Button
            aria-expanded={isMobileMenuOpen}
            aria-label="Menu de l'administration"
            className="md:hidden"
            onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
            size="small"
            variant="ghost"
          >
            {isMobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </Button>

          <Link className="flex min-w-0 items-center gap-3" href="/admin/dashboard">
            <Image alt="SahaFit Logo" className="h-8 w-8 flex-none" height={32} src={Logo} width={32} />
            <span className="truncate text-lg font-semibold text-gray-900 sm:text-xl dark:text-white">Administration</span>
          </Link>
        </div>

        <Link
          className="ms-auto hidden items-center gap-1.5 rounded-full border border-amber-400/60 px-3 py-1.5 text-sm font-semibold text-amber-700 transition-colors hover:bg-amber-50 sm:inline-flex dark:text-amber-300 dark:hover:bg-amber-500/10"
          href="/"
        >
          <ArrowLeft aria-hidden className="h-4 w-4" />
          Retour à l&apos;app
        </Link>

        {/* User menu */}
        <div className="flex items-center space-x-4">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button className="flex items-center space-x-2" size="small" variant="ghost">
                <div className="h-8 w-8 overflow-hidden rounded-full">
                  <Image
                    alt="Profile"
                    className="h-full w-full object-cover"
                    height={32}
                    src={user.image || PLACEHOLDERS.PROFILE_IMAGE}
                    width={32}
                  />
                </div>
                <span className="hidden text-sm font-medium text-gray-700 sm:block dark:text-gray-300">
                  {displayFirstNameAndFirstLetterLastName(user)}
                </span>
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-48">
              <DropdownMenuItem asChild>
                <Link className="flex items-center space-x-2" href={`/${paths.profile}`}>
                  <UserCog className="h-4 w-4" />
                  <span>Profil</span>
                </Link>
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => logout.mutate()}>
                <div className="flex items-center space-x-2">
                  <LogOut className="h-4 w-4" />
                  <span>Déconnexion</span>
                </div>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      {/* The sidebar is hidden below md: on a phone the sections open from the menu button */}
      {isMobileMenuOpen && (
        <nav aria-label="Administration" className="mt-3 grid grid-cols-1 gap-1 md:hidden">
          {ADMIN_NAVIGATION.map((item) => {
            const Icon = item.icon;
            const active = isAdminSectionActive(pathname, item.href);
            return (
              <Link
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex min-h-12 items-center gap-3 rounded-xl px-3 text-sm font-semibold",
                  active ? "bg-amber-50 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300" : "text-gray-700 hover:bg-gray-50 dark:text-gray-200 dark:hover:bg-gray-700",
                )}
                href={item.href}
                key={item.href}
                onClick={() => setIsMobileMenuOpen(false)}
              >
                <Icon aria-hidden className="h-5 w-5 flex-none" />
                <span className="min-w-0">
                  <span className="block">{item.name}</span>
                  <span className="block truncate text-xs font-normal text-gray-500 dark:text-gray-400">{item.description}</span>
                </span>
              </Link>
            );
          })}
          <Link
            className="flex min-h-12 items-center gap-3 rounded-xl px-3 text-sm font-semibold text-amber-700 dark:text-amber-300"
            href="/"
            onClick={() => setIsMobileMenuOpen(false)}
          >
            <ArrowLeft aria-hidden className="h-5 w-5" />
            Retour à l&apos;app
          </Link>
          <p className="px-3 pt-2 text-xs text-gray-500 dark:text-gray-400">
            SahaFit Admin · © {new Date().getFullYear()} {SiteConfig.company.name}
          </p>
        </nav>
      )}
    </header>
  );
}
