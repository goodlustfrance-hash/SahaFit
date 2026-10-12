"use client";

import { useEffect, useRef, useState } from "react";

import type { ReactNode } from "react";

import { cn } from "@/shared/lib/utils";

/** Press duration that confirms the end of a run: long enough to never end it by mistake, short enough to need no dialog. */
export const HOLD_TO_CONFIRM_MS = 1_200;

interface HoldButtonProps {
  children: ReactNode;
  className?: string;
  disabled?: boolean;
  /** Accessible name, which must say that the button has to be held. */
  label: string;
  onConfirm(): void;
  /** Press duration (HOLD_TO_CONFIRM_MS by default). */
  holdMs?: number;
  /** Colour of the progress fill, visible on the button's own background. */
  fillClassName?: string;
}

/**
 * Button confirmed by holding it (pointer, or Space / Enter held on a keyboard). The fill shows the progress; releasing
 * before the end cancels. A vibration marks the confirmation. The content is centred on both axes whatever the height
 * the caller gives (the fill is absolutely positioned and takes no room).
 */
export function HoldButton({
  children,
  className,
  disabled = false,
  label,
  onConfirm,
  holdMs = HOLD_TO_CONFIRM_MS,
  fillClassName = "bg-black/25",
}: HoldButtonProps) {
  const [holding, setHolding] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const confirmRef = useRef(onConfirm);
  confirmRef.current = onConfirm;

  const cancel = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    setHolding(false);
  };

  const begin = () => {
    if (disabled || timer.current) return;
    setHolding(true);
    timer.current = setTimeout(() => {
      timer.current = null;
      setHolding(false);
      try {
        navigator.vibrate?.(60);
      } catch {
        // no vibration
      }
      confirmRef.current();
    }, holdMs);
  };

  useEffect(() => cancel, []);
  useEffect(() => {
    if (disabled) cancel();
  }, [disabled]);

  return (
    <button
      aria-label={label}
      className={cn("relative flex select-none items-center justify-center overflow-hidden [-webkit-touch-callout:none] [touch-action:none]", className)}
      disabled={disabled}
      onContextMenu={(event) => event.preventDefault()}
      onKeyDown={(event) => {
        if ((event.key === " " || event.key === "Enter") && !event.repeat) {
          event.preventDefault();
          begin();
        }
      }}
      onKeyUp={(event) => {
        if (event.key === " " || event.key === "Enter") cancel();
      }}
      onPointerCancel={cancel}
      onPointerDown={(event) => {
        if (event.button === 0) begin();
      }}
      onPointerLeave={cancel}
      onPointerUp={cancel}
      type="button"
    >
      <span
        aria-hidden
        className={cn("absolute inset-y-0 start-0 ease-linear", fillClassName)}
        style={{ width: holding ? "100%" : "0%", transitionDuration: holding ? `${holdMs}ms` : "150ms", transitionProperty: "width" }}
      />
      <span className="relative flex items-center justify-center gap-2">{children}</span>
    </button>
  );
}
