import { hiitUiEn } from "./hiit-ui.en";
import { hiitMovesEn } from "./hiit-moves.en";
import { hiitLiveEn } from "./hiit-live.en";

/** "hiit" namespace, English (defines the key types of every locale): UI strings, the live screen ("live") and the moves. */
export const hiitEn = { ...hiitUiEn, live: hiitLiveEn, moves: hiitMovesEn } as const;
