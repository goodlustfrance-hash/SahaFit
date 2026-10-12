import { Suspense } from "react";

import type { ReactNode } from "react";

import { RunningMiniBar } from "@/features/running/ui/running-mini-bar";
import { Header } from "@/features/layout/Header";
import { Footer } from "@/features/layout/Footer";
import { DesktopSidebar } from "@/features/layout/DesktopSidebar";
import { BottomNavigation } from "@/features/layout/BottomNavigation";
import { HiitMiniBar } from "@/features/hiit/ui/hiit-mini-bar";
import { AndroidUpdateGate } from "@/features/android-app/ui/android-update-gate";

interface RootLayoutProps {
  params: Promise<{ locale: string }>;
  children: ReactNode;
}

/**
 * Phones and tablets: a centred card with the bottom bar. Computers (lg, 1024 px and up): the whole screen, the menu
 * on the side (DesktopSidebar) and the pages in a wide column.
 */
export default async function RootLayout({ children }: RootLayoutProps) {
  return (
    <div className="mx-auto card w-full max-w-3xl min-h-[500px] max-sm:min-h-[calc(100vh-env(safe-area-inset-top))] bg-white dark:bg-[#232324] shadow-xl border border-base-200 dark:border-slate-700 flex flex-col max-sm:rounded-none rounded-lg lg:min-h-screen lg:max-w-none lg:flex-row lg:rounded-none lg:border-0 lg:shadow-none">
      <DesktopSidebar />
      <div className="flex min-w-0 flex-1 flex-col">
        <Header />
        {/* Android app only: a newer version to install (a banner in the flow), or a card over everything below the
            minimum version. Loaded only there: the website and the iPhone app never fetch it. */}
        <AndroidUpdateGate />
        {/* Run in progress on another page, or unfinished run to recover: in the flow, never over the bottom bars.
            Suspense: the bar reads the query (a run summary open on /running), which static pages only know in the browser. */}
        <Suspense fallback={null}>
          <RunningMiniBar />
        </Suspense>
        {/* HIIT session running or paused while the user is on another page (same place, same rules as the running bar) */}
        <Suspense fallback={null}>
          <HiitMiniBar />
        </Suspense>
        {/* On a computer the pages get a wide, centred column */}
        <div className="flex-1 flex flex-col">
          <div className="flex w-full flex-1 flex-col lg:mx-auto lg:max-w-[1400px] lg:px-4 xl:px-8">{children}</div>
        </div>
        <BottomNavigation />
        <Footer />
        {/* Clears the docked BottomNavigation (below lg), including its home indicator inset on iPhone: after the footer,
            so that its links stay above the bar */}
        <div aria-hidden className="h-[calc(4.5rem+env(safe-area-inset-bottom))] flex-none lg:hidden" />
      </div>
    </div>
  );
}
