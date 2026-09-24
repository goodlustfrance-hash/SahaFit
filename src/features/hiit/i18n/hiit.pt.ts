import { hiitUiPt } from "./hiit-ui.pt";
import { hiitMovesPt } from "./hiit-moves.pt";
import { hiitLivePt } from "./hiit-live.pt";

/** "hiit" namespace, Portuguese (European Portuguese, informal "tu"): UI strings, the live screen ("live") and the moves. */
export const hiitPt = { ...hiitUiPt, live: hiitLivePt, moves: hiitMovesPt } as const;
