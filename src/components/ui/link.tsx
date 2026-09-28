import { forwardRef } from "react";
import NextLink from "next/link";

import type { ComponentProps } from "react";

import { cn } from "@/shared/lib/utils";


interface LinkProps extends ComponentProps<typeof NextLink> {
  variant?: "default" | "nav" | "footer" | "button";
  size?: "sm" | "base" | "lg";
}

/**
 * A text colour without a variant (`text-amber-950`, `text-white`, `text-[#fff]`...): the link is a card or a button
 * with its own colours. The variant's colours are then left out, since tailwind-merge only replaces `text-base-content`
 * and the dark theme (`dark:text-gray-200`) and the hover (`hover:text-primary`) would still repaint the text, e.g. in
 * the brand's gold on a gold card.
 */
const PALETTE = "slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose";
const OWN_TEXT_COLOR = new RegExp(`(?:^|\\s)!?text-(?:white|black|inherit|current|(?:${PALETTE})-\\d{2,3}(?:/\\d+)?|\\[(?:#|rgb|hsl))`);

export const Link = forwardRef<HTMLAnchorElement, LinkProps>(
  ({ className, variant = "default", size = "base", children, ...props }, ref) => {
    const variants = {
      default: "link link-hover transition-colors",
      nav: "link link-hover transition-colors",
      footer: "link link-hover transition-colors",
      button: "btn btn-link no-underline hover:underline",
    };
    const colors = {
      default: "text-base-content hover:text-primary dark:text-gray-200 dark:hover:text-primary",
      nav: "text-base-content/80 hover:text-base-content dark:text-gray-200 dark:hover:text-primary",
      footer: "text-base-content/70 hover:text-base-content dark:text-gray-200 dark:hover:text-primary",
      button: "",
    };

    const sizes = {
      sm: "text-sm",
      base: "text-base",
      lg: "text-lg",
    };

    const ownColor = typeof className === "string" && OWN_TEXT_COLOR.test(className);

    return (
      <NextLink className={cn(variants[variant], !ownColor && colors[variant], sizes[size], className)} ref={ref} {...props}>
        {children}
      </NextLink>
    );
  },
);

Link.displayName = "Link";
