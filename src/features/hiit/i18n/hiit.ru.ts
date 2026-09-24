import { hiitUiRu } from "./hiit-ui.ru";
import { hiitMovesRu } from "./hiit-moves.ru";
import { hiitLiveRu } from "./hiit-live.ru";

/** "hiit" namespace, Russian ("ru" translation, informal "ты"): UI strings, the live screen ("live") and the moves. */
export const hiitRu = { ...hiitUiRu, live: hiitLiveRu, moves: hiitMovesRu } as const;
