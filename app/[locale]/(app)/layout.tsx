import { Suspense } from "react";

import type { ReactNode } from "react";

import { RunningMiniBar } from "@/features/running/ui/running-mini-bar";
import { Header } from "@/features/layout/Header";
import { Footer } from "@/features/layout/Footer";
import { BottomNavigation } from "@/features/layout/BottomNavigation";
import { HiitMiniBar } from "@/features/hiit/ui/hiit-mini-bar";

interface RootLayoutProps {
  params: Promise<{ locale: string }>;
  children: ReactNode;
}

export default async function RootLayout({ children }: RootLayoutProps) {
  return (
    <div className="mx-auto card w-full max-w-3xl min-h-[500px] max-sm:min-h-screen bg-white dark:bg-[#232324] shadow-xl border border-base-200 dark:border-slate-700 flex flex-col max-sm:rounded-none rounded-lg">
      <Header />
      {/* Run in progress on another page, or unfinished run to recover: in the flow, never over the bottom bars.
          Suspense: the bar reads the query (a run summary open on /running), which static pages only know in the browser. */}
      <Suspense fallback={null}>
        <RunningMiniBar />
      </Suspense>
      {/* HIIT session running or paused while the user is on another page (same place, same rules as the running bar) */}
      <Suspense fallback={null}>
        <HiitMiniBar />
      </Suspense>
      {/* Clears the docked BottomNavigation (fixed at every width), including its home indicator inset on iPhone. */}
      <div className="flex-1 flex flex-col pb-[calc(4rem+env(safe-area-inset-bottom))]">{children}</div>
      <BottomNavigation />
      <Footer />
    </div>
  );
}
