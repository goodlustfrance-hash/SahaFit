"use client";

import { NuqsAdapter } from "nuqs/adapters/next/app";
import { I18nProviderClient } from "locales/client";
import { ReactQueryDevtools } from "@tanstack/react-query-devtools";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

import type { PropsWithChildren } from "react";

import { AnalyticsProvider } from "@/shared/lib/analytics/client";
import { DialogRenderer } from "@/features/dialogs-provider/DialogProvider";
import { SessionGuard } from "@/features/auth/ui/session-guard";
import { useAutoLocale } from "@/entities/user/model/use-auto-locale";
import { ToastSonner } from "@/components/ui/ToastSonner";
import { Toaster } from "@/components/ui/toaster";
import { ThemeProvider } from "@/components/ui/theme-provider";


const queryClient = new QueryClient();

function LocaleDetector() {
  useAutoLocale();
  return null;
}

export const Providers = ({ children, locale }: PropsWithChildren<{ locale: string }>) => {
  return (
    <>
      <AnalyticsProvider />
      <NuqsAdapter>
        <QueryClientProvider client={queryClient}>
          <I18nProviderClient locale={locale}>
            <ThemeProvider attribute="class" defaultTheme="dark" disableTransitionOnChange>
              <LocaleDetector />
              <SessionGuard />
              <Toaster />
              <ToastSonner />
              <DialogRenderer />
              {/* Developer tool: hidden on phones, where its button covers the bottom navigation */}
              <div className="hidden md:block">
                <ReactQueryDevtools initialIsOpen={false} />
              </div>
              {children}
            </ThemeProvider>
          </I18nProviderClient>
        </QueryClientProvider>
      </NuqsAdapter>
    </>
  );
};
