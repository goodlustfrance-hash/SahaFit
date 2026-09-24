import { hiitUiAr } from "./hiit-ui.ar";
import { hiitMovesAr } from "./hiit-moves.ar";
import { hiitLiveAr } from "./hiit-live.ar";

/**
 * "hiit" namespace, Arabic (Modern Standard Arabic, translated from en/fr: to be reviewed by a native speaker): UI strings,
 * the live screen ("live") and the moves.
 */
export const hiitAr = { ...hiitUiAr, live: hiitLiveAr, moves: hiitMovesAr } as const;
