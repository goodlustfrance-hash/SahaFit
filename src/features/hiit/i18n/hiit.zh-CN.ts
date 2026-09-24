import { hiitUiZhCn } from "./hiit-ui.zh-CN";
import { hiitMovesZhCn } from "./hiit-moves.zh-CN";
import { hiitLiveZhCn } from "./hiit-live.zh-CN";

/** "hiit" namespace, zh-CN translation (Simplified Chinese, mainland): UI strings, the live screen ("live") and the moves. */
export const hiitZhCn = { ...hiitUiZhCn, live: hiitLiveZhCn, moves: hiitMovesZhCn } as const;
