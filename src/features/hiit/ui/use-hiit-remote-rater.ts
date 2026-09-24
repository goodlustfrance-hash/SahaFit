"use client";

import { useEffect } from "react";

import { getHiitController } from "../service/hiit-controller";
import { useOnline } from "./use-online";
import { sendHiitRating } from "./send-hiit-rating";

import { useSessionOwner } from "@/features/running/ui/setup/use-setup-data";

/**
 * Installs the remote rater of the HIIT controller while the user is signed in and online, and removes it otherwise.
 * Installing it sends the pending feelings: coming back online or signing in sends them again.
 */
export function useHiitRemoteRater(): void {
  const owner = useSessionOwner();
  const online = useOnline();
  const signedIn = owner.known && owner.ownerId !== null;

  useEffect(() => {
    if (!signedIn || !online) return;
    const controller = getHiitController();
    controller.setRemoteRater(sendHiitRating);
    return () => controller.setRemoteRater(null);
  }, [signedIn, online]);
}
