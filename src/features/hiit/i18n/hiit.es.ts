import { hiitUiEs } from "./hiit-ui.es";
import { hiitMovesEs } from "./hiit-moves.es";
import { hiitLiveEs } from "./hiit-live.es";

/** "hiit" namespace, Spanish (Spain, informal "tú"): UI strings, the live screen ("live") and the moves. */
export const hiitEs = { ...hiitUiEs, live: hiitLiveEs, moves: hiitMovesEs } as const;
