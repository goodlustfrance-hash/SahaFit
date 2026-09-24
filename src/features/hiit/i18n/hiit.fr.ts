import { hiitUiFr } from "./hiit-ui.fr";
import { hiitMovesFr } from "./hiit-moves.fr";
import { hiitLiveFr } from "./hiit-live.fr";

/** "hiit" namespace, French (reference language of the owner): UI strings, the live screen ("live") and the moves. */
export const hiitFr = { ...hiitUiFr, live: hiitLiveFr, moves: hiitMovesFr } as const;
